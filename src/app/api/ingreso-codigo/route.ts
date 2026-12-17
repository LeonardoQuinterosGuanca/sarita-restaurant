import { ingresarConCodigo } from "@/lib/cuentas";
import { ipDe, permitir } from "@/lib/limites";
import { respuestaConSesion } from "@/lib/sesionCookie";

// Olvidó la contraseña: entra con el código del mostrador y elige una nueva.
export async function POST(request: Request) {
  if (!permitir(`ingreso:${ipDe(request)}`, 10, 60 * 60_000)) {
    return Response.json({ error: "Probaste muchas veces. Esperá un rato o llamanos." }, { status: 429 });
  }
  const { telefono, codigo, clave } = (await request.json().catch(() => ({}))) as { telefono?: unknown; codigo?: unknown; clave?: unknown };
  const r = await ingresarConCodigo(String(telefono ?? ""), String(codigo ?? ""), clave);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });
  return respuestaConSesion({ ok: true }, r.token);
}
