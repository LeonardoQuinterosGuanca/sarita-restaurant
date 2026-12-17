"use client";

import { useState } from "react";
import { api, json, type FotoEncontrada } from "./api";
import s from "./admin.module.css";

// Buscador de fotos parecidas dentro del formulario del plato.
export default function BuscarFoto({ inicial, elegir }: { inicial: string; elegir: (foto: string, credito: string) => void }) {
  const [q, setQ] = useState(inicial);
  const [fotos, setFotos] = useState<FotoEncontrada[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [trayendo, setTrayendo] = useState<string | null>(null);
  const [error, setError] = useState("");

  async function buscar() {
    setCargando(true);
    setError("");
    try {
      const r = await api<{ fotos: FotoEncontrada[] }>(`/api/admin/fotos/buscar?q=${encodeURIComponent(q)}`);
      setFotos(r.fotos);
      if (!r.fotos.length) setError("No encontré fotos. Probá con otras palabras (por ejemplo, en inglés).");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }

  async function tomar(f: FotoEncontrada) {
    setTrayendo(f.id);
    setError("");
    try {
      const r = await api<{ foto: string; credito: string }>("/api/admin/fotos/importar", json("POST", { id: f.id }));
      elegir(r.foto, r.credito);
      setFotos(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTrayendo(null);
    }
  }

  return (
    <div className={s.buscador}>
      <div style={{ display: "flex", gap: 6 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), buscar())} aria-label="Buscar foto" placeholder="Ej.: milanesa napolitana" />
        <button type="button" className={`${s.btn} ${s.btnChico}`} onClick={buscar} disabled={cargando || q.trim().length < 2}>
          {cargando ? "Buscando…" : "Buscar foto"}
        </button>
      </div>
      {error && <p className={s.error} role="alert">{error}</p>}
      {fotos && fotos.length > 0 && (
        <>
          <div className={s.gridFotos}>
            {fotos.map((f, i) => (
              <button key={f.id} type="button" className={s.opcionFoto} style={{ animationDelay: `${i * 40}ms` }} onClick={() => tomar(f)} disabled={!!trayendo} title={f.credito}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.miniatura} alt={f.titulo} loading="lazy" />
                {trayendo === f.id && <span className={s.trayendo}>Guardando…</span>}
              </button>
            ))}
          </div>
          <p className={s.ayudaCampo} style={{ margin: 0 }}>Fotos ilustrativas con licencia libre (Openverse). Tocá la que más se parezca.</p>
        </>
      )}
    </div>
  );
}
