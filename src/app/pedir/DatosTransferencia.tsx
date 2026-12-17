"use client";

import { useState } from "react";
import s from "./carta.module.css";

export type Cobro = { titular: string; cuil: string; alias: string; cbu: string; whatsapp: string };
const pesos = (n: number) => "$ " + n.toLocaleString("es-AR");

// A dónde transferir y a qué número mandar el comprobante.
export default function DatosTransferencia({ cobro, pedidoId, total }: { cobro: Cobro; pedidoId: number; total: number }) {
  const [copiado, setCopiado] = useState("");
  async function copiar(nombre: string, valor: string) {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(nombre);
    } catch {
      setCopiado(""); // sin https el navegador no deja copiar: el dato queda a la vista
    }
  }
  const datos = [["Alias", cobro.alias], ["CBU/CVU", cobro.cbu], ["CUIL", cobro.cuil], ["A nombre de", cobro.titular]].filter(([, v]) => v);
  const tel = cobro.whatsapp.replace(/^549/, "");
  const mensaje = `Hola, te mando el comprobante del pedido N.º ${pedidoId} por ${pesos(total)}.`;
  return (
    <section className={s.transfer} aria-label="Datos para transferir">
      <h2>Transferí {pesos(total)}</h2>
      <dl>
        {datos.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
            {k !== "A nombre de" && <button type="button" onClick={() => void copiar(k, v)}>{copiado === k ? "Copiado" : "Copiar"}</button>}
          </div>
        ))}
      </dl>
      <p>Después mandá el comprobante al {tel.slice(0, 3)} {tel.slice(3, 6)}-{tel.slice(6)}, así confirmamos tu pago.</p>
      <a className={s.ctaVerde} href={`https://wa.me/${cobro.whatsapp}?text=${encodeURIComponent(mensaje)}`} target="_blank" rel="noreferrer">Mandar el comprobante por WhatsApp</a>
    </section>
  );
}
