import { db } from "./db";

// Límite simple por clave (por ejemplo "verif:<ip>"): máximo `max` eventos en `ventanaMs`.
// Devuelve true si se permite y registra el evento.
export function permitir(clave: string, max: number, ventanaMs: number): boolean {
  const ahora = Date.now();
  db.prepare("DELETE FROM limites WHERE ts < ?").run(ahora - 24 * 60 * 60 * 1000);
  const fila = db
    .prepare("SELECT COUNT(*) AS n FROM limites WHERE clave = ? AND ts > ?")
    .get(clave, ahora - ventanaMs) as { n: number };
  if (fila.n >= max) return false;
  db.prepare("INSERT INTO limites (clave, ts) VALUES (?, ?)").run(clave, ahora);
  return true;
}

export function ipDe(request: Request): string {
  const xff = request.headers.get("x-forwarded-for");
  return xff?.split(",")[0].trim() || request.headers.get("x-real-ip") || "local";
}
