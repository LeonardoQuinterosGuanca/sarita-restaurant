import { config } from "./config";

// Cloudflare Turnstile: anti-robots gratuito. Si no hay clave configurada, no bloquea.
export async function pasaAntiRobots(token: string | undefined, ip: string): Promise<boolean> {
  if (!config.turnstileSecret) return true;
  if (!token) return false;
  const body = new URLSearchParams({ secret: config.turnstileSecret, response: token, remoteip: ip });
  const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body,
  });
  const data = (await r.json()) as { success?: boolean };
  return data.success === true;
}
