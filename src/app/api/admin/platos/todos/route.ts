import { esAdmin, noAutorizado } from "@/lib/admin";
import { borrarTodosLosPlatos } from "@/lib/carta";

// Borra todos los platos cargados (las bebidas quedan).
export async function DELETE() {
  if (!(await esAdmin())) return noAutorizado();
  return Response.json({ borrados: borrarTodosLosPlatos() });
}
