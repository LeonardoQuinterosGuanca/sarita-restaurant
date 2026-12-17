# Sarita Restaurant · pedidos y gestión

Página de pedidos, chat con asistente y panel de gestión para Sarita Restaurant (Córdoba 613, Salta Capital).

## Qué tiene

| Dirección | Para quién | Qué hace |
|---|---|---|
| `/` | Clientes | Portada con el menú del día |
| `/pedir` | Clientes | Carta, carrito y seguimiento del pedido |
| `/chat` | Clientes | Asistente por texto y audio; arma el pedido, pregunta cómo se paga y lo manda |
| `/llamada` | Clientes | Hablar con la asistente en voz alta |
| `/mesa/[codigo]` | Clientes en el local | Página de cada mesa, la abre su QR. Se pide sin cuenta |
| `/mozos` | Mozos | Tomar pedidos por mesa. Cada mozo tiene su usuario, que se crea en Ajustes |
| `/admin` | Dueño | Pedidos, mesas, platos, bebidas, facturación, chats, clientes y ajustes |

- Los precios y el stock se calculan siempre en el servidor.
- Un número de teléfono = una cuenta. El local confirma las cuentas nuevas y el envío se habilita después de 3 pedidos.
- El chat alterna entre Gemini y Groq, revisa la ortografía de cada respuesta y, si la IA no responde, contesta con reglas.

## Probarlo en la PC

Hace falta Node 24 o más nuevo (usa `node:sqlite`).

```
npm install
npm run dev
```

Antes, copiá `.env.example` como `.env.local` y completalo. Solo `ADMIN_CLAVE` es obligatoria: es la clave del panel hasta que el dueño la cambie en Ajustes. Las claves de IA y de voz son opcionales.

## Datos y claves

Esto **no** se sube a GitHub:

- `.env.local`: las claves.
- `data/`: la base de datos (`sarita.db`), las fotos de los platos y los audios. Hacé copias de seguridad de esa carpeta aparte.

Sin la carpeta `data/`, el sistema arranca vacío.

Si el dueño se olvida la clave que puso en Ajustes, borrando la fila `admin_clave` de la tabla `ajustes` vuelve a valer `ADMIN_CLAVE`.

## Tecnología

Next.js, React, TypeScript y SQLite.
