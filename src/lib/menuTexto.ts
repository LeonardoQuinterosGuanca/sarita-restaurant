// Lee el menú del día tal como se escribe en WhatsApp:
//   ● Salpicon de pollo (lechuga, tomate, huevo)$ 9.500
//   ~ Suprema con guar $ 8.800
// y lo convierte en platos. No usa servicios pagos: funciona en el momento,
// sin internet. Lo que no entiende lo devuelve como "dudas" para preguntar.

export type PlatoLeido = {
  nombre: string;
  descripcion: string;
  precio: number;
  llevaGuarnicion: boolean;
  stock: number | null; // si el texto lo dice ("10 porciones"); si no, se pregunta
  linea: string;
};

export type Lectura = { platos: PlatoLeido[]; dudas: string[] };

// Palabras que suelen escribirse sin tilde.
const TILDES: Record<string, string> = {
  salpicon: "salpicón", pure: "puré", jamon: "jamón", limon: "limón", atun: "atún", maiz: "maíz",
  noquis: "ñoquis", lasana: "lasaña", champinon: "champiñón", champinones: "champiñones",
  albondigas: "albóndigas", rucula: "rúcula", dia: "día",
};

const conTildes = (s: string) =>
  s.replace(/[A-Za-zñÑ]+/g, (w) => {
    const t = TILDES[w.toLowerCase()];
    if (!t) return w;
    return w[0] === w[0].toUpperCase() ? t[0].toUpperCase() + t.slice(1) : t;
  });

const mayuscula = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

// "con guar", "c/guarn.", "con guarnición", "+ guarnicion", "con guarni"
const GUARNICION = /\s*(?:\bcon\b|c\/|\+)\s*guar\w*\.?/i;
const PRECIO = /\$\s*([\d.,]+)|(\d{1,3}(?:\.\d{3})+|\d{4,6})(?:,\d{1,2})?\s*(?:pesos)?\s*$/i;
const PORCIONES = /\(?\s*(\d{1,3})\s*(?:porc(?:iones|\.)?|unid(?:ades|\.)?|u\.)\s*\)?/i;

function leerPrecio(crudo: string): number | null {
  const sinCentavos = crudo.replace(/,\d{1,2}$/, "");
  const n = Number(sinCentavos.replace(/[.,]/g, ""));
  return Number.isInteger(n) && n > 0 && n < 10_000_000 ? n : null;
}

export function leerMenu(texto: string): Lectura {
  const platos: PlatoLeido[] = [];
  const dudas: string[] = [];

  for (const original of texto.split(/\r?\n/)) {
    // Sacar viñetas y emojis del principio.
    let l = original.replace(/^[\s\p{Extended_Pictographic}️●•·~\-*–—>✓✔▪◦○◆♦]+/u, "").trim();
    if (!l) continue;

    const m = PRECIO.exec(l);
    if (!m) {
      // Saludos y títulos ("Buenos días!!!", "MENÚ DEL DÍA") se ignoran;
      // si parece un plato sin precio, se pregunta.
      if (/^(hola|buen[oa]s?|menu|menú|hoy|feliz|les|para|pedidos|consultas)/i.test(l) || l.length < 4) continue;
      dudas.push(original.trim());
      continue;
    }
    const precio = leerPrecio(m[1] ?? m[2]);
    l = (l.slice(0, m.index) + l.slice(m.index + m[0].length)).trim();

    let stock: number | null = null;
    const p = PORCIONES.exec(l);
    if (p) {
      stock = Number(p[1]);
      l = l.replace(p[0], " ").trim();
    }

    // Lo que va entre paréntesis = qué lleva.
    const ingredientes: string[] = [];
    l = l.replace(/\(([^)]*)\)/g, (_, dentro: string) => {
      if (dentro.trim()) ingredientes.push(dentro.trim());
      return " ";
    });

    const llevaGuarnicion = GUARNICION.test(l);
    l = l.replace(GUARNICION, " ");

    // "Pastel de papa con ensalada tomate y lechuga" → nombre + acompañamiento fijo.
    let acompanamiento = "";
    const con = /\s+con\s+/i.exec(l);
    if (con) {
      const resto = l.slice(con.index + con[0].length);
      // Corto ("con fideos") queda en el nombre; largo va a la descripción.
      if (resto.trim().split(/\s+/).length > 2) {
        acompanamiento = resto;
        l = l.slice(0, con.index);
      }
    }

    const limpiar = (s: string) => s.replace(/\s+/g, " ").replace(/[\s:.,\-–—]+$/g, "").replace(/^[\s:.,\-–—]+/g, "").trim();
    const nombre = mayuscula(conTildes(limpiar(l)));
    if (nombre.length < 2 || precio === null) {
      dudas.push(original.trim());
      continue;
    }

    const partes: string[] = [];
    if (acompanamiento) {
      const a = conTildes(limpiar(acompanamiento)).replace(/^ensalada\s+(?!de\b)/i, "ensalada de ");
      partes.push(`Con ${a.toLowerCase()}`);
    }
    if (ingredientes.length) partes.push(mayuscula(conTildes(ingredientes.join(", ")).toLowerCase()));

    platos.push({
      nombre: nombre.slice(0, 60),
      descripcion: partes.join(". ").slice(0, 200),
      precio,
      llevaGuarnicion,
      stock,
      linea: original.trim(),
    });
  }
  return { platos, dudas };
}
