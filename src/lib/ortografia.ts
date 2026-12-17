// Corrector ortográfico (español de Argentina). Revisa lo que escribe la IA antes de mostrarlo:
// a veces inventa palabras rotas, como "armêcute" o "ací".
import { readFileSync } from "node:fs";
import path from "node:path";
import nspell from "nspell";

// Palabras de todos los días que el diccionario no trae.
const CONOCIDAS = new Set(
  `sarita whatsapp qr cbu cvu cuil alias online ok finde mila milas milanga milangas napo napos papitas zapallitos porfa golazo ricazo rebuena rebueno reloco
  jaja jajaja jajajaja jeje jejeje ja uh uy ay ey epa che manija locro humita tamales empanaditas sopita platito platazo hambrecito antojito ratito toquecito tantito
  bife bifes portuguesa napolitana napolitanas suprema supremas costeleta costeletas gaseosa gaseosas fritas salteño salteña robot chatbot emoji bodegón delivery
  podés andás jugás antojás tranqui llenador llenadora rendidor rendidora cocinerito celiaquía milanesa milanesas choripán ñoquis ravioles chau chaucito holis altoque sarpado sarpada`.split(/\s+/),
);

let corrector: ReturnType<typeof nspell> | null | undefined;
function cargar() {
  if (corrector !== undefined) return corrector;
  try {
    const carpeta = path.join(process.cwd(), "node_modules", "dictionary-es-ar");
    corrector = nspell(readFileSync(path.join(carpeta, "index.aff")), readFileSync(path.join(carpeta, "index.dic")));
  } catch (e) {
    console.error("[ortografía] no se pudo cargar el diccionario:", (e as Error).message);
    corrector = null; // sin diccionario se sigue, pero sin revisar
  }
  return corrector;
}

const TILDES: Record<string, string> = { a: "á", e: "é", i: "í" };

// Devuelve las palabras que no existen. "permitidas" son los datos del local (nombres de platos, etc.).
export function palabrasRotas(texto: string, permitidas: string): string[] {
  const c = cargar();
  if (!c) return [];
  const propias = new Set(permitidas.toLowerCase().match(/\p{L}+/gu) ?? []);
  const palabras = new Set(texto.replace(/\{\w+\}/g, " ").match(/\p{L}+/gu) ?? []);
  return [...palabras].filter((p) => {
    const m = p.toLowerCase();
    if (CONOCIDAS.has(m) || propias.has(m) || c.correct(p) || c.correct(m)) return false;
    // "probala", "elegilo": el voseo con pronombre pegado.
    const voseo = m.match(/^(.+)([aei])(l[oae]s?|me|nos|te)$/);
    // "calentito", "cremosita", "friito": se fija en la palabra sin achicar.
    const chico = m.match(/^(.{3,}?)c?it([oa])s?$/);
    if (chico && [chico[2], "", "e", "a", "o"].some((f) => c.correct(chico[1] + f))) return false;
    return !(voseo && c.correct(voseo[1] + TILDES[voseo[2]]));
  });
}
