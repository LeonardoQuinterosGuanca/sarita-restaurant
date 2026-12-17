import { esAdmin, noAutorizado } from "@/lib/admin";
import { cargarEjemploSiVacio, crearPlato, listarPlatos, validarPlato } from "@/lib/carta";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  cargarEjemploSiVacio();
  return Response.json({ platos: listarPlatos(false) });
}

export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const v = validarPlato(await request.json().catch(() => ({})));
  if (!v.datos) return Response.json({ error: v.error }, { status: 400 });
  return Response.json({ id: crearPlato(v.datos) });
}
