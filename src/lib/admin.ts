import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { claveCoincide, huellaClave, problemaClave } from "./clave";
import { db } from "./db";

export const COOKIE_ADMIN = "sarita_admin";
const hash = (t: string) => createHash("sha256").update(t).digest();

// La clave del dueño se cambia en Ajustes y se guarda cifrada. Hasta que la cambie, vale ADMIN_CLAVE de .env.local.
const huella = () => (db.prepare("SELECT valor FROM ajustes WHERE clave = 'admin_clave'").get() as { valor: string } | undefined)?.valor;

export async function claveCorrecta(intento: string): Promise<boolean> {
  const guardada = huella();
  if (guardada) return claveCoincide(intento, guardada);
  const clave = process.env.ADMIN_CLAVE ?? "";
  if (clave.length < 8) return false; // sin clave configurada, el panel queda cerrado
  return timingSafeEqual(hash(intento), hash(clave));
}

export async function cambiarClaveAdmin(actual: unknown, nueva: unknown) {
  if (typeof actual !== "string" || !(await claveCorrecta(actual))) return { error: "La clave actual no es correcta." };
  if (typeof nueva !== "string" || nueva.length < 8) return { error: "La clave nueva tiene que tener 8 letras o números, como mínimo." };
  const problema = problemaClave(nueva, null);
  if (problema) return { error: problema };
  if (nueva === actual) return { error: "La clave nueva es igual a la que ya tenés." };
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES ('admin_clave', ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(await huellaClave(nueva));
  // Se cierra el panel en los otros aparatos; en este sigue abierto.
  const token = (await cookies()).get(COOKIE_ADMIN)?.value ?? "";
  db.prepare("DELETE FROM admin_sesiones WHERE token_hash != ?").run(hash(token).toString("hex"));
  return { ok: true as const };
}

export function crearSesionAdmin(): string {
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO admin_sesiones (token_hash, creada) VALUES (?, ?)").run(hash(token).toString("hex"), Date.now());
  return token;
}

const DOCE_HORAS = 12 * 60 * 60 * 1000;

export async function esAdmin(): Promise<boolean> {
  const token = (await cookies()).get(COOKIE_ADMIN)?.value;
  if (!token) return false;
  db.prepare("DELETE FROM admin_sesiones WHERE creada < ?").run(Date.now() - DOCE_HORAS);
  return !!db.prepare("SELECT 1 FROM admin_sesiones WHERE token_hash = ?").get(hash(token).toString("hex"));
}

export async function cerrarSesionAdmin() {
  const token = (await cookies()).get(COOKIE_ADMIN)?.value;
  if (token) db.prepare("DELETE FROM admin_sesiones WHERE token_hash = ?").run(hash(token).toString("hex"));
}

export const noAutorizado = () => Response.json({ error: "Tenés que entrar con la clave del dueño." }, { status: 401 });
