"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { filtrosDe, pasaFiltro } from "@/lib/filtros";
import BurbujaChat from "./BurbujaChat";
import HojaPlato, { paraEnviar, pesos, SIN_GUARNICION, type Guarnicion, type Linea, type Plato } from "./HojaPlato";
import SeguirPedido from "./SeguirPedido";
import s from "./carta.module.css";

type Cliente = { nombre: string | null; estado: "sin_confirmar" | "confirmada" | "frecuente"; telefono: string };
type PedidoDeMesa = { id: number; estado: string; total: number; sopas: number; items: string[] };
type Mesa = { numero: number; ahora: number; cerrada: number; pedidos: PedidoDeMesa[]; rechazados: number[]; asignados?: number[] };
const PASO: Record<string, string> = { nuevo: "El mostrador lo está revisando", en_cocina: "En la cocina", listo: "¡Listo! Ya te lo llevamos", entregado: "Servido" };
type Entrega = "mesa" | "retiro" | "envio";

// La foto del plato "vuela" hasta el botón Ver mi pedido.
function volarAlPedido() {
  const foto = document.querySelector<HTMLImageElement>('[role="dialog"] img');
  if (!foto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const r = foto.getBoundingClientRect();
  const v = document.createElement("img");
  v.src = foto.src;
  v.alt = "";
  v.className = s.volando;
  v.style.left = `${r.left + r.width / 2 - 70}px`;
  v.style.top = `${Math.max(r.top, 0) + Math.min(r.height, 260) / 2 - 70}px`;
  document.body.append(v);
  const x = innerWidth / 2 - (r.left + r.width / 2);
  const y = innerHeight - 50 - (Math.max(r.top, 0) + Math.min(r.height, 260) / 2);
  const fin = () => v.remove();
  v.animate(
    [
      { transform: "scale(1)", opacity: 1 },
      { transform: `translate(${x * 0.4}px, ${y * 0.3 - 70}px) scale(0.75) rotate(-12deg)`, opacity: 1, offset: 0.45 },
      { transform: `translate(${x}px, ${y}px) scale(0.12) rotate(10deg)`, opacity: 0.4 },
    ],
    { duration: 650, easing: "cubic-bezier(0.45, 0, 0.6, 1)" },
  ).finished.then(fin, fin);
  setTimeout(fin, 900); // por si el navegador frena la animación
}

// Con codigoMesa es la página de una mesa (la abre su QR): sin cuenta, y siempre para esa mesa.
export default function Carta({ codigoMesa }: { codigoMesa?: string }) {
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [platos, setPlatos] = useState<Plato[]>([]);
  const [guarniciones, setGuarniciones] = useState<Guarnicion[]>([]);
  const [grande, setGrande] = useState(false);
  const [entrega, setEntrega] = useState<Entrega>(codigoMesa ? "mesa" : "retiro");
  const [abierto, setAbierto] = useState<Plato | null>(null);
  const [carrito, setCarrito] = useState<Linea[]>([]);
  const [verCarrito, setVerCarrito] = useState(false);
  const [salto, setSalto] = useState(0);
  const [toast, setToast] = useState("");
  const [enviado, setEnviado] = useState<{ pedidoId: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  // Sopa al retirar: el dueño decide si hay y cuánto sale la bandeja.
  const [sopaCfg, setSopaCfg] = useState<{ activa: boolean; precioBandeja: number }>({ activa: false, precioBandeja: 0 });
  const [quiereSopa, setQuiereSopa] = useState<boolean | null>(null);
  const [cantSopa, setCantSopa] = useState(1);
  const [traeBol, setTraeBol] = useState<boolean | null>(null);
  const [filtro, setFiltro] = useState("Todo");
  const [mesa, setMesa] = useState<Mesa | null>(null);
  const [recibidos, setRecibidos] = useState<number[]>([]); // pidió desde su casa y ahora está en esta mesa
  const [terminada, setTerminada] = useState(false); // ya cobraron la mesa
  const desde = useRef(0);
  const claveCarrito = `sarita_carrito${codigoMesa ? `_${codigoMesa}` : ""}`;
  const [avisoMesa, setAvisoMesa] = useState("");
  const [envio, setEnvio] = useState({ precio: 0, transferencia: false });
  const [direccion, setDireccion] = useState("");
  const [pago, setPago] = useState<"efectivo" | "transferencia" | null>(null);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    // Los primeros QR abrían /pedir?mesa=código: siguen sirviendo.
    if (!codigoMesa && q.get("mesa")) return window.location.replace(`/mesa/${encodeURIComponent(q.get("mesa")!)}`);
    // Tocó un plato en la portada: se abre solo, aunque antes tenga que crear su cuenta.
    if (q.get("plato")) sessionStorage.setItem("sarita_plato", q.get("plato")!);
    const platoPedido = codigoMesa ? 0 : Number(sessionStorage.getItem("sarita_plato"));
    if (q.size) window.history.replaceState(null, "", window.location.pathname);
    if (codigoMesa) setTimeout(() => setGrande(localStorage.getItem("sarita_letra") === "grande"), 0);
    else     fetch("/api/sesion")
      .then((r) => r.json())
      .then((d: { cliente: Cliente | null }) => {
        if (!d.cliente) window.location.replace("/entrar");
        else if (sessionStorage.getItem("sarita_ir_chat")) {
          // Venía a chatear y recién creó su cuenta.
          const llamar = sessionStorage.getItem("sarita_ir_chat") === "llamada";
          sessionStorage.removeItem("sarita_ir_chat");
          window.location.replace(llamar ? "/llamada" : "/chat");
        }
        else {
          sessionStorage.removeItem("sarita_plato");
          setCliente(d.cliente);
          setDireccion(localStorage.getItem("sarita_direccion") ?? "");
          setGrande(localStorage.getItem("sarita_letra") === "grande");
        }
      });
    fetch("/api/carta")
      .then((r) => r.json())
      .then((d: { platos: Plato[]; guarniciones: Guarnicion[]; sopa: { activa: boolean; precioBandeja: number }; envioPrecio: number; transferencia: boolean }) => {
        setPlatos(d.platos);
        setGuarniciones(d.guarniciones);
        setSopaCfg(d.sopa);
        setEnvio({ precio: d.envioPrecio, transferencia: d.transferencia });
        if (platoPedido) setAbierto(d.platos.find((p) => p.id === platoPedido && p.stock !== 0) ?? null);
        // Lo que ya había elegido sigue ahí aunque pase por el chat.
        const antes = JSON.parse(sessionStorage.getItem(claveCarrito) ?? "[]") as Linea[];
        setCarrito(antes.flatMap((l) => {
          const plato = d.platos.find((p) => p.id === l.plato.id);
          return plato ? [{ ...l, plato }] : [];
        }));
        setListo(true);
      });
  }, [codigoMesa, claveCarrito]);

  useEffect(() => {
    if (listo) sessionStorage.setItem(claveCarrito, JSON.stringify(carrito));
  }, [carrito, listo, claveCarrito]);

  // La mesa: avisa que llegó y sigue sus pedidos.
  useEffect(() => {
    if (!codigoMesa) return;
    let vivo = true;
    const guardado = `sarita_mesa_${codigoMesa}`;
    const entrada = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    // Recién escaneó. Si solo se recargó la pantalla, no vuelve a ocupar la mesa.
    let escaneo = entrada?.type === "navigate" || !sessionStorage.getItem(guardado);
    desde.current = Number(sessionStorage.getItem(guardado)) || 0;
    const traer = async () => {
      if (document.hidden && !escaneo) return;
      const llego = escaneo;
      escaneo = false;
      const r = llego
        ? await fetch("/api/mesa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo: codigoMesa }) })
        : await fetch(`/api/mesa?codigo=${encodeURIComponent(codigoMesa)}`);
      const d = (await r.json()) as Mesa & { error?: string };
      if (!vivo) {
        if (d.asignados?.length) setRecibidos(d.asignados);
        return;
      }
      if (!r.ok) return setAvisoMesa(d.error ?? "No pudimos leer el QR. Escanealo de nuevo.");
      if (llego) {
        desde.current = d.ahora;
        sessionStorage.setItem(guardado, String(d.ahora));
      }
      if (d.asignados?.length) setRecibidos(d.asignados);
      setAvisoMesa("");
      setMesa(d);
      if (d.cerrada > desde.current) setTerminada(true);
    };
    const pedir = () => void traer().catch(() => vivo && setAvisoMesa("Sin conexión. Revisá internet: seguimos probando."));
    pedir();
    const t = setInterval(pedir, 6000);
    // El botón "atrás" del celular cierra lo que esté abierto, pero no saca de la mesa.
    window.history.pushState(null, "", window.location.href);
    const atras = () => {
      setAbierto(null);
      setVerCarrito(false);
      setEnviado(null);
      window.history.pushState(null, "", window.location.href);
    };
    window.addEventListener("popstate", atras);
    return () => {
      vivo = false;
      clearInterval(t);
      window.removeEventListener("popstate", atras);
    };
  }, [codigoMesa]);

  // Cuando el local confirma la cuenta, la pantalla se entera sola.
  const sinConfirmar = cliente?.estado === "sin_confirmar";
  useEffect(() => {
    if (!sinConfirmar) return;
    const t = setInterval(() => {
      fetch("/api/sesion")
        .then((r) => r.json())
        .then((d: { cliente: Cliente | null }) => {
          if (!d.cliente) window.location.replace("/entrar");
          else if (d.cliente.estado !== "sin_confirmar") setCliente(d.cliente);
        })
        .catch(() => {});
    }, 8000);
    return () => clearInterval(t);
  }, [sinConfirmar]);

  const filtros = useMemo(() => filtrosDe(platos), [platos]);
  const visibles = platos.filter((p) => pasaFiltro(p, filtro));
  const categorias = [...new Set(visibles.map((p) => p.categoria))];
  const enCarrito = (id: number) => carrito.filter((l) => l.plato.id === id).reduce((a, l) => a + l.cantidad, 0);
  const precioLinea = (l: Linea) => (l.plato.precio + (l.guarnicion?.recargo ?? 0)) * l.cantidad;
  const platosComida = carrito.filter((l) => l.plato.categoria !== "Bebidas").reduce((a, l) => a + l.cantidad, 0);
  const preguntaSopa = entrega !== "envio" && sopaCfg.activa && platosComida > 0;
  const sopas = preguntaSopa && quiereSopa ? Math.min(cantSopa, platosComida) : 0;
  const bandejas = entrega === "retiro" && sopas > 0 && traeBol === false ? sopas : 0;
  const costoBandejas = bandejas * sopaCfg.precioBandeja;
  const faltaSopa = preguntaSopa && (quiereSopa === null || (quiereSopa && entrega === "retiro" && traeBol === null));
  const faltaPago = entrega !== "mesa" && envio.transferencia && pago === null;
  const faltaDireccion = entrega === "envio" && direccion.trim().length < 5;
  const costoEnvio = entrega === "envio" ? envio.precio : 0;
  const total = carrito.reduce((a, l) => a + precioLinea(l), 0) + costoBandejas + costoEnvio;
  const unidades = carrito.reduce((a, l) => a + l.cantidad, 0);

  function alternarLetra() {
    const g = !grande;
    setGrande(g);
    localStorage.setItem("sarita_letra", g ? "grande" : "normal");
  }

  function agregar(l: Omit<Linea, "clave">) {
    volarAlPedido();
    setCarrito((c) => [...c, { ...l, clave: Date.now() + Math.random() }]);
    setAbierto(null);
    setSalto((n) => n + 1);
    setToast(`Agregado: ${l.cantidad} × ${l.plato.nombre}`);
    setTimeout(() => setToast(""), 2200);
  }

  async function enviar() {
    setEnviando(true);
    setError("");
    try {
      const r = await fetch("/api/pedidos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entrega,
          sopa: sopas > 0 ? { cantidad: sopas, traeBol: traeBol === true } : undefined,
          items: carrito.map(paraEnviar),
          mesaCodigo: codigoMesa,
          pago: pago ?? "efectivo",
          direccion,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error ?? "No se pudo enviar el pedido.");
      if (entrega === "envio") localStorage.setItem("sarita_direccion", direccion);
      setEnviado(d);
      setCarrito([]);
      setVerCarrito(false);
      setQuiereSopa(null);
      setTraeBol(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setEnviando(false);
    }
  }

  if (codigoMesa && (terminada || !mesa)) {
    return (
      <main className={s.pantalla}>
        {(terminada || avisoMesa) && (
          <section className={s.exito}>
            <h1 className={s.hojaTitulo}>{terminada ? "¡Gracias por venir!" : "Un momento"}</h1>
            <p className={s.finMesa} role="status">{terminada ? "Esta mesa ya se cobró. Si querés pedir de nuevo, escaneá otra vez el QR de la mesa." : avisoMesa}</p>
          </section>
        )}
      </main>
    );
  }
  if (!codigoMesa && !cliente) return <main className={s.pantalla} />;
  const primerNombre = cliente?.nombre?.split(" ")[0] ?? "";

  if (enviado) {
    return (
      <main className={`${s.pantalla} ${grande ? s.grande : ""}`}>
        <div className={s.brillo} aria-hidden="true" />
        <section className={s.exito}>
          <svg className={s.trazo} aria-hidden="true" width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="#E8E6E1" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M7 12.5l3.2 3.2L17 9" />
          </svg>
          <h1 className={s.hojaTitulo}>¡Pedido enviado{primerNombre && <>, <i>{primerNombre}</i></>}!</h1>
          <p style={{ margin: 0, fontSize: 18, lineHeight: 1.5, color: "#D9D5CC" }}>
            Pedido N.º {enviado.pedidoId} · {pesos(enviado.total)}
            <br />
            {mesa
              ? `Te lo llevamos a la mesa ${mesa.numero}.`
              : entrega === "mesa"
                ? null
                : cliente?.estado === "sin_confirmar"
                  ? "Te escribimos por el chat para confirmarlo."
                  : "El mostrador lo confirma en unos minutos."}
          </p>
          <SeguirPedido id={enviado.pedidoId} total={enviado.total} codigoMesa={codigoMesa} />
          {!codigoMesa && <BurbujaChat />}
          <button type="button" className={s.cta} style={{ justifyContent: "center", maxWidth: 360 }} onClick={() => { setEnviado(null); void fetch("/api/carta").then((r) => r.json()).then((d) => setPlatos(d.platos)); }}>
            {codigoMesa ? "Pedir algo más" : "Volver a la carta"}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className={`${s.pantalla} ${grande ? s.grande : ""}`}>
      <div className={s.brillo} aria-hidden="true" />
      {!codigoMesa && <BurbujaChat />}
      {toast && <div className={s.toast} role="status">{toast}</div>}

      <header className={s.cabecera}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-letras.png" alt="Sarita Restaurant" />
        <div className={s.hola}>
          {mesa ? <>Mesa <i>{mesa.numero}</i></> : <>Hola, <i>{primerNombre}</i></>}
          <small>¿Qué te preparamos hoy?</small>
        </div>
        <button type="button" className={`${s.botonA} ${grande ? s.botonAOn : ""}`} onClick={alternarLetra} aria-pressed={grande}>
          A+ Letra
        </button>
        {!codigoMesa && <button type="button" className={s.botonA} onClick={async () => { await fetch("/api/sesion", { method: "DELETE" }); window.location.replace("/"); }}>
          Salir
        </button>}
      </header>

      {cliente && <div className={s.entrega} role="group" aria-label="Dónde comés">
        {(
          [
            ["mesa", "Comer en el local", cliente.estado === "sin_confirmar"],
            ["retiro", "Paso a buscar", false],
            ["envio", "Envío a casa", cliente.estado !== "frecuente"],
          ] as const
        ).map(([valor, texto, bloqueado]) => (
          <button key={valor} type="button" aria-pressed={entrega === valor} disabled={bloqueado} onClick={() => setEntrega(valor)}>
            {texto}
          </button>
        ))}
      </div>}
      {avisoMesa && <div className={s.aviso} role="alert">{avisoMesa}</div>}
      {mesa && codigoMesa ? (
        <>
          <div className={s.avisoMesa}>
            {recibidos.length > 0
              ? <><b>¡Bienvenido! Tu pedido N.º {recibidos.join(" y N.º ")} ya está en la mesa {mesa.numero}.</b> Te lo llevamos ahí. Si querés, sumá algo más.</>
              : <><b>Estás en la mesa {mesa.numero}.</b> Pedí tranquilo, sin registrarte: te lo llevamos ahí y pagás al final.</>}
          </div>
          {mesa.rechazados.length > 0 && <div className={s.aviso} role="alert">No pudimos tomar el pedido N.º {mesa.rechazados.join(" ni el N.º ")}. Avisale al mozo y te ayuda.</div>}
          {mesa.pedidos.length > 0 && (
            <section className={s.enMesa} aria-label="Lo que pidió esta mesa" aria-live="polite">
              <h2>Lo que pidió esta mesa</h2>
              {mesa.pedidos.map((p) => (
                <p key={p.id}><b>N.º {p.id} · {PASO[p.estado]}</b>{p.items.join(", ")}{p.sopas > 0 ? `, ${p.sopas} ${p.sopas === 1 ? "sopa" : "sopas"}` : ""}</p>
              ))}
              <p className={s.enMesaTotal}><span>Hasta ahora</span><b>{pesos(mesa.pedidos.reduce((a, p) => a + p.total, 0))}</b></p>
            </section>
          )}
          {recibidos.length === 0 && <YaPedi codigo={codigoMesa} alEncontrar={(d) => { setMesa(d); setRecibidos(d.asignados ?? []); }} />}
        </>
      ) : entrega === "mesa" ? (
        <div className={s.aviso}>Pedí ahora y vení cuando quieras. Una vez que llegues, escaneá el QR de tu mesa así te llevamos el pedido.</div>
      ) : cliente?.estado === "sin_confirmar" ? (
        <div className={s.aviso}>Tu cuenta está por confirmar. Por ahora podés pedir para pasar a buscar, o en el local escaneando el QR de la mesa.</div>
      ) : null}

      <nav className={s.cats} aria-label="Filtrar la carta">
        {filtros.map((f) => (
          <button key={f} type="button" className={`${s.cat} ${filtro === f ? s.chipOn : ""}`} aria-pressed={filtro === f} onClick={() => setFiltro(f)}>
            {f}
          </button>
        ))}
      </nav>

      {categorias.map((c) => (
        <section key={`${filtro}-${c}`} className={s.seccion}>
          <h2 className={s.seccionTitulo}>{c}</h2>
          <div className={s.lista}>
            {visibles.filter((p) => p.categoria === c).map((p, i) => {
              const disponibles = p.stock === null ? null : p.stock - enCarrito(p.id);
              const agotado = disponibles !== null && disponibles <= 0;
              return (
                <button key={p.id} type="button" className={s.plato} style={{ animationDelay: `${i * 70}ms` }} disabled={agotado} onClick={() => setAbierto(p)}>
                  {p.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={s.foto} src={p.foto} alt="" />
                  ) : (
                    <span className={s.foto} aria-hidden="true">{p.nombre[0]}</span>
                  )}
                  <span className={s.platoInfo}>
                    <span className={s.platoNombre}>{p.nombre}</span>
                    {p.descripcion && <span className={s.platoDesc}>{p.descripcion}</span>}
                    {p.llevaGuarnicion && <span className={s.platoDesc}>Con guarnición a elección</span>}
                    <span className={s.platoPie}>
                      <span className={s.precio}>{pesos(p.precio)}</span>
                      {agotado ? (
                        <span className={`${s.badge} ${s.agotado}`}>Agotado</span>
                      ) : disponibles !== null && disponibles <= 5 ? (
                        <span className={`${s.badge} ${s.pocas}`}>{disponibles === 1 ? "¡Queda 1!" : `Quedan ${disponibles}`}</span>
                      ) : null}
                    </span>
                  </span>
                  {!agotado && <span className={s.mas} aria-hidden="true">+</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}

      {abierto && (
        <HojaPlato
          plato={abierto}
          guarniciones={guarniciones}
          maximo={abierto.stock === null ? 20 : Math.min(20, abierto.stock - enCarrito(abierto.id))}
          cerrar={() => setAbierto(null)}
          agregar={agregar}
        />
      )}

      {unidades > 0 && !verCarrito && (
        <div key={salto} className={`${s.barra} ${salto ? s.salta : ""}`}>
          <button type="button" className={s.cta} onClick={() => { setError(""); setVerCarrito(true); }}>
            <span><span className={s.contador}>{unidades}</span>Ver mi pedido</span>
            <span>{pesos(total)}</span>
          </button>
        </div>
      )}

      {verCarrito && (
        <>
          <div className={s.velo} onClick={() => setVerCarrito(false)} aria-hidden="true" />
          <div className={s.hoja} role="dialog" aria-modal="true" aria-label="Mi pedido">
            <div style={{ display: "flex", justifyContent: "center" }}><div className={s.tira} /></div>
            <div className={s.hojaCuerpo}>
              <h2 className={s.hojaTitulo}>Mi pedido</h2>
              <p className={s.bloqueTitulo} style={{ marginTop: 0 }}>
                {entrega === "mesa" ? (mesa ? `Para la mesa ${mesa.numero}` : "Para comer en el local") : entrega === "retiro" ? "Para retirar en Córdoba 613" : "Envío a domicilio"}
              </p>
              <div>
                {carrito.map((l) => (
                  <div key={l.clave} className={s.linea}>
                    <div className={s.lineaInfo}>
                      <b>{l.cantidad} × {l.plato.nombre}</b>
                      {l.guarnicion && (
                        <div className={s.lineaDet}>
                          {l.guarnicion.id === SIN_GUARNICION.id ? "Sin guarnición" : `Con ${l.guarnicion.nombre.toLowerCase()}`}
                          {l.opciones.length ? ` (${l.opciones.join(", ").toLowerCase()})` : ""}
                          {l.guarnicion.recargo ? ` · +${pesos(l.guarnicion.recargo)}` : ""}
                        </div>
                      )}
                      {l.nota && <div className={s.lineaDet}>“{l.nota}”</div>}
                      <div className={s.lineaDet}>{pesos(precioLinea(l))}</div>
                    </div>
                    <button type="button" className={s.quitar} onClick={() => setCarrito((c) => c.filter((x) => x.clave !== l.clave))}>
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
              {preguntaSopa && (
                <div className={s.sopaCaja}>
                  <p className={s.bloqueTitulo} style={{ margin: 0 }}>🍲 ¿Querés sopa?</p>
                  <div className={s.chips}>
                    <button type="button" className={`${s.chip} ${quiereSopa === false ? s.chipOn : ""}`} aria-pressed={quiereSopa === false} onClick={() => { setQuiereSopa(false); setTraeBol(null); }}>
                      No, gracias
                    </button>
                    <button type="button" className={`${s.chip} ${quiereSopa === true ? s.chipOn : ""}`} aria-pressed={quiereSopa === true} onClick={() => { setQuiereSopa(true); setCantSopa(platosComida); }}>
                      Sí, quiero sopa
                    </button>
                  </div>
                  {quiereSopa && (
                    <div className={s.sopaDetalle}>
                      {platosComida > 1 && (
                        <div className={s.cantidad} style={{ justifyContent: "flex-start", gap: 12 }}>
                          <span style={{ fontWeight: 600 }}>¿Cuántas?</span>
                          <button type="button" className={s.cantBtn} style={{ width: 44, height: 44 }} onClick={() => setCantSopa((c) => Math.max(1, c - 1))} disabled={sopas <= 1} aria-label="Una sopa menos">−</button>
                          <span className={s.cantNum} aria-live="polite">{sopas}</span>
                          <button type="button" className={s.cantBtn} style={{ width: 44, height: 44 }} onClick={() => setCantSopa((c) => Math.min(platosComida, c + 1))} disabled={sopas >= platosComida} aria-label="Una sopa más">+</button>
                        </div>
                      )}
                      {entrega === "retiro" && <p className={s.bloqueTitulo} style={{ margin: 0 }}>¿Traés tu bol?</p>}
                      {entrega === "retiro" && <div className={s.chips}>
                        <button type="button" className={`${s.chip} ${traeBol === true ? s.chipOn : ""}`} aria-pressed={traeBol === true} onClick={() => setTraeBol(true)}>
                          Sí, traigo mi bol
                        </button>
                        <button type="button" className={`${s.chip} ${traeBol === false ? s.chipOn : ""}`} aria-pressed={traeBol === false} onClick={() => setTraeBol(false)}>
                          No · {sopaCfg.precioBandeja > 0 ? `+ ${pesos(sopaCfg.precioBandeja)} la bandeja` : "bandeja sin cargo"}
                        </button>
                      </div>}
                    </div>
                  )}
                </div>
              )}
              {entrega === "envio" && (
                <label className={s.bloqueTitulo} style={{ display: "grid", gap: 8 }}>
                  ¿A qué dirección?
                  <input className={s.nota} style={{ minHeight: 52 }} maxLength={160} autoComplete="street-address" placeholder="Calle, número, piso y una referencia" value={direccion} onChange={(e) => setDireccion(e.target.value)} />
                </label>
              )}
              {entrega !== "mesa" && envio.transferencia && (
                <div style={{ display: "grid", gap: 8 }}>
                  <p className={s.bloqueTitulo} style={{ margin: 0 }}>¿Cómo pagás?</p>
                  <div className={s.chips}>
                    {(["efectivo", "transferencia"] as const).map((x) => (
                      <button key={x} type="button" className={`${s.chip} ${pago === x ? s.chipOn : ""}`} aria-pressed={pago === x} onClick={() => setPago(x)}>
                        {x === "efectivo" ? "Efectivo" : "Transferencia"}
                      </button>
                    ))}
                  </div>
                  {pago === "transferencia" && <p className={s.lineaDet} style={{ margin: 0 }}>Al enviar el pedido te mostramos los datos y a dónde mandar el comprobante.</p>}
                </div>
              )}
              {costoEnvio > 0 && (
                <div className={s.lineaDet} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>Envío a casa</span><span>{pesos(costoEnvio)}</span>
                </div>
              )}
              {costoBandejas > 0 && (
                <div className={s.lineaDet} style={{ display: "flex", justifyContent: "space-between" }}>
                  <span>{bandejas} {bandejas === 1 ? "bandeja" : "bandejas"} para la sopa</span>
                  <span>{pesos(costoBandejas)}</span>
                </div>
              )}
              <div className={s.total}><span>Total</span><span>{pesos(total)}</span></div>
              {error && <p className={s.error} role="alert">{error}</p>}
              <button type="button" className={s.cta} disabled={enviando || carrito.length === 0 || faltaSopa || faltaPago || faltaDireccion} onClick={enviar} style={{ justifyContent: "center" }}>
                {enviando ? "Enviando…" : faltaSopa ? (quiereSopa ? "Contanos si traés bol" : "Contanos si querés sopa") : faltaDireccion ? "Escribí la dirección" : faltaPago ? "Elegí cómo pagás" : "Enviar pedido"}
              </button>
              <button type="button" className={s.chip} onClick={() => setVerCarrito(false)} style={{ alignSelf: "center" }}>
                Seguir eligiendo
              </button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

// Pidió desde otro celular o navegador: trae ese pedido a la mesa.
function YaPedi({ codigo, alEncontrar }: { codigo: string; alEncontrar: (d: Mesa) => void }) {
  const [pedidoId, setPedidoId] = useState("");
  const [final, setFinal] = useState("");
  const [error, setError] = useState("");
  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const r = await fetch("/api/mesa", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ codigo, pedidoId: Number(pedidoId), final }) }).catch(() => null);
    const d = await r?.json().catch(() => null);
    if (r?.ok && d) alEncontrar(d);
    else setError(d?.error ?? "No se pudo. Probá de nuevo o avisale al mozo.");
  }
  return (
    <details className={s.yaPedi}>
      <summary>¿Ya pediste antes de venir?</summary>
      <form onSubmit={buscar}>
        <label>Número de pedido<input inputMode="numeric" required maxLength={8} value={pedidoId} onChange={(e) => setPedidoId(e.target.value.replace(/\D/g, ""))} /></label>
        <label>Últimos 4 números de tu teléfono<input inputMode="numeric" required minLength={4} maxLength={4} value={final} onChange={(e) => setFinal(e.target.value.replace(/\D/g, ""))} /></label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button type="submit" className={`${s.chip} ${s.chipOn}`}>Traerlo a esta mesa</button>
      </form>
    </details>
  );
}
