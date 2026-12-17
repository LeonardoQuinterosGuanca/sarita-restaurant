import { cookies } from "next/headers";
import { clienteDeSesion } from "@/lib/cuentas";
import { leerCobro } from "@/lib/ajustes";
import { db } from "@/lib/db";
import { mesaPorCodigo } from "@/lib/mesas";
import { COOKIE_SESION as COOKIE } from "@/lib/sesionCookie";

// El cliente consulta el estado de SU pedido (nunca el de otra persona).
export async function GET(request: Request, ctx: RouteContext<"/api/pedidos/[id]">) {
  // Desde la página de la mesa: los pedidos que siguen abiertos en ESA mesa.
  const mesa = mesaPorCodigo(new URL(request.url).searchParams.get("mesa"));
  if (mesa) {
    const deMesa = db.prepare("SELECT id, estado, entrega, total, mesa, pago FROM pedidos WHERE id = ? AND mesa = ? AND mesa_cerrada = 0").get(Number((await ctx.params).id), mesa);
    return deMesa ? Response.json({ pedido: deMesa, cobro: null }) : Response.json({ error: "No encontrado." }, { status: 404 });
  }
  const cliente = clienteDeSesion((await cookies()).get(COOKIE)?.value);
  if (!cliente) return Response.json({ error: "Sin sesión." }, { status: 401 });
  const p = db
    .prepare("SELECT id, estado, entrega, total, mesa, pago FROM pedidos WHERE id = ? AND cliente_id = ?")
    .get(Number((await ctx.params).id), cliente.id) as { pago: string | null } | undefined;
  if (!p) return Response.json({ error: "No encontrado." }, { status: 404 });
  return Response.json({ pedido: p, cobro: p.pago === "transferencia" ? leerCobro() : null });
}

