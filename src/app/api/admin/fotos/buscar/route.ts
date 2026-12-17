import { esAdmin, noAutorizado } from "@/lib/admin";
import { buscarFotos } from "@/lib/fotosLibres";
import { permitir } from "@/lib/limites";

export async function GET(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return Response.json({ error: "Escribí qué buscar." }, { status: 400 });
  if (!permitir("buscar-fotos", 120, 60 * 60_000)) {
    return Response.json({ error: "Muchas búsquedas seguidas. Probá en un rato." }, { status: 429 });
  }
  try {
    return Response.json({ fotos: await buscarFotos(q) });
  } catch {
    return Response.json({ error: "El buscador de fotos no responde ahora. Probá en un rato." }, { status: 503 });
  }
}
