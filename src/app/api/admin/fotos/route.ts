import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import path from "node:path";
import { esAdmin, noAutorizado } from "@/lib/admin";
import { tipoDeImagen } from "@/lib/fotosLibres";

const MAX = 5 * 1024 * 1024; // 5 MB


export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const form = await request.formData().catch(() => null);
  const archivo = form?.get("foto");
  if (!(archivo instanceof File)) return Response.json({ error: "Elegí una foto." }, { status: 400 });
  if (archivo.size > MAX) return Response.json({ error: "La foto pesa más de 5 MB." }, { status: 400 });
  const bytes = new Uint8Array(await archivo.arrayBuffer());
  const tipo = tipoDeImagen(bytes);
  if (!tipo) return Response.json({ error: "La foto tiene que ser JPG, PNG o WEBP." }, { status: 400 });
  const nombre = `${randomBytes(12).toString("hex")}.${tipo}`;
  writeFileSync(path.join(process.cwd(), "data", "fotos", nombre), bytes);
  return Response.json({ foto: nombre, url: `/api/fotos/${nombre}` });
}
