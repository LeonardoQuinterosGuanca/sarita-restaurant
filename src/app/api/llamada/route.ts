import { cookies } from "next/headers";
import { atenderLlamada, tipoAudio } from "@/lib/chat";
import { clienteDeSesion } from "@/lib/cuentas";
import { hayIA } from "@/lib/ia";
import { permitir } from "@/lib/limites";
import { FRASES } from "@/lib/llamada";
import { COOKIE_SESION } from "@/lib/sesionCookie";
import { hayVoz } from "@/lib/voz";

const MAX = 1024 * 1024; // 1 MB alcanza de sobra para 25 segundos
const quien = async () => clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
const sinSesion = () => Response.json({ error: "Primero creá tu cuenta." }, { status: 401 });

export async function GET() {
  if (!(await quien())) return sinSesion();
  return Response.json({ disponible: hayIA() && hayVoz(), frases: FRASES });
}

// Un turno de la llamada: llega lo que dijo el cliente y sale lo que contesta Elena.
export async function POST(request: Request) {
  const c = await quien();
  if (!c) return sinSesion();
  if (!hayIA() || !hayVoz()) return Response.json({ error: "La llamada no está disponible ahora." }, { status: 503 });
  // El cupo gratis de la IA es de todos: que una sola persona no lo gaste.
  if (!permitir(`llamada:${c.id}`, 40, 24 * 60 * 60_000)) {
    return Response.json({ error: "Ya hablamos bastante por hoy 😊 Seguí por el chat o llamá al local." }, { status: 429 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX) return Response.json({ error: "Fue muy largo. Contame en menos palabras." }, { status: 413 });
  const datos = new Uint8Array(await request.arrayBuffer());
  const ext = datos.length <= MAX && datos.length > 200 ? tipoAudio(datos) : null;
  if (!ext) return Response.json({ error: "No pudimos leer ese audio." }, { status: 400 });
  return Response.json((await atenderLlamada(c.id, { datos, ext })) ?? { oido: null });
}
