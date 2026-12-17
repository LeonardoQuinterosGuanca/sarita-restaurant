// Datos que se cargan en el archivo .env.local (ver .env.example).
export const config = {
  // Número de WhatsApp del local, solo dígitos con 549. Ej.: 5493871234567
  whatsappLocal: process.env.WHATSAPP_NUMERO_LOCAL ?? "",
  // Para el webhook oficial de WhatsApp (Meta). Vacíos = desactivado.
  whatsappVerifyToken: process.env.WHATSAPP_VERIFY_TOKEN ?? "",
  whatsappAppSecret: process.env.WHATSAPP_APP_SECRET ?? "",
  // Anti-robots de Cloudflare Turnstile (gratis). Vacío = desactivado.
  turnstileSecret: process.env.TURNSTILE_SECRET_KEY ?? "",
  esDesarrollo: process.env.NODE_ENV !== "production",
  minutosCodigo: 10,
};
