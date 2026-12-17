import { guardarAudio } from "./chat";

const MAX_AUDIO = 3 * 1024 * 1024;

// Lee un mensaje escrito (JSON) o un audio (formulario), tanto del cliente como del dueño.
export async function leerEntrada(request: Request) {
  if (!request.headers.get("content-type")?.startsWith("multipart/form-data")) {
    const { texto } = (await request.json().catch(() => ({}))) as { texto?: unknown };
    const t = typeof texto === "string" ? texto.trim() : "";
    return t ? { texto: t } : { error: "Escribí un mensaje." };
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_AUDIO + 10_000) return { error: "El audio es muy largo. Probá con uno más corto." };
  const fd = await request.formData().catch(() => null);
  const f = fd?.get("audio");
  if (!(f instanceof File) || f.size < 200) return { error: "No se grabó nada. Probá de nuevo." };
  if (f.size > MAX_AUDIO) return { error: "El audio es muy largo. Probá con uno más corto." };
  const datos = new Uint8Array(await f.arrayBuffer());
  const g = guardarAudio(datos);
  if (!g) return { error: "No pudimos leer ese audio." };
  const segundos = Math.min(Math.max(Math.round(Number(fd?.get("segundos")) || 1), 1), 120);
  return { audio: { datos, ...g, segundos } };
}

// Manda el audio con soporte de "Range" (el iPhone lo necesita para reproducir).
export function respuestaAudio(request: Request, a: { datos: Buffer; tipo: string } | null) {
  if (!a) return new Response("No encontrado", { status: 404 });
  const base = { "Content-Type": a.tipo, "Accept-Ranges": "bytes", "Cache-Control": "private, max-age=3600", "X-Content-Type-Options": "nosniff" };
  const m = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get("range") ?? "");
  const total = a.datos.length;
  if (!m) return new Response(new Uint8Array(a.datos), { headers: base });
  const desde = Number(m[1]);
  const hasta = Math.min(m[2] ? Number(m[2]) : total - 1, total - 1);
  if (desde > hasta) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${total}` } });
  return new Response(new Uint8Array(a.datos.subarray(desde, hasta + 1)), { status: 206, headers: { ...base, "Content-Range": `bytes ${desde}-${hasta}/${total}` } });
}
