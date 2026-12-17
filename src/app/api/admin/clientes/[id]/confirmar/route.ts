import { esAdmin, noAutorizado } from "@/lib/admin";
import { confirmarYAvisar } from "@/lib/clientes";

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/clientes/[id]/confirmar">) {
  if (!(await esAdmin())) return noAutorizado();
  const id = Number((await ctx.params).id);
  if (!Number.isInteger(id)) return Response.json({ error: "Cliente inválido." }, { status: 400 });
  confirmarYAvisar(id);
  return Response.json({ ok: true });
}
