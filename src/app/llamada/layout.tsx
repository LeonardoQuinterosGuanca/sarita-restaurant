import type { Metadata } from "next";

export const metadata: Metadata = { title: "Hablar · Sarita Restaurant" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
