// Normaliza números de Argentina al formato que usa WhatsApp: 549 + área + número.
// Ej.: "387 155 123456", "0387-15-512-3456", "+54 9 387 512 3456" → "5493875123456"
export function normalizarTelefono(entrada: string): string | null {
  let d = entrada.replace(/\D/g, "");
  if (!d) return null;

  if (d.startsWith("54")) d = d.slice(2);
  if (d.startsWith("9") && d.length === 11) d = d.slice(1);
  if (d.startsWith("0")) d = d.slice(1);

  // Quitar el "15" que va después del código de área (área de 2 a 4 dígitos).
  if (d.length === 12) {
    for (const largoArea of [2, 3, 4]) {
      if (d.slice(largoArea, largoArea + 2) === "15") {
        d = d.slice(0, largoArea) + d.slice(largoArea + 2);
        break;
      }
    }
  }

  if (d.length !== 10) return null;
  return "549" + d;
}

// Para mostrar sin revelar el número completo: "387 ••• 3456"
export function enmascararTelefono(tel: string): string {
  const local = tel.startsWith("549") ? tel.slice(3) : tel;
  return `${local.slice(0, 3)} ••• ${local.slice(-4)}`;
}
