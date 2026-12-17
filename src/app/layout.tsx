import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Caprasimo } from "next/font/google";
import "./globals.css";

// Títulos: gordita y redondeada, de cartel de bodegón. Trae un solo grosor.
const titulos = Caprasimo({ variable: "--font-serif", subsets: ["latin"], weight: "400" });

// Textos, precios y botones.
const textos = Bricolage_Grotesque({ variable: "--font-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Sarita Restaurant · Pedí online",
  description: "Cocina salteña en Córdoba 613, Salta Capital. Pedí desde tu celular o hablá con nosotros.",
};

export const viewport: Viewport = { themeColor: "#0B0B0B" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={`${titulos.variable} ${textos.variable}`}>
      <body>{children}</body>
    </html>
  );
}
