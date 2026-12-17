// Mesas del salón: cada una tiene un número y un código secreto (el del QR).
import { randomBytes } from "node:crypto";
import { leerLocal } from "./ajustes";
import { db } from "./db";

const ABIERTO = "p.entrega = 'mesa' AND p.estado != 'rechazado' AND p.mesa_cerrada = 0";

// Crea las mesas que falten. Las que sobran no se borran: su QR sigue sirviendo si se vuelven a sumar.
export function listarMesas() {
  const n = leerLocal().mesas;
  const hay = new Set((db.prepare("SELECT numero FROM mesas").all() as { numero: number }[]).map((m) => m.numero));
  const ins = db.prepare("INSERT OR IGNORE INTO mesas (numero, codigo) VALUES (?, ?)");
  for (let i = 1; i <= n; i++) if (!hay.has(i)) ins.run(i, randomBytes(9).toString("base64url"));
  return db.prepare("SELECT numero, codigo FROM mesas WHERE numero <= ? ORDER BY numero").all(n) as { numero: number; codigo: string }[];
}

export const mesaExiste = (n: number) => Number.isInteger(n) && n >= 1 && n <= leerLocal().mesas;

export function mesaPorCodigo(codigo: unknown): number | null {
  if (typeof codigo !== "string" || !/^[\w-]{12}$/.test(codigo)) return null;
  const m = db.prepare("SELECT numero FROM mesas WHERE codigo = ?").get(codigo) as { numero: number } | undefined;
  return m && mesaExiste(m.numero) ? m.numero : null;
}

export type PedidoMesa = {
  id: number; estado: string; total: number; creado: number; mesa: number | null; mozo: string | null; nombre: string | null;
  items: { nombre: string; cantidad: number; guarnicion: string | null; nota: string | null }[]; sopas: number;
};
export type EstadoMesa = "libre" | "sentados" | "pedido" | "en_cocina" | "listo" | "comiendo";

function pedidosAbiertos(): PedidoMesa[] {
  const items = db.prepare("SELECT nombre, cantidad, guarnicion, nota FROM pedido_items WHERE pedido_id = ? ORDER BY id");
  const filas = db
    .prepare(
      `SELECT p.id, p.estado, p.total, p.creado, p.mesa, p.mozo, p.sopas, c.nombre FROM pedidos p JOIN clientes c ON c.id = p.cliente_id
       WHERE ${ABIERTO} AND (p.mesa IS NOT NULL OR (p.estado != 'entregado' AND p.creado > ?)) ORDER BY p.creado`,
    )
    .all(Date.now() - 12 * 60 * 60_000) as Omit<PedidoMesa, "items">[];
  return filas.map((f) => ({ ...f, items: items.all(f.id) as PedidoMesa["items"] }));
}

const UNA_HORA = 60 * 60_000; // si escanean y no piden nada, la mesa vuelve a quedar libre sola

// Todas las mesas con su estado, y los que pidieron desde su casa para comer acá (sin mesa todavía).
export function estadoMesas() {
  const abiertos = pedidosAbiertos();
  const escaneadas = new Map((db.prepare("SELECT numero, escaneada FROM mesas WHERE escaneada > ?").all(Date.now() - UNA_HORA) as { numero: number; escaneada: number }[]).map((m) => [m.numero, m.escaneada]));
  const mesas = listarMesas().map(({ numero }) => {
    const pedidos = abiertos.filter((p) => p.mesa === numero);
    const sinServir = pedidos.filter((p) => p.estado !== "entregado");
    const hay = (e: string) => sinServir.some((p) => p.estado === e);
    const estado: EstadoMesa = !pedidos.length ? (escaneadas.has(numero) ? "sentados" : "libre") : !sinServir.length ? "comiendo" : hay("listo") ? "listo" : hay("nuevo") ? "pedido" : "en_cocina";
    return {
      numero,
      estado,
      desde: pedidos[0]?.creado ?? escaneadas.get(numero) ?? null,
      espera: sinServir[0]?.creado ?? null, // el pedido más viejo que todavía no se sirvió
      total: pedidos.reduce((a, p) => a + p.total, 0),
      pedidos,
    };
  });
  return { mesas, enCamino: abiertos.filter((p) => p.mesa === null) };
}

export function asignarMesa(pedidoId: number, numero: number, clienteId?: number) {
  if (!mesaExiste(numero)) return { error: "Esa mesa no existe." };
  const r = db
    .prepare(`UPDATE pedidos SET mesa = ? WHERE id = ? AND entrega = 'mesa' AND mesa_cerrada = 0 AND estado IN ('nuevo','en_cocina','listo') ${clienteId ? "AND cliente_id = ?" : ""}`)
    .run(numero, pedidoId, ...(clienteId ? [clienteId] : []));
  return r.changes ? { ok: true as const } : { error: "Ese pedido ya no se puede pasar a una mesa." };
}

export const PAGOS = ["efectivo", "transferencia", "tarjeta"] as const;

// Cobrar y dejar la mesa libre.
export function cerrarMesa(numero: number, pago: unknown) {
  if (!PAGOS.includes(pago as (typeof PAGOS)[number])) return { error: "Elegí cómo pagó la mesa." };
  const pedidos = db.prepare(`SELECT p.id, p.estado FROM pedidos p WHERE ${ABIERTO} AND p.mesa = ?`).all(numero) as { id: number; estado: string }[];
  if (!pedidos.length) return { error: "Esa mesa ya está libre." };
  if (pedidos.some((p) => p.estado !== "entregado")) return { error: "Todavía hay un pedido sin servir en esta mesa. Marcalo entregado o rechazalo primero." };
  const ahora = Date.now();
  for (const p of pedidos) db.prepare("UPDATE pedidos SET mesa_cerrada = ?, pago = ? WHERE id = ?").run(ahora, pago as string, p.id);
  liberarMesa(numero);
  return { ok: true as const };
}

// Escanearon y se fueron sin pedir.
export function liberarMesa(numero: number) {
  db.prepare("UPDATE mesas SET escaneada = 0 WHERE numero = ?").run(numero);
  return { ok: true as const };
}

// ---------- La página de cada mesa (la abre su QR, sin cuenta) ----------

// Escaneó el QR: la mesa queda ocupada y, si ya había pedido desde su casa, ese pedido pasa a esta mesa.
export function llegarAMesa(numero: number, clienteId?: number) {
  db.prepare("UPDATE mesas SET escaneada = ? WHERE numero = ?").run(Date.now(), numero);
  return clienteId ? sinMesaDe(clienteId).filter((p) => "ok" in asignarMesa(p.id, numero, clienteId)).map((p) => p.id) : [];
}

// Pidió desde otro celular o navegador: lo encuentra con el número de pedido y el final de su teléfono.
export function reclamarPedido(numero: number, pedidoId: number, final: string) {
  const p = db
    .prepare(`SELECT p.id FROM pedidos p JOIN clientes c ON c.id = p.cliente_id WHERE ${ABIERTO} AND p.mesa IS NULL AND p.id = ? AND p.creado > ? AND substr(c.telefono, -4) = ?`)
    .get(pedidoId, Date.now() - 12 * UNA_HORA, final);
  return p ? asignarMesa(pedidoId, numero) : { error: "No encontramos ese pedido. Revisá los números o avisale al mozo." };
}

// Lo que ve quien está en la mesa: sus pedidos abiertos, sin datos de ninguna persona.
export function verMesa(numero: number) {
  const { cerrada } = db.prepare("SELECT COALESCE(MAX(mesa_cerrada), 0) AS cerrada FROM pedidos WHERE mesa = ?").get(numero) as { cerrada: number };
  const pedidos = pedidosAbiertos().filter((p) => p.mesa === numero).map(({ id, estado, total, items, sopas }) => ({ id, estado, total, sopas, items: items.map((i) => `${i.cantidad} ${i.nombre}`) }));
  // Si el mostrador no pudo tomar un pedido, la mesa se tiene que enterar.
  const rechazados = db.prepare("SELECT id FROM pedidos WHERE mesa = ? AND estado = 'rechazado' AND creado > ?").all(numero, Math.max(cerrada, Date.now() - UNA_HORA)) as { id: number }[];
  return { numero, ahora: Date.now(), cerrada, pedidos, rechazados: rechazados.map((r) => r.id) };
}

// Pedidos del cliente "para comer acá" que esperan mesa.
export const sinMesaDe = (clienteId: number) =>
  db
    .prepare(`SELECT p.id, p.total FROM pedidos p WHERE ${ABIERTO} AND p.mesa IS NULL AND p.estado != 'entregado' AND p.cliente_id = ? AND p.creado > ?`)
    .all(clienteId, Date.now() - 12 * 60 * 60_000) as { id: number; total: number }[];
