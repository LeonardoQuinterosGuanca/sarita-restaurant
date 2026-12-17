"use client";

import { useEffect, useRef, useState } from "react";
import { api, ding, hace, json, telefonoLindo } from "./api";
import CodigoIngreso from "./CodigoIngreso";
import s from "./admin.module.css";

type Cliente = { id: number; nombre: string | null; telefono: string; creado: number; pedidos: number };

// Queda montado aunque no se vea, para avisar al instante desde cualquier pestaña.
export default function Clientes({ visible, alCambiar, escribirA }: { visible: boolean; alCambiar: (n: number) => void; escribirA: (c: Cliente) => void }) {
  const [clientes, setClientes] = useState<Cliente[] | null>(null);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const vistos = useRef<Set<number> | null>(null);

  useEffect(() => {
    let vivo = true;
    const traer = () =>
      api<{ clientes: Cliente[] }>("/api/admin/clientes")
        .then(({ clientes: cs }) => {
          if (!vivo) return;
          if (vistos.current && cs.some((c) => !vistos.current!.has(c.id))) ding();
          vistos.current = new Set(cs.map((c) => c.id));
          setClientes(cs);
          alCambiar(cs.length);
        })
        .catch((e) => vivo && setError((e as Error).message));
    void traer();
    const t = setInterval(traer, 4000);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [alCambiar]);

  async function resolver(c: Cliente, que: "confirmar" | "rechazar") {
    const quien = c.nombre ?? telefonoLindo(c.telefono);
    if (que === "rechazar" && !confirm(`¿El número no es de ${quien}? Se cierra la cuenta${c.pedidos ? " y se rechaza su pedido" : ""}. Esto no se puede deshacer.`)) return;
    setError("");
    setAviso("");
    try {
      await api(`/api/admin/clientes/${c.id}/${que}`, json("POST", {}));
      const quedan = (clientes ?? []).filter((x) => x.id !== c.id);
      setClientes(quedan);
      alCambiar(quedan.length);
      setAviso(que === "confirmar" ? `Listo: la cuenta de ${quien} quedó confirmada.` : "Cuenta cerrada. El número quedó libre.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!visible) return null;
  return (
    <>
      <h2 className={s.h2}>Clientes por confirmar</h2>
      <p className={s.sub} style={{ margin: 0 }}>
        Confirmalo si lo conocés o cuando venga al local. Hasta entonces puede pedir para pasar a buscar, de a un pedido, o en el local con el QR de la mesa. Lo que le escribas le llega al chat de la página.
      </p>
      {error && <p className={s.error} role="alert">{error}</p>}
      {aviso && <p className={s.ok} role="status">{aviso}</p>}
      {!clientes ? (
        <p className={s.sub}>Cargando…</p>
      ) : clientes.length === 0 ? (
        <p className={s.vacio}>No hay nadie esperando. Cuando alguien cree su cuenta, suena un aviso y aparece acá.</p>
      ) : (
        clientes.map((c) => (
          <article key={c.id} className={s.tarjetaAjuste}>
            <div className={s.fila}>
              <div>
                <div className={s.nombre}>{c.nombre ?? "Sin nombre"}</div>
                <span className={s.sub}>{telefonoLindo(c.telefono)}</span>
              </div>
              <span className={s.sub}>{hace(c.creado)}</span>
            </div>
            {c.pedidos > 0 && <div className={s.avisoLlamar}>Ya hizo un pedido y está esperando.</div>}
            <div className={s.accionesCliente}>
              <button type="button" className={`${s.btn} ${s.btnNegro}`} onClick={() => resolver(c, "confirmar")}>Confirmar cliente</button>
              <button type="button" className={s.btn} onClick={() => escribirA(c)}>Escribirle por el chat</button>
              <button type="button" className={`${s.btn} ${s.btnPeligro}`} onClick={() => resolver(c, "rechazar")}>No es esta persona</button>
            </div>
          </article>
        ))
      )}
      <CodigoIngreso />
    </>
  );
}
