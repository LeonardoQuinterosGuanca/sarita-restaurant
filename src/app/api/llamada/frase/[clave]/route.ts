import { cookies } from "next/headers";
import { respuestaAudio } from "@/lib/chatEntrada";
import { clienteDeSesion } from "@/lib/cuentas";
import { FRASES, type Frase } from "@/lib/llamada";
import { COOKIE_SESION } from "@/lib/sesionCookie";
import { decir } from "@/lib/voz";

export async function GET(request: Request, ctx: RouteContext<"/api/llamada/frase/[clave]">) {
  const { clave } = await ctx.params;
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  return respuestaAudio(request, c && Object.hasOwn(FRASES, clave) ? await decir(FRASES[clave as Frase]) : null);
}
