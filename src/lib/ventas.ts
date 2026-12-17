// Facturación: solo cuentan los pedidos entregados.
import { db } from "./db";

export function resumenVentas(dias: number) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - (dias - 1));
  const desde = d.getTime();
  const todo = <T>(sql: string) => db.prepare(sql).all(desde) as T[];
  const E = "estado = 'entregado' AND creado >= ?";
  const porEntrega = todo<{ entrega: string; pedidos: number; total: number }>(`SELECT entrega, COUNT(*) AS pedidos, SUM(total) AS total FROM pedidos WHERE ${E} GROUP BY entrega`);
  const porPago = todo<{ pago: string | null; pedidos: number; total: number }>(`SELECT pago, COUNT(*) AS pedidos, SUM(total) AS total FROM pedidos WHERE ${E} GROUP BY pago ORDER BY total DESC`);
  const platos = todo<{ nombre: string; bebida: number; cantidad: number; total: number }>(
    `SELECT i.nombre, pl.categoria = 'Bebidas' AS bebida, SUM(i.cantidad) AS cantidad, SUM(i.cantidad * i.precio_unitario) AS total
     FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id JOIN platos pl ON pl.id = i.plato_id
     WHERE p.estado = 'entregado' AND p.creado >= ? GROUP BY i.nombre, bebida ORDER BY total DESC LIMIT 50`,
  );
  const [envios] = todo<{ cobrado: number | null; cadete: number | null }>(`SELECT SUM(envio_precio) AS cobrado, SUM(cadete_pago) AS cadete FROM pedidos WHERE ${E} AND entrega = 'envio'`);
  const [mesas] = todo<{ n: number }>(`SELECT COUNT(DISTINCT mesa || '-' || mesa_cerrada) AS n FROM pedidos WHERE ${E} AND mesa IS NOT NULL`);
  const porDia = todo<{ dia: string; pedidos: number; total: number }>(
    `SELECT date(creado / 1000, 'unixepoch', 'localtime') AS dia, COUNT(*) AS pedidos, SUM(total) AS total FROM pedidos WHERE ${E} GROUP BY dia ORDER BY dia DESC`,
  );
  return {
    total: porEntrega.reduce((a, x) => a + x.total, 0),
    pedidos: porEntrega.reduce((a, x) => a + x.pedidos, 0),
    porEntrega, porPago, platos, porDia,
    mesas: mesas.n,
    envios: { cobrado: envios.cobrado ?? 0, cadete: envios.cadete ?? 0 },
  };
}
