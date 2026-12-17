import type { Metadata } from "next";
import Ingreso from "../Ingreso";

export const metadata: Metadata = { title: "Entrar · Sarita Restaurant" };

export default function Entrar() {
  return <Ingreso />;
}
