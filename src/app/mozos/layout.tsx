import type { Metadata } from "next";

export const metadata: Metadata = { title: "Espacio mozos · Sarita Restaurant", robots: { index: false } };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
