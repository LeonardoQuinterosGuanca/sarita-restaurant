"use client";

import { useEffect, useState } from "react";
import MenuHoy from "./MenuHoy";
import chat from "./chat.module.css";
import s from "./pedido.module.css";

type Plato = { id: number; nombre: string; precio: number; stock: number | null; foto: string | null; categoria: string; llevaGuarnicion: boolean };
type Guarnicion = { id: number; nombre: string; recargo: number; opciones: string[] };
type Carta = { platos: Plato[]; guarniciones: Guarnicion[]; sopa: { activa: boolean; precioBandeja: number }; envioPrecio: number; transferencia: boolean };
export type ItemBorrador = { platoId: number; guarnicionId: number | "sin" | null; cantidad: number; nota?: string; opciones?: string[] };
type Linea = ItemBorrador & { opciones: string[] };
export type Abierto = { id: number; entrega: string; total: number; pago: string | null };
type Entrega = "retiro" | "mesa" | "envio";

const lineasDe = (accion: string): Linea[] => (JSON.parse(accion.slice(7)) as ItemBorrador[]).map((i) => ({ ...i, opciones: i.opciones ?? [] }));
// Si la tarjeta se rearma, no hace falta volver a elegir cómo lo quiere ni cómo paga.
const elegido: { entrega: Entrega | null; pago: "efectivo" | "transferencia" | null } = { entrega: null, pago: null };
// Los cambios se guardan de a uno y en orden.
let cola: Promise<unknown> = Promise.resolve();
function guardar(mensajeId: number, items: Linea[]) {
  cola = cola.then(() => fetch("/api/chat/tarjeta", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensajeId, items }) })).catch(() => {});
}
const pesos = (n: number) => "$ " + n.toLocaleString("es-AR");

// El pedido que armó Sarita: se completa lo que falta, se elige cómo pagar y se manda sin salir del chat.
export default function PedidoChat({ mensajeId, accion, abierto, alCargar, alEnviar }: { mensajeId: number; accion: string; abierto: Abierto | null; alCargar: () => void; alEnviar: (pedidoId: number, total: number) => void }) {
  const [carta, setCarta] = useState<Carta | null>(null);
  const [estado, setEstado] = useState("");
  const [lineas, setLineas] = useState<Linea[]>(() => lineasDe(accion));
  const [base, setBase] = useState(accion);
  if (base !== accion) {
    // Sumó algo desde el menú del chat.
    setBase(accion);
    setLineas(lineasDe(accion));
  }
  const [agregando, setAgregando] = useState(false);
  const [entregaElegida, setEntrega] = useState(elegido.entrega);
  const [pago, setPago] = useState(elegido.pago);
  const [direccion, setDireccion] = useState("");
  const [sopas, setSopas] = useState(0);
  const [traeBol, setTraeBol] = useState<boolean | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let vivo = true;
    void (async () => {
      const [c, u] = await Promise.all([fetch("/api/carta").then((r) => r.json()), fetch("/api/sesion").then((r) => r.json())]);
      if (!vivo) return;
      setCarta(c);
      setEstado(u.cliente?.estado ?? "");
      setDireccion(localStorage.getItem("sarita_direccion") ?? "");
      requestAnimationFrame(alCargar);
    })().catch(() => vivo && setError("No pudimos cargar la carta. Revisá internet y recargá la página."));
    return () => {
      vivo = false;
    };
  }, [alCargar]);

  if (!carta) return error ? <p className={s.error} role="alert">{error}</p> : <p className={s.cargando}>Preparando tu pedido…</p>;

  // Si el último pedido todavía no lo aceptaron, esto se suma ahí: misma entrega y mismo pago.
  const entrega = abierto ? (abierto.entrega as Entrega) : entregaElegida;
  const platoDe = (l: Linea) => carta.platos.find((p) => p.id === l.platoId);
  const guarnicionDe = (l: Linea) => carta.guarniciones.find((g) => g.id === l.guarnicionId);
  const poner = (ls: Linea[]) => {
    setLineas(ls);
    guardar(mensajeId, ls);
  };
  const cambiar = (i: number, x: Partial<Linea>) => poner(lineas.map((l, j) => (j === i ? { ...l, ...x } : l)));
  const cantidad = (i: number, n: number) => (n < 1 ? poner(lineas.filter((_, j) => j !== i)) : cambiar(i, { cantidad: n }));

  const vivas = lineas.filter((l) => platoDe(l));
  const comidas = vivas.filter((l) => platoDe(l)!.categoria !== "Bebidas").reduce((a, l) => a + l.cantidad, 0);
  const haySopa = carta.sopa.activa && comidas > 0 && entrega !== "envio";
  const sopa = haySopa ? Math.min(sopas, comidas) : 0;
  const bandejas = entrega === "retiro" && traeBol === false ? sopa : 0;
  const total =
    vivas.reduce((a, l) => a + (platoDe(l)!.precio + (guarnicionDe(l)?.recargo ?? 0)) * l.cantidad, 0) +
    bandejas * carta.sopa.precioBandeja +
    (entrega === "envio" && !abierto ? carta.envioPrecio : 0);

  const sinGuarnicion = vivas.find((l) => platoDe(l)!.llevaGuarnicion && l.guarnicionId === null);
  const sinOpcion = vivas.find((l) => (guarnicionDe(l)?.opciones.length ?? 0) > 0 && !l.opciones.length);
  const falta = sinGuarnicion
    ? `Elegí la guarnición de ${platoDe(sinGuarnicion)!.nombre}`
    : sinOpcion
      ? `Elegí qué lleva la ${guarnicionDe(sinOpcion)!.nombre.toLowerCase()}`
      : abierto
        ? sopa > 0 && entrega === "retiro" && traeBol === null ? "Elegí cómo llevás la sopa" : ""
      : !entrega
        ? "Elegí cómo lo querés recibir"
        : entrega === "envio" && direccion.trim().length < 5
          ? "Escribí tu dirección"
          : sopa > 0 && entrega === "retiro" && traeBol === null
            ? "Elegí cómo llevás la sopa"
            : entrega !== "mesa" && !pago
              ? "Elegí cómo pagás"
              : "";

  async function mandar() {
    setEnviando(true);
    setError("");
    try {
      const r = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mensajeId,
          sumarA: abierto?.id,
          entrega,
          pago: pago ?? "efectivo",
          direccion,
          sopa: sopa > 0 ? { cantidad: sopa, traeBol: traeBol === true } : undefined,
          items: vivas,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error ?? "No se pudo mandar el pedido. Probá de nuevo.");
      if (entrega === "envio" && !abierto) localStorage.setItem("sarita_direccion", direccion);
      alEnviar(d.pedidoId, d.total);
    } catch (e) {
      setError(e instanceof TypeError ? "Sin conexión. Revisá internet y probá de nuevo." : (e as Error).message);
      setEnviando(false);
    }
  }

  const cantidades = new Map<number, number>();
  for (const l of vivas) cantidades.set(l.platoId, (cantidades.get(l.platoId) ?? 0) + l.cantidad);
  function sumar(platoId: number) {
    const p = carta!.platos.find((x) => x.id === platoId)!;
    if ((cantidades.get(platoId) ?? 0) >= Math.min(p.stock ?? 20, 20)) return setError(`De ${p.nombre} no quedan más.`);
    setError("");
    const i = p.llevaGuarnicion ? -1 : lineas.findIndex((l) => l.platoId === platoId);
    if (i >= 0) cantidad(i, lineas[i].cantidad + 1);
    else poner([...lineas, { platoId, guarnicionId: null, cantidad: 1, opciones: [] }]);
  }
  const hayBebida = vivas.some((l) => platoDe(l)!.categoria === "Bebidas");
  // Si falta la guarnición, el botón lleva a elegirla.
  const tocar = () => {
    if (!sinGuarnicion) return void mandar();
    const x = document.querySelector<HTMLSelectElement>(`.${s.pendiente}`);
    x?.scrollIntoView({ behavior: "smooth", block: "center" });
    x?.focus({ preventScroll: true });
  };

  const lugares: { k: Entrega; t: string; no?: string }[] = [
    { k: "retiro", t: "Paso a buscar" },
    { k: "mesa", t: "Como en el local", no: estado === "sin_confirmar" ? "Para comer en el local, escaneá el QR de tu mesa." : undefined },
    { k: "envio", t: "Envío a casa", no: estado !== "frecuente" ? "El envío se habilita después de tus primeros pedidos." : undefined },
  ];

  return (
    <div className={s.tarjeta} role="group" aria-label="Tu pedido">
      {vivas.map((l) => {
        const i = lineas.indexOf(l);
        const p = platoDe(l)!;
        const g = guarnicionDe(l);
        return (
          <div key={`${l.platoId}-${i}`} className={s.linea}>
            <div className={s.arriba}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {p.foto && <img src={p.foto} alt="" />}
              <div className={s.nombre}>
                <b>{p.nombre}</b>
                <span>{pesos((p.precio + (g?.recargo ?? 0)) * l.cantidad)}</span>
              </div>
              <div className={s.cantidad}>
                <button type="button" onClick={() => cantidad(i, l.cantidad - 1)} aria-label={l.cantidad === 1 ? `Sacar ${p.nombre}` : `Un ${p.nombre} menos`}>−</button>
                <b aria-live="polite">{l.cantidad}</b>
                <button type="button" disabled={l.cantidad >= Math.min(p.stock ?? 20, 20)} onClick={() => cantidad(i, l.cantidad + 1)} aria-label={`Un ${p.nombre} más`}>+</button>
              </div>
            </div>
            {p.llevaGuarnicion && (
              <select
                className={l.guarnicionId === null ? s.pendiente : ""}
                value={l.guarnicionId ?? ""}
                onChange={(e) => cambiar(i, { guarnicionId: e.target.value === "sin" ? "sin" : Number(e.target.value), opciones: [] })}
                aria-label={`Guarnición de ${p.nombre}`}
              >
                <option value="" disabled>Elegí la guarnición</option>
                {carta.guarniciones.map((x) => <option key={x.id} value={x.id}>Con {x.nombre.toLowerCase()}{x.recargo ? ` (+ ${pesos(x.recargo)})` : ""}</option>)}
                <option value="sin">Sin guarnición</option>
              </select>
            )}
            {!!g?.opciones.length && (
              <div className={s.chips}>
                {g.opciones.map((o) => (
                  <button key={o} type="button" aria-pressed={l.opciones.includes(o)} onClick={() => cambiar(i, { opciones: l.opciones.includes(o) ? l.opciones.filter((x) => x !== o) : [...l.opciones, o] })}>{o}</button>
                ))}
              </div>
            )}
            {l.nota && <small className={s.nota}>“{l.nota}”</small>}
          </div>
        );
      })}

      <button type="button" className={chat.agregar} aria-expanded={agregando || !vivas.length} onClick={() => setAgregando(!agregando)}>{agregando ? "Listo, no agrego más" : vivas.length ? "+ Agregar algo más" : "Elegí qué querés pedir"}</button>
      {(agregando || !vivas.length) && <MenuHoy lista={carta.platos} empezarEn={vivas.length && !hayBebida ? "Bebidas" : ""} cantidades={cantidades} alElegir={sumar} />}

      {abierto ? <small className={s.nota}>Se suma a tu pedido N.º {abierto.id}, que el mostrador todavía no aceptó.{abierto.pago === "transferencia" ? " Si ya transferiste, mandá solo la diferencia." : ""}</small> : <>
      <h3>¿Cómo lo querés?</h3>
      <div className={s.chips}>
        {lugares.map((x) => <button key={x.k} type="button" aria-pressed={entrega === x.k} disabled={!!x.no} onClick={() => { elegido.entrega = x.k; setEntrega(x.k); }}>{x.t}</button>)}
      </div>
      {lugares.filter((x) => x.no).map((x) => <small key={x.k} className={s.nota}>{x.no}</small>)}
      {entrega === "mesa" && <small className={s.nota}>Una vez que llegues, escaneá el QR de tu mesa así te llevamos el pedido.</small>}
      {entrega === "envio" && <input value={direccion} onChange={(e) => setDireccion(e.target.value)} maxLength={160} placeholder="Tu dirección" aria-label="Tu dirección" autoComplete="street-address" />}
      </>}

      {haySopa && (
        <>
          <div className={s.sopa}>
            <span>Sopa {entrega === "retiro" ? "" : "(sin cargo)"}</span>
            <div className={s.cantidad}>
              <button type="button" disabled={sopa < 1} onClick={() => setSopas(sopa - 1)} aria-label="Una sopa menos">−</button>
              <b aria-live="polite">{sopa}</b>
              <button type="button" disabled={sopa >= comidas} onClick={() => setSopas(sopa + 1)} aria-label="Una sopa más">+</button>
            </div>
          </div>
          {sopa > 0 && entrega === "retiro" && (
            <div className={s.chips}>
              <button type="button" aria-pressed={traeBol === true} onClick={() => setTraeBol(true)}>Traigo mi bol</button>
              <button type="button" aria-pressed={traeBol === false} onClick={() => setTraeBol(false)}>En bandeja{carta.sopa.precioBandeja ? ` + ${pesos(carta.sopa.precioBandeja)}` : ""}</button>
            </div>
          )}
        </>
      )}

      {abierto ? null : entrega === "mesa" ? (
        <small className={s.nota}>En el local pagás al final.</small>
      ) : (
        <>
          <h3>¿Cómo pagás?</h3>
          <div className={s.chips}>
            <button type="button" aria-pressed={pago === "efectivo"} onClick={() => { elegido.pago = "efectivo"; setPago("efectivo"); }}>Efectivo</button>
            {carta.transferencia && <button type="button" aria-pressed={pago === "transferencia"} onClick={() => { elegido.pago = "transferencia"; setPago("transferencia"); }}>Transferencia</button>}
          </div>
          {pago === "transferencia" && <small className={s.nota}>Al mandarlo te mostramos el alias y el botón para enviar el comprobante.</small>}
        </>
      )}

      <div className={s.total}><span>{abierto ? "Agregás" : "Total"}{entrega === "envio" && !abierto && carta.envioPrecio ? " con envío" : ""}</span><b>{pesos(total)}</b></div>
      {abierto && <div className={s.nuevoTotal}><span>Total de tu pedido</span><b>{pesos(abierto.total + total)}</b></div>}
      {error && <p className={s.error} role="alert">{error}</p>}
      <button type="button" className={s.mandar} disabled={(!!falta && !sinGuarnicion) || enviando || !vivas.length} onClick={tocar}>{enviando ? "Mandando…" : falta || (abierto ? "Sumar a mi pedido" : "Mandar pedido")}</button>
    </div>
  );
}
