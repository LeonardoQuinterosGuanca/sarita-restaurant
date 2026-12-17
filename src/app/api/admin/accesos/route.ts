import { cambiarClaveAdmin, esAdmin, noAutorizado } from "@/lib/admin";
import { permitir } from "@/lib/limites";
import { borrarMozo, guardarMozo, listarMozos } from "@/lib/mozos";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ mozos: listarMozos() });
}

// { actual, nueva } = clave del dueño · { mozo: { id?, usuario, clave? } } = crear o cambiar · { borrar: id }
export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const b = (await request.json().catch(() => ({}))) as { actual?: unknown; nueva?: unknown; mozo?: Record<string, unknown>; borrar?: number };
  if ("nueva" in b && !permitir("clave-admin", 8, 15 * 60_000)) return Response.json({ error: "Demasiados intentos. Esperá 15 minutos." }, { status: 429 });
  const r = b.mozo ? await guardarMozo(b.mozo) : b.borrar ? borrarMozo(Number(b.borrar)) : await cambiarClaveAdmin(b.actual, b.nueva);
  return Response.json("error" in r ? r : { ok: true, mozos: listarMozos() }, { status: "error" in r ? 400 : 200 });
}
