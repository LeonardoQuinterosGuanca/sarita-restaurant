import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import path from "node:path";

// Base de datos local (un archivo). Para producción se puede pasar a un
// Postgres gratuito sin cambiar la lógica de negocio.
const carpeta = path.join(process.cwd(), "data");
mkdirSync(carpeta, { recursive: true });

const globalDb = globalThis as unknown as { __saritaDb?: DatabaseSync };

function crearTablas(db: DatabaseSync) {

  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS clientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      telefono TEXT NOT NULL UNIQUE,          -- un número = una cuenta
      nombre TEXT,
      estado TEXT NOT NULL CHECK (estado IN ('sin_confirmar','confirmada','frecuente','bloqueada')),
      strikes INTEGER NOT NULL DEFAULT 0,
      pedidos_retirados INTEGER NOT NULL DEFAULT 0,
      creado INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verificaciones (
      id TEXT PRIMARY KEY,                    -- identificador secreto de la pantalla
      codigo TEXT NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('pendiente','confirmada')),
      telefono TEXT,
      cliente_id INTEGER REFERENCES clientes(id),
      creada INTEGER NOT NULL,
      vence INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_verif_codigo ON verificaciones(codigo, estado);

    CREATE TABLE IF NOT EXISTS sesiones (
      token_hash TEXT PRIMARY KEY,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id),
      creada INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS limites (
      clave TEXT NOT NULL,
      ts INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_limites ON limites(clave, ts);

    -- ===== Carta (la arma el dueño) =====
    CREATE TABLE IF NOT EXISTS platos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      descripcion TEXT NOT NULL DEFAULT '',
      categoria TEXT NOT NULL,                -- ej.: Platos principales, Bebidas
      precio INTEGER NOT NULL CHECK (precio >= 0),
      stock INTEGER CHECK (stock IS NULL OR stock >= 0),  -- NULL = sin límite
      foto TEXT,
      lleva_guarnicion INTEGER NOT NULL DEFAULT 0,
      activo INTEGER NOT NULL DEFAULT 1,
      orden INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS guarniciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      recargo INTEGER NOT NULL DEFAULT 0 CHECK (recargo >= 0),  -- lo que suma al plato
      activo INTEGER NOT NULL DEFAULT 1,
      orden INTEGER NOT NULL DEFAULT 0
    );

    -- Ej.: Ensalada → Lechuga, Tomate, Cebolla (el cliente elige cuáles)
    CREATE TABLE IF NOT EXISTS guarnicion_opciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      guarnicion_id INTEGER NOT NULL REFERENCES guarniciones(id) ON DELETE CASCADE,
      nombre TEXT NOT NULL
    );

    -- ===== Pedidos =====
    CREATE TABLE IF NOT EXISTS pedidos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cliente_id INTEGER NOT NULL REFERENCES clientes(id),
      estado TEXT NOT NULL CHECK (estado IN ('nuevo','en_cocina','listo','entregado','rechazado')),
      entrega TEXT NOT NULL CHECK (entrega IN ('mesa','retiro','envio')),
      total INTEGER NOT NULL,
      creado INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pedido_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
      plato_id INTEGER NOT NULL REFERENCES platos(id),
      nombre TEXT NOT NULL,
      cantidad INTEGER NOT NULL,
      precio_unitario INTEGER NOT NULL,       -- plato + recargo de guarnición
      guarnicion TEXT,
      opciones TEXT,
      nota TEXT
    );

    CREATE TABLE IF NOT EXISTS admin_sesiones (
      token_hash TEXT PRIMARY KEY,
      creada INTEGER NOT NULL
    );
  `);

}

export const db: DatabaseSync =
  globalDb.__saritaDb ?? (globalDb.__saritaDb = new DatabaseSync(path.join(carpeta, "sarita.db")));

// Se aplica siempre: crea las tablas nuevas que falten sin tocar los datos.
crearTablas(db);

// Columnas agregadas después (las bases ya creadas las reciben sin perder datos).
function agregarColumna(tabla: string, columna: string, definicion: string) {
  const cols = db.prepare(`PRAGMA table_info(${tabla})`).all() as { name: string }[];
  if (!cols.some((c) => c.name === columna)) db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
}
agregarColumna("clientes", "clave_hash", "TEXT");                     // huella de la contraseña (nunca la contraseña)
agregarColumna("platos", "foto_credito", "TEXT");                     // autor y licencia de fotos buscadas
agregarColumna("platos", "archivado", "INTEGER NOT NULL DEFAULT 0");  // borrado, pero ya vendido

// Ajustes del dueño (clave → valor). Ej.: sopa_activa, sopa_precio_bandeja.
db.exec("CREATE TABLE IF NOT EXISTS ajustes (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)");
agregarColumna("pedidos", "sopas", "INTEGER NOT NULL DEFAULT 0");          // cuántas sopas lleva
agregarColumna("pedidos", "sopa_bandejas", "INTEGER NOT NULL DEFAULT 0");  // cuántas en bandeja (no trajo bol)
agregarColumna("pedidos", "sopa_precio_bandeja", "INTEGER NOT NULL DEFAULT 0"); // precio cobrado por bandeja

// Mesas, mozos, pagos y envíos
agregarColumna("pedidos", "mesa", "INTEGER");                              // NULL = todavía no se sentó
agregarColumna("pedidos", "mesa_cerrada", "INTEGER NOT NULL DEFAULT 0");   // cuándo se cobró y liberó la mesa
agregarColumna("pedidos", "mozo", "TEXT");                                 // quién lo cargó, si fue un mozo
agregarColumna("pedidos", "pago", "TEXT");                                 // efectivo, transferencia o tarjeta
agregarColumna("pedidos", "envio_precio", "INTEGER NOT NULL DEFAULT 0");
agregarColumna("pedidos", "cadete_pago", "INTEGER NOT NULL DEFAULT 0");
agregarColumna("pedidos", "direccion", "TEXT");
db.exec("CREATE TABLE IF NOT EXISTS mesas (numero INTEGER PRIMARY KEY, codigo TEXT NOT NULL UNIQUE)");
agregarColumna("mesas", "escaneada", "INTEGER NOT NULL DEFAULT 0");          // cuándo escanearon el QR (0 = nadie)
db.exec("CREATE TABLE IF NOT EXISTS mozos (id INTEGER PRIMARY KEY AUTOINCREMENT, usuario TEXT NOT NULL UNIQUE COLLATE NOCASE, clave_hash TEXT NOT NULL)");
// Antes había una sola clave para todos: queda como el usuario "mozo".
db.exec(`
  INSERT OR IGNORE INTO mozos (usuario, clave_hash) SELECT 'mozo', valor FROM ajustes WHERE clave = 'mozo_clave';
  DELETE FROM ajustes WHERE clave = 'mozo_clave';
`);
db.exec("CREATE TABLE IF NOT EXISTS mozo_sesiones (token_hash TEXT PRIMARY KEY, nombre TEXT NOT NULL, creada INTEGER NOT NULL)");

// Códigos de ingreso que da el mostrador (cliente que cambió de celular o perdió la sesión).
db.exec(`CREATE TABLE IF NOT EXISTS codigos_ingreso (
  cliente_id INTEGER PRIMARY KEY,
  codigo_hash TEXT NOT NULL,
  vence INTEGER NOT NULL,
  intentos INTEGER NOT NULL DEFAULT 0
)`);

// ===== Chat propio de la página =====
db.exec(`
  CREATE TABLE IF NOT EXISTS mensajes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cliente_id INTEGER NOT NULL REFERENCES clientes(id),
    de TEXT NOT NULL CHECK (de IN ('cliente','asistente','dueno')),
    texto TEXT NOT NULL DEFAULT '',
    audio TEXT,                             -- archivo en data/audios (se borra a los 30 días)
    segundos INTEGER,
    accion TEXT,                            -- 'pedir' = muestra el botón de la carta
    creado INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mensajes ON mensajes(cliente_id, id);
  CREATE TABLE IF NOT EXISTS chats (
    cliente_id INTEGER PRIMARY KEY REFERENCES clientes(id),
    necesita_persona INTEGER NOT NULL DEFAULT 0,
    pausado_hasta INTEGER NOT NULL DEFAULT 0,  -- mientras atiende una persona, el asistente no contesta
    visto_cliente INTEGER NOT NULL DEFAULT 0   -- último mensaje que vio el cliente
  );
`);
