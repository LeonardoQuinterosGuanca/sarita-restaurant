"use client";

import { useEffect, useRef, useState } from "react";
import { api, ding, hace, json, pesos, telefonoLindo } from "./api";
import s from "./admin.module.css";

type Estado = "nuevo" | "en_cocina" | "listo" | "entregado" | "rechazado";
export type Pedido = {
  id: number;
  estado: Estado;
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

const ENTREGA = { mesa: "Come en el local", retiro: "Pasa a buscar", envio: "Envío" } as const;
const sinCuenta = (p: Pedido) => p.cliente.telefono === "salon"; // pidió desde la página de la mesa
const destino = (p: Pedido) => (p.mesa ? `Mesa ${p.mesa}` : ENTREGA[p.entrega]);
const sopaComo = (p: Pedido) => (p.entrega === "mesa" ? "en la mesa" : "trae su bol");
const hora = (t: number) => new Date(t).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });

export default function Pedidos({ alCambiarNuevos, escribirA }: { alCambiarNuevos: (n: number) => void; escribirA: (c: Pedido["cliente"]) => void }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);
  const [imprimir, setImprimir] = useState<Pedido | null>(null);
  const [error, setError] = useState("");
  const vistos = useRef<Set<number> | null>(null);
  const [recien, setRecien] = useState<Set<number>>(new Set());

  useEffect(() => {
    let vivo = true;
    async function traer() {
      try {
        const { pedidos: ps } = await api<{ pedidos: Pedido[] }>("/api/admin/pedidos");
        if (!vivo) return;
        const nuevosIds = ps.filter((p) => p.estado === "nuevo").map((p) => p.id);
        if (vistos.current) {
          const llegaron = nuevosIds.filter((id) => !vistos.current!.has(id));
          if (llegaron.length) {
            ding();
            setRecien(new Set(llegaron));
          }
        }
        vistos.current = new Set(ps.map((p) => p.id));
        setPedidos(ps);
        alCambiarNuevos(nuevosIds.length);
      } catch (e) {
        if (vivo) setError((e as Error).message);
      }
    }
    void traer();
    const t = setInterval(traer, 5000); // cada 5 segundos
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [alCambiarNuevos]);

  // Imprimir la comanda cuando se elige una.
  useEffect(() => {
    if (!imprimir) return;
    const listo = () => setImprimir(null);
    window.addEventListener("afterprint", listo, { once: true });
    const t = setTimeout(() => window.print(), 50);
    return () => {
      clearTimeout(t);
      window.removeEventListener("afterprint", listo);
    };
  }, [imprimir]);

  async function mover(p: Pedido, estado: Estado) {
    if (estado === "rechazado" && !confirm(`¿Rechazar el pedido N.º ${p.id}? Lo que pidió vuelve al stock.`)) return;
    setError("");
    try {
      await api(`/api/admin/pedidos/${p.id}`, json("PATCH", { estado }));
      const actualizado = { ...p, estado };
      setPedidos((ps) => ps?.map((x) => (x.id === p.id ? actualizado : x)) ?? null);
      if (estado === "en_cocina") setImprimir(actualizado);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function confirmar(p: Pedido) {
    setError("");
    try {
      await api(`/api/admin/clientes/${p.cliente.id}/confirmar`, json("POST", {}));
      setPedidos((ps) =>
        ps?.map((x) => (x.cliente.id === p.cliente.id ? { ...x, cliente: { ...x.cliente, estado: "confirmada" } } : x)) ?? null,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!pedidos) return <p className={s.sub}>Cargando pedidos…</p>;

  const columnas: { estado: Estado; titulo: string; vacio: string }[] = [
    { estado: "nuevo", titulo: "Nuevos", vacio: "No hay pedidos nuevos." },
    { estado: "en_cocina", titulo: "En cocina", vacio: "Nada en cocina." },
    { estado: "listo", titulo: "Para entregar", vacio: "Nada para entregar." },
  ];
  const terminados = pedidos.filter((p) => p.estado === "entregado" || p.estado === "rechazado");

  return (
    <>
      <div className={s.fila}>
        <h2 className={s.h2}>Pedidos</h2>
        <span className={s.sub}>
          <span className={s.enVivo} aria-hidden="true" /> Se actualiza solo
        </span>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}

      <div className={s.columnas}>
        {columnas.map((c) => {
          const lista = pedidos.filter((p) => p.estado === c.estado).sort((a, b) => a.creado - b.creado);
          return (
            <section key={c.estado} className={s.columna} aria-label={c.titulo}>
              <h3 className={s.columnaTitulo}>
                {c.titulo} <span className={s.contador}>{lista.length}</span>
              </h3>
              {lista.length === 0 && <p className={s.vacio}>{c.vacio}</p>}
              {lista.map((p) => (
                <article key={p.id} className={`${s.pedido} ${recien.has(p.id) && p.estado === "nuevo" ? s.pedidoNuevo : ""}`}>
                  <div className={s.fila}>
                    <b className={p.mesa ? s.mesaGrande : ""}>{destino(p)} · N.º {p.id}</b>
                    <span className={s.sub} title={hora(p.creado)}>{hace(p.creado)}</span>
                  </div>
                  <div className={s.sub} style={{ color: "#1a1a1a" }}>
                    {p.mozo ? `Lo cargó el mozo ${p.mozo}` : sinCuenta(p) ? "Pidió con el QR de la mesa" : `${p.cliente.nombre ?? "Sin nombre"} · ${telefonoLindo(p.cliente.telefono)}`}
                  </div>
                  {p.entrega === "mesa" && !p.mesa && <div className={s.sub}>Todavía no llegó. Cuando escanee el QR va a figurar su mesa.</div>}
                  {p.direccion && <div className={s.sub} style={{ color: "#1a1a1a" }}><b>Llevar a:</b> {p.direccion}</div>}
                  {p.pago && <div className={s.sub} style={{ color: "#1a1a1a" }}><b>Paga con {p.pago}</b>{p.pago === "transferencia" ? ". Revisá que haya llegado el comprobante." : ""}</div>}
                  {p.cliente.estado === "sin_confirmar" && !p.mesa && (
                    <div className={s.avisoLlamar}>
                      <span>Cliente nuevo, sin confirmar.</span>
                      <button className={`${s.btn} ${s.btnChico}`} onClick={() => confirmar(p)}>Confirmar cliente</button>
                    </div>
                  )}
                  <ul className={s.items}>
                    {p.items.map((it, i) => (
                      <li key={i}>
                        <b>{it.cantidad} ×</b> {it.nombre}
                        {it.guarnicion && (
                          <span className={s.sub}>
                            {" "}· {it.guarnicion === "Sin guarnición" ? "sin guarnición" : `con ${it.guarnicion.toLowerCase()}`}
                            {it.opciones ? ` (${it.opciones.toLowerCase()})` : ""}
                          </span>
                        )}
                        {it.nota && <div className={s.notaItem}>“{it.nota}”</div>}
                      </li>
                    ))}
                  </ul>
                  {p.sopa.cantidad > 0 && (
                    <div className={s.sopa}>
                      🍲 {p.sopa.cantidad} {p.sopa.cantidad === 1 ? "sopa" : "sopas"} ·{" "}
                      {p.sopa.bandejas > 0
                        ? `en bandeja (+${pesos(p.sopa.bandejas * p.sopa.precioBandeja)})`
                        : sopaComo(p)}
                    </div>
                  )}
                  {!p.mozo && !sinCuenta(p) && (
                    <button type="button" className={`${s.btn} ${s.btnChico}`} onClick={() => escribirA(p.cliente)}>Escribirle por el chat</button>
                  )}
                  <div className={s.fila}>
                    <b>{pesos(p.total)}</b>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      {p.estado !== "listo" && (
                        <button className={`${s.btn} ${s.btnChico} ${s.btnPeligro}`} onClick={() => mover(p, "rechazado")}>Rechazar</button>
                      )}
                      {p.estado === "en_cocina" && (
                        <button className={`${s.btn} ${s.btnChico}`} onClick={() => setImprimir(p)}>Reimprimir</button>
                      )}
                      {p.estado === "nuevo" && (
                        <button className={`${s.btn} ${s.btnChico} ${s.btnNegro}`} onClick={() => mover(p, "en_cocina")}>Aceptar e imprimir</button>
                      )}
                      {p.estado === "en_cocina" && (
                        <button className={`${s.btn} ${s.btnChico} ${s.btnNegro}`} onClick={() => mover(p, "listo")}>Está listo</button>
                      )}
                      {p.estado === "listo" && (
                        <button className={`${s.btn} ${s.btnChico} ${s.btnNegro}`} onClick={() => mover(p, "entregado")}>Entregado</button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </section>
          );
        })}
      </div>

      {terminados.length > 0 && (
        <details className={s.terminados}>
          <summary>Terminados hoy ({terminados.length})</summary>
          {terminados.map((p) => (
            <div key={p.id} className={s.terminado}>
              N.º {p.id} · {destino(p)} · {p.mozo ? `mozo ${p.mozo}` : (p.cliente.nombre ?? "Sin nombre")} · {pesos(p.total)} ·{" "}
              <b style={{ color: p.estado === "rechazado" ? "#8a2318" : "#2f5b2a" }}>{p.estado === "rechazado" ? "Rechazado" : "Entregado"}</b>
            </div>
          ))}
        </details>
      )}

      {imprimir && <Comanda p={imprimir} />}
    </>
  );
}

// Ticket de 80 mm para la cocina: letra grande, sin precios.
function Comanda({ p }: { p: Pedido }) {
  return (
    <div className={s.comanda} aria-hidden="true">
      <div className={s.comandaCentro}>SARITA · COMANDA</div>
      {p.mesa && <div className={s.comandaGrande}>MESA {p.mesa}</div>}
      <div className={p.mesa ? s.comandaCentro : s.comandaGrande}>N.º {p.id}</div>
      <div className={s.comandaCentro}>
        {p.mesa ? (p.mozo ? `MOZO ${p.mozo.toUpperCase()} · ` : "") : `${ENTREGA[p.entrega].toUpperCase()} · `}{hora(p.creado)}
      </div>
      {!p.mozo && !sinCuenta(p) && <div>{p.cliente.nombre ?? ""}</div>}
      {p.direccion && <div>{p.direccion}</div>}
      <hr />
      {p.items.map((it, i) => (
        <div key={i} className={s.comandaItem}>
          <div className={s.comandaPlato}>
            {it.cantidad} × {it.nombre.toUpperCase()}
          </div>
          {it.guarnicion && (
            <div>
              {it.guarnicion === "Sin guarnición" ? "SIN GUARNICIÓN" : `+ ${it.guarnicion}`}
              {it.opciones ? `: ${it.opciones}` : ""}
            </div>
          )}
          {it.nota && <div className={s.comandaNota}>** {it.nota} **</div>}
        </div>
      ))}
      {p.sopa.cantidad > 0 && (
        <div className={s.comandaItem}>
          <div className={s.comandaPlato}>{p.sopa.cantidad} × SOPA</div>
          <div>{p.sopa.bandejas > 0 ? `EN BANDEJA (${p.sopa.bandejas})` : sopaComo(p).toUpperCase()}</div>
        </div>
      )}
      <hr />
    </div>
  );
}
