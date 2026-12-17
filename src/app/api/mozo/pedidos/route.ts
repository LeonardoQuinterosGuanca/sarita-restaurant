import { cuentaSalon, noEsMozo, quienMozo } from "@/lib/mozos";
import { crearPedido } from "@/lib/pedidos";

// El mozo carga el pedido de una mesa.
export async function POST(request: Request) {
  const mozo = await quienMozo();
  if (!mozo) return noEsMozo();
  const body = await request.json().catch(() => ({}));
  const r = crearPedido(cuentaSalon(), { ...body, entrega: "mesa" }, mozo);
  return Response.json(r, { status: "error" in r ? 400 : 200 });
}
