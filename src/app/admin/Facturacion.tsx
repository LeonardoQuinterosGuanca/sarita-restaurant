"use client";

import { useEffect, useState } from "react";
import { api, pesos } from "./api";
import type { DatosMesas } from "./Mesas";
import s from "./admin.module.css";
import f from "./facturacion.module.css";

type Fila = { pedidos: number; total: number };
type Ventas = {
  total: number; pedidos: number; mesas: number;
  porEntrega: (Fila & { entrega: string })[];
  porPago: (Fila & { pago: string | null })[];
  porDia: (Fila & { dia: string })[];
  platos: { nombre: string; bebida: number; cantidad: number; total: number }[];
  envios: { cobrado: number; cadete: number };
};
const CANAL: Record<string, string> = { mesa: "Comieron en el local", retiro: "Pasaron a buscar", envio: "Envío con cadete" };
const PERIODOS = [[1, "Hoy"], [7, "Últimos 7 días"], [30, "Últimos 30 días"]] as const;
const dia = (d: string) => new Date(`${d}T12:00`).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "numeric" });
const cuantos = (n: number) => `${n} ${n === 1 ? "pedido" : "pedidos"}`;

// Barras horizontales de un solo color: el nombre y el monto ya están escritos.
function Barras({ titulo, filas, vacio }: { titulo: string; filas: { nombre: string; total: number; detalle: string }[]; vacio: string }) {
  const max = Math.max(1, ...filas.map((x) => x.total));
  return (
    <section className={f.panel}>
      <h3>{titulo}</h3>
      {filas.length === 0 ? <p className={s.sub}>{vacio}</p> : (
        <table>
          <tbody>
            {filas.map((x) => (
              <tr key={x.nombre} title={`${x.nombre}: ${pesos(x.total)} · ${x.detalle}`}>
                <th scope="row">{x.nombre}<small>{x.detalle}</small></th>
                <td className={f.pista}><i style={{ width: `${(x.total / max) * 100}%` }} /></td>
                <td className={f.monto}>{pesos(x.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export default function Facturacion() {
  const [dias, setDias] = useState<number>(1);
  const [v, setV] = useState<Ventas | null>(null);
  const [mesas, setMesas] = useState<DatosMesas | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let vivo = true;
    const traer = () =>
      Promise.all([api<Ventas>(`/api/admin/ventas?dias=${dias}`), api<DatosMesas>("/api/admin/mesas")])
        .then(([a, b]) => {
          if (!vivo) return;
          setV(a);
          setMesas(b);
          setError("");
        })
        .catch((e) => vivo && setError((e as Error).message));
    void traer();
    const t = setInterval(traer, 20_000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [dias]);

  const envios = v?.porEntrega.find((x) => x.entrega === "envio")?.pedidos ?? 0;
  const ocupadas = mesas?.mesas.filter((x) => x.estado !== "libre").length ?? 0;
  const masVendidos = (bebida: number) =>
    (v?.platos ?? []).filter((x) => x.bebida === bebida).slice(0, 8).map((x) => ({ nombre: x.nombre, total: x.total, detalle: `${x.cantidad} u.` }));
  return (
    <>
      <div className={s.fila}>
        <h2 className={s.h2}>Facturación</h2>
        <div className={s.pestanas} role="group" aria-label="Período">
          {PERIODOS.map(([n, t]) => (
            <button key={n} type="button" aria-pressed={dias === n} className={`${s.pestana} ${dias === n ? s.pestanaOn : ""}`} onClick={() => setDias(n)}>{t}</button>
          ))}
        </div>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      {!v ? <p className={s.sub}>Sumando…</p> : (
        <>
          <div className={f.numeros}>
            <div className={f.principal}><span>Facturado</span><b>{pesos(v.total)}</b><small>{cuantos(v.pedidos)} {v.pedidos === 1 ? "entregado" : "entregados"}</small></div>
            <div><span>Promedio por pedido</span><b>{pesos(v.pedidos ? Math.round(v.total / v.pedidos) : 0)}</b><small>total dividido pedidos</small></div>
            <div><span>Mesas ocupadas ahora</span><b>{ocupadas} de {mesas?.mesas.length ?? 0}</b><small>{v.mesas} {v.mesas === 1 ? "mesa atendida" : "mesas atendidas"} en el período</small></div>
            <div><span>Pago al cadete</span><b>{pesos(v.envios.cadete)}</b><small>{envios} {envios === 1 ? "envío" : "envíos"} · cobrado a clientes: {pesos(v.envios.cobrado)}</small></div>
          </div>
          <div className={f.paneles}>
            <Barras titulo="Por dónde se vendió" vacio="" filas={["mesa", "retiro", "envio"].map((e) => {
              const x = v.porEntrega.find((y) => y.entrega === e);
              return { nombre: CANAL[e], total: x?.total ?? 0, detalle: cuantos(x?.pedidos ?? 0) };
            })} />
            <Barras titulo="Cómo pagaron" vacio="Todavía no hay pagos." filas={v.porPago.map((x) => ({ nombre: x.pago ? x.pago[0].toUpperCase() + x.pago.slice(1) : "Sin registrar", total: x.total, detalle: cuantos(x.pedidos) }))} />
            <Barras titulo="Platos más vendidos" vacio="Todavía no se vendió ninguno." filas={masVendidos(0)} />
            <Barras titulo="Bebidas más vendidas" vacio="Todavía no se vendió ninguna." filas={masVendidos(1)} />
            {dias > 1 && <Barras titulo="Por día" vacio="Sin ventas en estos días." filas={v.porDia.map((x) => ({ nombre: dia(x.dia), total: x.total, detalle: cuantos(x.pedidos) }))} />}
          </div>
          <p className={s.sub} style={{ margin: 0 }}>Cuenta solo los pedidos marcados como entregados. Los de mesa quedan “sin registrar” hasta que la cobrás. No reemplaza la factura de ARCA.</p>
        </>
      )}
    </>
  );
}
