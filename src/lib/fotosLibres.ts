import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";

// Fotos ilustrativas gratis y de uso comercial permitido, desde Openverse
// (buscador de imágenes con licencias libres, sin clave). Las licencias "BY"
// piden nombrar al autor: por eso se guarda el crédito y se muestra en la carta.

const API = "https://api.openverse.org/v1/images/";
const UA = "SaritaMenu/1.0";

// Platos de acá → cómo encontrar una foto parecida (en inglés hay muchas más).
const PISTAS: [RegExp, string][] = [
  [/napolitana/, "milanesa napolitana"],
  [/milanesa de pollo|suprema/, "chicken milanesa"],
  [/milanesa/, "milanesa"],
  [/costeleta|costilla de cerdo|chuleta/, "pork chop"],
  [/bife de chorizo|bife|churrasco|entrecot/, "steak plate"],
  [/colita|cuadril/, "tri-tip steak"],
  [/vacio|asado/, "argentine asado"],
  [/pastel de papa/, "pastel de papa"],
  [/salpicon/, "salpicon de pollo"],
  [/estofado|guiso/, "beef stew"],
  [/locro/, "locro"],
  [/empanada/, "empanadas"],
  [/tamal/, "tamales"],
  [/humita/, "humita"],
  [/pollo/, "roast chicken"],
  [/ravioles?/, "ravioli"],
  [/noquis?|gnocchi/, "gnocchi"],
  [/canelones?/, "cannelloni"],
  [/lasagna|lasana/, "lasagna"],
  [/tallarines|fideos|spaghetti/, "pasta bolognese"],
  [/papa con queso|papas? rellenas?/, "baked potato cheese"],
  [/pescado|merluza|filet/, "fried fish fillet"],
  [/hamburguesa/, "hamburger"],
  [/lomito|sandwich/, "steak sandwich"],
  [/pizza/, "pizza"],
  [/tarta/, "quiche"],
  [/ensalada/, "salad"],
  [/flan/, "flan caramel"],
  [/gaseosa|coca/, "soda bottle"],
  [/agua/, "water bottle"],
];

const normal = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

export type FotoEncontrada = { id: string; titulo: string; miniatura: string; credito: string };

function credito(r: { creator?: string | null; license?: string; license_version?: string | null }) {
  const lic = r.license === "cc0" ? "CC0" : r.license === "pdm" ? "Dominio público" : `CC ${(r.license ?? "").toUpperCase()} ${r.license_version ?? ""}`.trim();
  return `Foto ilustrativa: ${r.creator || "autor desconocido"} · ${lic}`.slice(0, 160);
}

async function consultar(q: string): Promise<FotoEncontrada[]> {
  const url = `${API}?${new URLSearchParams({ q, page_size: "8", license_type: "commercial", mature: "false" })}`;
  const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
  if (r.status === 429) throw new Error("limite");
  if (!r.ok) return [];
  const d = (await r.json()) as { results?: { id: string; title?: string; creator?: string; license?: string; license_version?: string }[] };
  return (d.results ?? []).map((x) => ({
    id: x.id,
    titulo: (x.title ?? "").slice(0, 80),
    miniatura: `${API}${x.id}/thumb/`,
    credito: credito(x),
  }));
}

// Prueba varias búsquedas, de la más precisa a la más general.
export async function buscarFotos(nombrePlato: string): Promise<FotoEncontrada[]> {
  const n = normal(nombrePlato);
  const intentos = [
    ...PISTAS.filter(([re]) => re.test(n)).slice(0, 1).map(([, q]) => q),
    nombrePlato,
    n.split(" ").slice(0, 2).join(" "),
  ].filter((q, i, a) => q && a.indexOf(q) === i);
  for (const q of intentos) {
    const res = await consultar(q);
    if (res.length) return res;
  }
  return [];
}

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export function tipoDeImagen(b: Uint8Array): "jpg" | "png" | "webp" | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (String.fromCharCode(...b.slice(0, 4)) === "RIFF" && String.fromCharCode(...b.slice(8, 12)) === "WEBP") return "webp";
  return null;
}

// Descarga la foto elegida y la guarda como propia (no depende de otro sitio
// para mostrarse). Solo baja de Openverse y solo por id: nada de URLs libres.
const ORIGENES = new Set(["api.openverse.org", "upload.wikimedia.org", "live.staticflickr.com", "farm1.staticflickr.com", "farm2.staticflickr.com", "farm3.staticflickr.com", "farm4.staticflickr.com", "farm5.staticflickr.com", "farm6.staticflickr.com", "farm8.staticflickr.com", "farm9.staticflickr.com"]);
const MAX = 5 * 1024 * 1024;

async function bajar(url: string): Promise<Uint8Array | null> {
  try {
    if (!ORIGENES.has(new URL(url).hostname)) return null;
    const r = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000) });
    if (!r.ok || !ORIGENES.has(new URL(r.url).hostname)) return null;
    if (Number(r.headers.get("content-length") ?? 0) > MAX) return null;
    const b = new Uint8Array(await r.arrayBuffer());
    return b.length <= MAX ? b : null;
  } catch {
    return null;
  }
}

export async function importarFoto(id: string): Promise<{ foto: string; credito: string } | { error: string }> {
  if (!ID.test(id)) return { error: "Foto inválida." };
  const info = await fetch(`${API}${id}/`, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(10_000) });
  if (!info.ok) return { error: "No se pudo traer esa foto." };
  const meta = (await info.json()) as { creator?: string; license?: string; license_version?: string; url?: string };
  // Primero la miniatura de Openverse; si falla, el original (solo de sitios conocidos).
  let bytes = await bajar(`${API}${id}/thumb/`);
  if (!bytes && meta.url) bytes = await bajar(meta.url);
  if (!bytes) return { error: "No se pudo traer esa foto." };
  const tipo = tipoDeImagen(bytes);
  if (!tipo) return { error: "Esa foto no tiene un formato válido." };
  const nombre = `${randomBytes(12).toString("hex")}.${tipo}`;
  writeFileSync(path.join(process.cwd(), "data", "fotos", nombre), bytes);
  return { foto: nombre, credito: credito(meta) };
}
