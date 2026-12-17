// Contraseñas de los clientes. Solo se guarda una huella (scrypt con sal): nadie puede leerlas, ni el dueño.
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const derivar = (clave: string, sal: Buffer) =>
  new Promise<Buffer>((ok, mal) => scrypt(clave.normalize("NFKC"), sal, 32, { N: 16384, r: 8, p: 1 }, (e, k) => (e ? mal(e) : ok(k))));

// Devuelve el problema para mostrarle al cliente, o null si la contraseña sirve.
export function problemaClave(clave: unknown, telefono: string | null): string | null {
  if (typeof clave !== "string" || clave.length < 6) return "La contraseña tiene que tener 6 letras o números, como mínimo.";
  if (clave.length > 72) return "Esa contraseña es muy larga.";
  const facil =
    /^(.)\1+$/.test(clave) ||
    "01234567890".includes(clave) ||
    "09876543210".includes(clave) ||
    /^(qwerty|contraseña|contrasena|sarita|password|abcdef)\d{0,4}$/i.test(clave) ||
    (telefono !== null && clave.length >= 6 && telefono.endsWith(clave.replace(/\D/g, "") || "x") && /^[\d\s-]+$/.test(clave));
  return facil ? "Esa contraseña es muy fácil de adivinar. Elegí otra que no sea tu número ni 123456." : null;
}

export async function huellaClave(clave: string) {
  const sal = randomBytes(16);
  return `${sal.toString("hex")}:${(await derivar(clave, sal)).toString("hex")}`;
}

// Tarda lo mismo aunque el número no exista, para no revelar quién tiene cuenta.
export async function claveCoincide(clave: string, huella: string | null | undefined) {
  const [sal, esperado] = (huella ?? `${"0".repeat(32)}:${"0".repeat(64)}`).split(":");
  const k = await derivar(clave.slice(0, 72), Buffer.from(sal, "hex"));
  return timingSafeEqual(k, Buffer.from(esperado, "hex")) && !!huella;
}
