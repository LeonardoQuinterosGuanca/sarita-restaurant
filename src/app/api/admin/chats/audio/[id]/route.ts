import { esAdmin, noAutorizado } from "@/lib/admin";
import { leerAudio } from "@/lib/chat";
import { respuestaAudio } from "@/lib/chatEntrada";

export async function GET(request: Request, ctx: RouteContext<"/api/admin/chats/audio/[id]">) {
  if (!(await esAdmin())) return noAutorizado();
  return respuestaAudio(request, leerAudio(Number((await ctx.params).id), null));
}
