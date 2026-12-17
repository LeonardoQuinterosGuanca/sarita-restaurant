import { db } from "./db";

export type Plato = {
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

export type Guarnicion = {
  id: number;
  nombre: string;
  recargo: number;
  activo: number;
  orden: number;
  opciones: string[];
};

// ---------- Lectura ----------

export function listarPlatos(soloActivos: boolean): Plato[] {
  return db
    .prepare(
      `SELECT * FROM platos WHERE archivado = 0 ${soloActivos ? "AND activo = 1" : ""} ORDER BY CASE categoria WHEN 'Menú del día' THEN 0 WHEN 'Minutas' THEN 1 WHEN 'Postres' THEN 3 WHEN 'Bebidas' THEN 4 ELSE 2 END, categoria, orden, nombre`,
    )
    .all() as Plato[];
}

export function listarGuarniciones(soloActivas: boolean): Guarnicion[] {
  const filas = db
    .prepare(`SELECT * FROM guarniciones ${soloActivas ? "WHERE activo = 1" : ""} ORDER BY orden, nombre`)
    .all() as Omit<Guarnicion, "opciones">[];
  const ops = db.prepare("SELECT guarnicion_id, nombre FROM guarnicion_opciones ORDER BY id").all() as {
    guarnicion_id: number;
    nombre: string;
  }[];
  return filas.map((g) => ({
    ...g,
    opciones: ops.filter((o) => o.guarnicion_id === g.id).map((o) => o.nombre),
  }));
}

// ---------- Validación de lo que manda el panel ----------

const texto = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[<>]/g, "").trim().slice(0, max) : "");
const entero = (v: unknown) => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isInteger(n) && n >= 0 && n <= 100_000_000 ? n : null;
};

export function validarPlato(b: Record<string, unknown>) {
  const nombre = texto(b.nombre, 60);
  const categoria = texto(b.categoria, 40);
  const precio = entero(b.precio);
  if (nombre.length < 2) return { error: "Poné el nombre del plato." };
  if (categoria.length < 2) return { error: "Elegí o escribí una categoría." };
  if (precio === null) return { error: "El precio tiene que ser un número sin puntos ni comas." };
  const stockCrudo = b.stock;
  const stock = stockCrudo === null || stockCrudo === "" || stockCrudo === undefined ? null : entero(stockCrudo);
  if (stockCrudo !== null && stockCrudo !== "" && stockCrudo !== undefined && stock === null) {
    return { error: "El stock tiene que ser un número entero (o vacío para sin límite)." };
  }
  const foto = typeof b.foto === "string" && /^[a-z0-9]+\.(jpg|png|webp)$/.test(b.foto) ? b.foto : null;
  return {
    datos: {
      nombre,
      descripcion: texto(b.descripcion, 200),
      categoria,
      precio,
      stock,
      foto,
      foto_credito: foto ? texto(b.foto_credito, 160) || null : null,
      lleva_guarnicion: b.lleva_guarnicion ? 1 : 0,
      activo: b.activo === false ? 0 : 1,
      orden: entero(b.orden) ?? 0,
    },
  };
}

export function validarGuarnicion(b: Record<string, unknown>) {
  const nombre = texto(b.nombre, 40);
  const recargo = entero(b.recargo ?? 0);
  if (nombre.length < 2) return { error: "Poné el nombre de la guarnición." };
  if (recargo === null) return { error: "El recargo tiene que ser un número (0 si no cobra extra)." };
  const opciones = (Array.isArray(b.opciones) ? b.opciones : [])
    .map((o) => texto(o, 30))
    .filter((o) => o.length > 0)
    .slice(0, 20);
  return {
    datos: { nombre, recargo, activo: b.activo === false ? 0 : 1, orden: entero(b.orden) ?? 0, opciones },
  };
}

// ---------- Escritura (solo panel del dueño) ----------

type DatosPlato = NonNullable<ReturnType<typeof validarPlato>["datos"]>;
type DatosGuarnicion = NonNullable<ReturnType<typeof validarGuarnicion>["datos"]>;

export function crearPlato(d: DatosPlato) {
  const r = db
    .prepare(
      `INSERT INTO platos (nombre, descripcion, categoria, precio, stock, foto, foto_credito, lleva_guarnicion, activo, orden)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(d.nombre, d.descripcion, d.categoria, d.precio, d.stock, d.foto, d.foto_credito, d.lleva_guarnicion, d.activo, d.orden);
  return Number(r.lastInsertRowid);
}

export function actualizarPlato(id: number, d: DatosPlato) {
  db.prepare(
    `UPDATE platos SET nombre=?, descripcion=?, categoria=?, precio=?, stock=?, foto=?, foto_credito=?, lleva_guarnicion=?, activo=?, orden=?
     WHERE id=?`,
  ).run(d.nombre, d.descripcion, d.categoria, d.precio, d.stock, d.foto, d.foto_credito, d.lleva_guarnicion, d.activo, d.orden, id);
}

export function borrarPlato(id: number) {
  const usado = db.prepare("SELECT 1 FROM pedido_items WHERE plato_id = ? LIMIT 1").get(id);
  // Si ya se vendió, se archiva (desaparece de todos lados) para no romper los pedidos viejos.
  if (usado) db.prepare("UPDATE platos SET activo = 0, archivado = 1 WHERE id = ?").run(id);
  else db.prepare("DELETE FROM platos WHERE id = ?").run(id);
}

export function ajustarStock(id: number, cambio: number) {
  db.prepare("UPDATE platos SET stock = MAX(0, stock + ?) WHERE id = ? AND stock IS NOT NULL").run(cambio, id);
}

function guardarOpciones(id: number, opciones: string[]) {
  db.prepare("DELETE FROM guarnicion_opciones WHERE guarnicion_id = ?").run(id);
  const ins = db.prepare("INSERT INTO guarnicion_opciones (guarnicion_id, nombre) VALUES (?, ?)");
  for (const o of opciones) ins.run(id, o);
}

export function crearGuarnicion(d: DatosGuarnicion) {
  const r = db
    .prepare("INSERT INTO guarniciones (nombre, recargo, activo, orden) VALUES (?, ?, ?, ?)")
    .run(d.nombre, d.recargo, d.activo, d.orden);
  const id = Number(r.lastInsertRowid);
  guardarOpciones(id, d.opciones);
  return id;
}

export function actualizarGuarnicion(id: number, d: DatosGuarnicion) {
  db.prepare("UPDATE guarniciones SET nombre=?, recargo=?, activo=?, orden=? WHERE id=?").run(
    d.nombre,
    d.recargo,
    d.activo,
    d.orden,
    id,
  );
  guardarOpciones(id, d.opciones);
}

export function borrarGuarnicion(id: number) {
  db.prepare("DELETE FROM guarniciones WHERE id = ?").run(id);
}

// ---------- Carta de ejemplo (solo si está vacía) ----------

export function cargarEjemploSiVacio() {
  // sqlite_sequence recuerda si alguna vez se cargó un plato (aunque después se borraran todos).
  const hay = db.prepare("SELECT COUNT(*) AS n FROM sqlite_sequence WHERE name = 'platos'").get() as { n: number };
  if (hay.n > 0) return;
  const p = (nombre: string, descripcion: string, categoria: string, precio: number, stock: number | null, guar: boolean, orden: number) =>
    crearPlato({ nombre, descripcion, categoria, precio, stock, foto: null, foto_credito: null, lleva_guarnicion: guar ? 1 : 0, activo: 1, orden });
  p("Colita de cuadril", "A la parrilla, jugosa", "Platos principales", 14000, 12, true, 1);
  p("Papa con queso", "Gratinada al horno", "Platos principales", 9000, 8, false, 2);
  p("Milanesa de carne", "Con limón", "Platos principales", 11000, 4, true, 3);
  p("Estofado", "Con papas y verduras", "Platos principales", 10000, 6, false, 4);
  p("Empanadas salteñas (docena)", "Carne cortada a cuchillo", "Platos principales", 18000, null, false, 5);
  p("Agua sin gas 500 ml", "", "Bebidas", 2000, 24, false, 1);
  p("Gaseosa 1,5 L", "", "Bebidas", 4500, 10, false, 2);
  const g = (nombre: string, recargo: number, orden: number, opciones: string[] = []) =>
    crearGuarnicion({ nombre, recargo, activo: 1, orden, opciones });
  g("Puré", 0, 1);
  g("Fideos", 0, 2);
  g("Arroz", 0, 3);
  g("Ensalada", 0, 4, ["Lechuga", "Tomate", "Cebolla", "Zanahoria"]);
  g("Papas fritas", 1500, 5);
}

// Botón "Borrar todos los platos": deja solo las bebidas (no cambian día a día).
export function borrarTodosLosPlatos(abrirTransaccion = true) {
  const ids = db.prepare("SELECT id FROM platos WHERE archivado = 0 AND categoria <> 'Bebidas'").all() as { id: number }[];
  if (!abrirTransaccion) {
    for (const { id } of ids) borrarPlato(id);
    return ids.length;
  }
  db.exec("BEGIN");
  try {
    for (const { id } of ids) borrarPlato(id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return ids.length;
}
