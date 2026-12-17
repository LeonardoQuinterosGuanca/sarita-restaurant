"use client";

import { useEffect, useState } from "react";
import s from "./chat.module.css";

type Plato = { id: number; nombre: string; precio: number; stock: number | null; foto: string | null; categoria: string };
let carta: Promise<Plato[]> | null = null; // una sola consulta aunque el menú aparezca varias veces
const traer = () => (carta ??= fetch("/api/carta").then((r) => r.json()).then((d) => d.platos as Plato[]).catch(() => { carta = null; return []; }));

// Los platos y bebidas de hoy: al tocar uno se suma al pedido, sin salir del chat. No gasta inteligencia artificial.
export default function MenuHoy({ alElegir, lista, empezarEn = "", cantidades }: { alElegir: (platoId: number) => void; lista?: Plato[]; empezarEn?: string; cantidades?: Map<number, number> }) {
  const [traidos, setTraidos] = useState<Plato[]>([]);
  const [categoria, setCategoria] = useState(empezarEn);
  useEffect(() => {
    if (!lista) void traer().then(setTraidos);
  }, [lista]);
  const hoy = (lista ?? traidos).filter((p) => p.stock !== 0);
  if (!hoy.length) return null;
  const categorias = [...new Set(hoy.map((p) => p.categoria))];
  const elegida = categorias.includes(categoria) ? categoria : "";
  return (
    <>
      {categorias.length > 1 && (
        <div className={s.categorias}>
          {["", ...categorias].map((c) => <button key={c} type="button" aria-pressed={elegida === c} onClick={() => setCategoria(c)}>{c || "Todo"}</button>)}
        </div>
      )}
      <div className={s.menu}>
        {hoy.filter((p) => !elegida || p.categoria === elegida).map((p, i) => {
          const n = cantidades?.get(p.id) ?? 0;
          return (
            <button key={p.id} type="button" style={{ animationDelay: `${Math.min(i, 9) * 60}ms` }} onClick={() => alElegir(p.id)} aria-label={`Agregar ${p.nombre}, ${p.precio} pesos${n ? `. Ya tenés ${n}` : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.foto ? <img src={p.foto} alt="" loading="lazy" /> : <span aria-hidden="true">{p.nombre[0]}</span>}
              <i key={n} className={n ? s.sumado : ""} aria-hidden="true">{n || "+"}</i>
              <b>{p.nombre}</b>
              <em>$ {p.precio.toLocaleString("es-AR")}</em>
            </button>
          );
        })}
      </div>
    </>
  );
}
