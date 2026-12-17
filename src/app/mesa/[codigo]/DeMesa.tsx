"use client";

import { useSyncExternalStore } from "react";
import Carta from "../../pedir/Carta";

const nada = () => () => {};

// El código se lee de la dirección en el celular: así la página carga entera de una vez.
export default function DeMesa() {
  const codigo = useSyncExternalStore(nada, () => window.location.pathname.split("/")[2] ?? "", () => "");
  return codigo ? <Carta codigoMesa={decodeURIComponent(codigo)} /> : null;
}
