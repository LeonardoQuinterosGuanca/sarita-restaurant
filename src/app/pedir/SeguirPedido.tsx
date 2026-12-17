"use client";

import { useEffect, useState } from "react";
import DatosTransferencia, { type Cobro } from "./DatosTransferencia";
import s from "./carta.module.css";

type Estado = "nuevo" | "en_cocina" | "listo" | "entregado" | "rechazado";

const PASOS: { estado: Estado; texto: string }[] = [
  { estado: "nuevo", texto: "Recibido" },
  { estado: "en_cocina", texto: "En la cocina" },
  { estado: "listo", texto: "¡Listo!" },
  { estado: "entregado", texto: "Entregado" },
];

const DETALLE: Record<Estado, (entrega: string) => string> = {
  nuevo: () => "El mostrador lo está revisando.",
  en_cocina: () => "Lo estamos preparando.",
  listo: (e) => (e === "retiro" ? "Ya podés pasar a retirarlo por Córdoba 613." : e === "envio" ? "Ya salió para tu casa." : "En un momento te lo llevamos."),
  entregado: () => "¡Que lo disfrutes!",
  rechazado: () => "No pudimos tomar este pedido. Escribinos por el chat y te explicamos.",
};

// Muestra en vivo en qué paso está el pedido (pregunta cada 8 segundos).
export default function SeguirPedido({ id, total, codigoMesa }: { id: number; total: number; codigoMesa?: string }) {
  const [p, setP] = useState<{ estado: Estado; entrega: string; mesa: number | null } | null>(null);
  const [cobro, setCobro] = useState<Cobro | null>(null);

  useEffect(() => {
    let vivo = true;
    const traer = () =>
      fetch(`/api/pedidos/${id}${codigoMesa ? `?mesa=${encodeURIComponent(codigoMesa)}` : ""}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!vivo || !d) return;
          setP(d.pedido);
          setCobro(d.cobro);
        })
        .catch(() => {});
    void traer();
    const t = setInterval(traer, 8000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [id, codigoMesa]);

  if (!p) return null;
  const faltaLlegar = p.entrega === "mesa" && !p.mesa; // pidió desde su casa
  const actual = PASOS.findIndex((x) => x.estado === p.estado);

  return (
    <div className={s.seguir} aria-live="polite">
      {p.estado === "rechazado" ? (
        <p className={s.seguirRechazo}>{codigoMesa ? "No pudimos tomar este pedido. Avisale al mozo y te ayuda." : DETALLE.rechazado(p.entrega)}</p>
      ) : (
        <>
          <ol className={s.seguirPasos}>
            {PASOS.map((x, i) => (
              <li key={x.estado} className={i < actual ? s.pasoHecho : i === actual ? s.pasoActual : ""}>
                <span className={s.punto} aria-hidden="true" />
                {x.texto}
              </li>
            ))}
          </ol>
          <p className={s.seguirDetalle}>{faltaLlegar && p.estado === "listo" ? "Tu pedido te está esperando." : DETALLE[p.estado](p.entrega)}</p>
          {faltaLlegar && p.estado !== "entregado" && <p className={s.escanea}>Una vez que llegues, escaneá el QR de tu mesa así te llevamos el pedido.</p>}
          {cobro && p.estado !== "entregado" && <DatosTransferencia cobro={cobro} pedidoId={id} total={total} />}
        </>
      )}
    </div>
  );
}
