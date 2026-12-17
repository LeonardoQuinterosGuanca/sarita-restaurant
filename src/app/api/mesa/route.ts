import { cookies } from "next/headers";
import { clienteDeSesion } from "@/lib/cuentas";
import { permitir } from "@/lib/limites";
import { llegarAMesa, mesaPorCodigo, reclamarPedido, verMesa } from "@/lib/mesas";
import { COOKIE_SESION } from "@/lib/sesionCookie";

const QR_VIEJO = () => Response.json({ error: "Ese QR ya no sirve. Pedile al mozo que te ayude." }, { status: 404 });

// La página de la mesa: qué mesa es y cómo van sus pedidos. No hace falta tener cuenta.
export async function GET(request: Request) {
  const numero = mesaPorCodigo(new URL(request.url).searchParams.get("codigo"));
  return numero ? Response.json(verMesa(numero)) : QR_VIEJO();
}

// { codigo } = escaneó el QR · { codigo, pedidoId, final } = "ya pedí desde mi casa", desde otro celular
export async function POST(request: Request) {
  const b = (await request.json().catch(() => ({}))) as { codigo?: string; pedidoId?: number; final?: string };
  const numero = mesaPorCodigo(b.codigo);
  if (!numero) return QR_VIEJO();
  const demasiados = () => Response.json({ error: "Demasiados intentos. Avisale al mozo y te ayuda." }, { status: 429 });
  if (b.pedidoId) {
    if (!permitir(`reclamo:${numero}`, 10, 10 * 60_000)) return demasiados();
    const r = reclamarPedido(numero, Number(b.pedidoId), String(b.final ?? "").replace(/\D/g, ""));
    return "error" in r ? Response.json(r, { status: 400 }) : Response.json({ ...verMesa(numero), asignados: [Number(b.pedidoId)] });
  }
  if (!permitir(`escaneo:${numero}`, 60, 10 * 60_000)) return demasiados();
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  const asignados = llegarAMesa(numero, c?.id);
  return Response.json({ ...verMesa(numero), asignados });
}
