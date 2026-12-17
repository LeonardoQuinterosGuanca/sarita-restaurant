import { esAdmin, noAutorizado } from "@/lib/admin";
import { guardarAjustes, guardarCobro, guardarLocal, guardarPagina, guardarTextosChat, leerAjustes, leerCobro, leerLocal, leerPagina, leerTextosChat } from "@/lib/ajustes";
import { hayGemini, hayIA } from "@/lib/ia";
import { guardarClaveMozo, hayClaveMozo } from "@/lib/mozos";
import { hayVoz } from "@/lib/voz";

export async function GET() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ ajustes: leerAjustes(), chat: leerTextosChat(), local: leerLocal(), cobro: leerCobro(), pagina: leerPagina(), claveMozo: hayClaveMozo(), ia: hayIA(), gemini: hayGemini(), voz: hayVoz() });
}

export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const o = (v: unknown) => (v ?? {}) as Record<string, unknown>;
  const r = b.chat
    ? guardarTextosChat(o(b.chat))
    : b.local
      ? guardarLocal(o(b.local))
      : b.cobro
        ? guardarCobro(o(b.cobro))
        : b.pagina
        ? guardarPagina(o(b.pagina))
        : "claveMozo" in b
          ? await guardarClaveMozo(b.claveMozo)
          : guardarAjustes(b);
  return Response.json(r, { status: "error" in r ? 400 : 200 });
}
