import { esAdmin, noAutorizado } from "@/lib/admin";
import { resumenVentas } from "@/lib/ventas";

export async function GET(request: Request) {
  if (!(await esAdmin())) return noAutorizado();
  const dias = Number(new URL(request.url).searchParams.get("dias"));
  return Response.json(resumenVentas([1, 7, 30].includes(dias) ? dias : 1));
}
