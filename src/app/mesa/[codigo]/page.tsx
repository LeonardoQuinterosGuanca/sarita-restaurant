import type { Metadata } from "next";
import DeMesa from "./DeMesa";

export const metadata: Metadata = { title: "Tu mesa · Sarita Restaurant", robots: { index: false } };

// La abre el QR de cada mesa: se pide sin cuenta, y siempre para esa mesa.
export default function Pagina() {
  return <DeMesa />;
}
