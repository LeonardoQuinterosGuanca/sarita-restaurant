// Panel de mozos: cada uno entra con el usuario y la contraseña que pone el dueño en Ajustes.
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { claveCoincide, huellaClave } from "./clave";
import { db } from "./db";

export const COOKIE_MOZO = "sarita_mozo";
const DOCE_HORAS = 12 * 60 * 60_000;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export const listarMozos = () => db.prepare("SELECT id, usuario FROM mozos ORDER BY usuario").all() as { id: number; usuario: string }[];

// Sin id = mozo nuevo. Al editar, la contraseña vacía deja la que ya tenía.
export async function guardarMozo(b: { id?: unknown; usuario?: unknown; clave?: unknown }) {
  const usuario = typeof b.usuario === "string" ? b.usuario.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 30) : "";
  const clave = typeof b.clave === "string" ? b.clave.trim() : "";
  const antes = b.id ? listarMozos().find((m) => m.id === Number(b.id)) : undefined;
  if (b.id && !antes) return { error: "Ese mozo ya no está." };
  if (usuario.length < 2) return { error: "Escribí el usuario (al menos 2 letras)." };
  if (clave ? clave.length < 6 : !antes) return { error: "La contraseña tiene que tener 6 letras o números, como mínimo." };
  if (listarMozos().some((m) => m.usuario.toLowerCase() === usuario.toLowerCase() && m.id !== antes?.id)) return { error: "Ya hay un mozo con ese usuario." };
  const huella = clave ? await huellaClave(clave) : null;
  if (antes) {
    db.prepare("UPDATE mozos SET usuario = ?, clave_hash = COALESCE(?, clave_hash) WHERE id = ?").run(usuario, huella, antes.id);
    db.prepare("DELETE FROM mozo_sesiones WHERE nombre = ? COLLATE NOCASE").run(antes.usuario); // entra de nuevo con los datos nuevos
  } else db.prepare("INSERT INTO mozos (usuario, clave_hash) VALUES (?, ?)").run(usuario, huella);
  return { ok: true as const };
}

export function borrarMozo(id: number) {
  const m = listarMozos().find((x) => x.id === id);
  if (!m) return { error: "Ese mozo ya no está." };
  db.prepare("DELETE FROM mozos WHERE id = ?").run(id);
  db.prepare("DELETE FROM mozo_sesiones WHERE nombre = ? COLLATE NOCASE").run(m.usuario);
  return { ok: true as const };
}

export async function entrarMozo(usuario: unknown, clave: unknown) {
  const m = db.prepare("SELECT usuario, clave_hash FROM mozos WHERE usuario = ?").get(typeof usuario === "string" ? usuario.trim() : "") as { usuario: string; clave_hash: string } | undefined;
  if (typeof clave !== "string" || !(await claveCoincide(clave.trim(), m?.clave_hash)) || !m) return { error: "El usuario o la contraseña no coinciden. Los pone el dueño en Ajustes." };
  const token = randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO mozo_sesiones (token_hash, nombre, creada) VALUES (?, ?, ?)").run(hash(token), m.usuario, Date.now());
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

export const noEsMozo = () => Response.json({ error: "Entrá con tu usuario de mozo." }, { status: 401 });
