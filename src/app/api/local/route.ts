import { connection } from "next/server";
import { leerPagina, leerTextosChat } from "@/lib/ajustes";

// Lo que muestra la página de inicio.
export async function GET() {
  await connection();
  const p = leerPagina();
  return Response.json({ quienes: p.quienes, fotos: p.fotos.map((f) => `/api/fotos/${f}`), horario: leerTextosChat().horario });
}
