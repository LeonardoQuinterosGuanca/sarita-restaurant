import { cookies } from "next/headers";
import { tarjetaEnviada, tarjetaPendiente } from "@/lib/chat";
import { clienteDeSesion } from "@/lib/cuentas";
import { permitir } from "@/lib/limites";
import { mesaPorCodigo } from "@/lib/mesas";
import { cuentaSalon } from "@/lib/mozos";
import { crearPedido } from "@/lib/pedidos";
import { COOKIE_SESION } from "@/lib/sesionCookie";

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  // Con el QR de la mesa se pide sin cuenta. Si tiene una, el pedido queda a su nombre.
  const numeroMesa = mesaPorCodigo(body.mesaCodigo);
  if (body.mesaCodigo && !numeroMesa) return Response.json({ error: "Ese QR ya no sirve. Pedile al mozo que te ayude." }, { status: 400 });
  const cliente = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value) ?? (numeroMesa ? cuentaSalon() : null);
  if (!cliente) return Response.json({ error: "Tenés que entrar con tu número primero." }, { status: 401 });
  if (!permitir(numeroMesa ? `pedido:mesa:${numeroMesa}` : `pedido:${cliente.id}`, numeroMesa ? 40 : 20, 60 * 60_000)) {
    return Response.json({ error: "Hiciste muchos pedidos seguidos. Escribinos por el chat y te ayudamos." }, { status: 429 });
  }
  if (numeroMesa) body.entrega = "mesa";
  const tarjeta = Number(body.mensajeId) || 0; // pedido armado en el chat
  if (tarjeta && !tarjetaPendiente(cliente.id, tarjeta)) return Response.json({ error: "Ese pedido ya lo mandaste." }, { status: 409 });
  const r = crearPedido(cliente, tarjeta ? body : { ...body, sumarA: undefined }, null, !tarjeta);
  if ("error" in r) return Response.json({ error: r.error }, { status: 400 });
  if (tarjeta) tarjetaEnviada(cliente.id, tarjeta, r.pedidoId, r.total);
  return Response.json(r);
}
