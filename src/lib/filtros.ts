// Filtros de la carta. Salen del nombre del plato, así el dueño no tiene que cargar nada más.
export const BEBIDAS = "Bebidas";
const TIPOS: [string, RegExp][] = [
  ["Carne", /carne|bife|lomo|costeleta|cuadril|colita|asado|vac[ií]o|peceto|matambre|h[ií]gado|milanesa|napolitana|hamburguesa|estofado|alb[oó]ndiga/i],
  ["Pollo", /pollo|suprema|pechuga|pata.?muslo/i],
  ["Cerdo y pescado", /cerdo|bondiola|jam[oó]n|pescado|merluza|at[uú]n|trucha|salm[oó]n/i],
  ["Minutas", /milanesa|napolitana|suprema|hamburguesa|lomito|s[aá]ndwich|sandwich|papas fritas|omelette|tortilla|revuelto|rabas/i],
  ["Pastas", /fideo|tallar|ñoqui|noqui|raviol|lasa[ñg]|sorrentin|canelon|pasta|ravioles/i],
  ["Sin carne", /zapallito|verdura|ensalada|vegetal|vegetar|papa con queso|tortilla|omelette|soja|berenjena|calabaza|polenta|guiso de lentejas/i],
];

type Algo = { nombre: string; descripcion?: string; categoria: string };
export function tiposDe(p: Algo): string[] {
  if (p.categoria === BEBIDAS) return [BEBIDAS];
  const t = TIPOS.filter(([, r]) => r.test(p.nombre)).map(([n]) => n);
  // "Suprema napolitana" es de pollo, aunque "napolitana" sola sea de carne.
  return t.includes("Pollo") && !/carne|bife|lomo/i.test(p.nombre) ? t.filter((x) => x !== "Carne") : t;
}
export const filtrosDe = (platos: Algo[]) => {
  const hay = new Set(platos.flatMap(tiposDe));
  return ["Todo", ...TIPOS.map(([n]) => n), BEBIDAS].filter((f) => f === "Todo" || hay.has(f));
};
export const pasaFiltro = (p: Algo, filtro: string) => filtro === "Todo" || tiposDe(p).includes(filtro);
