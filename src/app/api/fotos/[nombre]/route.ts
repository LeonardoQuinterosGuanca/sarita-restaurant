import { readFileSync } from "node:fs";
import path from "node:path";

const tipos = { jpg: "image/jpeg", png: "image/png", webp: "image/webp" } as const;

export async function GET(_request: Request, ctx: RouteContext<"/api/fotos/[nombre]">) {
  const { nombre } = await ctx.params;
  const m = /^[a-f0-9]{24}\.(jpg|png|webp)$/.exec(nombre); // evita leer otros archivos
  if (!m) return new Response("No encontrada", { status: 404 });
  try {
    const datos = readFileSync(path.join(process.cwd(), "data", "fotos", nombre));
    return new Response(datos, {
      headers: {
        "Content-Type": tipos[m[1] as keyof typeof tipos],
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("No encontrada", { status: 404 });
  }
}
