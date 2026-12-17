"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { formularioAudio, reloj, useGrabadora } from "@/lib/useGrabadora";
import { api, json, telefonoLindo } from "./api";
import s from "./admin.module.css";
import c from "./chats.module.css";

type Chat = { id: number; nombre: string | null; telefono: string; espera: number; con_persona: number; texto: string; es_audio: number; de: string; creado: number };
type Mensaje = { id: number; de: "cliente" | "asistente" | "dueno"; texto: string; audio: boolean; segundos: number | null; accion: string | null; creado: number };
type Conversacion = { mensajes: Mensaje[]; esperando: boolean; conPersona: boolean };

const hora = (t: number) => new Date(t).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
const QUIEN = { cliente: "", asistente: "Asistente", dueno: "Vos" } as const;

type Contacto = { id: number; nombre: string | null; telefono: string };

export default function Chats({ visible, alCambiarEspera, chatCon }: { visible: boolean; alCambiarEspera: (n: number) => void; chatCon: Contacto | null }) {
  const [chats, setChats] = useState<Chat[] | null>(null);
  const [abierto, setAbierto] = useState<number | null>(null);
  // Desde Pedidos o Clientes tocaron "Escribirle por el chat".
  const [pedido, setPedido] = useState<Contacto | null>(null);
  if (chatCon !== pedido) {
    setPedido(chatCon);
    setAbierto(chatCon?.id ?? null);
  }
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    const traer = () =>
      api<{ chats: Chat[] }>("/api/admin/chats")
        .then((r) => {
          if (!vivo) return;
          setChats(r.chats);
          setError("");
          alCambiarEspera(r.chats.filter((x) => x.espera).length);
        })
        .catch((e) => vivo && setError((e as Error).message));
    void traer();
    const t = setInterval(traer, visible ? 4000 : 8000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [alCambiarEspera, visible]);

  if (!visible) return null;
  const chat: Contacto | null | undefined = chats?.find((x) => x.id === abierto) ?? (chatCon?.id === abierto ? chatCon : null);

  return (
    <>
      <h2 className={s.h2}>Chats</h2>
      {error && <p className={s.error} role="alert">{error}</p>}
      {!chats ? (
        <p className={s.sub}>Cargando chats…</p>
      ) : chats.length === 0 && !chat ? (
        <p className={s.sub}>Todavía no escribió nadie. El asistente contesta solo y acá vas a ver a quién tenés que responderle vos.</p>
      ) : (
        <div className={`${c.caja} ${chat ? c.conChat : ""}`}>
          <ul className={c.lista}>
            {chats.map((x) => (
              <li key={x.id}>
                <button type="button" aria-current={x.id === abierto} onClick={() => setAbierto(x.id)}>
                  <span className={s.fila}>
                    <b>{x.nombre ?? "Sin nombre"}</b>
                    <time className={s.sub}>{hora(x.creado)}</time>
                  </span>
                  <span className={c.resumen}>
                    {x.de === "dueno" ? "Vos: " : ""}
                    {x.es_audio ? "🎤 " : ""}
                    {x.texto || "Audio"}
                  </span>
                  {!!x.espera && <span className={c.espera}>Espera tu respuesta</span>}
                </button>
              </li>
            ))}
          </ul>
          {chat ? <Hilo key={chat.id} chat={chat} volver={() => setAbierto(null)} /> : <p className={c.vacio}>Elegí un chat para leerlo.</p>}
        </div>
      )}
    </>
  );
}

function Hilo({ chat, volver }: { chat: Contacto; volver: () => void }) {
  const [d, setD] = useState<Conversacion | null>(null);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const lista = useRef<HTMLDivElement>(null);
  const url = `/api/admin/chats/${chat.id}`;

  const traer = useCallback(() => api<Conversacion>(url).then(setD).catch((e) => setError((e as Error).message)), [url]);
  useEffect(() => {
    const t0 = setTimeout(traer, 0);
    const t = setInterval(traer, 4000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, [traer]);

  const cantidad = d?.mensajes.length;
  useEffect(() => {
    lista.current?.scrollTo({ top: lista.current.scrollHeight });
  }, [cantidad]);

  async function mandar(init: RequestInit) {
    setEnviando(true);
    setError("");
    try {
      setD(await api<Conversacion>(url, init));
      setTexto("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }
  const g = useGrabadora((audio, seg) => void mandar({ method: "POST", body: formularioAudio(audio, seg) }), setError);

  return (
    <section className={c.hilo} aria-label={`Chat con ${chat.nombre ?? "cliente"}`}>
      <header className={c.hiloCabecera}>
        <button type="button" className={`${s.btn} ${s.btnChico} ${c.volver}`} onClick={volver}>← Chats</button>
        <b>{chat.nombre ?? "Sin nombre"}</b>
        <span className={s.sub}>{telefonoLindo(chat.telefono)}</span>
      </header>
      {d?.conPersona && (
        <div className={c.aviso}>
          <span>Atendés vos: el asistente no contesta en este chat por 2 horas.</span>
          <button type="button" className={`${s.btn} ${s.btnChico}`} onClick={() => void mandar({ method: "PATCH" })}>Que siga el asistente</button>
        </div>
      )}
      <div className={c.mensajes} ref={lista} aria-live="polite">
        {d?.mensajes.map((m) => (
          <div key={m.id} className={m.de === "cliente" ? c.suyo : c.mio}>
            {QUIEN[m.de] && <small>{QUIEN[m.de]}</small>}
            {m.audio && <audio controls preload="metadata" src={`/api/admin/chats/audio/${m.id}`} />}
            {m.texto && <p>{m.audio ? `“${m.texto}”` : m.texto}</p>}
            <time>{m.accion === "llamada" ? "En la llamada · " : ""}{hora(m.creado)}</time>
          </div>
        ))}
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      {g.grabando ? (
        <div className={c.escribir}>
          <button type="button" className={s.btn} onClick={g.cancelar}>Cancelar</button>
          <span role="timer" className={c.grabando}>● Grabando {reloj(g.segundos)}</span>
          <button type="button" className={`${s.btn} ${s.btnNegro}`} onClick={g.mandar}>Mandar</button>
        </div>
      ) : (
        <form className={c.escribir} onSubmit={(e) => { e.preventDefault(); if (texto.trim()) void mandar(json("POST", { texto })); }}>
          <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} placeholder="Respondé como Sarita" aria-label="Tu respuesta" autoComplete="off" />
          {texto.trim() ? (
            <button type="submit" className={`${s.btn} ${s.btnNegro}`} disabled={enviando}>Mandar</button>
          ) : (
            <button type="button" className={s.btn} disabled={enviando} onClick={() => void g.empezar()}>🎤 Audio</button>
          )}
        </form>
      )}
    </section>
  );
}
