"use client";

import { useEffect, useRef, useState } from "react";
import type { Frase } from "@/lib/llamada";
import { reloj } from "@/lib/useGrabadora";
import { Motor, type Estado } from "./motor";
import s from "./llamada.module.css";

const TEL = process.env.NEXT_PUBLIC_TELEFONO_LOCAL ?? "5493872267800";
const TEXTO: Record<Estado, string> = {
  conectando: "Conectando…",
  habla: "Sarita está hablando",
  escucha: "Te escucho, hablá tranquilo",
  piensa: "Un segundito…",
};
type Linea = { quien: "cliente" | "elena"; texto: string; accion?: string | null };
type Datos = { disponible: boolean; frases: Record<Frase, string> };

export default function Llamada() {
  const [datos, setDatos] = useState<Datos | null>(null);
  const [estado, setEstado] = useState<Estado | null>(null); // null = no hay llamada
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [segundos, setSegundos] = useState(0);
  const [error, setError] = useState("");
  const [grande, setGrande] = useState(false);
  const parlante = useRef<HTMLAudioElement>(null);
  const circulo = useRef<HTMLButtonElement>(null);
  const motor = useRef<Motor | null>(null);
  const fin = useRef<HTMLDivElement>(null);
  const enLlamada = estado !== null;

  useEffect(() => {
    fetch("/api/llamada")
      .then(async (r) => {
        if (r.status === 401) {
          sessionStorage.setItem("sarita_ir_chat", "llamada");
          return window.location.replace("/entrar?chat=1");
        }
        setDatos(await r.json());
        setGrande(localStorage.getItem("sarita_letra") === "grande");
      })
      .catch(() => setError("Sin conexión. Revisá internet y volvé a entrar."));
    return () => motor.current?.colgar();
  }, []);

  useEffect(() => {
    if (!enLlamada) return;
    const t = setInterval(() => setSegundos((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [enLlamada]);

  useEffect(() => {
    fin.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [lineas, enLlamada]);

  function llamar() {
    if (!parlante.current || !datos) return;
    setError("");
    setLineas([]);
    setSegundos(0);
    motor.current = new Motor(parlante.current, datos.frases, {
      estado: setEstado,
      nivel: (n) => circulo.current?.style.setProperty("--nivel", n.toFixed(2)),
      dijo: (quien, texto, accion) => setLineas((l) => [...l, { quien, texto, accion }]),
      fin: (e) => {
        setEstado(null);
        if (e) setError(e);
      },
    });
    void motor.current.iniciar();
  }
  function cortar() {
    motor.current?.colgar();
    setEstado(null);
  }

  return (
    <main className={`${s.pantalla} ${grande ? s.grande : ""}`}>
      <audio ref={parlante} hidden />
      <header className={s.cabecera}>
        <a href="/chat" aria-label="Volver al chat">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <div>
          <h1>Sarita</h1>
          <span>Asistente automática de Sarita</span>
        </div>
        {enLlamada && <time aria-label="Duración">{reloj(segundos)}</time>}
      </header>

      <section className={s.centro}>
        {/* Mientras habla Elena, tocar el círculo la interrumpe. */}
        <button type="button" ref={circulo} className={`${s.circulo} ${estado ? s[estado] : ""}`} disabled={estado !== "habla"} onClick={() => motor.current?.interrumpir()} aria-label="Interrumpir">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {estado === "habla" ? <path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" /> : <path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" />}
          </svg>
        </button>
        <p className={s.estado} role="status">{estado ? TEXTO[estado] : lineas.length ? "Llamada terminada" : "Hablá con Sarita sin escribir nada"}</p>
        {estado === "habla" && <p className={s.ayuda}>Tocá el círculo si querés interrumpirla</p>}
        {!enLlamada && !lineas.length && (
          <p className={s.ayuda}>Te cuenta el menú, los precios y cómo va tu pedido. Es gratis: usa internet, no tu línea.</p>
        )}
      </section>

      <section className={s.charla} aria-label="Lo que se dijo">
        {lineas.map((l, i) => (
          <div key={i} className={l.quien === "cliente" ? s.mio : s.suyo}>
            <p>{l.texto}</p>
            {l.accion === "pedir" && <a href="/pedir">Ver la carta y pedir</a>}
            {l.accion === "chat" && <a href="/chat">Abrir el chat</a>}
          </div>
        ))}
        <div ref={fin} />
      </section>

      <footer className={s.pie}>
        {error && <p className={s.error} role="alert">{error}</p>}
        {enLlamada ? (
          <button type="button" className={`${s.boton} ${s.cortar}`} onClick={cortar}>Cortar</button>
        ) : datos && !datos.disponible ? (
          <p className={s.error}>Sarita no puede atender en este momento. Escribinos por el chat o llamá al local.</p>
        ) : (
          <button type="button" className={s.boton} disabled={!datos} onClick={llamar}>{lineas.length ? "Hablar de nuevo" : "Empezar a hablar"}</button>
        )}
        {!enLlamada && <a className={s.telefono} href={`tel:+${TEL}`}>Prefiero llamar por teléfono al local</a>}
      </footer>
    </main>
  );
}
