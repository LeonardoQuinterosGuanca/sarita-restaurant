"use client";

import { useEffect, useState } from "react";
import { filtrosDe, pasaFiltro } from "@/lib/filtros";
import s from "./presentacion.module.css";

type Plato = { id: number; nombre: string; descripcion: string; precio: number; stock: number | null; foto: string | null; fotoCredito: string | null; categoria: string };
type Local = { quienes: string; fotos: string[]; horario: string };

const TEL = process.env.NEXT_PUBLIC_TELEFONO_LOCAL ?? "5493872267800";
const TEL_LINDO = TEL.replace(/^549(\d{3})(\d{3})(\d+)$/, "$1 $2-$3");
const DIRECCION = "Córdoba 613, Salta Capital";
const MAPA = `https://maps.google.com/maps?q=${encodeURIComponent("Córdoba 613, Salta, Argentina")}&z=16&output=embed`;
const COMO_LLEGAR = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent("Córdoba 613, Salta, Argentina")}`;
const QUIENES = "Somos Sarita, un restaurante de comidas caseras en Salta. Todos los días cargamos el menú con lo que hay: elegís el plato, la guarnición y cómo lo querés. Podés comer acá, pasar a buscarlo o pedirlo desde tu casa.";
const pesos = (n: number) => "$ " + n.toLocaleString("es-AR");

export default function Presentacion() {
  const [platos, setPlatos] = useState<Plato[] | null>(null);
  const [local, setLocal] = useState<Local>({ quienes: "", fotos: [], horario: "" });
  const [conSesion, setConSesion] = useState(false);
  const [filtro, setFiltro] = useState("Todo");

  useEffect(() => {
    fetch("/api/carta").then((r) => r.json()).then((d: { platos: Plato[] }) => setPlatos(d.platos)).catch(() => setPlatos([]));
    fetch("/api/local").then((r) => r.json()).then(setLocal).catch(() => {});
    fetch("/api/sesion").then((r) => r.json()).then((d: { cliente: unknown }) => setConSesion(!!d.cliente)).catch(() => {});
  }, []);

  const carta = platos ?? [];
  const visibles = carta.filter((p) => pasaFiltro(p, filtro));
  // De fondo van las fotos del local. Mientras el dueño no suba ninguna, un plato del día.
  const fondo = local.fotos[0] ?? carta.find((p) => p.foto && p.categoria !== "Bebidas")?.foto;
  const creditos = [...new Set(carta.flatMap((p) => (p.fotoCredito ? [`${p.nombre}: ${p.fotoCredito}`] : [])))];

  return (
    <div className={s.pagina}>
      <div className={s.carga} aria-hidden="true">
        <b>Restaurante Sarita</b>
        <span>comida casera</span>
      </div>

      <header className={s.barra}>
        <a href="#inicio" className={s.marca}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-letras.png" alt="Sarita Restaurant" />
        </a>
        <nav aria-label="Secciones">
          <a href="#menu">Menú de hoy</a>
          <a href="#nosotros">Quiénes somos</a>
          <a href="#contacto">Contacto</a>
        </nav>
        <div className={s.accesos}>
          <a href="/admin" className={s.acceso}>Espacio dueño</a>
          <a href={conSesion ? "/pedir" : "/entrar"} className={s.acceso}>{conSesion ? "Mi cuenta" : "Entrar"}</a>
          <a href="/pedir" className={s.verde}>Hacer pedido</a>
        </div>
      </header>

      <main>
        <section id="inicio" className={s.portada}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {fondo && <img src={fondo} alt="" className={s.fondo} />}
          <div className={s.portadaTexto}>
            <h1><span>Comidas</span> <span>caseras</span></h1>
            <p>Elegí tu plato de hoy y pedilo en un minuto.</p>
            <div className={s.botones}>
              <a href="/pedir" className={s.verde}>Hacer mi pedido</a>
              <a href={`tel:+${TEL}`} className={s.claro}>Llamar</a>
            </div>
          </div>
          <div className={s.formas}>
            <h2>Tres formas de pedir</h2>
            <a href="/pedir">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2" width="12" height="20" rx="3" /><path d="M11 18h2" /></svg>
              <span><b>Desde la carta</b>Tocás los platos, ves el total y lo mandás.</span>
            </a>
            <a href="/chat">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z" /></svg>
              <span><b>Por el chat</b>Escribinos o mandá un audio. Contesta al instante.</span>
            </a>
            <a href="/llamada">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
              <span><b>Hablando</b>Preguntá en voz alta desde la página, sin escribir.</span>
            </a>
          </div>
        </section>

        <section id="menu" className={s.seccion}>
          <div className={`${s.encabezado} ${s.asoma}`}>
            <h2>El menú de hoy</h2>
            <div className={s.filtros} role="group" aria-label="Filtrar el menú">
              {filtrosDe(carta).map((f) => (
                <button key={f} type="button" aria-pressed={f === filtro} onClick={() => setFiltro(f)}>{f}</button>
              ))}
            </div>
          </div>
          {platos && !carta.length && <p className={s.texto}>Estamos preparando el menú de hoy. Fijate en un rato.</p>}
          <div className={s.platos} key={filtro}>
            {visibles.map((p, i) => (
              <a key={p.id} style={{ "--i": Math.min(i, 9) } as React.CSSProperties} href={`/pedir?plato=${p.id}`} className={p.stock === 0 ? s.agotado : undefined} aria-disabled={p.stock === 0 || undefined}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <div className={s.marco}>{p.foto ? <img src={p.foto} alt="" loading="lazy" /> : <i aria-hidden="true">{p.nombre[0]}</i>}</div>
                <b>{p.nombre}</b>
                {p.descripcion && <small>{p.descripcion}</small>}
                <span>{p.stock === 0 ? "Agotado" : pesos(p.precio)}<em>{p.stock === 0 ? "" : "Pedir"}</em></span>
              </a>
            ))}
          </div>
        </section>

        <section id="nosotros" className={`${s.seccion} ${s.clara}`}>
          <div className={`${s.nosotros} ${s.asoma}`}>
            <h2>Quiénes somos</h2>
            <p>{local.quienes || QUIENES}</p>
          </div>
          {local.fotos.length > 0 && (
            <div className={s.galeria} role="group" aria-label="Fotos del local" tabIndex={0}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {local.fotos.map((f) => <img key={f} src={f} alt="Sarita Restaurant por dentro" loading="lazy" />)}
            </div>
          )}
        </section>

        <section className={s.mapa} aria-label="Dónde estamos">
          <iframe title="Mapa: Córdoba 613, Salta" src={MAPA} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          <div>
            <h2>Dónde estamos</h2>
            <p>{DIRECCION}</p>
            <a href={COMO_LLEGAR} target="_blank" rel="noreferrer" className={s.verde}>Cómo llegar</a>
          </div>
        </section>
      </main>

      <footer id="contacto" className={s.pie}>
        <div className={`${s.columnas} ${s.asoma}`}>
          <div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-letras.png" alt="Sarita Restaurant" />
            <p>Comidas caseras</p>
          </div>
          <div>
            <h2>Contacto</h2>
            <p>{DIRECCION}</p>
            <p><a href={`tel:+${TEL}`}>{TEL_LINDO}</a></p>
            {local.horario && <p>{local.horario}</p>}
            <p><a href="/chat">Escribirnos por el chat</a></p>
          </div>
          <div>
            <h2>Accesos</h2>
            <p><a href={conSesion ? "/pedir" : "/entrar"}>{conSesion ? "Mi cuenta" : "Entrar o crear mi cuenta"}</a></p>
            <p><a href="/admin">Espacio dueño</a></p>
            <p><a href="/mozos">Espacio mozos</a></p>
          </div>
          <div className={s.pieBotones}>
            <a href="/pedir" className={s.verde}>Hacer pedido</a>
            <a href={`tel:+${TEL}`} className={s.claro}>Llamar</a>
          </div>
        </div>
        <div className={s.legal}>
          <a href="/privacidad">Política de privacidad</a>
          {creditos.length > 0 && (
            <details>
              <summary>Créditos de las fotos</summary>
              <p>Las fotos de los platos son ilustrativas, con licencia libre.</p>
              <ul>{creditos.map((x) => <li key={x}>{x}</li>)}</ul>
            </details>
          )}
        </div>
      </footer>
    </div>
  );
}
