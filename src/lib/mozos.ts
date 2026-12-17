// Panel de mozos: entran con la clave que pone el dueño en Ajustes.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { claveCoincide, huellaClave } from "./clave";
import { db } from "./db";

export const COOKIE_MOZO = "sarita_mozo";
const DOCE_HORAS = 12 * 60 * 60_000;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const huella = () => (db.prepare("SELECT valor FROM ajustes WHERE clave = 'mozo_clave'").get() as { valor: string } | undefined)?.valor;
export const hayClaveMozo = () => !!huella();

export async function guardarClaveMozo(clave: unknown) {
  if (typeof clave !== "string" || clave.trim().length < 6) return { error: "La clave de los mozos tiene que tener 6 letras o números, como mínimo." };
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('mozo_clave', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(await huellaClave(clave.trim()));
  db.prepare("DELETE FROM mozo_sesiones").run(); // con la clave nueva entran todos de nuevo
  return { ok: true as const };
}

export async function entrarMozo(nombre: unknown, clave: unknown) {
  const n = typeof nombre === "string" ? nombre.replace(/[<>]/g, "").trim().slice(0, 30) : "";
  if (n.length < 2) return { error: "Escribí tu nombre." };
  if (!hayClaveMozo()) return { error: "El dueño todavía no puso la clave de los mozos. Se carga en Ajustes." };
  if (typeof clave !== "string" || !(await claveCoincide(clave.trim(), huella()))) return { error: "Clave incorrecta." };
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO mozo_sesiones (token_hash, nombre, creada) VALUES (?, ?, ?)").run(hash(token), n, Date.now());
  return { ok: true as const, token };
}

export async function quienMozo(): Promise<string | null> {
  const token = (await cookies()).get(COOKIE_MOZO)?.value;
  if (!token) return null;
  db.prepare("DELETE FROM mozo_sesiones WHERE creada < ?").run(Date.now() - DOCE_HORAS);
  return (db.prepare("SELECT nombre FROM mozo_sesiones WHERE token_hash = ?").get(hash(token)) as { nombre: string } | undefined)?.nombre ?? null;
}

export async function salirMozo() {
  const token = (await cookies()).get(COOKIE_MOZO)?.value;
  if (token) db.prepare("DELETE FROM mozo_sesiones WHERE token_hash = ?").run(hash(token));
}

// Los pedidos que cargan los mozos van a una cuenta interna, "Salón".
export function cuentaSalon() {
  db.prepare("INSERT OR IGNORE INTO clientes (telefono, nombre, estado, creado) VALUES ('salon', 'Salón', 'frecuente', ?)").run(Date.now());
  return db.prepare("SELECT id, estado FROM clientes WHERE telefono = 'salon'").get() as { id: number; estado: "frecuente" };
}

export const noEsMozo = () => Response.json({ error: "Entrá con la clave de los mozos." }, { status: 401 });
