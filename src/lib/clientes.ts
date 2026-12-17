// Panel "Clientes" del dueño: cuentas nuevas para confirmar.
import { avisarCliente, borrarChat } from "./chat";
import { confirmarCliente } from "./cuentas";
import { db } from "./db";
import { cambiarEstado } from "./mostrador";

export type PorConfirmar = { id: number; nombre: string | null; telefono: string; creado: number; pedidos: number };

export function clientesPorConfirmar() {
  return db
    .prepare(
      `SELECT c.id, c.nombre, c.telefono, c.creado,
              (SELECT COUNT(*) FROM pedidos p WHERE p.cliente_id = c.id AND p.estado = 'nuevo') AS pedidos
       FROM clientes c WHERE c.estado = 'sin_confirmar' ORDER BY c.creado DESC LIMIT 100`,
    )
    .all() as PorConfirmar[];
}

export function confirmarYAvisar(id: number) {
  if (!confirmarCliente(id)) return false;
  avisarCliente(id, "¡Listo! El local ya confirmó tu cuenta. Ahora también podés pedir a la mesa 😊");
  return true;
}

// El número no es de quien creó la cuenta: se cierra y el número queda libre para su verdadero dueño.
export function rechazarCliente(id: number) {
  const c = db.prepare("SELECT 1 FROM clientes WHERE id = ? AND estado = 'sin_confirmar'").get(id);
  if (!c) return false;
  const pendientes = db.prepare("SELECT id FROM pedidos WHERE cliente_id = ? AND estado = 'nuevo'").all(id) as { id: number }[];
  for (const p of pendientes) cambiarEstado(p.id, "rechazado"); // devuelve el stock
  borrarChat(id);
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const t of ["sesiones", "codigos_ingreso", "verificaciones"]) db.prepare(`DELETE FROM ${t} WHERE cliente_id = ?`).run(id);
    if (db.prepare("SELECT 1 FROM pedidos WHERE cliente_id = ?").get(id)) {
      // Tiene pedidos en el historial: se conserva la fila, sin el número.
      db.prepare("UPDATE clientes SET telefono = ?, estado = 'bloqueada', clave_hash = NULL WHERE id = ?").run(`baja-${id}`, id);
    } else db.prepare("DELETE FROM clientes WHERE id = ?").run(id);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return true;
}
