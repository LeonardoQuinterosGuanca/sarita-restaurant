// Voz del asistente: "Elena" (Azure, español de Argentina). Sin AZURE_SPEECH_KEY el chat contesta solo con texto.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const CARPETA = path.join(process.cwd(), "data", "voces");
const TREINTA_DIAS = 30 * 24 * 60 * 60_000;
const VOZ = "es-AR-ElenaNeural";
const clave = () => process.env.AZURE_SPEECH_KEY?.trim() ?? "";
const region = () => process.env.AZURE_SPEECH_REGION?.trim() || "brazilsouth";
export const hayVoz = () => clave().length > 0;

// Cómo se dice en voz alta: "$9.500" → "9500 pesos", "N.º 13" → "número 13", sin dibujitos.
export function paraHablar(texto: string) {
  return texto
    .replace(/\p{Extended_Pictographic}|‍|️/gu, "")
    .replace(/N\.º/g, "número")
    .replace(/\$\s?(\d[\d.]*\d|\d)/g, (_, n: string) => `${n.replace(/\./g, "")} pesos`)
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 1000);
}
const escapar = (t: string) => t.replace(/[<>&'"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Devuelve el audio, o null si falla. Cada frase se genera una sola vez y queda guardada 30 días.
export async function decir(texto: string): Promise<{ datos: Buffer; tipo: string } | null> {
  const frase = paraHablar(texto);
  if (!hayVoz() || !frase) return null;
  const archivo = path.join(CARPETA, `${createHash("sha256").update(`${VOZ}|${frase}`).digest("hex").slice(0, 32)}.mp3`);
  try {
    return { datos: readFileSync(archivo), tipo: "audio/mpeg" };
  } catch {
    /* todavía no se generó */
  }
  try {
    const url = process.env.AZURE_SPEECH_URL || `https://${region()}.tts.speech.microsoft.com/cognitiveservices/v1`;
    const r = await fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": clave(),
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-48kbitrate-mono-mp3",
        "User-Agent": "chat-web",
      },
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="es-AR"><voice name="${VOZ}">${escapar(frase)}</voice></speak>`,
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error(`Azure ${r.status}`);
    const datos = Buffer.from(await r.arrayBuffer());
    if (!datos.length) throw new Error("audio vacío");
    mkdirSync(CARPETA, { recursive: true });
    for (const f of readdirSync(CARPETA)) {
      const ruta = path.join(CARPETA, f);
      if (statSync(ruta).mtimeMs < Date.now() - TREINTA_DIAS) rmSync(ruta, { force: true });
    }
    writeFileSync(archivo, datos);
    return { datos, tipo: "audio/mpeg" };
  } catch (e) {
    console.error("[voz]", (e as Error).message);
    return null;
  }
}
