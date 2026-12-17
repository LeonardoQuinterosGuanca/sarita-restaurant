import { NextResponse } from "next/server";
import { ipDe, permitir } from "@/lib/limites";
import { estadoMesas } from "@/lib/mesas";
import { COOKIE_MOZO, entrarMozo, noEsMozo, quienMozo, salirMozo } from "@/lib/mozos";

// Las mesas, sin datos de los clientes más que el nombre.
export async function GET() {
  const mozo = await quienMozo();
  if (!mozo) return noEsMozo();
  return Response.json({ mozo, ...estadoMesas() });
}

export async function POST(request: Request) {
  if (!permitir(`mozo:${ipDe(request)}`, 10, 15 * 60_000)) return Response.json({ error: "Demasiados intentos. Esperá 15 minutos." }, { status: 429 });
  const b = (await request.json().catch(() => ({}))) as { usuario?: unknown; clave?: unknown };
  const r = await entrarMozo(b.usuario, b.clave);
  if ("error" in r) return Response.json(r, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_MOZO, r.token, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 12 * 60 * 60 });
  return res;
}

export async function DELETE() {
  await salirMozo();
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_MOZO);
  return res;
}
