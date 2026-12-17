"use client";

import { useEffect, useState } from "react";
import { api, json } from "./api";
import s from "./admin.module.css";

type Textos = { horario: string; pagos: string; envio: string; extra: string };

// Lo que contesta el asistente del chat. Lo que queda vacío se lo pasa al dueño.
export default function AjustesChat() {
  const [f, setF] = useState<Textos | null>(null);
  const [ia, setIa] = useState(false);
  const [gemini, setGemini] = useState(false);
  const [voz, setVoz] = useState(false);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ chat: Textos; ia: boolean; gemini: boolean; voz: boolean }>("/api/admin/ajustes").then((r) => {
      setF(r.chat);
      setIa(r.ia);
      setGemini(r.gemini);
      setVoz(r.voz);
    }).catch((e) => setError((e as Error).message));
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setAviso("");
    setError("");
    try {
      await api("/api/admin/ajustes", json("POST", { chat: f }));
      setAviso("Guardado. El asistente ya contesta con esto.");
    } catch (err) {
      setError((err as Error).message);
    }
  }
  if (!f) return error ? <p className={s.error} role="alert">{error}</p> : null;
  const campo = (k: keyof Textos, titulo: string, ejemplo: string) => (
    <label className={s.campo}>
      {titulo}
      <input value={f[k]} maxLength={300} placeholder={ejemplo} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </label>
  );
  return (
    <form className={s.tarjetaAjuste} onSubmit={guardar}>
      <div>
        <div className={s.nombre}>Qué contesta Sarita en el chat</div>
        <p className={s.sub} style={{ margin: "4px 0 0" }}>
          El menú, los precios, el stock y el estado de los pedidos los sabe solo. Escribí acá el resto como se lo dirías al cliente. Cuanto más cargues, menos te va a consultar.
        </p>
      </div>
      {campo("horario", "Horario", "Ej.: Abrimos de lunes a sábado de 11 a 15 y de 20 a 23.")}
      {campo("pagos", "Formas de pago", "Ej.: Aceptamos efectivo, transferencia y débito.")}
      {campo("envio", "Envíos (además de la regla de los 3 pedidos)", "Ej.: Enviamos hasta 15 cuadras, cuesta $1.500.")}
      <label className={s.campo}>
        Otros datos
        <span className={s.ayudaCampo}>{ia ? "La inteligencia artificial los usa para contestar." : "Se usan cuando se active la inteligencia artificial."}</span>
        <textarea rows={4} maxLength={2000} value={f.extra} placeholder="Ej.: Tenemos aire acondicionado. No aceptamos reservas los domingos." onChange={(e) => setF({ ...f, extra: e.target.value })} />
      </label>
      <p className={s.sub} style={{ margin: 0 }}>
        Inteligencia artificial: <b>{ia ? "activada (entiende audios)" : "apagada (los audios te los pasa a vos)"}</b>
        <br />
        Segunda inteligencia (Gemini), para alternar: <b>{gemini ? "activada" : "apagada (falta la clave)"}</b>
        <br />
        Voz de Elena: <b>{voz ? "activada" : "apagada (contesta solo con texto)"}</b>
      </p>
      {error && <p className={s.error} role="alert">{error}</p>}
      {aviso && <p className={s.ok} role="status">{aviso}</p>}
      <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ alignSelf: "flex-start" }}>Guardar</button>
    </form>
  );
}
