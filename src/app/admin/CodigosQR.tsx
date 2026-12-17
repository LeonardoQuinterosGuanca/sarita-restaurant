"use client";

import qrcode from "qrcode-generator";
import { useEffect, useState } from "react";
import { api } from "./api";
import s from "./admin.module.css";
import m from "./mesas.module.css";

type Datos = { mesas: { numero: number; codigo: string }[]; url: string };

// El QR se dibuja acá mismo, sin mandar nada a otra página.
function Dibujo({ texto }: { texto: string }) {
  const q = qrcode(0, "M");
  q.addData(texto);
  q.make();
  const n = q.getModuleCount();
  let camino = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) camino += `M${x} ${y}h1v1h-1z`;
  return (
    <svg viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label="Código QR" shapeRendering="crispEdges">
      <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" />
      <path d={camino} fill="#000" />
    </svg>
  );
}

export default function CodigosQR({ volver }: { volver: () => void }) {
  const [d, setD] = useState<Datos | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Datos>("/api/admin/mesas?qr=1").then(setD).catch((e) => setError((e as Error).message));
  }, []);
  if (!d) return <p className={s.sub}>{error || "Armando los códigos…"}</p>;
  const base = d.url || window.location.origin;
  return (
    <>
      <div className={s.fila}>
        <h2 className={s.h2}>Un código QR por mesa</h2>
        <div style={{ display: "flex", gap: 8 }}>
          <button type="button" className={s.btn} onClick={volver}>Volver a las mesas</button>
          <button type="button" className={`${s.btn} ${s.btnNegro}`} onClick={() => window.print()}>Imprimir</button>
        </div>
      </div>
      {!d.url && (
        <p className={s.avisoLlamar} style={{ margin: 0, display: "block" }}>
          Estos son de prueba: abren {base}. No los plastifiques todavía. Cuando la página tenga su dirección definitiva, cargala en Ajustes e imprimilos de nuevo.
        </p>
      )}
      <div className={m.qrs}>
        {d.mesas.map((x) => (
          <div key={x.numero} className={m.qr}>
            <strong>Sarita</strong>
            <Dibujo texto={`${base}/mesa/${x.codigo}`} />
            <b>Mesa {x.numero}</b>
            <span>Escaneá y pedí desde tu celular, sin registrarte</span>
          </div>
        ))}
      </div>
    </>
  );
}
