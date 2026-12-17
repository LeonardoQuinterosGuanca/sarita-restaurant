"use client";

import { useState } from "react";
import { leerMenu } from "@/lib/menuTexto";
import { api, fotoAutomatica, json, pesos } from "./api";
import s from "./admin.module.css";

type Borrador = {
  clave: number;
  nombre: string;
  descripcion: string;
  precio: string;
  llevaGuarnicion: boolean;
  stock: string; // "" = todavía sin responder, "sin" = sin límite
};
type Progreso = { nombre: string; estado: "buscando" | "lista" | "sin_foto"; foto?: string };

const RAPIDAS = ["5", "10", "15", "20", "30"];

export default function MenuDelDia({ cerrar, listo }: { cerrar: () => void; listo: () => void }) {
  const [paso, setPaso] = useState<"pegar" | "revisar" | "fotos">("pegar");
  const [texto, setTexto] = useState("");
  const [platos, setPlatos] = useState<Borrador[]>([]);
  const [dudas, setDudas] = useState<string[]>([]);
  const [reemplazar, setReemplazar] = useState(true);
  const [buscarFotos, setBuscarFotos] = useState(true);
  const [todos, setTodos] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [progreso, setProgreso] = useState<Progreso[]>([]);

  function leer() {
    const r = leerMenu(texto);
    setPlatos(
      r.platos.map((p, i) => ({
        clave: i,
        nombre: p.nombre,
        descripcion: p.descripcion,
        precio: String(p.precio),
        llevaGuarnicion: p.llevaGuarnicion,
        stock: p.stock === null ? "" : String(p.stock),
      })),
    );
    setDudas(r.dudas);
    setError(r.platos.length === 0 ? "No encontré platos con precio. Revisá que cada plato tenga su precio, por ejemplo: Milanesa con guar $ 9.300" : "");
    if (r.platos.length) setPaso("revisar");
  }

  const cambiar = (clave: number, d: Partial<Borrador>) => setPlatos((ps) => ps.map((p) => (p.clave === clave ? { ...p, ...d } : p)));
  const faltan = platos.filter((p) => p.stock === "").length;

  async function publicar() {
    setGuardando(true);
    setError("");
    try {
      const { ids } = await api<{ ids: number[] }>(
        "/api/admin/menu-del-dia",
        json("POST", {
          reemplazar,
          platos: platos.map((p) => ({
            nombre: p.nombre,
            descripcion: p.descripcion,
            precio: p.precio,
            stock: p.stock === "sin" ? null : p.stock,
            lleva_guarnicion: p.llevaGuarnicion,
          })),
        }),
      );
      if (!buscarFotos) return listo();
      setPaso("fotos");
      setProgreso(platos.map((p) => ({ nombre: p.nombre, estado: "buscando" })));
      // De a uno, para no saturar el buscador gratuito.
      for (const [i, id] of ids.entries()) {
        let r: Awaited<ReturnType<typeof fotoAutomatica>> = null;
        try {
          r = await fotoAutomatica(id, platos[i].nombre);
        } catch {
          r = null;
        }
        setProgreso((pr) => pr.map((x, j) => (j === i ? { ...x, estado: r ? "lista" : "sin_foto", foto: r?.foto } : x)));
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setGuardando(false);
    }
  }

  const terminado = paso === "fotos" && progreso.every((p) => p.estado !== "buscando");

  return (
    <>
      <div className={s.velo} onClick={guardando ? undefined : cerrar} aria-hidden="true" />
      <div className={`${s.modal} ${s.modalAncho}`} role="dialog" aria-modal="true" aria-label="Cargar menú del día">
        <div className={s.fila}>
          <h2 className={s.h2}>Menú del día</h2>
          {!guardando && <button className={`${s.btn} ${s.btnChico}`} onClick={cerrar}>Cerrar</button>}
        </div>

        {paso === "pegar" && (
          <>
            <Burbuja>
              ¡Hola! Pegá acá el menú tal como lo mandás por WhatsApp. Yo leo los platos, los precios y cuáles van{" "}
              <b>con guarnición</b>. Después te pregunto lo que me falte.
            </Burbuja>
            <textarea
              className={s.textoMenu}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder={"Buenos días!!!\n● Pastel de papa con ensalada $ 9.000\n~ Milanesa con guar. $ 9.300"}
              aria-label="Texto del menú"
            />
            {error && <p className={s.error} role="alert">{error}</p>}
            <button className={`${s.btn} ${s.btnNegro}`} disabled={texto.trim().length < 5} onClick={leer}>
              Leer menú
            </button>
          </>
        )}

        {paso === "revisar" && (
          <>
            <Burbuja>
              Encontré <b>{platos.length} platos</b>.{" "}
              {faltan > 0 ? (
                <>¿Cuántas porciones hay de cada uno? Me faltan <b>{faltan}</b>.</>
              ) : (
                <>Ya tengo todo. Revisá y tocá <b>Publicar</b>.</>
              )}
              {dudas.length > 0 && (
                <>
                  <br />
                  Estas líneas no las entendí (si son platos, ponelas a mano después):
                  <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>{dudas.map((d) => <li key={d}>{d}</li>)}</ul>
                </>
              )}
            </Burbuja>

            <div className={s.todosIgual}>
              <span>Misma cantidad para todos:</span>
              <input inputMode="numeric" value={todos} onChange={(e) => setTodos(e.target.value.replace(/\D/g, ""))} placeholder="Ej.: 15" aria-label="Cantidad para todos" />
              <button className={`${s.btn} ${s.btnChico}`} disabled={!todos} onClick={() => setPlatos((ps) => ps.map((p) => ({ ...p, stock: todos })))}>
                Aplicar
              </button>
            </div>

            {platos.map((p, i) => (
              <div key={p.clave} className={`${s.borrador} ${p.stock === "" ? s.borradorFalta : ""}`} style={{ animationDelay: `${i * 50}ms` }}>
                <div className={s.borradorFila}>
                  <input className={s.inpNombre} value={p.nombre} onChange={(e) => cambiar(p.clave, { nombre: e.target.value })} aria-label="Nombre" />
                  <label className={s.inpPrecio}>
                    $
                    <input inputMode="numeric" value={p.precio} onChange={(e) => cambiar(p.clave, { precio: e.target.value.replace(/\D/g, "") })} aria-label={`Precio de ${p.nombre}`} />
                  </label>
                  <button className={`${s.btn} ${s.btnChico} ${s.btnPeligro}`} onClick={() => setPlatos((ps) => ps.filter((x) => x.clave !== p.clave))} aria-label={`Quitar ${p.nombre}`}>
                    ✕
                  </button>
                </div>
                <input className={s.inpDesc} value={p.descripcion} onChange={(e) => cambiar(p.clave, { descripcion: e.target.value })} placeholder="Descripción (opcional)" aria-label="Descripción" />
                <div className={s.borradorFila}>
                  <div className={s.pestanas}>
                    <button type="button" aria-pressed={p.llevaGuarnicion} className={`${s.pestana} ${p.llevaGuarnicion ? s.pestanaOn : ""}`} onClick={() => cambiar(p.clave, { llevaGuarnicion: true })}>
                      Con guarnición
                    </button>
                    <button type="button" aria-pressed={!p.llevaGuarnicion} className={`${s.pestana} ${!p.llevaGuarnicion ? s.pestanaOn : ""}`} onClick={() => cambiar(p.clave, { llevaGuarnicion: false })}>
                      Sin guarnición
                    </button>
                  </div>
                </div>
                <div className={s.borradorFila} role="group" aria-label={`Porciones de ${p.nombre}`}>
                  <span className={s.preguntaStock}>{p.stock === "" ? "¿Cuántas porciones?" : "Porciones:"}</span>
                  {RAPIDAS.map((n) => (
                    <button key={n} type="button" className={`${s.chipStock} ${p.stock === n ? s.chipStockOn : ""}`} onClick={() => cambiar(p.clave, { stock: n })}>
                      {n}
                    </button>
                  ))}
                  <input
                    className={s.inpStock}
                    inputMode="numeric"
                    value={p.stock === "sin" || RAPIDAS.includes(p.stock) ? "" : p.stock}
                    onChange={(e) => cambiar(p.clave, { stock: e.target.value.replace(/\D/g, "") })}
                    placeholder="Otra"
                    aria-label="Otra cantidad"
                  />
                  <button type="button" className={`${s.chipStock} ${p.stock === "sin" ? s.chipStockOn : ""}`} onClick={() => cambiar(p.clave, { stock: "sin" })}>
                    Sin límite
                  </button>
                </div>
              </div>
            ))}

            <label className={s.check}>
              <input type="checkbox" checked={reemplazar} onChange={(e) => setReemplazar(e.target.checked)} />
              Reemplazar los platos de antes (las bebidas quedan)
            </label>
            <label className={s.check}>
              <input type="checkbox" checked={buscarFotos} onChange={(e) => setBuscarFotos(e.target.checked)} />
              Buscar fotos parecidas automáticamente
            </label>
            {error && <p className={s.error} role="alert">{error}</p>}
            <div style={{ display: "flex", gap: 8 }}>
              <button className={s.btn} onClick={() => setPaso("pegar")} style={{ flex: 1 }} disabled={guardando}>Volver</button>
              <button className={`${s.btn} ${s.btnNegro}`} style={{ flex: 2 }} disabled={faltan > 0 || platos.length === 0 || guardando} onClick={publicar}>
                {guardando ? "Publicando…" : faltan > 0 ? `Faltan ${faltan} cantidades` : `Publicar ${platos.length} platos`}
              </button>
            </div>
          </>
        )}

        {paso === "fotos" && (
          <>
            <Burbuja>
              {terminado ? (
                <>¡Listo! El menú ya está en la carta. Si alguna foto no te gusta, cambiala con <b>Editar → Buscar foto</b>.</>
              ) : (
                <>Menú publicado. Ahora busco fotos parecidas…</>
              )}
            </Burbuja>
            <div className={s.gridProgreso}>
              {progreso.map((p, i) => (
                <div key={i} className={s.progresoItem} style={{ animationDelay: `${i * 60}ms` }}>
                  {p.foto ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/fotos/${p.foto}`} alt="" className={s.progresoFoto} />
                  ) : (
                    <div className={`${s.progresoFoto} ${p.estado === "buscando" ? s.brillando : ""}`}>
                      {p.estado === "sin_foto" ? "Sin foto" : ""}
                    </div>
                  )}
                  <span>{p.nombre}</span>
                </div>
              ))}
            </div>
            {error && <p className={s.error} role="alert">{error}</p>}
            <button className={`${s.btn} ${s.btnNegro}`} disabled={!terminado} onClick={listo}>
              {terminado ? "Ver la carta" : "Buscando fotos…"}
            </button>
          </>
        )}
        {paso === "revisar" && platos.length > 0 && (
          <p className={s.sub} style={{ margin: 0 }}>
            Total del menú: {platos.length} platos · desde {pesos(Math.min(...platos.map((p) => Number(p.precio) || 0)))}
          </p>
        )}
      </div>
    </>
  );
}

function Burbuja({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.asistente}>
      <div className={s.avatar} aria-hidden="true">S</div>
      <div className={s.burbuja}>{children}</div>
    </div>
  );
}
