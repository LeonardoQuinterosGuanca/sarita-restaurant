import { cookies } from "next/headers";
import { sinLeer } from "@/lib/chat";
import { clienteDeSesion } from "@/lib/cuentas";
import { COOKIE_SESION } from "@/lib/sesionCookie";

export async function GET() {
  const c = clienteDeSesion((await cookies()).get(COOKIE_SESION)?.value);
  return Response.json({ nuevos: c ? sinLeer(c.id) : 0 });
}
