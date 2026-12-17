import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { db } from "./db";

export const COOKIE_ADMIN = "sarita_admin";
const hash = (t: string) => createHash("sha256").update(t).digest();

// La clave del dueño está en .env.local (ADMIN_CLAVE). Nunca se guarda en el navegador.
export function claveCorrecta(intento: string): boolean {
  const clave = process.env.ADMIN_CLAVE ?? "";
  if (clave.length < 8) return false; // sin clave configurada, el panel queda cerrado
  return timingSafeEqual(hash(intento), hash(clave));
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
