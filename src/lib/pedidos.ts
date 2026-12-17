import { db } from "./db";
import { hayTransferencia, leerAjustes, leerLocal } from "./ajustes";
import { avisarPedido } from "./chat";
import { listarGuarniciones, type Plato } from "./carta";
import type { EstadoCliente } from "./cuentas";
import { mesaExiste, mesaPorCodigo } from "./mesas";

type ItemPedido = {
  platoId: number;
  cantidad: number;
  guarnicionId?: number | "sin" | null; // "sin" = el cliente eligió sin guarnición
  opciones?: string[];
  nota?: string;
};

type Cliente = { id: number; estado: EstadoCliente };

const NOTAS_BEBIDA = ["Bien fría", "Natural"]; // a una gaseosa no se le pide "sin sal"

// El último pedido del cliente, si el mostrador todavía no lo aceptó: se le puede sumar algo.
export type Abierto = { id: number; entrega: string; total: number; pago: string | null };
export function pedidoAbierto(clienteId: number) {
  return db
    .prepare("SELECT id, entrega, total, pago FROM pedidos WHERE cliente_id = ? AND estado = 'nuevo' AND mozo IS NULL AND creado > ? ORDER BY id DESC LIMIT 1")
    .get(clienteId, Date.now() - 3 * 60 * 60_000) as Abierto | undefined;
}

// Los precios y el stock SIEMPRE se calculan acá, nunca se confía en lo que manda el celular.
export function crearPedido(
  cliente: Cliente,
  body: {
    entrega?: string;
    items?: ItemPedido[];
    sopa?: { cantidad?: number; traeBol?: boolean };
    mesaCodigo?: string; // del QR
    mesa?: number; // la elige el mozo
    pago?: string;
    direccion?: string;
    sumarA?: number; // pedido propio que el mostrador todavía no aceptó
  },
  mozo: string | null = null,
  avisar = true, // el pedido hecho en el chat ya muestra todo en su tarjeta
) {
  // Sumar a un pedido ya mandado: usa la entrega, la mesa y el pago de ese pedido.
  const previo = body.sumarA && !mozo ? pedidoAbierto(cliente.id) : undefined;
  if (body.sumarA && previo?.id !== Number(body.sumarA)) return { error: "Ese pedido ya lo tomó el mostrador. Completá los datos y mandalo como uno nuevo." };
  const entrega = previo?.entrega ?? body.entrega;
  if (entrega !== "mesa" && entrega !== "retiro" && entrega !== "envio") return { error: "Elegí dónde vas a comer." };

  // Mesa: con el QR (cliente) o elegida por el mozo. Sin QR, pide desde su casa y la mesa se asigna al llegar.
  let mesa: number | null = null;
  if (entrega === "mesa" && mozo) {
    mesa = Number(body.mesa);
    if (!mesaExiste(mesa)) return { error: "Elegí el número de mesa." };
  } else if (entrega === "mesa" && body.mesaCodigo) {
    mesa = mesaPorCodigo(body.mesaCodigo);
    if (!mesa) return { error: "Ese QR ya no sirve. Pedile al mozo que te ayude." };
  }

  // Reglas por nivel de confianza. Quien escaneó el QR ya está en el local.
  if (!previo && cliente.estado === "sin_confirmar" && entrega !== "retiro" && !mesa) {
    return { error: "Hasta que confirmemos tu cuenta, podés pedir para retirar, o en el local escaneando el QR de la mesa." };
  }
  if (!previo && entrega === "envio" && cliente.estado !== "frecuente") {
    return { error: "El envío a domicilio se habilita después de tus primeros pedidos retirados." };
  }
  const local = leerLocal();
  const direccion = entrega === "envio" ? String(body.direccion ?? "").replace(/[<>]/g, "").trim().slice(0, 160) : "";
  if (!previo && entrega === "envio" && direccion.length < 5) return { error: "Escribí la dirección para el envío." };
  // En la mesa se paga al final. Para retiro y envío se elige al pedir.
  let pago: string | null = null;
  if (entrega !== "mesa" && !previo) {
    pago = body.pago === "transferencia" ? "transferencia" : "efectivo";
    if (pago === "transferencia" && !hayTransferencia()) return { error: "Por ahora no se puede pagar con transferencia." };
  }
  // En una mesa cuentan los de esa mesa: piden varios, cada uno con su celular.
  const pendientes = db
    .prepare(`SELECT COUNT(*) AS n FROM pedidos WHERE ${mesa ? "mesa" : "cliente_id"} = ? AND estado IN ('nuevo','en_cocina','listo')`)
    .get(mesa ?? cliente.id) as { n: number };
  const maxPendientes = mozo ? Infinity : mesa ? 10 : cliente.estado === "sin_confirmar" ? 1 : 3;
  if (!previo && pendientes.n >= maxPendientes) {
    if (mesa) return { error: "Esta mesa ya tiene muchos pedidos en curso. Avisale al mozo y lo suma." };
    return { error: "Ya tenés un pedido en curso. Esperá a que lo entreguemos o llamanos." };
  }

  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0 || items.length > 30) return { error: "Tu pedido está vacío." };

  const guarniciones = new Map(listarGuarniciones(true).map((g) => [g.id, g]));
  const lineas: {
    plato: Plato;
    cantidad: number;
    precioUnitario: number;
    guarnicion: string | null;
    opciones: string | null;
    nota: string | null;
  }[] = [];

  for (const it of items) {
    const plato = db.prepare("SELECT * FROM platos WHERE id = ? AND activo = 1").get(Number(it.platoId)) as
      | Plato
      | undefined;
    if (!plato) return { error: "Uno de los platos ya no está disponible. Revisá tu pedido." };
    const cantidad = Number(it.cantidad);
    if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 20) return { error: "Revisá las cantidades." };

    let recargo = 0;
    let guarnicion: string | null = null;
    let opciones: string | null = null;
    if (plato.lleva_guarnicion && it.guarnicionId === "sin") {
      guarnicion = "Sin guarnición";
    } else if (plato.lleva_guarnicion) {
      const g = guarniciones.get(Number(it.guarnicionId));
      if (!g) return { error: `Elegí la guarnición de ${plato.nombre}.` };
      recargo = g.recargo;
      guarnicion = g.nombre;
      if (g.opciones.length > 0) {
        const elegidas = (it.opciones ?? []).filter((o) => g.opciones.includes(o));
        if (elegidas.length === 0) return { error: `Elegí qué querés en la ${g.nombre.toLowerCase()}.` };
        opciones = [...new Set(elegidas)].join(", ");
      }
    }
    const nota = typeof it.nota === "string" && (plato.categoria !== "Bebidas" || NOTAS_BEBIDA.includes(it.nota)) ? it.nota.replace(/[<>]/g, "").trim().slice(0, 120) || null : null;
    lineas.push({ plato, cantidad, precioUnitario: plato.precio + recargo, guarnicion, opciones, nota });
  }

  // Stock: se reserva al pedir. Si el mostrador rechaza el pedido, se devuelve.
  const porPlato = new Map<number, number>();
  for (const l of lineas) porPlato.set(l.plato.id, (porPlato.get(l.plato.id) ?? 0) + l.cantidad);
  for (const [id, cant] of porPlato) {
    const p = lineas.find((l) => l.plato.id === id)!.plato;
    if (p.stock !== null && p.stock < cant) {
      return {
        error: p.stock === 0 ? `Se agotó: ${p.nombre}.` : `De ${p.nombre} quedan solo ${p.stock}.`,
      };
    }
  }

  // Sopa: al retirar (en bol propio o bandeja) o en la mesa (en plato, sin cargo). Hasta una por plato (las bebidas no cuentan).
  const ajustes = leerAjustes();
  let sopas = 0;
  let bandejas = 0;
  const pideSopa = Number(body.sopa?.cantidad ?? 0);
  if (pideSopa > 0) {
    if (entrega === "envio") return { error: "La sopa no va en los envíos." };
    if (!ajustes.sopaActiva) return { error: "Hoy no hay sopa. Sacala del pedido." };
    const platosComida = lineas.filter((l) => l.plato.categoria !== "Bebidas").reduce((s, l) => s + l.cantidad, 0);
    if (!Number.isInteger(pideSopa) || pideSopa > Math.max(platosComida, 1)) {
      return { error: "Podés pedir hasta una sopa por plato." };
    }
    sopas = pideSopa;
    bandejas = entrega === "mesa" || body.sopa?.traeBol ? 0 : sopas;
  }
  const envioPrecio = entrega === "envio" && !previo ? local.envioPrecio : 0;
  const total = lineas.reduce((s, l) => s + l.precioUnitario * l.cantidad, 0) + bandejas * ajustes.sopaPrecioBandeja + envioPrecio;

  db.exec("BEGIN IMMEDIATE");
  try {
    for (const [id, cant] of porPlato) {
      const r = db
        .prepare("UPDATE platos SET stock = stock - ? WHERE id = ? AND stock IS NOT NULL AND stock >= ?")
        .run(cant, id, cant);
      const sinLimite = db.prepare("SELECT stock FROM platos WHERE id = ?").get(id) as { stock: number | null };
      if (r.changes === 0 && sinLimite.stock !== null) throw new Error("sin_stock");
    }
    let pedidoId = previo?.id ?? 0;
    if (previo) {
      const r = db
        .prepare(
          `UPDATE pedidos SET total = total + ?, sopas = COALESCE(sopas, 0) + ?, sopa_bandejas = COALESCE(sopa_bandejas, 0) + ?,
                  sopa_precio_bandeja = CASE WHEN ? > 0 THEN ? ELSE sopa_precio_bandeja END
           WHERE id = ? AND estado = 'nuevo'`,
        )
        .run(total, sopas, bandejas, bandejas, ajustes.sopaPrecioBandeja, previo.id);
      if (r.changes === 0) throw new Error("ya_tomado");
    } else {
      const ped = db
        .prepare(
          `INSERT INTO pedidos (cliente_id, estado, entrega, total, creado, sopas, sopa_bandejas, sopa_precio_bandeja, mesa, mozo, pago, envio_precio, cadete_pago, direccion)
           VALUES (?, 'nuevo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(cliente.id, entrega, total, Date.now(), sopas, bandejas, bandejas ? ajustes.sopaPrecioBandeja : 0, mesa, mozo, pago, envioPrecio, entrega === "envio" ? local.cadetePago : 0, direccion || null);
      pedidoId = Number(ped.lastInsertRowid);
    }
    const ins = db.prepare(
      `INSERT INTO pedido_items (pedido_id, plato_id, nombre, cantidad, precio_unitario, guarnicion, opciones, nota)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const l of lineas) {
      ins.run(pedidoId, l.plato.id, l.plato.nombre, l.cantidad, l.precioUnitario, l.guarnicion, l.opciones, l.nota);
    }
    db.exec("COMMIT");
    if (avisar) avisarPedido(pedidoId);
    return { ok: true as const, pedidoId, total: total + (previo?.total ?? 0) };
  } catch (e) {
    db.exec("ROLLBACK");
    if ((e as Error).message === "ya_tomado") return { error: "El mostrador justo tomó tu pedido. Completá los datos y mandalo como uno nuevo." };
    if ((e as Error).message === "sin_stock") return { error: "Alguien pidió lo último justo antes. Revisá tu pedido." };
    throw e;
  }
}
