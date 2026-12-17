import { esAdmin, noAutorizado } from "@/lib/admin";
import { listarPedidos } from "@/lib/mostrador";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ pedidos: listarPedidos() });
}
