import { cookies } from "next/headers";
import { estadoChat, leerMensajes, marcarVisto, recibirMensaje } from "@/lib/chat";
import { leerEntrada } from "@/lib/chatEntrada";
import { clienteDeSesion } from "@/lib/cuentas";
import { permitir } from "@/lib/limites";
import { COOKIE_SESION } from "@/lib/sesionCookie";
import { hayVoz } from "@/lib/voz";

const quien = async () => clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
const sinSesion = () => Response.json({ error: "Primero creá tu cuenta." }, { status: 401 });

export async function GET(request: Request) {
  const c = await quien();
  if (!c) return sinSesion();
  const desde = Number(new URL(request.url).searchParams.get("desde")) || 0;
  const mensajes = leerMensajes(c.id, desde);
  marcarVisto(c.id);
  return Response.json({ mensajes, ...estadoChat(c.id), voz: hayVoz() });
}

export async function POST(request: Request) {
  const c = await quien();
  if (!c) return sinSesion();
  if (!permitir(`chat:${c.id}`, 30, 10 * 60_000)) {
    return Response.json({ error: "Mandaste muchos mensajes seguidos. Esperá unos minutos o llamanos." }, { status: 429 });
  }
  const e = await leerEntrada(request);
  if ("error" in e) return Response.json(e, { status: 400 });
  const id = await recibirMensaje(c.id, e);
  return Response.json({ mensajes: leerMensajes(c.id, id - 1), ...estadoChat(c.id), voz: hayVoz() });
}
