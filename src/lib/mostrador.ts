import { avisarPedido } from "./chat";
import { db } from "./db";

export type EstadoPedido = "nuevo" | "en_cocina" | "listo" | "entregado" | "rechazado";

export type PedidoMostrador = {
  id: number;
  estado: EstadoPedido;
  entrega: "mesa" | "retiro" | "envio";
  total: number;
  creado: number;
  mesa: number | null;
  mozo: string | null;
  pago: string | null;
  direccion: string | null;
  envioPrecio: number;
  sopa: { cantidad: number; bandejas: number; precioBandeja: number };
  cliente: { id: number; nombre: string | null; telefono: string; estado: string; pedidosRetirados: number };
  items: { nombre: string; cantidad: number; precio_unitario: number; guarnicion: string | null; opciones: string | null; nota: string | null }[];
};

// Pasos permitidos. Rechazar solo antes de que salga de la cocina.
const PASOS: Record<EstadoPedido, EstadoPedido[]> = {
  nuevo: ["en_cocina", "rechazado"],
  en_cocina: ["listo", "rechazado"],
  listo: ["entregado"],
  entregado: [],
  rechazado: [],
};

// Pedidos activos + los terminados de las últimas 12 horas.
export function listarPedidos(): PedidoMostrador[] {
  const desde = Date.now() - 12 * 60 * 60_000;
  const filas = db
    .prepare(
      `SELECT p.*, c.nombre AS c_nombre, c.telefono AS c_tel, c.estado AS c_estado, c.pedidos_retirados AS c_ret
       FROM pedidos p JOIN clientes c ON c.id = p.cliente_id
       WHERE p.estado IN ('nuevo','en_cocina','listo') OR p.creado >= ?
       ORDER BY p.creado DESC LIMIT 200`,
    )
    .all(desde) as Record<string, unknown>[];
  const items = db.prepare(
    "SELECT nombre, cantidad, precio_unitario, guarnicion, opciones, nota FROM pedido_items WHERE pedido_id = ? ORDER BY id",
  );
  return filas.map((f) => ({
    id: f.id as number,
    estado: f.estado as EstadoPedido,
    entrega: f.entrega as PedidoMostrador["entrega"],
    total: f.total as number,
    creado: f.creado as number,
    mesa: f.mesa as number | null,
    mozo: f.mozo as string | null,
    pago: f.pago as string | null,
    direccion: f.direccion as string | null,
    envioPrecio: f.envio_precio as number,
    sopa: { cantidad: f.sopas as number, bandejas: f.sopa_bandejas as number, precioBandeja: f.sopa_precio_bandeja as number },
    cliente: {
      id: f.cliente_id as number,
      nombre: f.c_nombre as string | null,
      telefono: f.c_tel as string, // el dueño ve el número completo para poder llamar
      estado: f.c_estado as string,
      pedidosRetirados: f.c_ret as number,
    },
    items: items.all(f.id as number) as PedidoMostrador["items"],
  }));
}

export function cambiarEstado(id: number, nuevo: EstadoPedido) {
  const p = db.prepare("SELECT id, estado, cliente_id FROM pedidos WHERE id = ?").get(id) as
    | { id: number; estado: EstadoPedido; cliente_id: number }
    | undefined;
  if (!p) return { error: "Ese pedido no existe." };
  if (!PASOS[p.estado]?.includes(nuevo)) return { error: "Ese cambio no se puede hacer en este pedido." };

  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("UPDATE pedidos SET estado = ? WHERE id = ?").run(nuevo, id);

    if (nuevo === "rechazado") {
      // Devolver al stock lo que se había reservado.
      const its = db.prepare("SELECT plato_id, cantidad FROM pedido_items WHERE pedido_id = ?").all(id) as {
        plato_id: number;
        cantidad: number;
      }[];
      const dev = db.prepare("UPDATE platos SET stock = stock + ? WHERE id = ? AND stock IS NOT NULL");
      for (const it of its) dev.run(it.cantidad, it.plato_id);
    }

    if (nuevo === "en_cocina") {
      // Aceptar el pedido de una cuenta sin confirmar = el mostrador ya habló con esa persona.
      db.prepare("UPDATE clientes SET estado = 'confirmada' WHERE id = ? AND estado = 'sin_confirmar'").run(p.cliente_id);
    }

    if (nuevo === "entregado") {
      // Después de 3 pedidos entregados, la cuenta pasa a "frecuente" (habilita envío).
      db.prepare(
        `UPDATE clientes SET pedidos_retirados = pedidos_retirados + 1,
           estado = CASE WHEN estado = 'confirmada' AND pedidos_retirados + 1 >= 3 THEN 'frecuente' ELSE estado END
         WHERE id = ?`,
      ).run(p.cliente_id);
    }
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  avisarPedido(id); // el cliente recibe el aviso en el chat
  return { ok: true as const };
}
