import { esAdmin, noAutorizado } from "@/lib/admin";
import { clientesPorConfirmar } from "@/lib/clientes";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ clientes: clientesPorConfirmar() });
}
