// Ayudas compartidas del panel del dueño.

export const pesos = (n: number) => "$ " + n.toLocaleString("es-AR");

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((d as { error?: string }).error ?? "Algo salió mal.");
  return d as T;
}

export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

export type FotoEncontrada = { id: string; titulo: string; miniatura: string; credito: string };

// Busca una foto parecida y la guarda en el plato. Devuelve la elegida o null.
export async function fotoAutomatica(platoId: number, nombre: string) {
  const { fotos } = await api<{ fotos: FotoEncontrada[] }>(`/api/admin/fotos/buscar?q=${encodeURIComponent(nombre)}`);
  // Si una foto no se puede bajar, probar con la siguiente.
  for (const f of fotos.slice(0, 4)) {
    try {
      const r = await api<{ foto: string; credito: string }>("/api/admin/fotos/importar", json("POST", { id: f.id }));
      await api(`/api/admin/platos/${platoId}/foto`, json("POST", r));
      return r;
    } catch {
      /* probar la siguiente */
    }
  }
  return null;
}

export const hace = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  return m < 1 ? "recién" : m < 60 ? `hace ${m} min` : `hace ${Math.floor(m / 60)} h`;
};
// "5493871234567" → "387 123-4567"
export const telefonoLindo = (t: string) => {
  if (t.startsWith("baja-")) return "Cuenta cerrada";
  const d = t.replace(/^549/, "");
  return `${d.slice(0, 3)} ${d.slice(3, 6)}-${d.slice(6)}`;
};

// Un "ding" corto, sin archivos de sonido.
export function ding() {
  try {
    const ctx = new AudioContext();
    for (const [i, f] of [880, 1320].entries()) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.35);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.4);
    }
  } catch {
    /* sin sonido: no pasa nada */
  }
}
