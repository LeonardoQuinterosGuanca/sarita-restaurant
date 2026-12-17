import type { Metadata } from "next";
import Presentacion from "./Presentacion";

export const metadata: Metadata = {
  title: "Sarita Restaurant · Córdoba 613, Salta",
};

export default function Inicio() {
  return <Presentacion />;
}
