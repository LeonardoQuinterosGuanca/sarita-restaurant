import { esAdmin, noAutorizado } from "@/lib/admin";
import { listarChats } from "@/lib/chat";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ chats: listarChats() });
}
