import { estadoVerificacion } from "@/lib/cuentas";

// La pantalla consulta cada pocos segundos si ya llegó el mensaje.
export async function GET(_request: Request, ctx: RouteContext<"/api/verificacion/[id]">) {
  const { id } = await ctx.params;
  return Response.json(estadoVerificacion(id));
}
