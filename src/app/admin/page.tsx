"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, json, pesos } from "./api";
import BuscarFoto from "./BuscarFoto";
import MenuDelDia from "./MenuDelDia";
import Ajustes from "./Ajustes";
import AjustesChat from "./AjustesChat";
import AjustesLocal from "./AjustesLocal";
import Chats from "./Chats";
import Clientes from "./Clientes";
import Facturacion from "./Facturacion";
import Mesas from "./Mesas";
import Pedidos from "./Pedidos";
import s from "./admin.module.css";

type Plato = {
  id: number;
  nombre: string;
  descripcion: string;
  categoria: string;
  precio: number;
  stock: number | null;
  foto: string | null;
  foto_credito: string | null;
  lleva_guarnicion: number;
  activo: number;
  orden: number;
};
type Guarnicion = { id: number; nombre: string; recargo: number; activo: number; orden: number; opciones: string[] };

export default function Admin() {
  const [admin, setAdmin] = useState<boolean | null>(null);
  useEffect(() => {
    api<{ admin: boolean }>("/api/admin/sesion").then((r) => setAdmin(r.admin));
  }, []);
  if (admin === null) return <div className={s.fondo} />;
  return admin ? <Panel salir={() => setAdmin(false)} /> : <Login entrar={() => setAdmin(true)} />;
}

function Login({ entrar }: { entrar: () => void }) {
  const [clave, setClave] = useState("");
  const [error, setError] = useState("");
  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    try {
      await api("/api/admin/login", json("POST", { clave }));
      entrar();
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <div className={s.fondo}>
      <form className={s.login} onSubmit={enviar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-letras.png" alt="Sarita" style={{ width: 170, alignSelf: "center", filter: "invert(1)" }} />
        <h1 className={s.h2} style={{ textAlign: "center" }}>Espacio dueño</h1>
        <label className={s.campo}>
          Clave
          <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <button className={`${s.btn} ${s.btnNegro}`} type="submit">Entrar</button>
      </form>
    </div>
  );
}

type Pestana = "pedidos" | "mesas" | "platos" | "bebidas" | "facturacion" | "chats" | "clientes" | "ajustes";
// Primero lo que se usa todo el día.
const PESTANAS: [Pestana, string][] = [
  ["pedidos", "Pedidos"], ["mesas", "Mesas"], ["platos", "Platos"], ["bebidas", "Bebidas"],
  ["facturacion", "Facturación"], ["chats", "Chats"], ["clientes", "Clientes"], ["ajustes", "Ajustes"],
];

function Panel({ salir }: { salir: () => void }) {
  const [pestana, setPestana] = useState<Pestana>("pedidos");
  const [chatCon, setChatCon] = useState<{ id: number; nombre: string | null; telefono: string } | null>(null);
  const [nuevos, setNuevos] = useState(0);
  const [porConfirmar, setPorConfirmar] = useState(0);
  const [esperan, setEsperan] = useState(0);
  const [menuDia, setMenuDia] = useState(false);
  const [platos, setPlatos] = useState<Plato[]>([]);
  const [guarniciones, setGuarniciones] = useState<Guarnicion[]>([]);
  const [editPlato, setEditPlato] = useState<Partial<Plato> | null>(null);
  const [editGuar, setEditGuar] = useState<Partial<Guarnicion> | null>(null);

  const cargar = useCallback(
    () =>
      Promise.all([
        api<{ platos: Plato[] }>("/api/admin/platos"),
        api<{ guarniciones: Guarnicion[] }>("/api/admin/guarniciones"),
      ]).then(([p, g]) => {
        setPlatos(p.platos);
        setGuarniciones(g.guarniciones);
      }),
    [],
  );
  useEffect(() => {
    Promise.all([
      api<{ platos: Plato[] }>("/api/admin/platos"),
      api<{ guarniciones: Guarnicion[] }>("/api/admin/guarniciones"),
    ]).then(([p, g]) => {
      setPlatos(p.platos);
      setGuarniciones(g.guarniciones);
    });
  }, []);

  const avisos: Partial<Record<Pestana, number>> = { pedidos: nuevos, chats: esperan, clientes: porConfirmar };
  const escribirA = useCallback((c: { id: number; nombre: string | null; telefono: string }) => {
    setChatCon({ ...c }); // copia nueva: abre el chat aunque sea el mismo cliente de antes
    setPestana("chats");
  }, []);
  const categorias = [...new Set(["Menú del día", "Minutas", "Platos principales", "Postres", "Bebidas", ...platos.map((p) => p.categoria)])];
  const enBebidas = pestana === "bebidas";
  const grupos = [...new Set(platos.map((p) => p.categoria))].filter((c) => (c === "Bebidas") === enBebidas);

  async function stock(id: number, cambio: number) {
    await api(`/api/admin/platos/${id}/stock`, json("POST", { cambio }));
    void cargar();
  }
  async function alternar(p: Plato) {
    await api(`/api/admin/platos/${p.id}`, json("PATCH", { ...p, activo: !p.activo }));
    void cargar();
  }
  async function guarnicion(p: Plato) {
    await api(`/api/admin/platos/${p.id}`, json("PATCH", { ...p, activo: !!p.activo, lleva_guarnicion: !p.lleva_guarnicion }));
    void cargar();
  }
  async function borrar(p: Plato) {
    if (!confirm(`¿Borrar "${p.nombre}" de la carta?`)) return;
    await api(`/api/admin/platos/${p.id}`, { method: "DELETE" });
    void cargar();
  }
  async function borrarG(g: Guarnicion) {
    if (!confirm(`¿Borrar la guarnición "${g.nombre}"?`)) return;
    await api(`/api/admin/guarniciones/${g.id}`, { method: "DELETE" });
    void cargar();
  }
  async function borrarTodos() {
    if (!confirm("¿Borrar TODOS los platos de la carta? Las bebidas quedan. Esto no se puede deshacer.")) return;
    const r = await api<{ borrados: number }>("/api/admin/platos/todos", { method: "DELETE" });
    alert(`Se borraron ${r.borrados} platos.`);
    void cargar();
  }
  async function cerrar() {
    await api("/api/admin/logout", { method: "POST" });
    salir();
  }

  return (
    <div className={s.fondo}>
      <header className={s.cabecera}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-letras.png" alt="Sarita" />
        <span className={s.cabeceraTitulo}>Espacio dueño</span>
        <Link className={s.btn} href="/">Ver la página</Link>
        <button className={s.btn} onClick={cerrar}>Salir</button>
      </header>
      <main className={s.contenido}>
        <div className={s.pestanas} role="tablist">
          {PESTANAS.map(([k, titulo]) => (
            <button key={k} role="tab" aria-selected={pestana === k} className={`${s.pestana} ${pestana === k ? s.pestanaOn : ""}`} onClick={() => setPestana(k)}>
              {titulo} {!!avisos[k] && <span className={s.globo}>{avisos[k]}</span>}
            </button>
          ))}
        </div>

        {/* Pedidos queda montado (oculto) para seguir avisando cuando llegan pedidos nuevos. */}
        <div style={{ display: pestana === "pedidos" ? "flex" : "none", flexDirection: "column", gap: 16 }}>
          <Pedidos alCambiarNuevos={setNuevos} escribirA={escribirA} />
        </div>

        {pestana === "mesas" && <Mesas irAPedidos={() => setPestana("pedidos")} />}
        {pestana === "facturacion" && <Facturacion />}

        <Clientes visible={pestana === "clientes"} alCambiar={setPorConfirmar} escribirA={escribirA} />

        <Chats visible={pestana === "chats"} alCambiarEspera={setEsperan} chatCon={chatCon} />

        {(pestana === "platos" || enBebidas) && (
          <>
            <div className={s.fila}>
              <h2 className={s.h2}>{enBebidas ? "Bebidas" : "Platos"}</h2>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {!enBebidas && (
                  <button className={`${s.btn} ${s.btnMagia}`} onClick={() => setMenuDia(true)}>
                    ✦ Cargar menú del día
                  </button>
                )}
                <button className={`${s.btn} ${s.btnNegro}`} onClick={() => setEditPlato({ categoria: enBebidas ? "Bebidas" : "Menú del día", activo: 1, lleva_guarnicion: 0 })}>
                  {enBebidas ? "+ Nueva bebida" : "+ Nuevo plato"}
                </button>
                {!enBebidas && (
                  <button className={`${s.btn} ${s.btnPeligro}`} onClick={borrarTodos}>
                    Borrar todos los platos
                  </button>
                )}
              </div>
            </div>
            {grupos.map((cat) => (
              <section key={cat} className={s.grillaPlatos}>
                {!enBebidas && <p className={s.categoria}>{cat}</p>}
                {platos.filter((p) => p.categoria === cat).map((p, i) => (
                  <div key={p.id} className={`${s.tarjeta} ${p.activo ? "" : s.inactivo}`} style={{ animationDelay: `${i * 40}ms` }}>
                    {p.foto ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className={s.miniFoto} src={`/api/fotos/${p.foto}`} alt="" />
                    ) : (
                      <div className={s.miniFoto}>Sin foto</div>
                    )}
                    <div className={s.info}>
                      <div className={s.nombre}>{p.nombre}</div>
                      <div className={s.sub}>
                        {pesos(p.precio)}
                        {!p.activo ? " · oculto" : ""}
                      </div>
                      {!enBebidas && (
                        <label className={s.checkGuar}>
                          <input type="checkbox" checked={!!p.lleva_guarnicion} onChange={() => void guarnicion(p)} /> Lleva guarnición
                        </label>
                      )}
                    </div>
                    <div className={s.stock} aria-label={`Stock de ${p.nombre}`}>
                      {p.stock === null ? (
                        <span className={s.chip} style={{ background: "#E8F0E6", color: "#2F5B2A" }}>Sin límite</span>
                      ) : (
                        <>
                          <button className={`${s.btn} ${s.btnChico}`} onClick={() => stock(p.id, -1)} aria-label="Restar uno">−</button>
                          <span className={s.stockNum} style={{ color: p.stock === 0 ? "#8A2318" : p.stock <= 3 ? "#7A4A0E" : undefined }}>
                            {p.stock === 0 ? "Agotado" : `${p.stock} u.`}
                          </span>
                          <button className={`${s.btn} ${s.btnChico}`} onClick={() => stock(p.id, 1)} aria-label="Sumar uno">+</button>
                        </>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button className={`${s.btn} ${s.btnChico}`} onClick={() => alternar(p)}>{p.activo ? "Ocultar" : "Mostrar"}</button>
                      <button className={`${s.btn} ${s.btnChico}`} onClick={() => setEditPlato(p)}>Editar</button>
                      <button className={`${s.btn} ${s.btnChico} ${s.btnPeligro}`} onClick={() => borrar(p)} aria-label={`Borrar ${p.nombre}`}>Borrar</button>
                    </div>
                  </div>
                ))}
              </section>
            ))}
          </>
        )}

        {pestana === "platos" && (
          <section className={s.grillaPlatos} aria-label="Guarniciones">
            <div className={`${s.fila} ${s.todoAncho}`}>
              <h2 className={s.h2}>Guarniciones</h2>
              <button className={`${s.btn} ${s.btnNegro}`} onClick={() => setEditGuar({ recargo: 0, activo: 1, opciones: [] })}>
                + Nueva guarnición
              </button>
            </div>
            <p className={`${s.sub} ${s.todoAncho}`} style={{ margin: 0 }}>
              Salen en los platos que tienen marcado “Lleva guarnición”. El recargo se suma al precio del plato. Con 0 la guarnición va incluida. Las opciones permiten que el cliente elija (por ejemplo, qué lleva la ensalada).
            </p>
            {guarniciones.map((g, i) => (
              <div key={g.id} className={`${s.tarjeta} ${g.activo ? "" : s.inactivo}`} style={{ animationDelay: `${i * 40}ms` }}>
                <div className={s.info}>
                  <div className={s.nombre}>{g.nombre}</div>
                  <div className={s.sub}>
                    {g.recargo === 0 ? "Incluida" : `+ ${pesos(g.recargo)}`}
                    {g.opciones.length ? ` · ${g.opciones.join(", ")}` : ""}
                    {!g.activo ? " · oculta" : ""}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button className={`${s.btn} ${s.btnChico}`} onClick={() => setEditGuar(g)}>Editar</button>
                  <button className={`${s.btn} ${s.btnChico} ${s.btnPeligro}`} onClick={() => borrarG(g)}>Borrar</button>
                </div>
              </div>
            ))}
          </section>
        )}

        {pestana === "ajustes" && (
          <>
            <h2 className={s.h2}>Ajustes</h2>
            <div className={s.grillaAjustes}>
              <AjustesLocal />
              <Ajustes />
              <AjustesChat />
            </div>
          </>
        )}

      </main>

      {editPlato && (
        <FormPlato inicial={editPlato} categorias={categorias} cerrar={() => setEditPlato(null)} guardado={() => { setEditPlato(null); void cargar(); }} />
      )}
      {menuDia && (
        <MenuDelDia cerrar={() => setMenuDia(false)} listo={() => { setMenuDia(false); void cargar(); }} />
      )}
      {editGuar && (
        <FormGuarnicion inicial={editGuar} cerrar={() => setEditGuar(null)} guardado={() => { setEditGuar(null); void cargar(); }} />
      )}
    </div>
  );
}

function FormPlato({ inicial, categorias, cerrar, guardado }: {
  inicial: Partial<Plato>; categorias: string[]; cerrar: () => void; guardado: () => void;
}) {
  const [f, setF] = useState({
    nombre: inicial.nombre ?? "",
    descripcion: inicial.descripcion ?? "",
    categoria: inicial.categoria ?? "",
    precio: inicial.precio?.toString() ?? "",
    stock: inicial.stock?.toString() ?? "",
    foto: inicial.foto ?? null,
    foto_credito: inicial.foto_credito ?? null,
    lleva_guarnicion: !!inicial.lleva_guarnicion,
    activo: inicial.activo !== 0,
    orden: inicial.orden ?? 0,
  });
  const [error, setError] = useState("");
  const [subiendo, setSubiendo] = useState(false);

  async function subirFoto(file: File) {
    setSubiendo(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("foto", file);
      const r = await api<{ foto: string }>("/api/admin/fotos", { method: "POST", body: fd });
      setF((x) => ({ ...x, foto: r.foto, foto_credito: null }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubiendo(false);
    }
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    try {
      const body = { ...f, stock: f.stock.trim() === "" ? null : f.stock };
      if (inicial.id) await api(`/api/admin/platos/${inicial.id}`, json("PATCH", body));
      else await api("/api/admin/platos", json("POST", body));
      guardado();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <div className={s.velo} onClick={cerrar} aria-hidden="true" />
      <form className={s.modal} onSubmit={guardar} role="dialog" aria-modal="true" aria-label="Plato">
        <h2 className={s.h2}>{inicial.id ? "Editar" : "Nuevo"} plato o bebida</h2>
        {f.foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={s.fotoPrevia} src={`/api/fotos/${f.foto}`} alt="Foto del plato" />
        ) : (
          <div className={s.fotoPrevia} style={{ display: "flex", alignItems: "center", justifyContent: "center", color: "#5F5B54" }}>Sin foto</div>
        )}
        <label className={s.campo}>
          {subiendo ? "Subiendo foto…" : "Foto (JPG, PNG o WEBP, hasta 5 MB)"}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && subirFoto(e.target.files[0])} />
        </label>
        {f.foto_credito && <p className={s.ayudaCampo} style={{ margin: 0 }}>{f.foto_credito}</p>}
        <BuscarFoto inicial={f.nombre} elegir={(foto, credito) => setF((x) => ({ ...x, foto, foto_credito: credito }))} />
        {f.foto && <button type="button" className={`${s.btn} ${s.btnPeligro}`} onClick={() => setF({ ...f, foto: null, foto_credito: null })}>Quitar foto</button>}
        <label className={s.campo}>
          Nombre
          <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej.: Colita de cuadril" />
        </label>
        <label className={s.campo}>
          Descripción <span className={s.ayudaCampo}>(opcional)</span>
          <input value={f.descripcion} onChange={(e) => setF({ ...f, descripcion: e.target.value })} placeholder="Ej.: A la parrilla, jugosa" />
        </label>
        <label className={s.campo}>
          Categoría
          <input list="categorias" value={f.categoria} onChange={(e) => setF({ ...f, categoria: e.target.value })} />
          <datalist id="categorias">{categorias.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label className={s.campo}>
          Precio en pesos
          <input inputMode="numeric" value={f.precio} onChange={(e) => setF({ ...f, precio: e.target.value.replace(/\D/g, "") })} placeholder="Ej.: 14000" />
        </label>
        <label className={s.campo}>
          Stock (porciones o unidades)
          <span className={s.ayudaCampo}>Dejalo vacío si no tiene límite.</span>
          <input inputMode="numeric" value={f.stock} onChange={(e) => setF({ ...f, stock: e.target.value.replace(/\D/g, "") })} placeholder="Sin límite" />
        </label>
        <div className={s.campo} role="group" aria-label="¿Lleva guarnición?">
          ¿Lleva guarnición?
          <span className={s.ayudaCampo}>Si elegís “Sí”, el cliente elige entre las guarniciones (o “sin guarnición”). Ej.: el estofado va en “No”.</span>
          <div className={s.pestanas}>
            <button type="button" aria-pressed={f.lleva_guarnicion} className={`${s.pestana} ${f.lleva_guarnicion ? s.pestanaOn : ""}`} onClick={() => setF({ ...f, lleva_guarnicion: true })}>
              Sí, a elección
            </button>
            <button type="button" aria-pressed={!f.lleva_guarnicion} className={`${s.pestana} ${!f.lleva_guarnicion ? s.pestanaOn : ""}`} onClick={() => setF({ ...f, lleva_guarnicion: false })}>
              No lleva
            </button>
          </div>
        </div>
        <label className={s.check}>
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />
          Mostrar en la carta
        </label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
          <button type="button" className={s.btn} onClick={cerrar} style={{ flex: 1 }}>Cancelar</button>
          <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ flex: 2 }} disabled={subiendo}>Guardar</button>
        </div>
      </form>
    </>
  );
}

function FormGuarnicion({ inicial, cerrar, guardado }: { inicial: Partial<Guarnicion>; cerrar: () => void; guardado: () => void }) {
  const [f, setF] = useState({
    nombre: inicial.nombre ?? "",
    recargo: inicial.recargo?.toString() ?? "0",
    opciones: (inicial.opciones ?? []).join(", "),
    activo: inicial.activo !== 0,
    orden: inicial.orden ?? 0,
  });
  const [error, setError] = useState("");

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const body = { ...f, opciones: f.opciones.split(",").map((o) => o.trim()).filter(Boolean) };
    try {
      if (inicial.id) await api(`/api/admin/guarniciones/${inicial.id}`, json("PATCH", body));
      else await api("/api/admin/guarniciones", json("POST", body));
      guardado();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <div className={s.velo} onClick={cerrar} aria-hidden="true" />
      <form className={s.modal} onSubmit={guardar} role="dialog" aria-modal="true" aria-label="Guarnición">
        <h2 className={s.h2}>{inicial.id ? "Editar" : "Nueva"} guarnición</h2>
        <label className={s.campo}>
          Nombre
          <input value={f.nombre} onChange={(e) => setF({ ...f, nombre: e.target.value })} placeholder="Ej.: Papas fritas" />
        </label>
        <label className={s.campo}>
          Recargo en pesos
          <span className={s.ayudaCampo}>Lo que se suma al plato. 0 = incluida sin costo extra.</span>
          <input inputMode="numeric" value={f.recargo} onChange={(e) => setF({ ...f, recargo: e.target.value.replace(/\D/g, "") })} />
        </label>
        <label className={s.campo}>
          Opciones para elegir <span className={s.ayudaCampo}>(opcional, separadas por coma)</span>
          <input value={f.opciones} onChange={(e) => setF({ ...f, opciones: e.target.value })} placeholder="Ej.: Lechuga, Tomate, Cebolla" />
        </label>
        <label className={s.check}>
          <input type="checkbox" checked={f.activo} onChange={(e) => setF({ ...f, activo: e.target.checked })} />
          Disponible hoy
        </label>
        {error && <p className={s.error} role="alert">{error}</p>}
        <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
          <button type="button" className={s.btn} onClick={cerrar} style={{ flex: 1 }}>Cancelar</button>
          <button type="submit" className={`${s.btn} ${s.btnNegro}`} style={{ flex: 2 }}>Guardar</button>
        </div>
      </form>
    </>
  );
}
