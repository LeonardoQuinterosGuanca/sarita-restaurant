import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { hayTransferencia, leerAjustes, leerCobro, leerLocal, leerTextosChat } from "./ajustes";
import { listarGuarniciones, listarPlatos } from "./carta";
import { db } from "./db";
import { pensar, transcribir } from "./ia";
import { pedidoAbierto } from "./pedidos";

const TEL = process.env.NEXT_PUBLIC_TELEFONO_LOCAL ?? "5493872267800";

export type Mensaje = {
  id: number;
  de: "cliente" | "asistente" | "dueno";
  texto: string;
  audio: boolean;
  segundos: number | null;
  accion: string | null;
  creado: number;
};

const CARPETA = path.join(process.cwd(), "data", "audios");
const DOS_HORAS = 2 * 60 * 60_000;
const TREINTA_DIAS = 30 * 24 * 60 * 60_000;
const pesos = (n: number) => "$" + n.toLocaleString("es-AR");

// ---------- Guardar y leer ----------

type Extra = { audio?: string; segundos?: number; accion?: string };

function guardar(clienteId: number, de: Mensaje["de"], texto: string, x: Extra = {}) {
  db.prepare("INSERT OR IGNORE INTO chats (cliente_id) VALUES (?)").run(clienteId);
  const r = db
    .prepare("INSERT INTO mensajes (cliente_id, de, texto, audio, segundos, accion, creado) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(clienteId, de, texto, x.audio ?? null, x.segundos ?? null, x.accion ?? null, Date.now());
  return Number(r.lastInsertRowid);
}

export function leerMensajes(clienteId: number, desde = 0): Mensaje[] {
  const filas = db
    .prepare("SELECT * FROM (SELECT * FROM mensajes WHERE cliente_id = ? AND id > ? ORDER BY id DESC LIMIT 100) ORDER BY id")
    .all(clienteId, desde) as (Omit<Mensaje, "audio"> & { audio: string | null })[];
  return filas.map(({ id, de, texto, audio, segundos, accion, creado }) => ({ id, de, texto, audio: !!audio, segundos, accion, creado }));
}

function chatDe(clienteId: number) {
  return (db.prepare("SELECT necesita_persona, pausado_hasta, visto_cliente FROM chats WHERE cliente_id = ?").get(clienteId) ?? {
    necesita_persona: 0,
    pausado_hasta: 0,
    visto_cliente: 0,
  }) as { necesita_persona: number; pausado_hasta: number; visto_cliente: number };
}

// Para el cliente: ¿espera o está hablando con una persona?
export function estadoChat(clienteId: number) {
  const c = chatDe(clienteId);
  return { esperando: !!c.necesita_persona, conPersona: c.pausado_hasta > Date.now(), abierto: pedidoAbierto(clienteId) ?? null };
}

export function marcarVisto(clienteId: number) {
  db.prepare("UPDATE chats SET visto_cliente = (SELECT COALESCE(MAX(id), 0) FROM mensajes WHERE cliente_id = ?) WHERE cliente_id = ?").run(clienteId, clienteId);
}

export function sinLeer(clienteId: number): number {
  const r = db
    .prepare("SELECT COUNT(*) AS n FROM mensajes WHERE cliente_id = ? AND de != 'cliente' AND id > ?")
    .get(clienteId, chatDe(clienteId).visto_cliente) as { n: number };
  return r.n;
}

// ---------- Audios ----------

// El tipo se decide por el contenido, no por lo que dice el navegador.
export function tipoAudio(b: Uint8Array): "webm" | "ogg" | "mp4" | null {
  const txt = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return "webm";
  if (txt(0, 4) === "OggS") return "ogg";
  if (txt(4, 4) === "ftyp") return "mp4";
  return null;
}

export function guardarAudio(datos: Uint8Array) {
  const ext = tipoAudio(datos);
  if (!ext) return null;
  mkdirSync(CARPETA, { recursive: true });
  // Los audios de más de 30 días se borran solos.
  const viejos = db.prepare("SELECT id, audio FROM mensajes WHERE audio IS NOT NULL AND creado < ?").all(Date.now() - TREINTA_DIAS) as { id: number; audio: string }[];
  for (const v of viejos) {
    rmSync(path.join(CARPETA, v.audio), { force: true });
    db.prepare("UPDATE mensajes SET audio = NULL WHERE id = ?").run(v.id);
  }
  const nombre = `${randomBytes(12).toString("hex")}.${ext}`;
  writeFileSync(path.join(CARPETA, nombre), datos);
  return { nombre, ext };
}

// clienteId = null → lo pide el dueño (puede escuchar cualquiera).
export function leerAudio(mensajeId: number, clienteId: number | null) {
  const m = db.prepare("SELECT cliente_id, audio FROM mensajes WHERE id = ?").get(mensajeId) as { cliente_id: number; audio: string | null } | undefined;
  if (!m?.audio || (clienteId !== null && m.cliente_id !== clienteId)) return null;
  try {
    return { datos: readFileSync(path.join(CARPETA, m.audio)), tipo: `audio/${m.audio.split(".")[1]}` };
  } catch {
    return null;
  }
}

// ---------- El asistente ----------

const limpiar = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();

type Pedido = { id: number; estado: string; entrega: string; total: number; mesa: number | null; creado: number };
const ultimoPedido = (clienteId: number) =>
  db
    .prepare("SELECT id, estado, entrega, total, mesa, creado FROM pedidos WHERE cliente_id = ? AND creado > ? ORDER BY estado IN ('nuevo','en_cocina','listo') DESC, id DESC LIMIT 1")
    .get(clienteId, Date.now() - 12 * 60 * 60_000) as Pedido | undefined;

function textoEstado(p: Pedido) {
  switch (p.estado) {
    case "nuevo":
      return `Recibimos tu pedido N.º ${p.id}. El mostrador lo está revisando.${p.entrega === "mesa" && !p.mesa ? " Una vez que llegues, escaneá el QR de tu mesa así te llevamos el pedido." : ""}`;
    case "en_cocina":
      return `Tu pedido N.º ${p.id} ya está en la cocina. Te aviso por acá cuando esté listo 👨‍🍳`;
    case "listo":
      return p.entrega === "envio"
        ? `¡Tu pedido N.º ${p.id} ya salió para tu casa! Total: ${pesos(p.total)} 🛵`
        : p.entrega === "mesa"
          ? p.mesa
            ? `¡Tu pedido N.º ${p.id} está listo! En un momento te lo llevamos a la mesa ${p.mesa} 🍽️`
            : `¡Tu pedido N.º ${p.id} está listo! Una vez que llegues, escaneá el QR de tu mesa así te llevamos el pedido. 🍽️`
          : `¡Tu pedido N.º ${p.id} está listo! Ya podés pasar a retirarlo por Córdoba 613. Total: ${pesos(p.total)} 🍽️`;
    case "entregado":
      return `Tu pedido N.º ${p.id} ya fue entregado. ¡Que lo disfrutes!`;
    default:
      return `No pudimos tomar tu pedido N.º ${p.id}. Escribinos por acá y te explicamos.`;
  }
}

type Respuesta = { texto: string; accion?: string } | "persona" | null;

// Repuesto para cuando la IA no responde (sin internet o sin cupo): consultas comunes, con los datos del sistema.
function porReglas(original: string, clienteId: number, maxPlatos = 6): Respuesta {
  const t = limpiar(original);
  const palabras = t.split(" ").length;
  const es = (r: RegExp) => r.test(t);
  const textos = leerTextosChat();

  if (es(/\b(reclam\w*|quej\w*|cancel\w*|devol\w*|equivoc\w*|falt(o|aba|aron)|alerg\w*|celiac\w*|tacc|gluten|diabet\w*|embarazad\w*|mal estado|cambiar)\b/)) return "persona";
  if (es(/\b(llego|vino|estaba|esta) (muy |re |toda? )?(fri[oa]|crud[oa]|fe[oa]|quemad[oa])\b/)) return "persona";
  if (es(/\b(una persona|humano|encargad[oa]|duen[oa]|hablar con (alguien|ustedes)|que me atiendan|alguien del local|pregunt\w* al local|reserv\w*)\b/)) return "persona";

  // Cuenta algo que ya pasó con la comida: lo atiende una persona.
  if (es(/\b(el otro dia|ayer|anoche|la otra vez|la semana pasada)\b/) || es(/\b(comida|pedido|plato)\b.*\b(me|nos) (llego|vino|dieron|mandaron)\b/)) return "persona";

  const quierePedir = es(/\b(quiero|quisiera|puedo|como)( \w+)? (pedir|encargar|pido|hago|hacer)\b|\bhacer (un|el|mi) pedido\b|\bpara pedir\b/);
  if (!quierePedir && es(/\b(mi|el) pedido\b|\bcuanto falta\b|\bfalta mucho\b|^y ahora\b|\b(ya )?esta list\w*\b|\bdemora\w*\b|\btarda\w*\b/)) {
    const p = ultimoPedido(clienteId);
    return p ? { texto: textoEstado(p) } : { texto: "No encuentro un pedido tuyo de hoy. ¿Querés hacer uno?", accion: "pedir" };
  }

  const platos = listarPlatos(true);
  const pedidas = t.split(" ").filter((w) => w.length > 3).map((w) => w.replace(/(es|s)$/, ""));
  const comunes = new Set(["para", "con", "sopa", "casa", "casero", "menu", "dia", "plato", "agua", "grande", "chico", "chica"]);
  const hallados = platos.filter((p) =>
    limpiar(p.nombre).split(" ").some((w) => w.length > 3 && !comunes.has(w) && pedidas.includes(w.replace(/(es|s)$/, ""))),
  );
  // "¿Con qué viene la suprema?" no se contesta con el precio: lo piensa la IA (o una persona).
  const detalle = es(/\b(guarnicion\w*|con|sin|dos|tres|cuatro|cinco|[2-9]|total|lleva|trae|viene|ingredientes?|porcion\w*|recomend\w*|elegir|picante|hecho|hecha)\b/);
  if (hallados.length && detalle) return null;
  if (hallados.length) {
    const lista = hallados.filter((p, i) => hallados.findIndex((x) => x.nombre === p.nombre && x.precio === p.precio) === i).slice(0, 4).map((p) => (p.stock === 0 ? `${p.nombre} (hoy se agotó)` : `${p.nombre} a ${pesos(p.precio)}`));
    const hay = hallados.some((p) => p.stock !== 0);
    return { texto: hay ? `Sí, tenemos ${lista.join(", ")}. Lo podés pedir desde la carta.` : `Hoy no nos queda: ${lista.join(", ")}.`, accion: "pedir" };
  }
  if (es(/\b(menu|carta|platos?|comidas?|precios?|que hay|que tienen|bebidas?)\b/)) {
    const hoy = platos.filter((p) => p.stock !== 0 && (es(/\bbebidas?\b/) ? p.categoria === "Bebidas" : p.categoria !== "Bebidas"));
    if (!hoy.length) return { texto: "Todavía no cargamos el menú de hoy. Fijate en un rato, que lo vamos subiendo por acá." };
    const lista = hoy.slice(0, maxPlatos).map((p) => `${p.nombre} (${pesos(p.precio)})`).join(", ");
    const bebidas = es(/\bbebidas?\b/);
    return { texto: `Hoy tenemos: ${lista}${hoy.length > maxPlatos ? " y más" : ""}.${bebidas ? "" : " Tocá el que quieras."}`, accion: bebidas ? "pedir" : "menu" };
  }
  if (es(/\b(horarios?|a que hora|abren|abierto|abiertos|cierran|atienden)\b/)) {
    return { texto: textos.horario || `El horario no lo tengo cargado. Podés llamar al ${telefonoLindo(TEL)}, o si querés se lo pregunto al local.`, accion: textos.horario ? undefined : "preguntar" };
  }
  if (es(/\b(donde (estan|quedan?|es|se encuentran)|direccion|ubicacion|como llego)\b/)) return { texto: "Estamos en Córdoba 613, Salta Capital." };
  if (es(/\b(pagar|pago|pagos|tarjeta|transferencia|transferir|transfiero|alias|cbu|cvu|cuil|comprobante|mercado pago|efectivo|debito|credito)\b/)) {
    const t = es(/\b(transferencia|transferir|transfiero|alias|cbu|cvu|cuil|comprobante)\b/) && textoTransferencia();
    return { texto: t || textos.pagos || `Podés pagar en efectivo${hayTransferencia() ? " o por transferencia" : ""}. Si comés en el local, pagás al final.` };
  }
  if (es(/\b(qr|mesas?|comer (ahi|alla|en el local))\b/)) {
    return { texto: "Para comer acá, escaneá el QR de tu mesa y pedí desde el celular, sin registrarte: te lo llevamos. También podés pedir antes de venir y escanear el QR cuando llegues.", accion: "pedir" };
  }
  if (es(/\b(envios?|envian|delivery|domicilio|mandan)\b/)) {
    return { texto: `El envío a domicilio se habilita después de tus primeros 3 pedidos en el local${leerLocal().envioPrecio ? ` y sale ${pesos(leerLocal().envioPrecio)}` : ""}.${textos.envio ? " " + textos.envio : ""}` };
  }
  if (es(/\b(sopa|bol|bandeja)\b/)) {
    const a = leerAjustes();
    if (!a.sopaActiva) return { texto: "Hoy no hay sopa." };
    return { texto: `¡Sí, hoy hay sopa! En el local te la servimos en la mesa. Para llevar, si traés tu bol no pagás bandeja${a.sopaPrecioBandeja ? `; si no, la bandeja sale ${pesos(a.sopaPrecioBandeja)}` : ""}.`, accion: "pedir" };
  }
  if (quierePedir) return { texto: "¡Dale! Elegís en la carta y el pedido llega directo al mostrador.", accion: "pedir" };
  if (palabras <= 5 && es(/\b(gracias|genial|perfecto|buenisimo|joya|listo|ok|dale)\b/)) return { texto: "¡De nada! Cualquier cosa escribime por acá 😊" };
  if (palabras <= 5 && es(/\b(hola|buenas|buen dia|buenos dias)\b/)) {
    return { texto: "¡Hola! Soy Sarita 😊 Mirá lo que hay hoy: tocá el plato que quieras y lo armamos. También podés preguntarme lo que sea, escribiendo o con un audio.", accion: "menu" };
  }
  return null;
}

// A dónde transferir y a qué número mandar el comprobante.
function textoTransferencia() {
  if (!hayTransferencia()) return "";
  const c = leerCobro();
  const datos = [c.alias && `alias ${c.alias}`, c.cbu && `CBU/CVU ${c.cbu}`, c.cuil && `CUIL ${c.cuil}`, c.titular && `a nombre de ${c.titular}`].filter(Boolean).join(", ");
  return `Podés transferir a: ${datos}. Después mandanos el comprobante al ${telefonoLindo(c.whatsapp)}.`;
}
const telefonoLindo = (t: string) => t.replace(/^549(\d{3})(\d{3})(\d+)$/, "$1 $2-$3");

const PASOS: Record<string, string> = {
  nuevo: "ESPERANDO que el mostrador lo acepte. NO entró a la cocina ni se está cocinando; no digas que sí",
  en_cocina: "EN LA COCINA, cocinándose; todavía no está listo",
  listo: "LISTO",
  entregado: "ya entregado",
  rechazado: "el local no lo pudo tomar",
};

function detallePedido(p: Pedido) {
  const items = db.prepare("SELECT cantidad, nombre, guarnicion FROM pedido_items WHERE pedido_id = ?").all(p.id) as { cantidad: number; nombre: string; guarnicion: string | null }[];
  const antes = (db.prepare("SELECT COUNT(*) AS n FROM pedidos WHERE estado IN ('nuevo','en_cocina') AND id < ? AND creado > ?").get(p.id, Date.now() - 12 * 60 * 60_000) as { n: number }).n;
  const min = Math.round((Date.now() - p.creado) / 60_000);
  const enCurso = p.estado === "nuevo" || p.estado === "en_cocina";
  const donde = p.entrega === "envio" ? "envío a domicilio" : p.entrega === "retiro" ? "pasa a buscarlo por Córdoba 613" : p.mesa ? `en la mesa ${p.mesa}` : "para comer en el local, todavía sin mesa: al llegar tiene que escanear el QR de su mesa";
  return [
    `Pedido de este cliente: N.º ${p.id}, ${items.map((i) => `${i.cantidad} ${i.nombre}${i.guarnicion ? ` con ${i.guarnicion}` : ""}`).join(", ")}. Total ${pesos(p.total)}. Entrega: ${donde}.`,
    `Estado real del pedido: ${PASOS[p.estado] ?? p.estado}.${p.estado === "listo" ? (p.entrega === "envio" ? " Ya salió para su casa." : p.entrega === "retiro" ? " Ya puede pasar a retirarlo." : p.mesa ? " Se lo están llevando a la mesa." : "") : ""} Lo hizo hace ${min < 1 ? "menos de un minuto" : min < 90 ? `${min} minutos` : `${Math.round(min / 60)} horas`}.`,
    enCurso && (antes ? `Pedidos de otros que están antes: ${antes}.` : "No hay otros pedidos antes que el suyo."),
    enCurso && "No hay un tiempo estimado cargado. Cuando cambie de paso, el aviso le llega solo por este chat.",
  ].filter(Boolean).join("\n");
}

// Lo que más pide, para recomendarle con criterio.
function gustos(clienteId: number) {
  const f = db
    .prepare("SELECT i.nombre, SUM(i.cantidad) AS n FROM pedido_items i JOIN pedidos p ON p.id = i.pedido_id WHERE p.cliente_id = ? AND p.estado = 'entregado' GROUP BY i.nombre ORDER BY n DESC LIMIT 3")
    .all(clienteId) as { nombre: string; n: number }[];
  return f.length ? `Otras veces pidió: ${f.map((x) => x.nombre).join(", ")}.` : "Todavía no tiene pedidos anteriores.";
}

// El nombre no sale de esta computadora: la IA escribe {nombre} y se completa acá.
function ponerNombre(texto: string, clienteId: number) {
  const n = ((db.prepare("SELECT nombre FROM clientes WHERE id = ?").get(clienteId) as { nombre: string | null } | undefined)?.nombre ?? "").trim().split(/\s+/)[0];
  return (n ? texto.replace(/\{nombre\}/gi, n) : texto.replace(/,?\s*\{nombre\}/gi, "")).trim();
}

const DERIVO = "Eso te lo tiene que contestar alguien del local. Ya les avisé: te responden por acá.";
const TRABA = "Uy, me trabé un segundito 🙈 ¿Me lo escribís de nuevo?";
// Si recién lo ofrece, todavía no se avisa: primero tiene que aceptar.
const OFRECE = /\bquerés que (se lo |le |les |lo )?(pregunte|consulte|averigüe|avise)[^?]*\?/i;
// Salud: aunque la IA no lo note, al local se le avisa siempre.
const SALUD = /\b(alerg\w*|celiac\w*|tacc|gluten|diabet\w*|embarazad\w*|hipertens\w*|intoleran\w*|intoxic\w*)\b/;

// La IA dice qué platos son; los nombres, los precios y la suma salen de la carta.
type ItemBorrador = { platoId: number; guarnicionId: number | "sin" | null; cantidad: number; nota?: string; opciones?: string[] };
function buscarPlatos(lista: unknown) {
  const items: ItemBorrador[] = [];
  const problemas: string[] = [];
  let total = 0;
  const carta = listarPlatos(true);
  const guarniciones = listarGuarniciones(true);
  const llano = (x: string) => limpiar(x).split(" ").map((w) => w.replace(/(es|s)$/, "")).join(" ");
  const buscar = <T extends { nombre: string }>(de: T[], nombre: unknown) => {
    const n = typeof nombre === "string" ? llano(nombre) : "";
    if (!n) return undefined;
    return de.find((x) => llano(x.nombre) === n) ?? de.find((x) => llano(x.nombre).startsWith(n)) ?? de.find((x) => n.startsWith(llano(x.nombre)));
  };
  for (const x of (Array.isArray(lista) ? lista : []).slice(0, 20) as { plato?: unknown; guarnicion?: unknown; cantidad?: unknown; nota?: unknown }[]) {
    const pedido = typeof x?.plato === "string" ? x.plato.replace(/[<>{}]/g, "").trim().slice(0, 40) : "";
    // Primero entre los que quedan: puede haber dos con el mismo nombre.
    const plato = buscar(carta.filter((p) => p.stock !== 0), pedido);
    if (!plato) {
      const agotado = buscar(carta, pedido);
      if (pedido) problemas.push(agotado ? `${agotado.nombre} hoy se agotó` : `${pedido} no está en la carta de hoy`);
      continue;
    }
    const quiere = Math.max(1, Math.min(20, Math.round(Number(x.cantidad)) || 1));
    const cantidad = Math.min(quiere, plato.stock ?? 20);
    if (cantidad < quiere) problemas.push(`de ${plato.nombre} ${plato.stock === 1 ? "queda 1" : `quedan ${plato.stock}`}`);
    const sin = typeof x.guarnicion === "string" && /^sin\b|^ningun/.test(limpiar(x.guarnicion));
    const g = plato.lleva_guarnicion && !sin ? buscar(guarniciones, x.guarnicion) : undefined;
    const nota = plato.categoria !== "Bebidas" && typeof x.nota === "string" ? x.nota.replace(/[<>]/g, "").trim().slice(0, 120) : "";
    items.push({ platoId: plato.id, guarnicionId: plato.lleva_guarnicion ? (g?.id ?? (sin ? "sin" : null)) : null, cantidad, ...(nota && { nota }) });
    total += (plato.precio + (g?.recargo ?? 0)) * cantidad;
  }
  return { items, problemas, total };
}
const sumarPlatos = (lista: unknown) => {
  const r = buscarPlatos(lista);
  return r.items.length && !r.problemas.length ? r.total : null;
};

// La tarjeta guardada en un mensaje, en palabras, para que la IA recuerde qué había armado.
function platosDeTarjeta(accion: string | null) {
  if (!accion?.startsWith("pedido:")) return undefined;
  const carta = listarPlatos(false);
  const guarniciones = listarGuarniciones(false);
  return (JSON.parse(accion.slice(7)) as ItemBorrador[]).map((i) => ({
    plato: carta.find((p) => p.id === i.platoId)?.nombre ?? "",
    guarnicion: i.guarnicionId === "sin" ? "sin" : (guarniciones.find((g) => g.id === i.guarnicionId)?.nombre ?? null),
    cantidad: i.cantidad,
    nota: i.nota ?? null,
  }));
}

const ARMADO = ["¡Dale! Te dejé el pedido armado.", "¡Buenísimo! Ya te lo armé.", "¡Va! Acá está tu pedido."];
function textoTarjeta(items: ItemBorrador[], problemas: string[], total: number, clienteId: number) {
  const n = (db.prepare("SELECT COUNT(*) AS n FROM mensajes WHERE cliente_id = ? AND (accion LIKE 'pedido:%' OR accion LIKE 'enviado:%')").get(clienteId) as { n: number }).n;
  const lleva = new Set(listarPlatos(true).filter((p) => p.lleva_guarnicion).map((p) => p.id));
  const falta = items.some((i) => i.guarnicionId === null && lleva.has(i.platoId));
  const ojo = problemas.length ? ` Ojo: ${problemas.join("; ")}.` : "";
  const abierto = pedidoAbierto(clienteId);
  if (abierto) return `¡Dale!${ojo} ${falta ? "Elegí la guarnición" : "Fijate que esté bien"} y tocá el botón: lo sumo a tu pedido N.º ${abierto.id}.`;
  return `${ARMADO[n % ARMADO.length]}${ojo} ${falta ? "" : `Son ${pesos(total)}. `}${falta ? "Elegí la guarnición, cómo lo querés y cómo pagás" : "Fijate que esté bien, elegí cómo lo querés y cómo pagás"}, y mandalo desde acá.`;
}

// ¿Esta tarjeta todavía se puede mandar? Evita que un doble toque mande dos pedidos.
export function tarjetaPendiente(clienteId: number, mensajeId: number) {
  const m = db.prepare("SELECT accion FROM mensajes WHERE id = ? AND cliente_id = ?").get(mensajeId, clienteId) as { accion: string | null } | undefined;
  return !!m?.accion?.startsWith("pedido:");
}
export function tarjetaEnviada(clienteId: number, mensajeId: number, pedidoId: number, total: number) {
  db.prepare("UPDATE mensajes SET accion = ? WHERE id = ? AND cliente_id = ?").run(`enviado:${pedidoId}:${total}`, mensajeId, clienteId);
}

// Suma lo nuevo a lo que ya estaba en la tarjeta, sin tocar lo que el cliente había elegido.
function juntar(antes: ItemBorrador[], nuevos: ItemBorrador[]) {
  // Si la IA repitió toda la tarjeta, esa ya es la lista completa.
  const repite = antes.length > 0 && antes.every((a) => nuevos.some((n) => n.platoId === a.platoId && n.cantidad >= a.cantidad));
  if (repite && nuevos.length > antes.length) return nuevos;
  const lista = antes.map((x) => ({ ...x }));
  const carta = listarPlatos(true);
  for (const n of nuevos) {
    const igual = lista.find((x) => x.platoId === n.platoId && x.guarnicionId === n.guarnicionId && !x.nota && !n.nota);
    if (igual) igual.cantidad = Math.min(igual.cantidad + n.cantidad, carta.find((c) => c.id === n.platoId)?.stock ?? 20, 20);
    else lista.push(n);
  }
  return lista.slice(0, 20);
}
function totalDe(items: ItemBorrador[]) {
  const carta = listarPlatos(true);
  const guarniciones = listarGuarniciones(true);
  return items.reduce((s, i) => s + ((carta.find((p) => p.id === i.platoId)?.precio ?? 0) + (guarniciones.find((g) => g.id === i.guarnicionId)?.recargo ?? 0)) * i.cantidad, 0);
}

// La última tarjeta, si sigue sin mandar.
function tarjetaAbierta(clienteId: number) {
  const m = db
    .prepare("SELECT id, accion, creado FROM mensajes WHERE cliente_id = ? AND (accion LIKE 'pedido:%' OR accion LIKE 'enviado:%') ORDER BY id DESC LIMIT 1")
    .get(clienteId) as { id: number; accion: string; creado: number } | undefined;
  if (!m?.accion.startsWith("pedido:") || m.creado < Date.now() - 12 * 60 * 60_000) return null;
  return { id: m.id, items: JSON.parse(m.accion.slice(7)) as ItemBorrador[] };
}

// Lo que el cliente cambia en la tarjeta queda guardado: así, si después escribe "agregale una gaseosa", no se pierde.
export function guardarTarjeta(clienteId: number, mensajeId: number, lista: unknown) {
  const ids = new Set(listarPlatos(true).map((p) => p.id));
  const items: ItemBorrador[] = (Array.isArray(lista) ? lista : []).slice(0, 20).filter((x) => ids.has(Number(x?.platoId))).map((x) => ({
    platoId: Number(x.platoId),
    guarnicionId: x.guarnicionId === "sin" ? "sin" : Number(x.guarnicionId) || null,
    cantidad: Math.max(1, Math.min(20, Math.round(Number(x.cantidad)) || 1)),
    ...(typeof x.nota === "string" && x.nota && { nota: x.nota.replace(/[<>]/g, "").slice(0, 120) }),
    ...(Array.isArray(x.opciones) && x.opciones.length && { opciones: x.opciones.slice(0, 12).map((o: unknown) => String(o).slice(0, 40)) }),
  }));
  db.prepare("UPDATE mensajes SET accion = ? WHERE id = ? AND cliente_id = ? AND accion LIKE 'pedido:%'").run(`pedido:${JSON.stringify(items)}`, mensajeId, clienteId);
}

// Tocó un plato en el menú del chat: se suma a la tarjeta abierta, o empieza una. No usa IA.
export function agregarPlato(clienteId: number, platoId: number) {
  const plato = listarPlatos(true).find((p) => p.id === platoId);
  if (!plato || plato.stock === 0) return { error: "Ese plato se acaba de agotar. Elegí otro." };
  const abierta = tarjetaAbierta(clienteId);
  const items = abierta?.items ?? [];
  const igual = plato.lleva_guarnicion ? undefined : items.find((i) => i.platoId === platoId);
  if (igual) igual.cantidad = Math.min(igual.cantidad + 1, plato.stock ?? 20, 20);
  else items.push({ platoId, guarnicionId: null, cantidad: 1 });
  const accion = `pedido:${JSON.stringify(items)}`;
  const texto = `¡Dale! Sumé ${plato.nombre}. ¿Algo más? Si ya está, mandalo desde acá.`;
  const ultimo = leerMensajes(clienteId).at(-1)?.id;
  if (abierta && abierta.id === ultimo) {
    db.prepare("UPDATE mensajes SET accion = ?, texto = ? WHERE id = ?").run(accion, texto, abierta.id);
    return { id: abierta.id };
  }
  return { id: guardar(clienteId, "asistente", texto, { accion }) };
}

// Piensa Sarita; si la IA no responde, quedan las reglas.
async function contestar(clienteId: number, texto: string, maxPlatos?: number): Promise<{ texto: string; accion?: string; avisar: boolean }> {
  const historial = leerMensajes(clienteId).filter((x) => x.texto && x.texto !== DERIVO && x.texto !== DERIVO_VIEJO && x.texto !== TRABA).slice(-12).map((x) => ({ de: x.de, texto: x.texto, platos: platosDeTarjeta(x.accion) }));
  const p = await pensar(datosParaIA(clienteId), historial, sumarPlatos);
  if (!p) {
    const r = porReglas(texto, clienteId, maxPlatos);
    if (r === null && leerMensajes(clienteId).findLast((x) => x.de !== "cliente")?.texto !== TRABA) return { texto: TRABA, avisar: false };
    return r === null || r === "persona" ? { texto: DERIVO, avisar: true } : { ...r, avisar: false };
  }
  const salud = SALUD.test(limpiar(texto));
  if (p.mostrar === "pedido") {
    const b = buscarPlatos(p.platos);
    const { problemas } = b;
    const items = p.sumar && b.items.length ? juntar(tarjetaAbierta(clienteId)?.items ?? [], b.items) : b.items;
    const total = totalDe(items);
    // Lo que ya había elegido en la ensalada, la IA no lo sabe: se conserva.
    for (const i of items) {
      const antes = tarjetaAbierta(clienteId)?.items.find((x) => x.platoId === i.platoId && x.guarnicionId === i.guarnicionId);
      if (antes?.opciones) i.opciones = antes.opciones;
    }
    const extra = salud ? " Por lo que me contás de tu salud, ya le avisé al local: esperá que te respondan por acá antes de mandarlo." : "";
    if (!items.length) return { texto: `Uy, ${problemas.join("; ") || "eso no lo encontré en la carta de hoy"}. Mirá lo que hay y elegí.${extra}`, accion: "menu", avisar: salud };
    return { texto: textoTarjeta(items, problemas, total, clienteId) + extra, accion: `pedido:${JSON.stringify(items)}`, avisar: salud };
  }
  // El nombre, cada tanto: si lo dijo hace poco, esta vez no.
  const nombrado = historial.filter((x) => x.de === "asistente").slice(-4).some((x) => ponerNombre("{nombre}", clienteId) && x.texto.includes(ponerNombre("{nombre}", clienteId)));
  let t = nombrado ? p.texto.replace(/,?\s*\{nombre\}/gi, "").trim() : ponerNombre(p.texto, clienteId);
  const cancela = /\b(cancel[aeo]\w*|anul[aeo]\w*)\b/.test(limpiar(texto)) && !!ultimoPedido(clienteId);
  if (cancela && !p.avisar) t += " Ya le avisé al local y te responden por acá.";
  if (salud && !p.avisar) t += " Igual ya le avisé al local, así te lo confirman por acá.";
  if (p.mostrar === "transferencia" && hayTransferencia()) t += " " + textoTransferencia();
  // Preguntó cuánto sale: además del precio, la tarjeta lista para pedirlo.
  if (!p.mostrar && !p.avisar && !salud && !cancela) {
    const { items, problemas } = buscarPlatos(p.platos);
    if (items.length && !problemas.length) return { texto: t, accion: `pedido:${JSON.stringify(items)}`, avisar: false };
  }
  const saluda = /^(hola|buenas|buen dia|buenos dias|buenas (tardes|noches))( sarita| que tal| como (estas|andas))*$/.test(limpiar(texto));
  return { texto: t, accion: p.mostrar === "menu" || saluda ? "menu" : p.mostrar === "carta" ? "pedir" : undefined, avisar: salud || cancela || (p.avisar && !OFRECE.test(t)) };
}
const DERIVO_VIEJO = "Eso prefiero que te lo conteste alguien del local. Ya les avisé: te responden por acá.";
const avisarAlLocal = (clienteId: number) => db.prepare("UPDATE chats SET necesita_persona = 1 WHERE cliente_id = ?").run(clienteId);

function datosParaIA(clienteId: number) {
  const t = leerTextosChat();
  const a = leerAjustes();
  const l = leerLocal();
  const p = ultimoPedido(clienteId);
  return [
    "Dirección: Córdoba 613, Salta Capital.",
    `Carta de hoy: ${listarPlatos(true).map((x) => `${x.nombre} ${pesos(x.precio)}${x.descripcion ? ` (${x.descripcion})` : ""}${x.stock === 0 ? " AGOTADO" : x.stock !== null && x.stock <= 5 ? ` quedan ${x.stock}` : ""}${x.lleva_guarnicion ? " con guarnición a elección" : ""}`).join("; ")}.`,
    `Guarniciones: ${listarGuarniciones(true).map((g) => `${g.nombre}${g.recargo ? ` +${pesos(g.recargo)}` : " incluida"}`).join("; ")}.`,
    `Sopa: ${a.sopaActiva ? `sí, en la mesa sin cargo; para llevar, bandeja ${pesos(a.sopaPrecioBandeja)} si no trae bol` : "hoy no hay"}.`,
    `Envío a domicilio: se habilita después de 3 pedidos en el local${l.envioPrecio ? `; cuesta ${pesos(l.envioPrecio)}` : ""}.`,
    "La sopa y las guarniciones acompañan a un plato: no se venden solas.",
    "Formas de pedir: por este chat, diciendo qué quiere, o desde la carta de la página, para pasar a buscar, con envío, o para comer en el local.",
    "En el local: cada mesa tiene un QR; se escanea y se abre la página de esa mesa, donde se pide desde el celular sin cuenta ni registro, y se paga al final. También puede tomar el pedido un mozo. Se puede pedir antes de venir y escanear el QR al llegar.",
    `Teléfono del local: ${telefonoLindo(TEL)}.`,
    hayTransferencia() ? "Transferencia: sí se acepta." : "Transferencia: por ahora no hay datos cargados.",
    t.horario && `Horario: ${t.horario}`,
    t.pagos && `Pagos: ${t.pagos}`,
    t.envio && `Más sobre envíos: ${t.envio}`,
    t.extra && `Otros datos del local: ${t.extra}`,
    `Ahora en Salta: ${new Date().toLocaleString("es-AR", { timeZone: "America/Argentina/Salta", weekday: "long", hour: "2-digit", minute: "2-digit" })}.`,
    p ? detallePedido(p) : "Pedido de este cliente: no tiene pedidos de hoy.",
    gustos(clienteId),
  ].filter(Boolean).join("\n");
}

export async function recibirMensaje(clienteId: number, m: { texto?: string; audio?: { datos: Uint8Array<ArrayBuffer>; nombre: string; ext: string; segundos: number } }) {
  let texto = (m.texto ?? "").trim().slice(0, 1000);
  const id = guardar(clienteId, "cliente", texto, m.audio ? { audio: m.audio.nombre, segundos: m.audio.segundos } : {});

  if (m.audio) {
    texto = (await transcribir(m.audio.datos, m.audio.ext)) ?? "";
    if (texto) db.prepare("UPDATE mensajes SET texto = ? WHERE id = ?").run(texto, id);
  }
  // Si ya atiende una persona, el asistente no se mete: solo avisa al mostrador.
  if (chatDe(clienteId).pausado_hasta > Date.now()) {
    db.prepare("UPDATE chats SET necesita_persona = 1 WHERE cliente_id = ?").run(clienteId);
    return id;
  }
  if (!texto) {
    avisarAlLocal(clienteId);
    guardar(clienteId, "asistente", "Uy, ese audio no lo pude escuchar bien. Ya se lo pasé al local; si querés, escribímelo y te contesto yo.");
    return id;
  }
  const r = await contestar(clienteId, texto);
  // Mientras pensaba pudo haber contestado el dueño: en ese caso, no pisarlo.
  if (chatDe(clienteId).pausado_hasta > Date.now()) return id;
  if (r.avisar) avisarAlLocal(clienteId);
  guardar(clienteId, "asistente", r.texto, { accion: r.accion });
  return id;
}

export function avisarCliente(clienteId: number, texto: string) {
  guardar(clienteId, "asistente", texto);
}

export function borrarChat(clienteId: number) {
  const audios = db.prepare("SELECT audio FROM mensajes WHERE cliente_id = ? AND audio IS NOT NULL").all(clienteId) as { audio: string }[];
  for (const a of audios) rmSync(path.join(CARPETA, a.audio), { force: true });
  db.prepare("DELETE FROM mensajes WHERE cliente_id = ?").run(clienteId);
  db.prepare("DELETE FROM chats WHERE cliente_id = ?").run(clienteId);
}

// Avisos automáticos cuando el pedido cambia de paso.
export function avisarPedido(pedidoId: number) {
  try {
    const p = db.prepare("SELECT id, estado, entrega, total, mesa, creado, pago, cliente_id FROM pedidos WHERE id = ? AND mozo IS NULL AND cliente_id NOT IN (SELECT id FROM clientes WHERE telefono = 'salon')").get(pedidoId) as (Pedido & { cliente_id: number; pago: string | null }) | undefined;
    if (p) guardar(p.cliente_id, "asistente", textoEstado(p) + (p.estado === "nuevo" && p.pago === "transferencia" ? ` ${textoTransferencia()}` : ""));
  } catch (e) {
    console.error("[chat] no se pudo avisar el pedido", pedidoId, (e as Error).message); // el pedido sigue igual
  }
}

// ---------- Panel del dueño ----------

export function listarChats() {
  return db
    .prepare(
      `SELECT c.id, c.nombre, c.telefono, h.necesita_persona AS espera, h.pausado_hasta > ? AS con_persona,
              m.texto, m.audio IS NOT NULL AS es_audio, m.de, m.creado
       FROM chats h JOIN clientes c ON c.id = h.cliente_id
       JOIN mensajes m ON m.id = (SELECT MAX(id) FROM mensajes WHERE cliente_id = h.cliente_id)
       ORDER BY h.necesita_persona DESC, m.id DESC LIMIT 100`,
    )
    .all(Date.now());
}

export function responderComoDueno(clienteId: number, texto: string, audio?: { nombre: string; segundos: number }) {
  if (!db.prepare("SELECT 1 FROM clientes WHERE id = ?").get(clienteId)) return false;
  guardar(clienteId, "dueno", texto.trim().slice(0, 1000), audio ? { audio: audio.nombre, segundos: audio.segundos } : {});
  db.prepare("UPDATE chats SET necesita_persona = 0, pausado_hasta = ? WHERE cliente_id = ?").run(Date.now() + DOS_HORAS, clienteId);
  return true;
}

export function reactivarAsistente(clienteId: number) {
  db.prepare("UPDATE chats SET necesita_persona = 0, pausado_hasta = 0 WHERE cliente_id = ?").run(clienteId);
}

// Texto que se puede escuchar: solo respuestas del local, y solo del chat propio.
export function textoParaVoz(mensajeId: number, clienteId: number) {
  const m = db
    .prepare("SELECT texto FROM mensajes WHERE id = ? AND cliente_id = ? AND de != 'cliente'")
    .get(mensajeId, clienteId) as { texto: string } | undefined;
  return m?.texto || null;
}

// ---------- Llamada dentro de la página ----------

// Cosas que la transcripción "inventa" cuando hay silencio o ruido.
const RUIDO = /^(que|eh|ah|mm+|you|gracias por ver.*|subtitulos.*|.*amara org.*|suscribete.*|musica)?$/;

// Contesta un turno de la llamada. La charla queda escrita en el chat; el audio no se guarda.
// Devuelve null si no se entendió nada.
export async function atenderLlamada(clienteId: number, audio: { datos: Uint8Array<ArrayBuffer>; ext: string }) {
  const oido = await transcribir(audio.datos, audio.ext);
  const t = limpiar(oido ?? "");
  if (!oido || RUIDO.test(t)) return null;
  guardar(clienteId, "cliente", oido, { accion: "llamada" });

  const palabras = t.split(" ").length;
  if (t === "no" || (palabras <= 6 && /\b(chau|adios|hasta luego|nos vemos|nada mas|eso es todo|no gracias|listo gracias|muchas gracias)\b/.test(t))) {
    return { oido, fin: true as const };
  }

  const r = await contestar(clienteId, oido, 3); // en voz alta, una lista larga cansa
  if (r.avisar) avisarAlLocal(clienteId);
  const tarjeta = r.accion?.startsWith("pedido:");
  const texto = tarjeta ? "¡Dale! Te lo dejé armado en el chat de la página. Abrilo, revisalo y mandalo. ¿Algo más?" : r.texto;
  const id = guardar(clienteId, "asistente", texto, { accion: tarjeta ? r.accion : "llamada" });
  marcarVisto(clienteId); // lo está escuchando
  return { oido, fin: false as const, id, texto, accion: r.avisar || tarjeta ? "chat" : (r.accion ?? null) };
}
