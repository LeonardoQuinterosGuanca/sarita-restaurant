import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { cerrarSesion, clienteDeSesion } from "@/lib/cuentas";
import { COOKIE_SESION } from "@/lib/sesionCookie";

// ¿Quién soy? La usa la web para saludar y para no pedir verificación de nuevo.
export async function GET() {
  const token = (await cookies()).get(COOKIE_SESION)?.value;
  return Response.json({ cliente: clienteDeSesion(token) });
}

// Cerrar sesión en este celular.
export async function DELETE() {
  cerrarSesion((await cookies()).get(COOKIE_SESION)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_SESION);
  return res;
}
