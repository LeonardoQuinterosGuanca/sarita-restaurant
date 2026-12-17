import { cookies } from "next/headers";
import { textoParaVoz } from "@/lib/chat";
import { respuestaAudio } from "@/lib/chatEntrada";
import { clienteDeSesion } from "@/lib/cuentas";
import { permitir } from "@/lib/limites";
import { COOKIE_SESION } from "@/lib/sesionCookie";
import { decir } from "@/lib/voz";

// La respuesta leída por Elena.
export async function GET(request: Request, ctx: RouteContext<"/api/chat/voz/[id]">) {
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  const texto = c && textoParaVoz(Number((await ctx.params).id), c.id);
  if (!c || !texto) return respuestaAudio(request, null);
  if (!permitir(`voz:${c.id}`, 60, 10 * 60_000)) return new Response("Demasiados pedidos", { status: 429 });
  return respuestaAudio(request, await decir(texto));
}
