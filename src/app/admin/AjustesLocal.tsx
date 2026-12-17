"use client";

import { useEffect, useState } from "react";
import { api, json } from "./api";
import s from "./admin.module.css";

type PaginaInicio = { quienes: string; fotos: string[] };
type Todo = { local: Record<string, string | number>; cobro: Record<string, string>; pagina: PaginaInicio; claveMozo: boolean };
type Campo = { k: string; titulo: string; ayuda?: string; ejemplo?: string; numero?: boolean };
type Aviso = { ok: boolean; texto: string };

async function mandar(body: unknown, listo: string): Promise<Aviso> {
  try {
    await api("/api/admin/ajustes", json("POST", body));
    return { ok: true, texto: listo };
  } catch (e) {
    return { ok: false, texto: (e as Error).message };
  }
}

function Tarjeta({ titulo, bajada, aviso, boton = "Guardar", alGuardar, children }: { titulo: string; bajada: string; aviso: Aviso | null; boton?: string; alGuardar: () => void; children: React.ReactNode }) {
  return (
    <form className={s.tarjetaAjuste} onSubmit={(e) => { e.preventDefault(); alGuardar(); }}>
      <div>
        <div className={s.nombre}>{titulo}</div>
        <p className={s.sub} style={{ margin: "4px 0 0" }}>{bajada}</p>
      </div>
      {children}
      {aviso && <p className={aviso.ok ? s.ok : s.error} role={aviso.ok ? "status" : "alert"}>{aviso.texto}</p>}
      <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ alignSelf: "flex-start" }}>{boton}</button>
    </form>
  );
}

function Campos({ grupo, titulo, bajada, campos, inicial }: { grupo: string; titulo: string; bajada: string; campos: Campo[]; inicial: Record<string, string | number> }) {
  const [f, setF] = useState(() => Object.fromEntries(campos.map((c) => [c.k, String(inicial[c.k] ?? "")])));
  const [aviso, setAviso] = useState<Aviso | null>(null);
  return (
    <Tarjeta titulo={titulo} bajada={bajada} aviso={aviso} alGuardar={() => void mandar({ [grupo]: f }, "Guardado.").then(setAviso)}>
      {campos.map((c) => (
        <label key={c.k} className={s.campo}>
          {c.titulo}
          {c.ayuda && <span className={s.ayudaCampo}>{c.ayuda}</span>}
          <input value={f[c.k]} placeholder={c.ejemplo} inputMode={c.numero ? "numeric" : undefined} maxLength={120} onChange={(e) => setF({ ...f, [c.k]: c.numero ? e.target.value.replace(/\D/g, "") : e.target.value })} />
        </label>
      ))}
    </Tarjeta>
  );
}

function ClaveMozos({ hay }: { hay: boolean }) {
  const [clave, setClave] = useState("");
  const [aviso, setAviso] = useState<Aviso | null>(null);
  async function guardar() {
    const r = await mandar({ claveMozo: clave }, "Clave guardada. Los mozos tienen que entrar de nuevo.");
    if (r.ok) setClave("");
    setAviso(r);
  }
  return (
    <Tarjeta titulo="Mozos" bajada="Entran desde “Espacio mozos”, al pie de la página, con su nombre y esta clave. Solo pueden cargar pedidos y marcar los servidos." aviso={aviso} boton="Guardar clave" alGuardar={() => void guardar()}>
      <label className={s.campo}>
        {hay ? "Cambiar la clave" : "Poné una clave"}
        <span className={s.ayudaCampo}>{hay ? "Ya hay una. Cambiala si un mozo deja de trabajar." : "Todavía no hay: sin clave nadie puede entrar."} Mínimo 6 letras o números, distinta de la tuya.</span>
        <input type="password" autoComplete="new-password" value={clave} onChange={(e) => setClave(e.target.value)} />
      </label>
    </Tarjeta>
  );
}

function Pagina({ inicial }: { inicial: PaginaInicio }) {
  const [f, setF] = useState(inicial);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [subiendo, setSubiendo] = useState(false);
  async function guardar(n: PaginaInicio) {
    setF(n);
    setAviso(await mandar({ pagina: n }, "Guardado. Ya se ve en la página."));
  }
  async function subir(archivos: File[]) {
    setSubiendo(true);
    const nuevas = [...f.fotos];
    try {
      for (const a of archivos.slice(0, 12 - nuevas.length)) {
        const fd = new FormData();
        fd.append("foto", a);
        nuevas.push((await api<{ foto: string }>("/api/admin/fotos", { method: "POST", body: fd })).foto);
      }
      await guardar({ ...f, fotos: nuevas });
    } catch (e) {
      setAviso({ ok: false, texto: (e as Error).message });
    } finally {
      setSubiendo(false);
    }
  }
  return (
    <Tarjeta titulo="Página de inicio" bajada="Tus fotos de la cocina y del equipo van de fondo en la portada y en la galería. Mientras no haya, se usan las de los platos." aviso={aviso} alGuardar={() => void guardar(f)}>
      <label className={s.campo}>
        Quiénes somos
        <textarea rows={5} maxLength={1200} value={f.quienes} placeholder="Contá la historia del local: desde cuándo están, quién cocina, qué los hace distintos." onChange={(e) => setF({ ...f, quienes: e.target.value })} />
      </label>
      <label className={s.campo}>
        {subiendo ? "Subiendo…" : `Fotos del local (${f.fotos.length} de 12)`}
        <input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={subiendo || f.fotos.length >= 12} onChange={(e) => { const a = [...(e.target.files ?? [])]; e.target.value = ""; if (a.length) void subir(a); }} />
      </label>
      {f.fotos.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {f.fotos.map((x, i) => (
            <div key={x} style={{ display: "grid", gap: 4 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/fotos/${x}`} alt={`Foto ${i + 1}`} style={{ width: 110, height: 80, objectFit: "cover", borderRadius: 8 }} />
              <button type="button" className={`${s.btn} ${s.btnChico}`} onClick={() => void guardar({ ...f, fotos: f.fotos.filter((y) => y !== x) })}>Quitar</button>
            </div>
          ))}
        </div>
      )}
    </Tarjeta>
  );
}

export default function AjustesLocal() {
  const [d, setD] = useState<Todo | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Todo>("/api/admin/ajustes").then(setD).catch((e) => setError((e as Error).message));
  }, []);
  if (!d) return error ? <p className={s.error} role="alert">{error}</p> : null;
  return (
    <>
      <Campos grupo="cobro" titulo="Cobro por transferencia" bajada="Con el alias o el CBU cargado, el cliente puede elegir transferencia. Al pedir ve estos datos y a qué número mandar el comprobante." inicial={d.cobro} campos={[
        { k: "cuil", titulo: "CUIL o CUIT", ejemplo: "Son 11 números" },
        { k: "titular", titulo: "A nombre de", ejemplo: "Como figura en la cuenta" },
        { k: "alias", titulo: "Alias", ejemplo: "Ej.: sarita.comidas" },
        { k: "cbu", titulo: "CBU o CVU", ayuda: "Opcional si ya pusiste el alias. Son 22 números." },
        { k: "whatsapp", titulo: "Número para los comprobantes", ejemplo: "387 226-7800" },
      ]} />
      <Campos grupo="local" titulo="Mesas y envíos" bajada="Si sumás o sacás mesas, cambiá el número acá. Los QR que ya imprimiste siguen sirviendo." inicial={d.local} campos={[
        { k: "mesas", titulo: "Cantidad de mesas", numero: true },
        { k: "envioPrecio", titulo: "Precio del envío para el cliente", ayuda: "En pesos, sin puntos. 0 = sin cargo.", numero: true },
        { k: "cadetePago", titulo: "Lo que le pagás al cadete por envío", ayuda: "Se suma en Facturación.", numero: true },
        { k: "url", titulo: "Dirección de la página para los QR", ayuda: "Dejalo vacío hasta que la página esté publicada.", ejemplo: "https://sarita.com.ar" },
      ]} />
      <ClaveMozos hay={d.claveMozo} />
      <Pagina inicial={d.pagina} />
    </>
  );
}
