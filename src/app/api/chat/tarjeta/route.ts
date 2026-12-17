import { cookies } from "next/headers";
import { agregarPlato, estadoChat, guardarTarjeta, leerMensajes } from "@/lib/chat";
import { clienteDeSesion } from "@/lib/cuentas";
import { permitir } from "@/lib/limites";
import { COOKIE_SESION } from "@/lib/sesionCookie";
import { hayVoz } from "@/lib/voz";

async function quien() {
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  if (!c) return { error: Response.json({ error: "Primero creá tu cuenta." }, { status: 401 }) };
  if (!permitir(`tarjeta:${c.id}`, 300, 10 * 60_000)) return { error: Response.json({ error: "Esperá unos minutos y probá de nuevo." }, { status: 429 }) };
  return { id: c.id };
}

// Tocó un plato en el chat: lo suma al pedido.
export async function POST(request: Request) {
  const c = await quien();
  if (c.error) return c.error;
  const b = await request.json().catch(() => ({}));
  const r = agregarPlato(c.id, Number(b.platoId));
  if ("error" in r) return Response.json(r, { status: 400 });
  return Response.json({ mensajes: leerMensajes(c.id, r.id - 1), ...estadoChat(c.id), voz: hayVoz() });
}

// Guarda lo que cambió en la tarjeta (cantidades, guarniciones).
export async function PUT(request: Request) {
  const c = await quien();
  if (c.error) return c.error;
  const b = await request.json().catch(() => ({}));
  guardarTarjeta(c.id, Number(b.mensajeId), b.items);
  return Response.json({ ok: true });
}
