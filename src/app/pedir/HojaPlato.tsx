"use client";

import { useState } from "react";
import { BEBIDAS } from "@/lib/filtros";
import s from "./carta.module.css";

export type Plato = {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: string;
  precio: number;
  stock: number | null;
  foto: string | null;
  fotoCredito: string | null;
  llevaGuarnicion: boolean;
};
export type Guarnicion = { id: number; nombre: string; recargo: number; opciones: string[] };
export type Linea = { clave: number; plato: Plato; cantidad: number; guarnicion: Guarnicion | null; opciones: string[]; nota: string };

export const pesos = (n: number) => "$ " + n.toLocaleString("es-AR");
// Opción fija: el plato se puede pedir sin guarnición.
export const SIN_GUARNICION: Guarnicion = { id: -1, nombre: "Sin guarnición", recargo: 0, opciones: [] };
const NOTAS_COMIDA = ["Sin sal", "Poca sal", "Bien cocido", "Jugoso", "Sin picante", "Aparte el aderezo"];
const NOTAS_BEBIDA = ["Bien fría", "Natural"];

export const paraEnviar = (l: Linea) => ({
  platoId: l.plato.id,
  cantidad: l.cantidad,
  guarnicionId: l.guarnicion?.id === SIN_GUARNICION.id ? "sin" : (l.guarnicion?.id ?? null),
  opciones: l.opciones,
  nota: l.nota,
});

// La ficha de un plato. La usan el cliente y el mozo.
export default function HojaPlato({ plato, guarniciones, maximo, cerrar, agregar }: {
  plato: Plato;
  guarniciones: Guarnicion[];
  maximo: number;
  cerrar: () => void;
  agregar: (l: Omit<Linea, "clave">) => void;
}) {
  const [guar, setGuar] = useState<Guarnicion | null>(null);
  const [opciones, setOpciones] = useState<string[]>([]);
  const [rapidas, setRapidas] = useState<string[]>([]);
  const [nota, setNota] = useState("");
  const [cantidad, setCantidad] = useState(1);

  const bebida = plato.categoria === BEBIDAS;
  const falta = plato.llevaGuarnicion && (!guar || (guar.opciones.length > 0 && opciones.length === 0));
  const unitario = plato.precio + (guar?.recargo ?? 0);

  function elegirGuar(g: Guarnicion) {
    setGuar(g);
    setOpciones(g.opciones); // por defecto, todo lo que lleva
  }
  const alternar = (lista: string[], set: (v: string[]) => void, v: string) =>
    set(lista.includes(v) ? lista.filter((x) => x !== v) : [...lista, v]);

  return (
    <>
      <div className={s.velo} onClick={cerrar} aria-hidden="true" />
      <div className={s.hoja} role="dialog" aria-modal="true" aria-label={plato.nombre}>
        {plato.foto ? (
          <div style={{ position: "relative" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={s.hojaFoto} src={plato.foto} alt={plato.nombre} />
            
          </div>
        ) : (
          <div style={{ display: "flex", justifyContent: "center" }}><div className={s.tira} /></div>
        )}
        <div className={s.hojaCuerpo}>
          <h2 className={s.hojaTitulo}>{plato.nombre}</h2>
          {plato.descripcion && <p style={{ margin: 0, color: "#B5B1A8", fontSize: 16 }}>{plato.descripcion}</p>}

          {plato.llevaGuarnicion && (
            <>
              <p className={s.bloqueTitulo}>Elegí la guarnición</p>
              {[...guarniciones, SIN_GUARNICION].map((g) => (
                <button key={g.id} type="button" className={`${s.opcion} ${guar?.id === g.id ? s.opcionOn : ""}`} onClick={() => elegirGuar(g)} aria-pressed={guar?.id === g.id}>
                  <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <span className={s.radio} aria-hidden="true" />
                    {g.nombre}
                  </span>
                  <span className={s.opcionExtra}>{g.id === SIN_GUARNICION.id ? "" : g.recargo ? `+ ${pesos(g.recargo)}` : "Incluida"}</span>
                </button>
              ))}
              {guar && guar.opciones.length > 0 && (
                <>
                  <p className={s.bloqueTitulo}>¿Qué querés en la {guar.nombre.toLowerCase()}?</p>
                  <div className={s.chips}>
                    {guar.opciones.map((o) => (
                      <button key={o} type="button" className={`${s.chip} ${opciones.includes(o) ? s.chipOn : ""}`} aria-pressed={opciones.includes(o)} onClick={() => alternar(opciones, setOpciones, o)}>
                        {o}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          <p className={s.bloqueTitulo}>{bebida ? "¿Cómo la querés?" : "Especificaciones"}</p>
          <div className={s.chips}>
            {(bebida ? NOTAS_BEBIDA : NOTAS_COMIDA).map((n) => (
              <button key={n} type="button" className={`${s.chip} ${rapidas.includes(n) ? s.chipOn : ""}`} aria-pressed={rapidas.includes(n)} onClick={() => (bebida ? setRapidas(rapidas.includes(n) ? [] : [n]) : alternar(rapidas, setRapidas, n))}>
                {n}
              </button>
            ))}
          </div>
          {!bebida && <label htmlFor="nota" style={{ position: "absolute", left: -9999 }}>Otra aclaración</label>}
          {!bebida && <textarea id="nota" className={s.nota} maxLength={80} placeholder="Otra aclaración (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} />}

          <div className={s.cantidad}>
            <button type="button" className={s.cantBtn} onClick={() => setCantidad((c) => Math.max(1, c - 1))} disabled={cantidad <= 1} aria-label="Uno menos">−</button>
            <span className={s.cantNum} aria-live="polite">{cantidad}</span>
            <button type="button" className={s.cantBtn} onClick={() => setCantidad((c) => Math.min(maximo, c + 1))} disabled={cantidad >= maximo} aria-label="Uno más">+</button>
          </div>
          {plato.stock !== null && maximo <= 5 && (
            <p style={{ margin: 0, textAlign: "center", color: "#F3C97A", fontSize: 14 }}>Quedan {maximo} disponibles</p>
          )}

          <button
            type="button"
            className={s.cta}
            disabled={falta || maximo < 1}
            onClick={() =>
              agregar({
                plato,
                cantidad,
                guarnicion: plato.llevaGuarnicion ? guar : null,
                opciones: plato.llevaGuarnicion && guar?.opciones.length ? opciones : [],
                nota: [...rapidas, nota.trim()].filter(Boolean).join(". "),
              })
            }
          >
            <span>{falta ? (guar ? "Elegí al menos una opción" : "Elegí la guarnición") : "Agregar al pedido"}</span>
            <span>{pesos(unitario * cantidad)}</span>
          </button>
        </div>
      </div>
    </>
  );
}
