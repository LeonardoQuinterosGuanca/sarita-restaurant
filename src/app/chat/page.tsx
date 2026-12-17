"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formularioAudio, reloj, useGrabadora } from "@/lib/useGrabadora";
import SeguirPedido from "../pedir/SeguirPedido";
import MenuHoy from "./MenuHoy";
import PedidoChat, { type Abierto } from "./PedidoChat";
import s from "./chat.module.css";

type Mensaje = { id: number; de: "cliente" | "asistente" | "dueno"; texto: string; audio: boolean; segundos: number | null; accion: string | null; creado: number };
type Datos = { mensajes: Mensaje[]; esperando: boolean; conPersona: boolean; voz: boolean; abierto: Abierto | null };

const SUGERENCIAS = ["¿Qué me recomendás?", "¿Cómo va mi pedido?", "¿A qué hora abren?", "Quiero hablar con una persona"];
// Un instante de silencio: deja "habilitado" el sonido con el toque del cliente (lo exige el iPhone).
const SILENCIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const hora = (t: number) => new Date(t).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });

export default function Chat() {
  const [mensajes, setMensajes] = useState<Mensaje[] | null>(null);
  const [estado, setEstado] = useState({ esperando: false, conPersona: false, voz: false, abierto: null as Abierto | null });
  const [sumarOtro, setSumarOtro] = useState(0); // pedido mandado con las opciones abiertas
  const agregando = useRef(false);
  const [sonando, setSonando] = useState<number | null>(null);
  const parlante = useRef<HTMLAudioElement>(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [grande, setGrande] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const ultimo = useRef(0);

  const sumar = useCallback((d: Datos) => {
    setEstado({ esperando: d.esperando, conPersona: d.conPersona, voz: d.voz, abierto: d.abierto });
    for (const m of d.mensajes) ultimo.current = Math.max(ultimo.current, m.id);
    setMensajes((prev) => {
      if (prev && !d.mensajes.length) return prev;
      const m = new Map((prev ?? []).map((x) => [x.id, x]));
      for (const x of d.mensajes) m.set(x.id, x);
      return [...m.values()].sort((a, b) => a.id - b.id);
    });
  }, []);

  // Trae lo nuevo cada 4 segundos, solo con la pantalla a la vista.
  useEffect(() => {
    let vivo = true;
    const traer = async () => {
      if (document.hidden) return;
      const r = await fetch(`/api/chat?desde=${ultimo.current}`).catch(() => null);
      if (!vivo || !r) return;
      if (r.status === 401) {
        sessionStorage.setItem("sarita_ir_chat", "1");
        return window.location.replace("/entrar?chat=1");
      }
      if (r.ok) sumar(await r.json());
    };
    void traer().then(() => vivo && setGrande(localStorage.getItem("sarita_letra") === "grande"));
    const t = setInterval(traer, 4000);
    document.addEventListener("visibilitychange", traer);
    return () => {
      vivo = false;
      clearInterval(t);
      document.removeEventListener("visibilitychange", traer);
    };
  }, [sumar]);

  useEffect(() => {
    // Con las opciones para elegir, se muestra desde arriba: son largas.
    const opciones = !enviando && ["menu", "pedir"].includes(mensajes?.at(-1)?.accion ?? "");
    const donde = opciones ? [...document.querySelectorAll("article")].at(-1) : fin.current;
    const t = setTimeout(() => donde?.scrollIntoView({ behavior: "smooth", block: opciones ? "start" : "end", inline: "nearest" }), opciones ? 250 : 0);
    return () => clearTimeout(t);
  }, [mensajes, enviando]);

  const bajar = useCallback(() => fin.current?.scrollIntoView({ behavior: "smooth", block: "end", inline: "nearest" }), []);
  // Solo la última tarjeta de pedido se puede mandar.
  const ultimaTarjeta = mensajes?.findLast((m) => m.accion?.startsWith("pedido:") || m.accion?.startsWith("enviado:"))?.id;
  function enviado(mensajeId: number, pedidoId: number, total: number) {
    setMensajes((ms) => ms && ms.map((m) => (m.id === mensajeId ? { ...m, accion: `enviado:${pedidoId}:${total}` } : m)));
    void fetch(`/api/chat?desde=${ultimo.current}`).then((r) => (r.ok ? r.json() : null)).then((d) => d && sumar(d)).catch(() => {});
  }

  // Tocó un plato: se suma al pedido acá mismo.
  async function agregar(platoId: number) {
    if (agregando.current) return;
    agregando.current = true;
    setError("");
    try {
      const r = await fetch("/api/chat/tarjeta", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ platoId }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "No se pudo agregar. Probá de nuevo.");
      setSumarOtro(0);
      sumar(d);
    } catch (e) {
      setError(e instanceof TypeError ? "Sin conexión. Revisá internet y probá de nuevo." : (e as Error).message);
    } finally {
      agregando.current = false;
    }
  }

  // Elena lee el mensaje. Tocar de nuevo la corta.
  function escuchar(id: number, pedido: boolean) {
    const p = parlante.current;
    if (!p) return;
    if (sonando === id) return p.pause();
    p.src = `/api/chat/voz/${id}`;
    setSonando(id);
    p.play().catch((e: Error) => {
      if (e.name === "AbortError") return;
      setSonando(null);
      if (pedido) setError("No se pudo reproducir la voz. Probá de nuevo en un rato.");
    });
  }

  async function mandar(init: RequestInit, conVoz = false) {
    setEnviando(true);
    setError("");
    try {
      const r = await fetch("/api/chat", { method: "POST", ...init });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "No se pudo mandar. Probá de nuevo.");
      sumar(d);
      // Si habló, le contestamos hablando.
      const resp = (d as Datos).mensajes.filter((m) => m.de === "asistente").at(-1);
      if (conVoz && d.voz && resp) escuchar(resp.id, false);
      return true;
    } catch (e) {
      setError(e instanceof TypeError ? "Sin conexión. Revisá internet y probá de nuevo." : (e as Error).message);
      return false;
    } finally {
      setEnviando(false);
    }
  }
  async function escribir(t: string) {
    if (!t.trim() || enviando) return;
    setTexto("");
    const ok = await mandar({ headers: { "Content-Type": "application/json" }, body: JSON.stringify({ texto: t }) });
    if (!ok) setTexto(t);
  }
  const g = useGrabadora((audio, seg) => void mandar({ body: formularioAudio(audio, seg) }, true), setError);

  return (
    <main className={`${s.pantalla} ${grande ? s.grande : ""}`}>
      <header className={s.cabecera}>
        <a href="/pedir" className={s.redondo} aria-label="Volver a la carta">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <div className={s.quien}>
          <h1>Sarita</h1>
          <span role="status">
            {estado.esperando ? "Ya avisamos: te contesta una persona" : estado.conPersona ? "Te atiende una persona" : "Asistente virtual"}
          </span>
        </div>
        <a href="/llamada" className={s.hablar}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>
          Hablar
        </a>
      </header>

      <section className={s.mensajes} aria-label="Conversación" aria-live="polite">
        {mensajes?.length === 0 && (
          <div className={`${s.globo} ${s.suyo}`}>
            <p>¡Hola! Soy Sarita 😊 Esto es lo que hay hoy. Tocá el plato que quieras, o preguntame lo que sea.</p>
            <MenuHoy alElegir={agregar} />
          </div>
        )}
        {mensajes?.map((m) => (
          <article key={m.id} className={`${s.globo} ${m.de === "cliente" ? s.mio : s.suyo}`}>
            {m.de === "dueno" && <b className={s.persona}>Mostrador</b>}
            {m.audio && <audio controls preload="metadata" src={`/api/chat/audio/${m.id}`} aria-label={`Audio de ${m.segundos} segundos`} />}
            {m.texto && <p className={m.audio ? s.transcripcion : ""}>{m.audio ? `“${m.texto}”` : m.texto}</p>}
            {(m.accion === "menu" || m.accion === "pedir") && <MenuHoy alElegir={agregar} />}
            {m.accion?.startsWith("pedido:") && (m.id === ultimaTarjeta
              ? <PedidoChat mensajeId={m.id} accion={m.accion} abierto={estado.abierto} alCargar={bajar} alEnviar={(id, total) => enviado(m.id, id, total)} />
              : <p className={s.reemplazado}>Este quedó sin mandar: tu pedido está más abajo.</p>)}
            {m.accion?.startsWith("enviado:") && (
              <div className={s.enviado}>
                <b>✓ {mensajes.some((x) => x.id < m.id && x.accion?.startsWith(`enviado:${m.accion!.split(":")[1]}:`)) ? `Sumado al pedido N.º ${m.accion.split(":")[1]}` : `Pedido N.º ${m.accion.split(":")[1]} mandado`}</b>
                {m.id === ultimaTarjeta && <SeguirPedido id={Number(m.accion.split(":")[1])} total={Number(m.accion.split(":")[2])} />}
                {m.id === ultimaTarjeta && <button type="button" className={s.agregar} aria-expanded={sumarOtro === m.id} onClick={() => setSumarOtro(sumarOtro === m.id ? 0 : m.id)}>{sumarOtro === m.id ? "Listo, no agrego más" : "+ Agregar algo más"}</button>}
                {sumarOtro === m.id && <MenuHoy alElegir={agregar} />}
              </div>
            )}
            {m.accion === "preguntar" && <button type="button" className={s.accion} disabled={enviando} onClick={() => void escribir("Sí, preguntale al local")}>Sí, preguntale al local</button>}
            <footer>
              {estado.voz && m.de !== "cliente" && m.texto && (
                <button type="button" onClick={() => escuchar(m.id, true)}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {sonando === m.id ? <path d="M8 6v12M16 6v12" /> : <path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" />}
                  </svg>
                  {sonando === m.id ? "Parar" : "Escuchar"}
                </button>
              )}
              {m.accion === "llamada" && <span className={s.porLlamada}>En la llamada</span>}
              <time>{hora(m.creado)}</time>
            </footer>
          </article>
        ))}
        {enviando && <div className={`${s.globo} ${s.suyo} ${s.pensando}`} aria-label="Escribiendo"><i /><i /><i /></div>}
        <audio ref={parlante} hidden onPause={() => setSonando(null)} onEnded={() => setSonando(null)} />
        <div ref={fin} />
      </section>

      <div className={s.pie}>
        {error && <p className={s.error} role="alert">{error}</p>}
        {mensajes && mensajes.length < 3 && !g.grabando && (
          <div className={s.sugerencias}>
            {SUGERENCIAS.map((t) => <button key={t} type="button" disabled={enviando} onClick={() => void escribir(t)}>{t}</button>)}
          </div>
        )}
        {g.grabando ? (
          <div className={s.barra}>
            <button type="button" className={s.cancelar} onClick={g.cancelar}>Cancelar</button>
            <span className={s.grabando} role="timer"><i aria-hidden="true" /> Grabando {reloj(g.segundos)}</span>
            <button type="button" className={s.enviar} onClick={() => {
              const p = parlante.current;
              if (p && estado.voz) {
                p.src = SILENCIO;
                p.play().catch(() => {});
              }
              g.mandar();
            }} aria-label="Mandar el audio">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-3-7z" /></svg>
            </button>
          </div>
        ) : (
          <form className={s.barra} onSubmit={(e) => { e.preventDefault(); void escribir(texto); }}>
            <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} placeholder="Escribí tu mensaje" aria-label="Escribí tu mensaje" enterKeyHint="send" autoComplete="off" />
            {texto.trim() ? (
              <button type="submit" className={s.enviar} disabled={enviando} aria-label="Mandar">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-3-7z" /></svg>
              </button>
            ) : (
              <button type="button" className={s.enviar} disabled={enviando} onClick={() => { parlante.current?.pause(); void g.empezar(); }} aria-label="Grabar un audio">
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
              </button>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
