import { esAdmin, noAutorizado } from "@/lib/admin";
import { actualizarPlato, borrarPlato, validarPlato } from "@/lib/carta";

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/platos/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  const id = Number((await ctx.params).id);
  const v = validarPlato(await request.json().catch(() => ({})));
  if (!v.datos) return Response.json({ error: v.error }, { status: 400 });
  actualizarPlato(id, v.datos);
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/platos/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  borrarPlato(Number((await ctx.params).id));
  return Response.json({ ok: true });
}
