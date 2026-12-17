"use client";

import { useCallback, useEffect, useState } from "react";
import { api, hace, json, pesos } from "./api";
import CodigosQR from "./CodigosQR";
import s from "./admin.module.css";
import m from "./mesas.module.css";

type PedidoMesa = { id: number; estado: string; total: number; creado: number; mesa: number | null; mozo: string | null; nombre: string | null; sopas: number; items: { nombre: string; cantidad: number; guarnicion: string | null; nota: string | null }[] };
export type Mesa = { numero: number; estado: "libre" | "sentados" | "pedido" | "en_cocina" | "listo" | "comiendo"; desde: number | null; espera: number | null; total: number; pedidos: PedidoMesa[] };
export type DatosMesas = { mesas: Mesa[]; enCamino: PedidoMesa[] };

export const ESTADO_MESA = { libre: "Libre", sentados: "Ocupada, todavía no pidió", pedido: "Pedido nuevo", en_cocina: "En la cocina", listo: "Listo para llevar", comiendo: "Servida" } as const;
const ESTADO_PEDIDO: Record<string, string> = { nuevo: "nuevo, sin aceptar", en_cocina: "en la cocina", listo: "listo para llevar", entregado: "servido" };
const hora = (t: number) => new Date(t).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });

export default function Mesas({ irAPedidos }: { irAPedidos: () => void }) {
  const [d, setD] = useState<DatosMesas | null>(null);
  const [error, setError] = useState("");
  const [cobrar, setCobrar] = useState<number | null>(null);
  const [verQR, setVerQR] = useState(false);

  const traer = useCallback(() => api<DatosMesas>("/api/admin/mesas").then(setD).catch((e) => setError((e as Error).message)), []);
  useEffect(() => {
    const t0 = setTimeout(traer, 0);
    const t = setInterval(traer, 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [traer]);

  async function hacer(body: unknown) {
    setError("");
    try {
      await api("/api/admin/mesas", json("POST", body));
      setCobrar(null);
    } catch (e) {
      setError((e as Error).message);
    }
    void traer();
  }

  if (verQR) return <CodigosQR volver={() => setVerQR(false)} />;
  if (!d) return <p className={s.sub}>{error || "Cargando mesas…"}</p>;

  // Primero quienes esperan hace más tiempo; después, las mesas ya servidas.
  const ocupadas = d.mesas
    .filter((x) => x.estado !== "libre")
    .sort((a, b) => Number(!a.espera) - Number(!b.espera) || (a.espera ?? a.desde!) - (b.espera ?? b.desde!));

  return (
    <>
      <div className={s.fila}>
        <div>
          <h2 className={s.h2}>Mesas</h2>
          <p className={s.sub} style={{ margin: 0 }}>{ocupadas.length} de {d.mesas.length} ocupadas. Primero, la que espera hace más tiempo.</p>
        </div>
        <button type="button" className={s.btn} onClick={() => setVerQR(true)}>Imprimir códigos QR</button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}

      <div className={m.plano} role="group" aria-label="Todas las mesas">
        {d.mesas.map((x) =>
          x.estado === "libre" ? (
            <span key={x.numero}><b>{x.numero}</b>Libre</span>
          ) : (
            <button key={x.numero} type="button" onClick={() => document.getElementById(`mesa-${x.numero}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}><b>{x.numero}</b>Ocupada</button>
          ),
        )}
      </div>

      {d.enCamino.length > 0 && (
        <section className={m.camino}>
          <h3>Van a venir a comer</h3>
          {d.enCamino.map((p) => (
            <div key={p.id} className={s.fila}>
              <span><b>N.º {p.id}</b> · {p.nombre ?? "Sin nombre"} · {ESTADO_PEDIDO[p.estado]} · pidió {hace(p.creado)}</span>
              <label>
                Ya llegó, sentar en{" "}
                <select value="" onChange={(e) => void hacer({ pedidoId: p.id, numero: Number(e.target.value) })}>
                  <option value="" disabled>mesa…</option>
                  {d.mesas.map((x) => <option key={x.numero} value={x.numero}>Mesa {x.numero}{x.estado === "libre" ? "" : " (ocupada)"}</option>)}
                </select>
              </label>
            </div>
          ))}
        </section>
      )}

      {ocupadas.length === 0 && <p className={s.vacio}>Están todas libres. Cuando alguien escanee el QR de una mesa, aparece acá.</p>}
      <div className={m.grilla}>
        {ocupadas.map((x, i) => (
          <article key={x.numero} id={`mesa-${x.numero}`} className={`${m.mesa} ${m[x.estado]}`} style={{ animationDelay: `${Math.min(i, 8) * 60}ms` }}>
            <header>
              <b>Mesa {x.numero}</b>
              {x.espera && <span className={m.turno}>{i + 1}.ª en espera</span>}
            </header>
            <p className={m.estado}>{ESTADO_MESA[x.estado]} · {x.espera ? `pidió ${hora(x.espera)} (${hace(x.espera)})` : `desde las ${hora(x.desde!)}`}</p>
            {x.pedidos.map((p) => (
              <div key={p.id} className={m.linea}>
                <span>N.º {p.id} · {p.mozo ? `mozo ${p.mozo}` : p.nombre === "Salón" ? "con el QR" : (p.nombre ?? "Sin nombre")} · {ESTADO_PEDIDO[p.estado]}</span>
                <ul>
                  {p.items.map((it, n) => <li key={n}>{it.cantidad} × {it.nombre}{it.guarnicion ? ` (${it.guarnicion.toLowerCase()})` : ""}</li>)}
                  {p.sopas > 0 && <li>{p.sopas} × Sopa</li>}
                </ul>
              </div>
            ))}
            <footer>
              <b>{x.total > 0 && pesos(x.total)}</b>
              {x.estado === "sentados" ? (
                <button type="button" className={s.btn} onClick={() => void hacer({ numero: x.numero, liberar: true })}>Liberar mesa</button>
              ) : x.estado !== "comiendo" ? (
                <button type="button" className={s.btn} onClick={irAPedidos}>Ver en Pedidos</button>
              ) : cobrar !== x.numero ? (
                <button type="button" className={`${s.btn} ${s.btnNegro}`} onClick={() => setCobrar(x.numero)}>Cobrar y liberar</button>
              ) : null}
            </footer>
            {cobrar === x.numero && (
              <div className={m.pago} role="group" aria-label="¿Cómo pagó?">
                <span>¿Cómo pagó?</span>
                {["efectivo", "transferencia", "tarjeta"].map((p) => (
                  <button key={p} type="button" className={s.btn} onClick={() => void hacer({ numero: x.numero, pago: p })}>{p[0].toUpperCase() + p.slice(1)}</button>
                ))}
                <button type="button" className={m.cancelar} onClick={() => setCobrar(null)}>Cancelar</button>
              </div>
            )}
          </article>
        ))}
      </div>
    </>
  );
}
