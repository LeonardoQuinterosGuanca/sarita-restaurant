// Frases fijas de la llamada (se generan una vez y quedan guardadas).
export const FRASES = {
  saludo: "¡Hola! Soy Sarita, la asistente virtual del restaurante. ¿En qué te ayudo?",
  repetir: "Perdón, no te escuché bien. ¿Me lo repetís?",
  seguis: "¿Seguís ahí? Preguntame por el menú, los precios o tu pedido.",
  chau: "¡Gracias por llamar a Sarita! Que tengas un lindo día.",
  falla: "No te estoy escuchando bien. Escribinos por el chat, o llamá por teléfono al local. ¡Gracias!",
} as const;
export type Frase = keyof typeof FRASES;
