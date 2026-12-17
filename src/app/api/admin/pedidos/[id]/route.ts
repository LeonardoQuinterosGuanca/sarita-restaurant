import { esAdmin, noAutorizado } from "@/lib/admin";
import { cambiarEstado, type EstadoPedido } from "@/lib/mostrador";

const VALIDOS: EstadoPedido[] = ["en_cocina", "listo", "entregado", "rechazado"];

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/pedidos/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  const { estado } = (await request.json().catch(() => ({}))) as { estado?: EstadoPedido };
  if (!estado || !VALIDOS.includes(estado)) return Response.json({ error: "Estado inválido." }, { status: 400 });
  const r = cambiarEstado(Number((await ctx.params).id), estado);
  if ("error" in r) return Response.json(r, { status: 400 });
  return Response.json(r);
}
