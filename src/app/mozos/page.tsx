"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ding } from "../admin/api";
import HojaPlato, { paraEnviar, pesos, type Guarnicion, type Linea, type Plato } from "../pedir/HojaPlato";
import { filtrosDe, pasaFiltro } from "@/lib/filtros";
import c from "../pedir/carta.module.css";
import s from "./mozos.module.css";

type PedidoMesa = { id: number; estado: string; total: number; creado: number; mozo: string | null; nombre: string | null; sopas: number; items: { nombre: string; cantidad: number; guarnicion: string | null; nota: string | null }[] };
type Mesa = { numero: number; estado: "libre" | "sentados" | "pedido" | "en_cocina" | "listo" | "comiendo"; espera: number | null; total: number; pedidos: PedidoMesa[] };
type Datos = { mozo: string; mesas: Mesa[]; enCamino: PedidoMesa[] };
type Carta = { platos: Plato[]; guarniciones: Guarnicion[]; sopa: { activa: boolean } };

const ESTADO = { libre: "Libre", sentados: "Recién sentados", pedido: "Pedido enviado", en_cocina: "En la cocina", listo: "¡Listo, llevalo!", comiendo: "Servida" } as const;
const PEDIDO: Record<string, string> = { nuevo: "esperando que lo acepten", en_cocina: "en la cocina", listo: "listo para llevar", entregado: "servido" };
const minutos = (t: number) => `${Math.max(0, Math.round((Date.now() - t) / 60_000))} min`;

async function pedirA<T>(url: string, method = "GET", body?: unknown): Promise<{ ok: boolean; estado: number; d: T & { error?: string } }> {
  try {
    const r = await fetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
    return { ok: r.ok, estado: r.status, d: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, estado: 0, d: { error: "Sin conexión. Revisá internet y probá de nuevo." } as T & { error: string } };
  }
}

export default function Mozos() {
  const [d, setD] = useState<Datos | null>(null);
  const [entro, setEntro] = useState<boolean | null>(null);
  const [mesa, setMesa] = useState<number | null>(null);
  const [error, setError] = useState("");
  const listos = useRef<Set<number> | null>(null);

  const traer = useCallback(async () => {
    const r = await pedirA<Datos>("/api/mozo");
    if (r.estado === 401) return setEntro(false);
    if (!r.ok) return setError(r.d.error ?? "No se pudo actualizar.");
    const ahora = new Set(r.d.mesas.flatMap((m) => m.pedidos).filter((p) => p.estado === "listo").map((p) => p.id));
    if (listos.current && [...ahora].some((id) => !listos.current!.has(id))) ding(); // la cocina terminó un pedido
    listos.current = ahora;
    setError("");
    setEntro(true);
    setD(r.d);
  }, []);
  useEffect(() => {
    const t0 = setTimeout(traer, 0);
    const t = setInterval(traer, 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [traer]);

  async function cambiar(id: number, body: unknown) {
    const r = await pedirA(`/api/mozo/pedidos/${id}`, "PATCH", body);
    await traer();
    if (!r.ok) setError(r.d.error ?? "No se pudo.");
  }

  if (entro === null) return <main className={s.pantalla}>{error && <p className={s.error}>{error}</p>}</main>;
  if (!entro) return <Entrar listo={traer} />;
  if (!d) return <main className={s.pantalla} />;
  const actual = d.mesas.find((m) => m.numero === mesa);
  if (actual) return <Tomar mesa={actual} volver={() => { setMesa(null); void traer(); }} llevar={(id) => void cambiar(id, {})} error={error} />;

  return (
    <main className={s.pantalla}>
      <header className={s.cabecera}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-letras.png" alt="Sarita" />
        <p>Hola, {d.mozo}</p>
        <button type="button" onClick={() => void pedirA("/api/mozo", "DELETE").then(() => setEntro(false))}>Salir</button>
      </header>
      <h1 className={s.titulo}>¿Qué mesa vas a atender?</h1>
      {error && <p className={s.error} role="alert">{error}</p>}
      <div className={s.mesas}>
        {d.mesas.map((m, i) => (
          <button key={m.numero} type="button" style={{ animationDelay: `${Math.min(i, 15) * 30}ms` }} className={`${s.mesa} ${s[m.estado]}`} onClick={() => setMesa(m.numero)}>
            <b>{m.numero}</b>
            <span>{ESTADO[m.estado]}</span>
            {m.espera && <small>hace {minutos(m.espera)}</small>}
          </button>
        ))}
      </div>
      {d.enCamino.length > 0 && (
        <section className={s.camino}>
          <h2>Pidieron antes de venir</h2>
          {d.enCamino.map((p) => (
            <label key={p.id}>
              N.º {p.id} · {p.nombre ?? "Sin nombre"} · {PEDIDO[p.estado]}
              <select value="" onChange={(e) => void cambiar(p.id, { mesa: Number(e.target.value) })}>
                <option value="" disabled>¿Llegó? Elegí su mesa</option>
                {d.mesas.map((m) => <option key={m.numero} value={m.numero}>Mesa {m.numero}{m.estado === "libre" ? "" : " (ocupada)"}</option>)}
              </select>
            </label>
          ))}
        </section>
      )}
    </main>
  );
}

function Entrar({ listo }: { listo: () => Promise<void> }) {
  const [usuario, setUsuario] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    const r = await pedirA("/api/mozo", "POST", { usuario, clave });
    if (r.ok) await listo();
    else setError(r.d.error ?? "No se pudo entrar.");
  }
  return (
    <main className={s.pantalla}>
      <form className={s.entrar} onSubmit={enviar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-letras.png" alt="Sarita" />
        <h1 className={s.titulo}>Espacio mozos</h1>
        <label>Usuario<input value={usuario} maxLength={30} autoComplete="username" autoCapitalize="none" onChange={(e) => setUsuario(e.target.value)} /></label>
        <label>Contraseña<input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} /></label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={s.principal}>Entrar</button>
        <Link href="/">Volver a la página</Link>
      </form>
    </main>
  );
}

function Tomar({ mesa, volver, llevar, error: errorMesa }: { mesa: Mesa; volver: () => void; llevar: (id: number) => void; error: string }) {
  const [carta, setCarta] = useState<Carta | null>(null);
  const [filtro, setFiltro] = useState("Todo");
  const [abierto, setAbierto] = useState<Plato | null>(null);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [sopas, setSopas] = useState(0);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviado, setEnviado] = useState<number | null>(null);

  const traerCarta = useCallback(() => pedirA<Carta>("/api/carta").then((r) => (r.ok ? setCarta(r.d) : setError(r.d.error ?? "No se pudo traer la carta."))), []);
  useEffect(() => {
    void traerCarta();
  }, [traerCarta]);

  const elegidos = (id: number) => lineas.filter((l) => l.plato.id === id).reduce((a, l) => a + l.cantidad, 0);
  const comidas = lineas.filter((l) => l.plato.categoria !== "Bebidas").reduce((a, l) => a + l.cantidad, 0);
  const cuantasSopas = carta?.sopa.activa ? Math.min(sopas, comidas) : 0;
  const total = lineas.reduce((a, l) => a + (l.plato.precio + (l.guarnicion?.recargo ?? 0)) * l.cantidad, 0);

  async function enviar() {
    setEnviando(true);
    setError("");
    const r = await pedirA<{ pedidoId: number }>("/api/mozo/pedidos", "POST", { mesa: mesa.numero, items: lineas.map(paraEnviar), sopa: cuantasSopas ? { cantidad: cuantasSopas } : undefined });
    setEnviando(false);
    void traerCarta(); // refresca lo que queda de cada plato
    if (!r.ok) return setError(r.d.error ?? "No se pudo mandar.");
    setEnviado(r.d.pedidoId);
    setLineas([]);
    setSopas(0);
  }

  return (
    <main className={s.pantalla}>
      <header className={s.cabecera}>
        <button type="button" onClick={() => { if (!lineas.length || confirm("¿Volver sin mandar este pedido?")) volver(); }}>← Mesas</button>
        <h1 className={s.titulo}>Mesa {mesa.numero}</h1>
      </header>
      {enviado && <p className={s.ok} role="status">Pedido N.º {enviado} enviado a la mesa {mesa.numero}. <button type="button" onClick={volver}>Atender otra mesa</button></p>}
      {errorMesa && <p className={s.error} role="alert">{errorMesa}</p>}

      {mesa.pedidos.length > 0 && (
        <section className={s.hechos}>
          {mesa.pedidos.map((p) => (
            <div key={p.id}>
              <p><b>N.º {p.id}</b> · {PEDIDO[p.estado]}<br />{p.items.map((i) => `${i.cantidad} ${i.nombre}`).join(", ")}{p.sopas ? `, ${p.sopas} sopa${p.sopas > 1 ? "s" : ""}` : ""}</p>
              {p.estado === "listo" && <button type="button" className={s.principal} onClick={() => llevar(p.id)}>Ya lo llevé</button>}
            </div>
          ))}
          <p>Lleva gastado: <b>{pesos(mesa.total)}</b></p>
        </section>
      )}

      <div className={s.cuerpo}>
        <section aria-label="Carta">
          <nav className={s.filtros} aria-label="Filtrar">
            {filtrosDe(carta?.platos ?? []).map((f) => <button key={f} type="button" aria-pressed={f === filtro} onClick={() => setFiltro(f)}>{f}</button>)}
          </nav>
          <div className={s.platos} key={filtro}>
            {carta?.platos.filter((p) => pasaFiltro(p, filtro)).map((p) => {
              const quedan = p.stock === null ? null : p.stock - elegidos(p.id);
              return (
                <button key={p.id} type="button" disabled={quedan !== null && quedan < 1} onClick={() => { setEnviado(null); setAbierto(p); }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.foto && <img src={p.foto} alt="" loading="lazy" />}
                  <b>{p.nombre}</b>
                  <span>{pesos(p.precio)}{quedan !== null ? (quedan < 1 ? " · agotado" : ` · quedan ${quedan}`) : ""}</span>
                </button>
              );
            })}
          </div>
        </section>

        <aside className={s.pedido} aria-label="Pedido">
          <h2>Pedido de la mesa {mesa.numero}</h2>
          {lineas.length === 0 && <p>Tocá los platos para sumarlos.</p>}
          {lineas.map((l) => (
            <div key={l.clave} className={s.linea}>
              <p>
                <b>{l.cantidad} × {l.plato.nombre}</b>
                {l.guarnicion && <><br />{l.guarnicion.nombre}{l.opciones.length ? ` (${l.opciones.join(", ").toLowerCase()})` : ""}</>}
                {l.nota && <><br />“{l.nota}”</>}
              </p>
              <button type="button" onClick={() => setLineas((x) => x.filter((y) => y.clave !== l.clave))}>Quitar</button>
            </div>
          ))}
          {carta?.sopa.activa && comidas > 0 && (
            <div className={s.sopa}>
              <span>¿Cuántas sopas?</span>
              <button type="button" aria-label="Una sopa menos" disabled={cuantasSopas < 1} onClick={() => setSopas(cuantasSopas - 1)}>−</button>
              <b aria-live="polite">{cuantasSopas}</b>
              <button type="button" aria-label="Una sopa más" disabled={cuantasSopas >= comidas} onClick={() => setSopas(cuantasSopas + 1)}>+</button>
            </div>
          )}
          {error && <p className={s.error} role="alert">{error}</p>}
          {lineas.length > 0 && <button type="button" className={s.principal} disabled={enviando} onClick={() => void enviar()}>{enviando ? "Mandando…" : `Mandar pedido · ${pesos(total)}`}</button>}
        </aside>
      </div>

      {abierto && (
        <div className={c.variables}>
          <HojaPlato
            plato={abierto}
            guarniciones={carta?.guarniciones ?? []}
            maximo={abierto.stock === null ? 20 : Math.min(20, abierto.stock - elegidos(abierto.id))}
            cerrar={() => setAbierto(null)}
            agregar={(l) => {
              setLineas((x) => [...x, { ...l, clave: Date.now() + Math.random() }]);
              setAbierto(null);
            }}
          />
        </div>
      )}
    </main>
  );
}
