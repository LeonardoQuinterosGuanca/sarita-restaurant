import { ingresarConClave } from "@/lib/cuentas";
import { ipDe, permitir } from "@/lib/limites";
import { respuestaConSesion } from "@/lib/sesionCookie";
import { normalizarTelefono } from "@/lib/telefono";

const MUCHAS = "Probaste muchas veces. Esperá 15 minutos, o llamanos y te damos un código.";

// Entrar con número y contraseña.
export async function POST(request: Request) {
  const { telefono, clave } = (await request.json().catch(() => ({}))) as { telefono?: unknown; clave?: unknown };
  const tel = normalizarTelefono(typeof telefono === "string" ? telefono : "");
  if (!tel) return Response.json({ error: "Revisá el número: código de área y número, por ejemplo 387 512 3456." }, { status: 400 });
  if (typeof clave !== "string" || !clave) return Response.json({ error: "Escribí tu contraseña." }, { status: 400 });
  // Límite por conexión y por número, para que nadie pruebe contraseñas al azar.
  if (!permitir(`clave-ip:${ipDe(request)}`, 30, 15 * 60_000) || !permitir(`clave:${tel}`, 8, 15 * 60_000)) {
    return Response.json({ error: MUCHAS }, { status: 429 });
  }
  const r = await ingresarConClave(tel, clave);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });
  return respuestaConSesion({ ok: true }, r.token);
}
