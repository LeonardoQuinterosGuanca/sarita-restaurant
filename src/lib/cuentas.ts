import { createHash, randomBytes, randomInt } from "node:crypto";
import { db } from "./db";
import { claveCoincide, huellaClave, problemaClave } from "./clave";
import { config } from "./config";
import { enmascararTelefono, normalizarTelefono } from "./telefono";

export type EstadoCliente = "sin_confirmar" | "confirmada" | "frecuente" | "bloqueada";

type Cliente = {
  id: number;
  telefono: string;
  nombre: string | null;
  estado: EstadoCliente;
  strikes: number;
  pedidos_retirados: number;
};

type Verificacion = {
  id: string;
  codigo: string;
  estado: "pendiente" | "confirmada";
  telefono: string | null;
  cliente_id: number | null;
  vence: number;
};

const hash = (t: string) => createHash("sha256").update(t).digest("hex");

// ---------- 1. La pantalla pide un código ----------

export function crearVerificacion() {
  const ahora = Date.now();
  db.prepare("DELETE FROM verificaciones WHERE vence < ? AND estado = 'pendiente'").run(ahora);

  let codigo = "";
  for (let i = 0; i < 20; i++) {
    const c = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const usado = db
      .prepare("SELECT 1 FROM verificaciones WHERE codigo = ? AND estado = 'pendiente'")
      .get(c);
    if (!usado) { codigo = c; break; }
  }
  if (!codigo) throw new Error("No hay códigos libres, probá en un minuto");

  const id = randomBytes(18).toString("base64url");
  const vence = ahora + config.minutosCodigo * 60_000;
  db.prepare(
    "INSERT INTO verificaciones (id, codigo, estado, creada, vence) VALUES (?, ?, 'pendiente', ?, ?)",
  ).run(id, codigo, ahora, vence);

  const texto = `Hola Sarita, quiero crear mi cuenta. Código: ${codigo}`;
  const linkWhatsApp = config.whatsappLocal
    ? `https://wa.me/${config.whatsappLocal}?text=${encodeURIComponent(texto)}`
    : null;

  return { id, codigo, texto, linkWhatsApp, vence };
}

// ---------- 2. Llega el mensaje de WhatsApp del cliente ----------
// `desde` es el número que informa WhatsApp: no se puede falsificar.

export function procesarMensajeEntrante(desde: string, texto: string) {
  const telefono = normalizarTelefono(desde);
  const codigo = texto.match(/\b(\d{6})\b/)?.[1];
  if (!telefono || !codigo) return { ok: false as const, motivo: "sin_codigo" };

  const v = db
    .prepare("SELECT * FROM verificaciones WHERE codigo = ? AND estado = 'pendiente' AND vence > ?")
    .get(codigo, Date.now()) as Verificacion | undefined;
  if (!v) return { ok: false as const, motivo: "codigo_invalido" };

  let cliente = db.prepare("SELECT * FROM clientes WHERE telefono = ?").get(telefono) as
    | Cliente
    | undefined;

  if (!cliente) {
    const r = db
      .prepare("INSERT INTO clientes (telefono, estado, creado) VALUES (?, 'confirmada', ?)")
      .run(telefono, Date.now());
    cliente = db.prepare("SELECT * FROM clientes WHERE id = ?").get(r.lastInsertRowid) as Cliente;
  } else if (cliente.estado === "sin_confirmar") {
    // Se registró en el mostrador y ahora lo confirmó por WhatsApp.
    db.prepare("UPDATE clientes SET estado = 'confirmada' WHERE id = ?").run(cliente.id);
  }

  db.prepare(
    "UPDATE verificaciones SET estado = 'confirmada', telefono = ?, cliente_id = ? WHERE id = ?",
  ).run(telefono, cliente.id, v.id);

  return { ok: true as const, bloqueada: cliente.estado === "bloqueada" };
}

// ---------- 3. La pantalla pregunta si ya llegó ----------

export function estadoVerificacion(id: string) {
  const v = db.prepare("SELECT * FROM verificaciones WHERE id = ?").get(id) as
    | Verificacion
    | undefined;
  if (!v) return { estado: "no_existe" as const };
  if (v.estado === "pendiente") {
    return v.vence < Date.now()
      ? { estado: "vencida" as const }
      : { estado: "pendiente" as const, vence: v.vence };
  }
  const c = db.prepare("SELECT * FROM clientes WHERE id = ?").get(v.cliente_id) as Cliente;
  return {
    estado: "confirmada" as const,
    telefono: enmascararTelefono(c.telefono),
    nombre: c.nombre,
    necesitaNombre: !c.nombre,
    bloqueada: c.estado === "bloqueada",
  };
}

// ---------- 4. Termina: guarda el nombre y abre la sesión ----------

export function completarVerificacion(id: string, nombre: string | undefined) {
  const v = db
    .prepare("SELECT * FROM verificaciones WHERE id = ? AND estado = 'confirmada'")
    .get(id) as Verificacion | undefined;
  if (!v || !v.cliente_id) return { ok: false as const, motivo: "no_confirmada" };

  const c = db.prepare("SELECT * FROM clientes WHERE id = ?").get(v.cliente_id) as Cliente;
  if (c.estado === "bloqueada") return { ok: false as const, motivo: "bloqueada" };

  if (!c.nombre) {
    const limpio = limpiarNombre(nombre);
    if (!limpio) return { ok: false as const, motivo: "falta_nombre" };
    db.prepare("UPDATE clientes SET nombre = ? WHERE id = ?").run(limpio, c.id);
  }

  // La verificación se usa una sola vez.
  db.prepare("DELETE FROM verificaciones WHERE id = ?").run(id);
  return { ok: true as const, token: crearSesion(c.id) };
}

// ---------- Alternativa sin WhatsApp: queda "sin confirmar" ----------

export async function registrarSinConfirmar(telefonoEscrito: string, nombre: string | undefined, clave: unknown) {
  const telefono = normalizarTelefono(telefonoEscrito);
  if (!telefono) return { ok: false as const, error: "Revisá el número: código de área y número, por ejemplo 387 512 3456." };
  const limpio = limpiarNombre(nombre);
  if (!limpio) return { ok: false as const, error: "Escribí tu nombre (al menos 2 letras)." };
  const problema = problemaClave(clave, telefono);
  if (problema) return { ok: false as const, error: problema };
  const huella = await huellaClave(clave as string);

  const existe = db.prepare("SELECT 1 FROM clientes WHERE telefono = ?").get(telefono);
  // Nunca se entrega la sesión de un número que ya existe: eso permitiría
  // entrar en la cuenta de otra persona escribiendo su número.
  if (existe) return { ok: false as const, error: 'Ese número ya tiene cuenta. Tocá "Ya tengo cuenta" y entrá con tu contraseña.' };

  const r = db
    .prepare("INSERT INTO clientes (telefono, nombre, estado, creado, clave_hash) VALUES (?, ?, 'sin_confirmar', ?, ?)")
    .run(telefono, limpio, Date.now(), huella);
  return { ok: true as const, token: crearSesion(Number(r.lastInsertRowid)) };
}

// ---------- Entrar con número y contraseña ----------

export async function ingresarConClave(telefono: string, clave: string) {
  const c = db.prepare("SELECT id, estado, clave_hash FROM clientes WHERE telefono = ?").get(telefono) as
    | { id: number; estado: EstadoCliente; clave_hash: string | null }
    | undefined;
  if (!(await claveCoincide(clave, c?.clave_hash)) || !c) {
    return { ok: false as const, error: 'El número o la contraseña no coinciden. Si no te acordás, tocá "Olvidé mi contraseña".' };
  }
  if (c.estado === "bloqueada") return { ok: false as const, error: "Esta cuenta está suspendida. Llamanos al local y lo resolvemos." };
  return { ok: true as const, token: crearSesion(c.id) };
}

// ---------- Sesiones ----------

function crearSesion(clienteId: number) {
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sesiones (token_hash, cliente_id, creada) VALUES (?, ?, ?)").run(
    hash(token),
    clienteId,
    Date.now(),
  );
  return token;
}

export function clienteDeSesion(token: string | undefined) {
  if (!token) return null;
  const c = db
    .prepare(
      "SELECT c.* FROM sesiones s JOIN clientes c ON c.id = s.cliente_id WHERE s.token_hash = ?",
    )
    .get(hash(token)) as Cliente | undefined;
  if (!c || c.estado === "bloqueada") return null;
  return { id: c.id, nombre: c.nombre, estado: c.estado, telefono: enmascararTelefono(c.telefono) };
}

function limpiarNombre(n: string | undefined) {
  const s = (n ?? "").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 40);
  return s.length >= 2 ? s : null;
}

export function cerrarSesion(token: string | undefined) {
  if (token) db.prepare("DELETE FROM sesiones WHERE token_hash = ?").run(hash(token));
}

// ---------- Sin WhatsApp automático: el mostrador confirma y da códigos ----------

export function confirmarCliente(id: number) {
  const r = db.prepare("UPDATE clientes SET estado = 'confirmada' WHERE id = ? AND estado = 'sin_confirmar'").run(id);
  return r.changes > 0;
}

const MINUTOS_CODIGO_INGRESO = 15;

// El dueño busca al cliente por su número y le dicta el código por teléfono.
export function crearCodigoIngreso(telefonoEscrito: string) {
  const telefono = normalizarTelefono(telefonoEscrito);
  if (!telefono) return { ok: false as const, error: "Revisá el número: código de área y número, por ejemplo 387 512 3456." };
  const c = db.prepare("SELECT id, nombre, estado FROM clientes WHERE telefono = ?").get(telefono) as
    | { id: number; nombre: string | null; estado: EstadoCliente }
    | undefined;
  if (!c) return { ok: false as const, error: "No hay ninguna cuenta con ese número. El cliente puede crearla desde la página." };
  if (c.estado === "bloqueada") return { ok: false as const, error: "Esa cuenta está bloqueada." };
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  db.prepare(
    `INSERT INTO codigos_ingreso (cliente_id, codigo_hash, vence, intentos) VALUES (?, ?, ?, 0)
     ON CONFLICT(cliente_id) DO UPDATE SET codigo_hash = excluded.codigo_hash, vence = excluded.vence, intentos = 0`,
  ).run(c.id, hash(codigo), Date.now() + MINUTOS_CODIGO_INGRESO * 60_000);
  return { ok: true as const, codigo, nombre: c.nombre, minutos: MINUTOS_CODIGO_INGRESO };
}

// Olvidó la contraseña: con el código que le dictó el mostrador elige una nueva y entra.
export async function ingresarConCodigo(telefonoEscrito: string, codigoEscrito: string, claveNueva: unknown) {
  const telefono = normalizarTelefono(telefonoEscrito);
  const codigo = codigoEscrito.replace(/\D/g, "");
  const malo = { ok: false as const, error: "El número o el código no coinciden. Pedí un código nuevo al mostrador." };
  if (!telefono || codigo.length !== 6) return malo;
  const problema = problemaClave(claveNueva, telefono); // antes de gastar el código
  if (problema) return { ok: false as const, error: problema };
  const huella = await huellaClave(claveNueva as string);
  const f = db
    .prepare(
      `SELECT ci.cliente_id, ci.codigo_hash, ci.vence, ci.intentos FROM codigos_ingreso ci
       JOIN clientes c ON c.id = ci.cliente_id WHERE c.telefono = ? AND c.estado != 'bloqueada'`,
    )
    .get(telefono) as { cliente_id: number; codigo_hash: string; vence: number; intentos: number } | undefined;
  if (!f || f.vence < Date.now() || f.intentos >= 5) return malo;
  if (f.codigo_hash !== hash(codigo)) {
    db.prepare("UPDATE codigos_ingreso SET intentos = intentos + 1 WHERE cliente_id = ?").run(f.cliente_id);
    return malo;
  }
  db.prepare("DELETE FROM codigos_ingreso WHERE cliente_id = ?").run(f.cliente_id); // un solo uso
  db.prepare("UPDATE clientes SET clave_hash = ? WHERE id = ?").run(huella, f.cliente_id);
  db.prepare("DELETE FROM sesiones WHERE cliente_id = ?").run(f.cliente_id); // se cierra en los otros celulares
  return { ok: true as const, token: crearSesion(f.cliente_id) };
}
