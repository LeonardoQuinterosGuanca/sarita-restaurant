import { esAdmin, noAutorizado } from "@/lib/admin";
import { actualizarGuarnicion, borrarGuarnicion, validarGuarnicion } from "@/lib/carta";

export async function PATCH(request: Request, ctx: RouteContext<"/api/admin/guarniciones/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  const v = validarGuarnicion(await request.json().catch(() => ({})));
  if (!v.datos) return Response.json({ error: v.error }, { status: 400 });
  actualizarGuarnicion(Number((await ctx.params).id), v.datos);
  return Response.json({ ok: true });
}

export async function DELETE(_request: Request, ctx: RouteContext<"/api/admin/guarniciones/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  borrarGuarnicion(Number((await ctx.params).id));
  return Response.json({ ok: true });
}
