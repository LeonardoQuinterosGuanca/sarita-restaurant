import { esAdmin, noAutorizado } from "@/lib/admin";
import { ajustarStock } from "@/lib/carta";

// Botones rápidos +1 / −1 del panel.
export async function POST(request: Request, ctx: RouteContext<"/api/admin/platos/[id]/stock">) {
  if (!(await esAdmin())) return noAutorizado();
  const { cambio } = (await request.json().catch(() => ({}))) as { cambio?: number };
  if (!Number.isInteger(cambio) || Math.abs(cambio!) > 1000) {
    return Response.json({ error: "Cambio inválido." }, { status: 400 });
  }
  ajustarStock(Number((await ctx.params).id), cambio!);
  return Response.json({ ok: true });
}
