import { esAdmin, noAutorizado } from "@/lib/admin";
import { borrarTodosLosPlatos, crearPlato, validarPlato } from "@/lib/carta";
import { db } from "@/lib/db";

// Guarda de una vez los platos que el asistente leyó y el dueño revisó.
export async function POST(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const body = (await request.json().catch(() => ({}))) as { reemplazar?: boolean; platos?: Record<string, unknown>[] };
  const lista = Array.isArray(body.platos) ? body.platos.slice(0, 60) : [];
  if (lista.length === 0) return Response.json({ error: "No hay platos para guardar." }, { status: 400 });

  const datos = [];
  for (const [i, p] of lista.entries()) {
    const v = validarPlato({ ...p, categoria: p.categoria || "Menú del día", activo: true, orden: i + 1 });
    if (!v.datos) return Response.json({ error: `${String(p.nombre ?? "Plato")}: ${v.error}` }, { status: 400 });
    datos.push(v.datos);
  }

  db.exec("BEGIN");
  try {
    if (body.reemplazar) borrarTodosLosPlatos(false);
    const ids = datos.map((d) => crearPlato(d));
    db.exec("COMMIT");
    return Response.json({ ids });
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
