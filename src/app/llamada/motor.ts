// El "motor" de la llamada: habla Elena → escucha → piensa → habla, sin tocar nada.
import type { Frase } from "@/lib/llamada";

export type Estado = "conectando" | "habla" | "escucha" | "piensa";
type Avisos = {
  estado: (e: Estado) => void;
  nivel: (n: number) => void; // volumen del cliente, de 0 a 1
  dijo: (quien: "cliente" | "elena", texto: string, accion?: string | null) => void;
  fin: (error?: string) => void;
};

const SILENCIO = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
const PASO = 50; // cada cuántos ms se mide el volumen
const FIN_FRASE = 1100; // silencio que marca que terminó de hablar
const SIN_HABLAR = 12_000;
const MAX_FRASE = 25_000;
const MAX_LLAMADA = 10 * 60_000;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class Motor {
  private activa = true;
  private mic?: MediaStream;
  private ctx?: AudioContext;
  private medidor?: AnalyserNode;
  private ruido = 0.004; // ruido de fondo: se va ajustando solo
  private soltar?: () => void; // corta lo que esté esperando
  private pantalla?: { release: () => Promise<void> };

  constructor(private parlante: HTMLAudioElement, private frases: Record<Frase, string>, private avisos: Avisos) {}

  // Se llama desde el toque del cliente: el iPhone solo deja sonar audios habilitados así.
  async iniciar() {
    this.avisos.estado("conectando");
    this.parlante.src = SILENCIO;
    this.parlante.play().catch(() => {});
    try {
      this.ctx = new AudioContext();
      void this.ctx.resume();
      if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") throw new Error("sin micrófono");
      const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!this.activa) return mic.getTracks().forEach((t) => t.stop());
      this.mic = mic;
      this.medidor = this.ctx.createAnalyser();
      this.medidor.fftSize = 1024;
      this.ctx.createMediaStreamSource(mic).connect(this.medidor);
    } catch {
      return this.terminar("No pudimos usar el micrófono. Dale permiso a la página y probá de nuevo.");
    }
    navigator.wakeLock?.request("screen").then((p) => {
      if (this.activa) this.pantalla = p;
      else void p.release();
    }).catch(() => {});
    try {
      await this.conversar();
      this.terminar();
    } catch (e) {
      this.terminar(e instanceof TypeError ? "Se cortó internet. Probá de nuevo." : (e as Error).message);
    }
  }

  private async conversar() {
    const inicio = Date.now();
    let callado = 0;
    let fallas = 0;
    await this.frase("saludo");
    while (this.activa) {
      if (Date.now() - inicio > MAX_LLAMADA) return this.frase("chau");
      this.avisos.estado("escucha");
      const audio = await this.escuchar();
      if (!this.activa) return;
      if (!audio) {
        if (++callado >= 2) return this.frase("chau");
        await this.frase("seguis");
        continue;
      }
      callado = 0;
      this.avisos.estado("piensa");
      const r = await fetch("/api/llamada", { method: "POST", body: audio });
      const d = await r.json().catch(() => ({}));
      if (!this.activa) return;
      if (!r.ok) throw new Error(d.error ?? "Se cortó la llamada. Probá de nuevo.");
      if (!d.oido) {
        if (++fallas >= 3) return this.frase("falla");
        await this.frase("repetir");
        continue;
      }
      fallas = 0;
      this.avisos.dijo("cliente", d.oido);
      if (d.fin) return this.frase("chau");
      await this.hablar(`/api/chat/voz/${d.id}`, d.texto, d.accion);
    }
  }

  private frase(f: Frase) {
    return this.hablar(`/api/llamada/frase/${f}`, this.frases[f]);
  }

  private async hablar(src: string, texto: string, accion?: string | null) {
    if (!this.activa) return;
    const p = this.parlante;
    let sono = false;
    await new Promise<void>((listo) => {
      const salir = () => {
        p.onended = p.onerror = p.onplaying = null;
        this.soltar = undefined;
        listo();
      };
      this.soltar = () => {
        p.pause();
        salir();
      };
      p.onplaying = () => {
        sono = true;
        this.avisos.estado("habla");
      };
      p.onended = salir;
      p.onerror = salir;
      p.src = src;
      this.avisos.dijo("elena", texto, accion);
      p.play().catch(salir);
    });
    // Si la voz falló, el texto está en pantalla: se da tiempo para leerlo.
    if (this.activa) await espera(sono ? 250 : Math.min(texto.length * 50, 6000));
  }

  // El cliente toca para no esperar a que Elena termine.
  interrumpir() {
    if (!this.parlante.paused) this.soltar?.();
  }

  private volumen() {
    const m = this.medidor!;
    const b = new Float32Array(m.fftSize);
    m.getFloatTimeDomainData(b);
    return Math.sqrt(b.reduce((s, x) => s + x * x, 0) / b.length);
  }

  // Graba hasta que la persona termina la frase. null = no habló.
  private escuchar(): Promise<Blob | null> {
    return new Promise((listo, fallar) => {
      if (this.mic!.getAudioTracks()[0]?.readyState !== "live") return fallar(new Error("Se desconectó el micrófono. Probá de nuevo."));
      const tipo = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((t) => MediaRecorder.isTypeSupported(t));
      const rec = new MediaRecorder(this.mic!, { ...(tipo ? { mimeType: tipo } : {}), audioBitsPerSecond: 32_000 });
      const partes: Blob[] = [];
      let hablo = 0;
      let quieto = 0;
      let total = 0;
      rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
      const reloj = setInterval(() => {
        total += PASO;
        const v = this.volumen();
        const umbral = Math.max(0.012, this.ruido * 3);
        if (v > umbral) {
          hablo += PASO;
          quieto = 0;
        } else {
          quieto += PASO;
          this.ruido = this.ruido * 0.95 + v * 0.05;
          if (hablo < 200 && quieto > 500) hablo = 0; // fue un golpe o un ruido corto
        }
        this.avisos.nivel(Math.min(1, v * 8));
        if ((hablo >= 200 && quieto >= FIN_FRASE) || (hablo < 200 && total >= SIN_HABLAR) || total >= MAX_FRASE) cerrar();
      }, PASO);
      const cerrar = () => {
        clearInterval(reloj);
        this.soltar = undefined;
        this.avisos.nivel(0);
        if (rec.state !== "inactive") rec.stop();
      };
      rec.onstop = () => listo(this.activa && hablo >= 200 ? new Blob(partes, { type: rec.mimeType }) : null);
      this.soltar = cerrar;
      rec.start();
    });
  }

  private terminar(error?: string) {
    if (!this.activa) return;
    this.colgar();
    this.avisos.fin(error);
  }

  colgar() {
    this.activa = false;
    this.soltar?.();
    this.parlante.pause();
    this.mic?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => {});
    void this.pantalla?.release().catch(() => {});
  }
}
