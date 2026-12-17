import { db } from "./db";
import { normalizarTelefono } from "./telefono";

export type Ajustes = {
  sopaActiva: boolean;       // ¿hay sopa hoy para los que retiran?
  sopaPrecioBandeja: number; // lo que se cobra por bandeja si no trae bol
};

const PREDETERMINADOS: Ajustes = { sopaActiva: true, sopaPrecioBandeja: 100 };

export function leerAjustes(): Ajustes {
  const filas = db.prepare("SELECT clave, valor FROM ajustes").all() as { clave: string; valor: string }[];
  const m = new Map(filas.map((f) => [f.clave, f.valor]));
  return {
    sopaActiva: m.has("sopa_activa") ? m.get("sopa_activa") === "1" : PREDETERMINADOS.sopaActiva,
    sopaPrecioBandeja: m.has("sopa_precio_bandeja") ? Number(m.get("sopa_precio_bandeja")) : PREDETERMINADOS.sopaPrecioBandeja,
  };
}

export function guardarAjustes(b: Record<string, unknown>) {
  const precio = Number(b.sopaPrecioBandeja);
  if (!Number.isInteger(precio) || precio < 0 || precio > 1_000_000) {
    return { error: "El precio de la bandeja tiene que ser un número sin puntos (0 si no se cobra)." };
  }
  const guardar = db.prepare("INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor");
  guardar.run("sopa_activa", b.sopaActiva ? "1" : "0");
  guardar.run("sopa_precio_bandeja", String(precio));
  return { ok: true as const, ajustes: leerAjustes() };
}

// Lo que el asistente del chat contesta. Vacío = no lo sabe y se lo pasa a una persona.
export type TextosChat = { horario: string; pagos: string; envio: string; extra: string };
const CLAVES_CHAT = ["horario", "pagos", "envio", "extra"] as const;

export function leerTextosChat(): TextosChat {
  const leer = db.prepare("SELECT valor FROM ajustes WHERE clave = ?");
  const t = { horario: "", pagos: "", envio: "", extra: "" };
  for (const k of CLAVES_CHAT) t[k] = (leer.get(`chat_${k}`) as { valor: string } | undefined)?.valor ?? "";
  return t;
}

export function guardarTextosChat(b: Record<string, unknown>) {
  const guardar = db.prepare("INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor");
  for (const k of CLAVES_CHAT) guardar.run(`chat_${k}`, String(b[k] ?? "").trim().slice(0, k === "extra" ? 2000 : 300));
  return { ok: true as const, chat: leerTextosChat() };
}

// ---------- Local: mesas, envíos y datos para transferencias ----------

const leer = (k: string) => (db.prepare("SELECT valor FROM ajustes WHERE clave = ?").get(k) as { valor: string } | undefined)?.valor;
const guardarValor = (k: string, v: string) =>
  db.prepare("INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor").run(k, v);
const TEL_LOCAL = process.env.NEXT_PUBLIC_TELEFONO_LOCAL ?? "5493872267800";

export type Local = { mesas: number; envioPrecio: number; cadetePago: number; url: string };
export type Cobro = { titular: string; cuil: string; alias: string; cbu: string; whatsapp: string };

export const leerLocal = (): Local => ({
  mesas: Number(leer("mesas") ?? 14),
  envioPrecio: Number(leer("envio_precio") ?? 0),
  cadetePago: Number(leer("cadete_pago") ?? 0),
  url: leer("url_publica") ?? "",
});

export function guardarLocal(b: Record<string, unknown>) {
  const n = { mesas: Number(b.mesas), envioPrecio: Number(b.envioPrecio), cadetePago: Number(b.cadetePago) };
  if (!Number.isInteger(n.mesas) || n.mesas < 1 || n.mesas > 200) return { error: "La cantidad de mesas tiene que ser un número entre 1 y 200." };
  for (const k of ["envioPrecio", "cadetePago"] as const) {
    if (!Number.isInteger(n[k]) || n[k] < 0 || n[k] > 1_000_000) return { error: "Los precios del envío van en pesos, sin puntos (0 si no se cobra)." };
  }
  const ocupada = db
    .prepare("SELECT MAX(mesa) AS m FROM pedidos WHERE entrega = 'mesa' AND estado != 'rechazado' AND mesa_cerrada = 0 AND mesa > ?")
    .get(n.mesas) as { m: number | null };
  if (ocupada.m) return { error: `La mesa ${ocupada.m} está ocupada. Cobrala y liberala antes de sacarla.` };
  const url = String(b.url ?? "").trim().replace(/\/+$/, "");
  if (url && !/^https?:\/\/[\w.:-]+$/.test(url)) return { error: "La dirección de la página tiene que ser como https://sarita.com.ar" };
  guardarValor("mesas", String(n.mesas));
  guardarValor("envio_precio", String(n.envioPrecio));
  guardarValor("cadete_pago", String(n.cadetePago));
  guardarValor("url_publica", url);
  return { ok: true as const };
}

export const leerCobro = (): Cobro => ({
  titular: leer("cobro_titular") ?? "",
  cuil: leer("cobro_cuil") ?? "",
  alias: leer("cobro_alias") ?? "",
  cbu: leer("cobro_cbu") ?? "",
  whatsapp: leer("cobro_whatsapp") ?? TEL_LOCAL,
});
export const hayTransferencia = () => {
  const c = leerCobro();
  return !!(c.alias || c.cbu);
};

// El último número del CUIL se calcula con los otros diez: así se detecta un error de tipeo.
function cuilValido(d: string) {
  const suma = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2].reduce((a, p, i) => a + p * Number(d[i]), 0);
  const v = 11 - (suma % 11);
  return d.length === 11 && Number(d[10]) === (v === 11 ? 0 : v);
}

export function guardarCobro(b: Record<string, unknown>) {
  const t = (k: string, max: number) => String(b[k] ?? "").replace(/[<>]/g, "").trim().slice(0, max);
  const cuil = t("cuil", 20).replace(/\D/g, "");
  if (cuil && !cuilValido(cuil)) return { error: "Revisá el CUIL: hay un número mal (son 11 números)." };
  const cbu = t("cbu", 40).replace(/\D/g, "");
  if (cbu && cbu.length !== 22) return { error: "El CBU o CVU tiene 22 números." };
  const alias = t("alias", 30);
  if (alias && !/^[a-zA-Z0-9.-]{6,20}$/.test(alias)) return { error: "Revisá el alias: entre 6 y 20 letras, números, puntos o guiones." };
  const whatsapp = normalizarTelefono(t("whatsapp", 30)) ?? "";
  if (!whatsapp) return { error: "Revisá el número para los comprobantes: código de área y número." };
  guardarValor("cobro_titular", t("titular", 60));
  guardarValor("cobro_cuil", cuil ? `${cuil.slice(0, 2)}-${cuil.slice(2, 10)}-${cuil[10]}` : "");
  guardarValor("cobro_alias", alias);
  guardarValor("cobro_cbu", cbu);
  guardarValor("cobro_whatsapp", whatsapp);
  return { ok: true as const };
}

// ---------- Página de inicio ----------

export function leerPagina(): { quienes: string; fotos: string[] } {
  return { quienes: leer("pagina_quienes") ?? "", fotos: JSON.parse(leer("pagina_fotos") ?? "[]") as string[] };
}

export function guardarPagina(b: Record<string, unknown>) {
  const fotos = (Array.isArray(b.fotos) ? b.fotos : []).filter((f): f is string => typeof f === "string" && /^[a-z0-9]+\.(jpg|png|webp)$/.test(f)).slice(0, 12);
  guardarValor("pagina_quienes", String(b.quienes ?? "").replace(/[<>]/g, "").trim().slice(0, 1200));
  guardarValor("pagina_fotos", JSON.stringify(fotos));
  return { ok: true as const };
}
