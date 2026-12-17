"use client";

import { useEffect, useState } from "react";
import s from "./carta.module.css";

// Botón flotante del chat, con la cantidad de mensajes sin leer.
export default function BurbujaChat() {
  const [nuevos, setNuevos] = useState(0);
  useEffect(() => {
    const traer = () =>
      !document.hidden &&
      fetch("/api/chat/nuevos").then((r) => r.json()).then((d) => setNuevos(d.nuevos ?? 0)).catch(() => {});
    void traer();
    const t = setInterval(traer, 10_000);
    return () => clearInterval(t);
  }, []);
  return (
    <a href="/chat" className={s.burbuja} aria-label={nuevos ? `Chat: ${nuevos} mensajes sin leer` : "Abrir el chat"}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /></svg>
      Chat
      {nuevos > 0 && <b>{nuevos}</b>}
    </a>
  );
}
