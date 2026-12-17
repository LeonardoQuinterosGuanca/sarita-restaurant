import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
import { config } from "@/lib/config";
import { procesarMensajeEntrante } from "@/lib/cuentas";

// Webhook oficial de WhatsApp (Meta). Recibir mensajes no tiene costo.

// Meta llama a esta dirección una vez para comprobar que es nuestra.
export async function GET(request: NextRequest) {
  const p = request.nextUrl.searchParams;
  if (
    config.whatsappVerifyToken &&
    p.get("hub.mode") === "subscribe" &&
    p.get("hub.verify_token") === config.whatsappVerifyToken
  ) {
    return new Response(p.get("hub.challenge") ?? "", { status: 200 });
  }
  return new Response("Prohibido", { status: 403 });
}

type MensajeWa = { from: string; type: string; text?: { body: string } };
type Payload = { entry?: { changes?: { value?: { messages?: MensajeWa[] } }[] }[] };

export async function POST(request: Request) {
  const crudo = await request.text();

  // Solo aceptamos lo que firma Meta con nuestra clave secreta.
  if (!config.whatsappAppSecret) return new Response("Webhook no configurado", { status: 503 });
  const firma = request.headers.get("x-hub-signature-256") ?? "";
  const esperada = "sha256=" + createHmac("sha256", config.whatsappAppSecret).update(crudo).digest("hex");
  const a = Buffer.from(firma);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return new Response("Firma inválida", { status: 401 });
  }

  const data = JSON.parse(crudo) as Payload;
  for (const entry of data.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const m of change.value?.messages ?? []) {
        if (m.type === "text" && m.text?.body) procesarMensajeEntrante(m.from, m.text.body);
      }
    }
  }
  return new Response("OK", { status: 200 });
}
