import { NextResponse } from "next/server";
import { claveCorrecta, COOKIE_ADMIN, crearSesionAdmin } from "@/lib/admin";
import { ipDe, permitir } from "@/lib/limites";

export async function POST(request: Request) {
  const ip = ipDe(request);
  if (!permitir(`admin:${ip}`, 5, 15 * 60_000)) {
    return Response.json({ error: "Demasiados intentos. Esperá 15 minutos." }, { status: 429 });
  }
  const { clave } = (await request.json().catch(() => ({}))) as { clave?: string };
  if (typeof clave !== "string" || !(await claveCorrecta(clave))) {
    return Response.json({ error: "Clave incorrecta." }, { status: 401 });
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_ADMIN, crearSesionAdmin(), {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 12 * 60 * 60,
  });
  return res;
}
