import { esAdmin, noAutorizado } from "@/lib/admin";
import { rechazarCliente } from "@/lib/clientes";

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/clientes/[id]/rechazar">) {
  if (!(await esAdmin())) return noAutorizado();
  if (!rechazarCliente(Number((await ctx.params).id))) {
    return Response.json({ error: "Esa cuenta ya fue confirmada o ya no existe." }, { status: 400 });
  }
  return Response.json({ ok: true });
}
