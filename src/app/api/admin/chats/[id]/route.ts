import { esAdmin, noAutorizado } from "@/lib/admin";
import { estadoChat, leerMensajes, reactivarAsistente, responderComoDueno } from "@/lib/chat";
import { leerEntrada } from "@/lib/chatEntrada";

type Ctx = RouteContext<"/api/admin/chats/[id]">;
const ver = (id: number) => Response.json({ mensajes: leerMensajes(id), ...estadoChat(id) });

export async function GET(_request: Request, ctx: Ctx) {
  if (!(await esAdmin())) return noAutorizado();
  return ver(Number((await ctx.params).id));
}

// Responder como persona del local: el asistente se calla 2 horas en ese chat.
export async function POST(request: Request, ctx: Ctx) {
  if (!(await esAdmin())) return noAutorizado();
  const id = Number((await ctx.params).id);
  const e = await leerEntrada(request);
  if ("error" in e) return Response.json(e, { status: 400 });
  if (!responderComoDueno(id, e.texto ?? "", e.audio)) return Response.json({ error: "Ese cliente no existe." }, { status: 404 });
  return ver(id);
}

// Que vuelva a contestar el asistente.
export async function PATCH(_request: Request, ctx: Ctx) {
  if (!(await esAdmin())) return noAutorizado();
  const id = Number((await ctx.params).id);
  reactivarAsistente(id);
  return ver(id);
}
