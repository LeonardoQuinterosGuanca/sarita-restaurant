import { esAdmin } from "@/lib/admin";

export async function GET() {
  return Response.json({ admin: await esAdmin() });
}
