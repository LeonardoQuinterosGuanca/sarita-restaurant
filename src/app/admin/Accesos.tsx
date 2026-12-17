"use client";

import { useEffect, useState } from "react";
import { api, json } from "./api";
import s from "./admin.module.css";

type Mozo = { id: number; usuario: string };
type Aviso = { ok: boolean; texto: string } | null;
const mandar = (body: unknown) => api<{ mozos: Mozo[] }>("/api/admin/accesos", json("POST", body));
const Mensaje = ({ a }: { a: Aviso }) => a && <p className={a.ok ? s.ok : s.error} role={a.ok ? "status" : "alert"}>{a.texto}</p>;

// Tu clave y los usuarios de los mozos.
export default function Accesos() {
  return (
    <>
      <ClaveDueno />
      <Mozos />
    </>
  );
}

function ClaveDueno() {
  const vacio = { actual: "", nueva: "", otra: "" };
  const [f, setF] = useState(vacio);
  const [ver, setVer] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);
  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (f.nueva !== f.otra) return setAviso({ ok: false, texto: "Las dos claves nuevas no son iguales." });
    try {
      await mandar({ actual: f.actual, nueva: f.nueva });
      setF(vacio);
      setAviso({ ok: true, texto: "Listo, ya cambió tu clave. En los otros aparatos hay que entrar de nuevo." });
    } catch (x) {
      setAviso({ ok: false, texto: (x as Error).message });
    }
  }
  const campo = (k: keyof typeof vacio, titulo: string, auto: string) => (
    <label className={s.campo}>
      {titulo}
      <input type={ver ? "text" : "password"} autoComplete={auto} required maxLength={72} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} style={{ maxWidth: 340 }} />
    </label>
  );
  return (
    <form className={s.tarjetaAjuste} onSubmit={guardar}>
      <div>
        <div className={s.nombre}>Tu clave de dueño</div>
        <p className={s.sub} style={{ margin: "4px 0 0" }}>Es la que usás para entrar a este panel. Mínimo 8 letras o números. No se la des a los mozos.</p>
      </div>
      {campo("actual", "Clave actual", "current-password")}
      {campo("nueva", "Clave nueva", "new-password")}
      {campo("otra", "Repetí la clave nueva", "new-password")}
      <label style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
        <input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} style={{ width: 20, height: 20 }} />
        Mostrar lo que escribo
      </label>
      <Mensaje a={aviso} />
      <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ alignSelf: "flex-start" }}>Cambiar mi clave</button>
    </form>
  );
}

function Mozos() {
  const [mozos, setMozos] = useState<Mozo[] | null>(null);
  const [edita, setEdita] = useState<{ id?: number; usuario: string; clave: string } | null>(null);
  const [aviso, setAviso] = useState<Aviso>(null);
  useEffect(() => {
    api<{ mozos: Mozo[] }>("/api/admin/accesos").then((d) => setMozos(d.mozos)).catch((e) => setAviso({ ok: false, texto: (e as Error).message }));
  }, []);
  async function hacer(body: unknown, texto: string) {
    try {
      setMozos((await mandar(body)).mozos);
      setEdita(null);
      setAviso({ ok: true, texto });
    } catch (x) {
      setAviso({ ok: false, texto: (x as Error).message });
    }
  }
  return (
    <section className={s.tarjetaAjuste} aria-label="Mozos">
      <div>
        <div className={s.nombre}>Mozos</div>
        <p className={s.sub} style={{ margin: "4px 0 0" }}>Cada uno entra desde “Espacio mozos”, al pie de la página, con su usuario y su contraseña. Solo pueden cargar pedidos y marcar los servidos.</p>
      </div>
      {mozos?.length === 0 && <p className={s.sub} style={{ margin: 0 }}>Todavía no hay ninguno: agregá el primero.</p>}
      {mozos?.map((m) => (
        <div key={m.id} className={s.fila}>
          <b>{m.usuario}</b>
          <span style={{ display: "flex", gap: 8 }}>
            <button type="button" className={s.btn} onClick={() => { setAviso(null); setEdita({ id: m.id, usuario: m.usuario, clave: "" }); }}>Cambiar</button>
            <button type="button" className={`${s.btn} ${s.btnPeligro}`} onClick={() => confirm(`¿Borrar a ${m.usuario}? Ya no va a poder entrar.`) && void hacer({ borrar: m.id }, `${m.usuario} ya no puede entrar.`)}>Borrar</button>
          </span>
        </div>
      ))}
      {edita ? (
        <form style={{ display: "grid", gap: 14 }} onSubmit={(e) => { e.preventDefault(); void hacer({ mozo: edita }, `Guardado. ${edita.usuario} ya puede entrar con esos datos.`); }}>
          <label className={s.campo}>
            Usuario
            <span className={s.ayudaCampo}>Conviene el nombre: sale en los pedidos que carga.</span>
            <input autoComplete="off" required minLength={2} maxLength={30} value={edita.usuario} onChange={(e) => setEdita({ ...edita, usuario: e.target.value })} style={{ maxWidth: 340 }} />
          </label>
          <label className={s.campo}>
            {edita.id ? "Contraseña nueva" : "Contraseña"}
            <span className={s.ayudaCampo}>{edita.id ? "Dejala vacía si solo cambiás el usuario." : "Mínimo 6 letras o números, distinta de la tuya."}</span>
            <input autoComplete="off" required={!edita.id} minLength={6} maxLength={72} value={edita.clave} onChange={(e) => setEdita({ ...edita, clave: e.target.value })} style={{ maxWidth: 340 }} />
          </label>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="submit" className={`${s.btn} ${s.btnNegro}`}>Guardar</button>
            <button type="button" className={s.btn} onClick={() => setEdita(null)}>Cancelar</button>
          </div>
        </form>
      ) : (
        <button type="button" className={s.btn} style={{ alignSelf: "flex-start" }} onClick={() => { setAviso(null); setEdita({ usuario: "", clave: "" }); }}>+ Agregar un mozo</button>
      )}
      <Mensaje a={aviso} />
    </section>
  );
}
