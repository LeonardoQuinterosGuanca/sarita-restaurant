import { esAdmin, noAutorizado } from "@/lib/admin";
import { leerLocal } from "@/lib/ajustes";
import { asignarMesa, cerrarMesa, estadoMesas, liberarMesa, listarMesas } from "@/lib/mesas";

export async function GET(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  if (new URL(request.url).searchParams.has("qr")) return Response.json({ mesas: listarMesas(), url: leerLocal().url });
  return Response.json(estadoMesas());
}

// { numero, liberar } = escanearon y se fueron · { numero, pago } = cobrar y liberar · { pedidoId, numero } = sentar a quien pidió desde su casa
export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const b = (await request.json().catch(() => ({}))) as { numero?: number; pago?: string; pedidoId?: number; liberar?: boolean };
  const r = b.liberar ? liberarMesa(Number(b.numero)) : b.pedidoId ? asignarMesa(Number(b.pedidoId), Number(b.numero)) : cerrarMesa(Number(b.numero), b.pago);
  return Response.json(r, { status: "error" in r ? 400 : 200 });
}
