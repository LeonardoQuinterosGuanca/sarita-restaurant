import { config } from "@/lib/config";
import { procesarMensajeEntrante } from "@/lib/cuentas";

// SOLO para probar en la PC: simula que llegó un mensaje de WhatsApp.
// En producción esta dirección no existe (responde 404).
export async function POST(request: Request) {
  if (!config.esDesarrollo) return new Response("No encontrado", { status: 404 });
  const { desde, texto } = (await request.json()) as { desde: string; texto: string };
  return Response.json(procesarMensajeEntrante(desde, texto));
}
