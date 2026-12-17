import { esAdmin, noAutorizado } from "@/lib/admin";
import { importarFoto } from "@/lib/fotosLibres";

export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const { id } = (await request.json().catch(() => ({}))) as { id?: string };
  try {
    const r = await importarFoto(String(id ?? ""));
    return Response.json(r, { status: "error" in r ? 400 : 200 });
  } catch {
    return Response.json({ error: "No se pudo traer esa foto." }, { status: 503 });
  }
}
