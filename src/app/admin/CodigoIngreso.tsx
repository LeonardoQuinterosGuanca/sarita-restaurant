"use client";

import { useState } from "react";
import { api, json } from "./api";
import s from "./admin.module.css";

// Cuando un cliente olvidó su contraseña: el dueño le dicta un código para elegir otra.
export default function CodigoIngreso() {
  const [tel, setTel] = useState("");
  const [res, setRes] = useState<{ codigo: string; nombre: string | null; minutos: number } | null>(null);
  const [error, setError] = useState("");
  async function generar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setRes(null);
    try {
      setRes(await api("/api/admin/clientes/codigo", json("POST", { telefono: tel })));
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <form className={s.tarjetaAjuste} onSubmit={generar} style={{ marginTop: 16 }}>
      <div>
        <div className={s.nombre}>🔑 Un cliente olvidó su contraseña</div>
        <p className={s.sub} style={{ margin: "4px 0 0" }}>
          Escribí su número, generá el código y dictáselo llamándolo vos a ese número, así te asegurás de que sea él.
          En la página toca “Olvidé mi contraseña”, escribe el código y elige una nueva.
        </p>
      </div>
      <label className={s.campo}>
        Número del cliente
        <input type="tel" inputMode="numeric" placeholder="387 512 3456" value={tel} onChange={(e) => setTel(e.target.value)} style={{ maxWidth: 260 }} />
      </label>
      {error && <p className={s.error} role="alert">{error}</p>}
      {res && (
        <div className={s.ok} role="status">
          Código para {res.nombre ?? "el cliente"}:
          <div className={s.codigoGrande}>{res.codigo}</div>
          Vale {res.minutos} minutos y se usa una sola vez.
        </div>
      )}
      <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ alignSelf: "flex-start" }}>Generar código</button>
    </form>
  );
}
