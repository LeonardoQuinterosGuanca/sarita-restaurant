"use client";

import { useEffect, useState } from "react";
import { api, json, pesos } from "./api";
import s from "./admin.module.css";

type Datos = { sopaActiva: boolean; sopaPrecioBandeja: number };

export default function Ajustes() {
  const [f, setF] = useState<{ sopaActiva: boolean; precio: string } | null>(null);
  const [aviso, setAviso] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api<{ ajustes: Datos }>("/api/admin/ajustes").then(({ ajustes }) =>
      setF({ sopaActiva: ajustes.sopaActiva, precio: String(ajustes.sopaPrecioBandeja) }),
    );
  }, []);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!f) return;
    setError("");
    setAviso("");
    try {
      await api("/api/admin/ajustes", json("POST", { sopaActiva: f.sopaActiva, sopaPrecioBandeja: f.precio }));
      setAviso("Guardado. Ya se ve así en la carta.");
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!f) return <p className={s.sub}>Cargando…</p>;

  return (
    <>
      <form className={s.tarjetaAjuste} onSubmit={guardar}>
        <div>
          <div className={s.nombre}>Sopa</div>
          <p className={s.sub} style={{ margin: "4px 0 0" }}>
            Se ofrece al terminar el pedido. En la mesa va sin cargo. Para pasar a buscar, se pregunta si trae su bol; si no trae, se cobra la bandeja.
          </p>
        </div>
        <div className={s.pestanas} role="group" aria-label="¿Hay sopa hoy?">
          <button type="button" aria-pressed={f.sopaActiva} className={`${s.pestana} ${f.sopaActiva ? s.pestanaOn : ""}`} onClick={() => setF({ ...f, sopaActiva: true })}>
            Hay sopa hoy
          </button>
          <button type="button" aria-pressed={!f.sopaActiva} className={`${s.pestana} ${!f.sopaActiva ? s.pestanaOn : ""}`} onClick={() => setF({ ...f, sopaActiva: false })}>
            Hoy no hay
          </button>
        </div>
        <label className={s.campo}>
          Precio de la bandeja (si no trae bol)
          <span className={s.ayudaCampo}>En pesos, sin puntos. 0 = no se cobra.</span>
          <input inputMode="numeric" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value.replace(/\D/g, "") })} style={{ maxWidth: 200 }} />
        </label>
        <p className={s.sub} style={{ margin: 0 }}>
          El cliente va a ver: “No traigo bol · + {pesos(Number(f.precio) || 0)} por bandeja”.
        </p>
        {error && <p className={s.error} role="alert">{error}</p>}
        {aviso && <p className={s.ok} role="status">{aviso}</p>}
        <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ alignSelf: "flex-start" }}>Guardar</button>
      </form>
    </>
  );
}
