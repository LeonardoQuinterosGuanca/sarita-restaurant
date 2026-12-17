"use client";

import { useEffect, useRef, useState } from "react";

const MAXIMO = 60; // segundos

// Graba un audio con el micrófono. Un toque empieza, otro toque manda (no hay que mantener apretado).
export function useGrabadora(alTerminar: (audio: Blob, segundos: number) => void, alFallar: (motivo: string) => void) {
  const [grabando, setGrabando] = useState(false);
  const [segundos, setSegundos] = useState(0);
  const rec = useRef<MediaRecorder | null>(null);
  const enviar = useRef(false);
  const pidiendo = useRef(false);

  useEffect(() => {
    if (!grabando) return;
    const inicio = Date.now();
    const t = setInterval(() => {
      const s = Math.floor((Date.now() - inicio) / 1000);
      setSegundos(s);
      if (s >= MAXIMO) terminar(true);
    }, 250);
    return () => clearInterval(t);
  }, [grabando]);

  // Al salir de la pantalla se suelta el micrófono sin mandar nada.
  useEffect(() => () => terminar(false), []);

  function terminar(mandar: boolean) {
    if (rec.current?.state !== "recording") return;
    enviar.current = mandar;
    rec.current.stop();
  }

  async function empezar() {
    if (pidiendo.current || rec.current?.state === "recording") return;
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") return alFallar("Este celular no deja grabar audios desde la página. Escribinos o llamanos.");
    pidiendo.current = true;
    try {
      const mic = await navigator.mediaDevices.getUserMedia({ audio: true });
      const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const r = new MediaRecorder(mic, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 });
      const partes: Blob[] = [];
      const inicio = Date.now();
      r.ondataavailable = (e) => e.data.size && partes.push(e.data);
      r.onstop = () => {
        mic.getTracks().forEach((t) => t.stop());
        setGrabando(false);
        if (enviar.current) alTerminar(new Blob(partes, { type: r.mimeType }), Math.max(1, Math.round((Date.now() - inicio) / 1000)));
      };
      rec.current = r;
      r.start();
      setSegundos(0);
      setGrabando(true);
    } catch {
      alFallar("No pudimos usar el micrófono. Dale permiso a la página y probá de nuevo.");
    } finally {
      pidiendo.current = false;
    }
  }

  return { grabando, segundos, empezar, mandar: () => terminar(true), cancelar: () => terminar(false) };
}

export const reloj = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function formularioAudio(audio: Blob, segundos: number) {
  const fd = new FormData();
  fd.append("audio", audio, "audio");
  fd.append("segundos", String(segundos));
  return fd;
}
