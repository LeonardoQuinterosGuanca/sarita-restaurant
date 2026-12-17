import { completarVerificacion } from "@/lib/cuentas";
import { respuestaConSesion } from "@/lib/sesionCookie";

const mensajes: Record<string, string> = {
  no_confirmada: "Todavía no recibimos tu mensaje de WhatsApp.",
  bloqueada: "Esta cuenta está suspendida. Llamanos al local.",
  falta_nombre: "Escribí tu nombre (al menos 2 letras).",
};

export async function POST(request: Request, ctx: RouteContext<"/api/verificacion/[id]/completar">) {
  const { id } = await ctx.params;
  const body = (await request.json().catch(() => ({}))) as { nombre?: string };
  const r = completarVerificacion(id, body.nombre);
  if (!r.ok) return Response.json({ error: mensajes[r.motivo] }, { status: 400 });
  return respuestaConSesion({ ok: true }, r.token);
}
