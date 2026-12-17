import { NextResponse } from "next/server";
import { cerrarSesionAdmin, COOKIE_ADMIN } from "@/lib/admin";

export async function POST() {
  await cerrarSesionAdmin();
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(COOKIE_ADMIN);
  return res;
}
