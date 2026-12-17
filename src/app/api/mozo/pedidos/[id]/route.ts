import { db } from "@/lib/db";
import { asignarMesa } from "@/lib/mesas";
import { cambiarEstado } from "@/lib/mostrador";
import { noEsMozo, quienMozo } from "@/lib/mozos";

// El mozo solo puede marcar "ya lo llevé" o sentar a quien pidió desde su casa.
export async function PATCH(request: Request, ctx: RouteContext<"/api/mozo/pedidos/[id]">) {
  if (!(await quienMozo())) return noEsMozo();
  const id = Number((await ctx.params).id);
  const { mesa } = (await request.json().catch(() => ({}))) as { mesa?: number };
  if (!db.prepare("SELECT 1 FROM pedidos WHERE id = ? AND entrega = 'mesa'").get(id)) return Response.json({ error: "Ese pedido no es de una mesa." }, { status: 400 });
  const r = mesa ? asignarMesa(id, Number(mesa)) : cambiarEstado(id, "entregado");
  return Response.json(r, { status: "error" in r ? 400 : 200 });
}
