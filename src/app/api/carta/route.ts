import { connection } from "next/server";
import { hayTransferencia, leerAjustes, leerLocal } from "@/lib/ajustes";
import { cargarEjemploSiVacio, listarGuarniciones, listarPlatos } from "@/lib/carta";

// Carta pública: solo lo que el dueño dejó activo.
export async function GET() {
  await connection();
  cargarEjemploSiVacio();
  const platos = listarPlatos(true).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    descripcion: p.descripcion,
    categoria: p.categoria,
    precio: p.precio,
    stock: p.stock,
    foto: p.foto ? `/api/fotos/${p.foto}` : null,
    fotoCredito: p.foto ? p.foto_credito?.replace(/^Foto ilustrativa: /, "") ?? null : null,
    llevaGuarnicion: !!p.lleva_guarnicion,
  }));
  const guarniciones = listarGuarniciones(true).map(({ id, nombre, recargo, opciones }) => ({ id, nombre, recargo, opciones }));
  const a = leerAjustes();
  return Response.json({ platos, guarniciones, sopa: { activa: a.sopaActiva, precioBandeja: a.sopaPrecioBandeja }, envioPrecio: leerLocal().envioPrecio, transferencia: hayTransferencia() });
}
