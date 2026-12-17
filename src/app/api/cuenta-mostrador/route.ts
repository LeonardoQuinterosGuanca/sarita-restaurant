import { registrarSinConfirmar } from "@/lib/cuentas";
import { ipDe, permitir } from "@/lib/limites";
import { respuestaConSesion } from "@/lib/sesionCookie";
import { pasaAntiRobots } from "@/lib/turnstile";

// Cuenta sin WhatsApp: queda "sin confirmar" hasta que el mostrador la confirme.
export async function POST(request: Request) {
  const ip = ipDe(request);
  const body = (await request.json().catch(() => ({}))) as {
    telefono?: string;
    nombre?: string;
    clave?: string;
    turnstile?: string;
  };

  if (!(await pasaAntiRobots(body.turnstile, ip))) {
    return Response.json({ error: "No pudimos comprobar que no sos un robot." }, { status: 403 });
  }
  if (!permitir(`mostrador:${ip}`, 30, 24 * 60 * 60_000)) {
    return Response.json(
      { error: "Ya se crearon varias cuentas desde esta conexión hoy. Llamanos y te ayudamos." },
      { status: 429 },
    );
  }

  const r = await registrarSinConfirmar(String(body.telefono ?? ""), typeof body.nombre === "string" ? body.nombre : undefined, body.clave);
  if (!r.ok) return Response.json({ error: r.error }, { status: 400 });
  return respuestaConSesion({ ok: true }, r.token);
}
