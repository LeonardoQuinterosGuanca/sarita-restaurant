import { NextResponse } from "next/server";

export const COOKIE_SESION = "sarita_sesion";

export function respuestaConSesion(body: unknown, token: string) {
  const res = NextResponse.json(body);
  res.cookies.set(COOKIE_SESION, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365, // un año: la persona no vuelve a verificar
  });
  return res;
}
