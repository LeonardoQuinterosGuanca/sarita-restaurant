import { cookies } from "next/headers";
import { leerAudio } from "@/lib/chat";
import { respuestaAudio } from "@/lib/chatEntrada";
import { clienteDeSesion } from "@/lib/cuentas";
import { COOKIE_SESION } from "@/lib/sesionCookie";

// Cada cliente escucha solo los audios de su propio chat.
export async function GET(request: Request, ctx: RouteContext<"/api/chat/audio/[id]">) {
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  return respuestaAudio(request, c ? leerAudio(Number((await ctx.params).id), c.id) : null);
}
