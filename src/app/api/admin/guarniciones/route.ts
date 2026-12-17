import { esAdmin, noAutorizado } from "@/lib/admin";
import { crearGuarnicion, listarGuarniciones, validarGuarnicion } from "@/lib/carta";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ guarniciones: listarGuarniciones(false) });
}

export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const v = validarGuarnicion(await request.json().catch(() => ({})));
  if (!v.datos) return Response.json({ error: v.error }, { status: 400 });
  return Response.json({ id: crearGuarnicion(v.datos) });
}
