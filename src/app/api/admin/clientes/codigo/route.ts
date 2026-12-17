import { esAdmin, noAutorizado } from "@/lib/admin";
import { crearCodigoIngreso } from "@/lib/cuentas";

export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const { telefono } = (await request.json().catch(() => ({}))) as { telefono?: string };
  const r = crearCodigoIngreso(telefono ?? "");
  return Response.json(r, { status: r.ok ? 200 : 400 });
}
