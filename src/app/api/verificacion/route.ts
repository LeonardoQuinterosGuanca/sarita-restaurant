import { crearVerificacion } from "@/lib/cuentas";
import { ipDe, permitir } from "@/lib/limites";
import { pasaAntiRobots } from "@/lib/turnstile";

// Empieza una verificación: devuelve el código y el link de WhatsApp.
export async function POST(request: Request) {
  const ip = ipDe(request);
  const body = (await request.json().catch(() => ({}))) as { turnstile?: string };

  if (!(await pasaAntiRobots(body.turnstile, ip))) {
    return Response.json({ error: "No pudimos comprobar que no sos un robot." }, { status: 403 });
  }
  if (!permitir(`verif:${ip}`, 8, 60 * 60_000)) {
    return Response.json(
      { error: "Demasiados intentos desde esta conexión. Probá más tarde o llamanos." },
      { status: 429 },
    );
  }

  const v = crearVerificacion();
  return Response.json({ id: v.id, codigo: v.codigo, texto: v.texto, link: v.linkWhatsApp, vence: v.vence });
}
