import { esAdmin, noAutorizado } from "@/lib/admin";
import { db } from "@/lib/db";

// Pone (o quita) la foto de un plato sin tocar lo demás.
export async function POST(request: Request, ctx: RouteContext<"/api/admin/platos/[id]/foto">) {
  if (!(await esAdmin())) return noAutorizado();
  const b = (await request.json().catch(() => ({}))) as { foto?: string | null; credito?: string | null };
  const foto = typeof b.foto === "string" && /^[a-f0-9]{24}\.(jpg|png|webp)$/.test(b.foto) ? b.foto : null;
  const credito = foto && typeof b.credito === "string" ? b.credito.replace(/[<>]/g, "").slice(0, 160) : null;
  db.prepare("UPDATE platos SET foto = ?, foto_credito = ? WHERE id = ?").run(foto, credito, Number((await ctx.params).id));
  return Response.json({ ok: true });
}
