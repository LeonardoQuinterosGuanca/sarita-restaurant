"use client";

import { useCallback, useEffect, useState } from "react";
import s from "./ingreso.module.css";

type Paso = "inicio" | "hablar" | "wa" | "espera" | "nombre" | "listo" | "mostrador" | "pendiente" | "entrar" | "codigo";

type Verif = { id: string; codigo: string; texto: string; link: string | null };

const TELEFONO_LOCAL = process.env.NEXT_PUBLIC_TELEFONO_LOCAL ?? "";
const ES_DEV = process.env.NODE_ENV !== "production";
// Verificación automática por WhatsApp (API de Meta). Apagada: el mostrador confirma a los clientes.
const VERIF_WA = process.env.NEXT_PUBLIC_VERIFICACION_WHATSAPP === "1";
const TEL_LINDO = TELEFONO_LOCAL ? `${TELEFONO_LOCAL.slice(3, 6)} ${TELEFONO_LOCAL.slice(6, 9)}-${TELEFONO_LOCAL.slice(9)}` : "";

const progreso: Record<Paso, [string, number]> = {
  inicio: ["", 0],
  hablar: ["Ayuda", 20],
  wa: ["1 de 2", 35],
  espera: ["1 de 2", 60],
  nombre: ["2 de 2", 90],
  listo: ["Listo", 100],
  mostrador: ["1 de 1", 60],
  pendiente: ["Listo", 100],
  entrar: ["1 de 1", 60],
  codigo: ["1 de 1", 60],
};

const ayuda: Record<Paso, string> = {
  inicio:
    'Si es tu primera vez, tocá "Crear mi cuenta". Si ya te registraste, tocá "Ya tengo cuenta". También podés hablar con una persona.',
  hablar: "Podés llamarnos, mandarnos un audio o, si estás en el local, pedirle al mozo. Como te quede más cómodo.",
  wa: "Tocá el botón claro. Se abre WhatsApp con un mensaje ya escrito. Solo tocá la flechita de Enviar y volvé a esta pantalla.",
  espera:
    'Estamos esperando que llegue tu mensaje. Si no se abrió WhatsApp, tocá "Abrir WhatsApp otra vez". La pantalla avanza sola.',
  nombre: 'Escribí tu nombre, como te gusta que te digan. Después tocá "Crear mi cuenta".',
  listo: 'Ya está todo. Tocá "Ver la carta y pedir" para elegir tu comida.',
  mostrador: "Escribí tu nombre, tu celular y una contraseña que te resulte fácil de recordar. Con tu número y esa contraseña entrás desde cualquier celular.",
  pendiente: 'Tu cuenta ya funciona. Tocá "Ver la carta y pedir".',
  entrar: 'Escribí tu número de celular y tu contraseña. Si no te la acordás, tocá "Olvidé mi contraseña".',
  codigo: "Llamanos y pedí un código para entrar. Escribí tu número, el código que te dictamos y una contraseña nueva.",
};

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: string }).error ?? "Algo salió mal. Probá de nuevo.");
  return data as T;
}

function Check({ size = 28 }: { size?: number }) {
  return (
    <svg className={s.trazo} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={size > 60 ? 1.4 : 2.6} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M7 12.5l3.2 3.2L17 9" />
    </svg>
  );
}

export default function Ingreso() {
  const [paso, setPaso] = useState<Paso>("inicio");
  const [verif, setVerif] = useState<Verif | null>(null);
  const [telMask, setTelMask] = useState("");
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [vencida, setVencida] = useState(false);
  const [ayudaAbierta, setAyudaAbierta] = useState(false);
  const [simTel, setSimTel] = useState("387 512 3456");
  // Vino a escribirnos por WhatsApp: primero verifica su número.
  const [quiereWA, setQuiereWA] = useState(false);
  const [quiereChat, setQuiereChat] = useState(false);
  const [codigoIngreso, setCodigoIngreso] = useState("");
  const [clave, setClave] = useState("");
  const [verClave, setVerClave] = useState(false);

  const ir = (p: Paso) => {
    setError("");
    setAyudaAbierta(false);
    setClave("");
    setVerClave(false);
    setPaso(p);
  };

  // Si ya tiene sesión, lo saludamos y lo llevamos a la carta.
  useEffect(() => {
    api<{ cliente: { nombre: string | null } | null }>("/api/sesion")
      .then((r) => {
        if (r.cliente) window.location.replace("/pedir");
        else if (new URLSearchParams(window.location.search).has("wa") && VERIF_WA) setQuiereWA(true);
        else if (new URLSearchParams(window.location.search).has("chat")) setQuiereChat(true);
      })
      .catch(() => {});
  }, []);

  const empezarWhatsApp = useCallback(async (nuevo = false) => {
    ir("wa");
    setVencida(false);
    if (verif && !vencida && !nuevo) return;
    try {
      setCargando(true);
      setVerif(await api<Verif>("/api/verificacion", { method: "POST", body: "{}" }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, [verif, vencida]);

  const terminar = useCallback(
    async (nom?: string) => {
      if (!verif) return;
      setCargando(true);
      setError("");
      try {
        await api(`/api/verificacion/${verif.id}/completar`, {
          method: "POST",
          body: JSON.stringify({ nombre: nom }),
        });
        ir("listo");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setCargando(false);
      }
    },
    [verif],
  );

  // Mientras espera, pregunta cada 2,5 s si llegó el mensaje.
  useEffect(() => {
    if (paso !== "espera" || !verif) return;
    let activo = true;
    const t = setInterval(async () => {
      try {
        const r = await api<{
          estado: string;
          telefono?: string;
          necesitaNombre?: boolean;
          bloqueada?: boolean;
          nombre?: string | null;
        }>(`/api/verificacion/${verif.id}`);
        if (!activo) return;
        if (r.estado === "vencida" || r.estado === "no_existe") {
          setVencida(true);
          clearInterval(t);
        } else if (r.estado === "confirmada") {
          clearInterval(t);
          if (r.bloqueada) {
            setError("Esta cuenta está suspendida. Llamanos al local y lo resolvemos.");
            return;
          }
          setTelMask(r.telefono ?? "");
          if (r.necesitaNombre) ir("nombre");
          else {
            setNombre(r.nombre ?? "");
            void terminar();
          }
        }
      } catch {
        /* sin conexión: reintenta en la próxima vuelta */
      }
    }, 2500);
    return () => {
      activo = false;
      clearInterval(t);
    };
  }, [paso, verif, terminar]);

  // Crear la cuenta, entrar o elegir contraseña nueva: los tres mandan datos y abren la sesión.
  async function enviar(url: string, datos: Record<string, string>, alTerminar: () => void) {
    if (cargando) return;
    setCargando(true);
    setError("");
    try {
      await api(url, { method: "POST", body: JSON.stringify(datos) });
      alTerminar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }
  const aLaCarta = () => window.location.replace("/pedir");

  async function simular() {
    if (!verif) return;
    const digitos = simTel.replace(/\D/g, "");
    await api("/api/dev/simular-whatsapp", {
      method: "POST",
      body: JSON.stringify({ desde: "549" + digitos.slice(-10), texto: verif.texto }),
    }).catch((e) => setError((e as Error).message));
  }

  const [pasoTxt, pct] = progreso[paso];
  const primerNombre = nombre.trim().split(" ")[0];

  return (
    <main className={s.pantalla}>
      <div className={s.brillo} aria-hidden="true" />

      {paso !== "inicio" && (
        <div className={s.barra}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className={s.barraLogo} src="/logo-letras.png" alt="Sarita" />
          <div className={s.progreso} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={s.progresoLleno} style={{ width: `${pct}%` }} />
          </div>
          <span className={s.pasoTxt}>{pasoTxt}</span>
        </div>
      )}

      {paso === "inicio" && (
        <section className={s.paso} style={{ paddingTop: 34 }}>
          <div className={`${s.logoGrande} ${s.a1}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-letras.png" alt="Sarita Restaurant" />
          </div>
          <div className={`${s.vapor} ${s.a2}`} aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <svg key={i} width="14" height="30" viewBox="0 0 14 30">
                <path d="M7 28c-6-6 6-10 0-16s4-8 0-11" fill="none" stroke="#CFCAC0" strokeWidth="2" strokeLinecap="round" />
              </svg>
            ))}
          </div>
          <h1 className={`${s.titulo} ${s.tituloGrande} ${s.a2}`} style={{ textAlign: "center" }}>
            Bienvenido a <i>Sarita</i>
          </h1>
          <p className={`${s.texto} ${s.a3}`} style={{ textAlign: "center" }}>
            ¿Cómo querés hacer tu pedido?
          </p>
          {quiereWA && (
            <div className={`${s.aviso} ${s.a3}`}>
              Para escribirnos por WhatsApp, primero confirmamos tu número. Es gratis y lleva un minuto.
            </div>
          )}
          {quiereChat && (
            <div className={`${s.aviso} ${s.a3}`}>Para chatear o hablar con Sarita solo necesitás una cuenta: tu nombre, tu celular y una contraseña.</div>
          )}
          <div className={`${s.abajo} ${s.a4}`}>
            <button type="button" className={`${s.btn} ${s.pri}`} onClick={() => (VERIF_WA ? void empezarWhatsApp() : ir("mostrador"))}>
              {VERIF_WA ? (quiereWA ? "Confirmar mi número" : "Pedir con mi celular") : "Crear mi cuenta"}
            </button>
            {!VERIF_WA && (
              <button type="button" className={`${s.btn} ${s.sec}`} onClick={() => ir("entrar")}>
                Ya tengo cuenta
              </button>
            )}
            <button type="button" className={VERIF_WA ? `${s.btn} ${s.sec}` : s.lnk} onClick={() => ir("hablar")}>
              Prefiero hablar con una persona
            </button>
          </div>
        </section>
      )}

      {paso === "hablar" && (
        <section className={s.paso}>
          <h1 className={`${s.titulo} ${s.a1}`}>Te atendemos como prefieras</h1>
          <a className={`${s.btn} ${s.pri} ${s.a2}`} href={TELEFONO_LOCAL ? `tel:+${TELEFONO_LOCAL}` : undefined}>
            Llamar al restaurante
          </a>
          {VERIF_WA && <button
            type="button"
            className={`${s.btn} ${s.sec} ${s.a3}`}
            onClick={() => {
              setQuiereWA(true);
              void empezarWhatsApp();
            }}
          >
            Mandar un audio por WhatsApp
          </button>}
          {VERIF_WA && <p className={`${s.texto} ${s.a3}`} style={{ fontSize: 14, marginTop: -6 }}>
            Por WhatsApp primero confirmamos tu número (lleva un minuto). Llamar no necesita nada.
          </p>}
          <p className={`${s.texto} ${s.a4}`}>Si estás en el local, levantá la mano y el mozo te atiende.</p>
          <button type="button" className={`${s.lnk} ${s.a5}`} onClick={() => ir("inicio")}>
            Volver
          </button>
        </section>
      )}

      {paso === "wa" && (
        <section className={s.paso}>
          <h1 className={`${s.titulo} ${s.a1}`}>Confirmá tu número con WhatsApp</h1>
          <p className={`${s.texto} ${s.a2}`}>
            Se abre WhatsApp con este mensaje <b>ya escrito</b>. Vos solo tocás <b>Enviar</b>.
          </p>
          <div className={`${s.chat} ${s.a3}`}>
            <div className={s.escribiendo} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            {verif && <div className={s.burbuja}>{verif.texto}</div>}
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={`${s.abajo} ${s.a4}`}>
            {verif?.link ? (
              <a className={`${s.btn} ${s.pri}`} href={verif.link} target="_blank" rel="noreferrer" onClick={() => ir("espera")}>
                Abrir WhatsApp y enviar
              </a>
            ) : (
              <button type="button" className={`${s.btn} ${s.pri}`} disabled={cargando || !verif} onClick={() => ir("espera")}>
                {cargando ? "Preparando…" : "Abrir WhatsApp y enviar"}
              </button>
            )}
            <button type="button" className={s.lnk} onClick={() => ir("mostrador")}>
              No uso WhatsApp
            </button>
          </div>
        </section>
      )}

      {paso === "espera" && (
        <section className={`${s.paso} ${s.centro}`}>
          <div className={`${s.radar} ${s.a1}`} aria-hidden="true">
            <div className={s.radarCodigo}>{verif?.codigo}</div>
          </div>
          <h1 className={`${s.titulo} ${s.a2}`}>{vencida ? "El código venció" : "Esperando tu mensaje…"}</h1>
          <p className={`${s.texto} ${s.a3}`} aria-live="polite">
            {vencida ? "Pasaron más de 10 minutos. Pedí un código nuevo." : "Cuando lo envíes, volvé acá. Esta pantalla avanza sola."}
          </p>
          {error && <p className={s.error} role="alert">{error}</p>}
          {ES_DEV && verif && !vencida && (
            <div className={s.simulador}>
              <span>Solo para pruebas en la PC: simular que llegó el WhatsApp desde este número</span>
              <input className={s.inp} value={simTel} onChange={(e) => setSimTel(e.target.value)} aria-label="Número para la prueba" />
              <button type="button" className={`${s.btn} ${s.sec}`} style={{ minHeight: 48, fontSize: 16 }} onClick={simular}>
                Simular mensaje recibido
              </button>
            </div>
          )}
          <div className={`${s.abajo} ${s.a4}`}>
            {vencida ? (
              <button type="button" className={`${s.btn} ${s.pri}`} onClick={() => void empezarWhatsApp(true)}>
                Pedir un código nuevo
              </button>
            ) : verif?.link ? (
              <a className={`${s.btn} ${s.sec}`} href={verif.link} target="_blank" rel="noreferrer">
                Abrir WhatsApp otra vez
              </a>
            ) : null}
            <button type="button" className={s.lnk} onClick={() => ir("mostrador")}>
              No me funciona
            </button>
          </div>
        </section>
      )}

      {paso === "nombre" && (
        <section className={s.paso}>
          <div className={`${s.confirmado} ${s.a1}`}>
            <Check />
            <span>Número confirmado · {telMask}</span>
          </div>
          <h1 className={`${s.titulo} ${s.a2}`} style={{ marginTop: 8 }}>¿Cómo te llamás?</h1>
          <p className={`${s.texto} ${s.a3}`}>Así te saludamos y en el mostrador saben de quién es el pedido.</p>
          <label className={`${s.label} ${s.a3}`} htmlFor="nombre">Nombre</label>
          <input id="nombre" className={`${s.inp} ${s.a4}`} autoComplete="given-name" placeholder="Ej.: Rosa"
            value={nombre} onChange={(e) => setNombre(e.target.value)} />
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={`${s.abajo} ${s.a5}`}>
            <button type="button" className={`${s.btn} ${s.pri}`} disabled={cargando} onClick={() => terminar(nombre)}>
              {cargando ? "Creando…" : "Crear mi cuenta"}
            </button>
          </div>
        </section>
      )}

      {paso === "mostrador" && (
        <form className={s.paso} onSubmit={(e) => { e.preventDefault(); void enviar("/api/cuenta-mostrador", { telefono, nombre, clave }, () => ir("pendiente")); }}>
          <h1 className={`${s.titulo} ${s.a1}`}>Creá tu cuenta</h1>
          <p className={`${s.texto} ${s.a2}`}>Ya podés pedir enseguida. La primera vez te contactamos para confirmar que sos vos.</p>
          <label className={`${s.label} ${s.a2}`} htmlFor="nom2">Nombre</label>
          <input id="nom2" className={`${s.inp} ${s.a3}`} autoComplete="given-name" placeholder="Ej.: Carlos"
            value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <label className={`${s.label} ${s.a2}`} htmlFor="tel">Número de celular</label>
          <input id="tel" name="telefono" className={`${s.inp} ${s.a3}`} type="tel" inputMode="numeric" autoComplete="username"
            placeholder="387 512 3456" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          <label className={`${s.label} ${s.a3}`} htmlFor="cl1">Elegí una contraseña</label>
          <div className={`${s.claveCaja} ${s.a4}`}>
            <input id="cl1" name="clave" className={s.inp} type={verClave ? "text" : "password"} autoComplete="new-password" autoCapitalize="none"
              placeholder="6 letras o números" maxLength={72} value={clave} onChange={(e) => setClave(e.target.value)} />
            <button type="button" onClick={() => setVerClave(!verClave)} aria-label={verClave ? "Ocultar la contraseña" : "Ver la contraseña"}>
              {verClave ? "Ocultar" : "Ver"}
            </button>
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={`${s.abajo} ${s.a5}`}>
            <button type="submit" className={`${s.btn} ${s.pri}`} disabled={cargando}>
              {cargando ? "Creando…" : "Crear mi cuenta"}
            </button>
            <button type="button" className={s.lnk} onClick={() => ir("entrar")}>Ya tengo cuenta</button>
            <button type="button" className={s.lnk} onClick={() => (VERIF_WA ? void empezarWhatsApp() : ir("inicio"))}>Volver</button>
          </div>
        </form>
      )}

      {paso === "entrar" && (
        <form className={s.paso} onSubmit={(e) => { e.preventDefault(); void enviar("/api/ingreso", { telefono, clave }, aLaCarta); }}>
          <h1 className={`${s.titulo} ${s.a1}`}>Entrar a mi cuenta</h1>
          <label className={`${s.label} ${s.a2}`} htmlFor="tel2">Número de celular</label>
          <input id="tel2" name="telefono" className={`${s.inp} ${s.a3}`} type="tel" inputMode="numeric" autoComplete="username"
            placeholder="387 512 3456" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          <label className={`${s.label} ${s.a3}`} htmlFor="cl2">Contraseña</label>
          <div className={`${s.claveCaja} ${s.a4}`}>
            <input id="cl2" name="clave" className={s.inp} type={verClave ? "text" : "password"} autoComplete="current-password" autoCapitalize="none"
              placeholder="Tu contraseña" maxLength={72} value={clave} onChange={(e) => setClave(e.target.value)} />
            <button type="button" onClick={() => setVerClave(!verClave)} aria-label={verClave ? "Ocultar la contraseña" : "Ver la contraseña"}>
              {verClave ? "Ocultar" : "Ver"}
            </button>
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={`${s.abajo} ${s.a5}`}>
            <button type="submit" className={`${s.btn} ${s.pri}`} disabled={cargando}>
              {cargando ? "Entrando…" : "Entrar"}
            </button>
            <button type="button" className={s.lnk} onClick={() => ir("codigo")}>Olvidé mi contraseña</button>
            <button type="button" className={s.lnk} onClick={() => ir("inicio")}>Volver</button>
          </div>
        </form>
      )}

      {paso === "codigo" && (
        <form className={s.paso} onSubmit={(e) => { e.preventDefault(); void enviar("/api/ingreso-codigo", { telefono, codigo: codigoIngreso, clave }, aLaCarta); }}>
          <h1 className={`${s.titulo} ${s.a1}`}>Olvidé mi contraseña</h1>
          <p className={`${s.texto} ${s.a2}`}>
            Llamanos{TEL_LINDO ? <> al <a href={`tel:+${TELEFONO_LOCAL}`} style={{ color: "inherit", fontWeight: 700 }}>{TEL_LINDO}</a></> : null} y
            te damos un código. Con ese código elegís una contraseña nueva.
          </p>
          <label className={`${s.label} ${s.a2}`} htmlFor="tel3">Número de celular</label>
          <input id="tel3" name="telefono" className={`${s.inp} ${s.a3}`} type="tel" inputMode="numeric" autoComplete="username"
            placeholder="387 512 3456" value={telefono} onChange={(e) => setTelefono(e.target.value)} />
          <label className={`${s.label} ${s.a3}`} htmlFor="cod">Código de 6 números</label>
          <input id="cod" className={`${s.inp} ${s.a4}`} inputMode="numeric" autoComplete="one-time-code" maxLength={7}
            placeholder="123456" value={codigoIngreso} onChange={(e) => setCodigoIngreso(e.target.value.replace(/\D/g, ""))}
            style={{ letterSpacing: "0.3em", fontSize: 26 }} />
          <label className={`${s.label} ${s.a3}`} htmlFor="cl3">Contraseña nueva</label>
          <div className={`${s.claveCaja} ${s.a4}`}>
            <input id="cl3" name="clave" className={s.inp} type={verClave ? "text" : "password"} autoComplete="new-password" autoCapitalize="none"
              placeholder="6 letras o números" maxLength={72} value={clave} onChange={(e) => setClave(e.target.value)} />
            <button type="button" onClick={() => setVerClave(!verClave)} aria-label={verClave ? "Ocultar la contraseña" : "Ver la contraseña"}>
              {verClave ? "Ocultar" : "Ver"}
            </button>
          </div>
          {error && <p className={s.error} role="alert">{error}</p>}
          <div className={`${s.abajo} ${s.a5}`}>
            <button type="submit" className={`${s.btn} ${s.pri}`} disabled={cargando || codigoIngreso.length !== 6}>
              {cargando ? "Guardando…" : "Guardar y entrar"}
            </button>
            <button type="button" className={s.lnk} onClick={() => ir("entrar")}>Volver</button>
          </div>
        </form>
      )}

      {(paso === "listo" || paso === "pendiente") && (
        <section className={`${s.paso} ${s.centro}`} style={{ paddingTop: 40 }}>
          {paso === "listo" && (
            <span className={s.a1} style={{ color: "#E8E6E1" }}>
              <Check size={120} />
            </span>
          )}
          <h1 className={`${s.titulo} ${s.tituloGrande} ${s.a2}`}>
            ¡Listo{primerNombre ? <>, <i>{primerNombre}</i></> : null}!
          </h1>
          <p className={`${s.texto} ${s.a3}`}>
            {paso === "listo"
              ? "Tu cuenta quedó creada. La próxima vez entrás directo, sin contraseñas ni códigos."
              : "Tu cuenta está creada. Desde otro celular entrás con tu número y tu contraseña."}
          </p>
          {paso === "pendiente" && (
            <div className={`${s.aviso} ${s.a4}`}>
              Ya le avisamos al local para que confirme tu cuenta. Mientras tanto podés pedir para retirar.
            </div>
          )}
          <div className={`${s.abajo} ${s.a4}`}>
            <a className={`${s.btn} ${s.pri}`} href="/pedir">Ver la carta y pedir</a>
            {quiereWA && paso === "listo" && TELEFONO_LOCAL && (
              <a className={`${s.btn} ${s.sec}`} href={`https://wa.me/${TELEFONO_LOCAL}`} target="_blank" rel="noreferrer">
                Ahora sí: escribinos por WhatsApp
              </a>
            )}
          </div>
        </section>
      )}

      {!ayudaAbierta && (
        <button type="button" className={s.ayudaBtn} onClick={() => setAyudaAbierta(true)}>
          <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4" />
            <path d="M12 17.5h.01" />
          </svg>
          ¿Te ayudo?
        </button>
      )}

      {ayudaAbierta && (
        <>
          <div className={s.velo} onClick={() => setAyudaAbierta(false)} aria-hidden="true" />
          <div className={s.hoja} role="dialog" aria-modal="true" aria-label="Ayuda">
            <div className={s.hojaTira} />
            <p className={s.hojaTitulo}>Te explico este paso</p>
            <p className={s.hojaTexto}>{ayuda[paso]}</p>
            {TELEFONO_LOCAL && (
              <a className={`${s.btn} ${s.hojaOscuro}`} href={`tel:+${TELEFONO_LOCAL}`}>Prefiero que me llamen</a>
            )}
            <button type="button" className={`${s.btn} ${s.hojaClaro}`} onClick={() => setAyudaAbierta(false)} autoFocus>
              Entendido
            </button>
          </div>
        </>
      )}
    </main>
  );
}
