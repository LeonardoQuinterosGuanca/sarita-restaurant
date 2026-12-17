import type { Metadata } from "next";
import Link from "next/link";
import s from "./privacidad.module.css";

export const metadata: Metadata = {
  title: "Política de privacidad · Sarita Restaurant",
  description: "Qué datos guarda Sarita Restaurant, para qué los usa y cómo pedir que se borren.",
};

const TEL = "387 226-7800";

export default function Privacidad() {
  return (
    <main className={s.pagina}>
      <Link href="/" className={s.volver}>← Volver al inicio</Link>
      <h1>Política de privacidad</h1>
      <p className={s.fecha}>Sarita Restaurant · Córdoba 613, Salta Capital · Actualizada el 15 de diciembre de 2026</p>

      <section>
        <h2>En pocas palabras</h2>
        <p>
          Guardamos solo lo necesario para tomar tu pedido: tu nombre, tu número de teléfono y lo que pediste.
          No vendemos tus datos ni los usamos para publicidad. Podés pedir que los borremos cuando quieras.
        </p>
      </section>

      <section>
        <h2>Qué datos guardamos</h2>
        <ul>
          <li><b>Tu número de teléfono</b>, para crear tu cuenta y poder llamarte o escribirte por tu pedido.</li>
          <li><b>Tu nombre</b>, para saber a quién entregarle el pedido.</li>
          <li><b>Tu contraseña</b>, guardada de forma cifrada: nadie puede leerla, ni siquiera el local.</li>
          <li><b>Tus pedidos</b>: qué pediste, las aclaraciones que escribiste (por ejemplo “sin sal”), el total y la fecha.</li>
          <li><b>Tus mensajes y audios del chat</b>, para contestarte. Los audios se borran a los 30 días.</li>
          <li><b>Si pedís con el QR de una mesa</b>, no te pedimos ningún dato: guardamos solo el pedido y el número de mesa.</li>
          <li><b>Una cookie de sesión</b> en tu celular, para que no tengas que volver a registrarte cada vez.</li>
        </ul>
      </section>

      <section>
        <h2>El chat de la página</h2>
        <p>
          En el chat contesta un asistente automático y, cuando hace falta, una persona del local, que puede leer la
          conversación y escuchar los audios. Para entender los audios y algunas preguntas, el asistente puede usar un
          servicio de inteligencia artificial (Groq o Google Gemini), que recibe el audio, los últimos mensajes y datos de tu pedido
          (número, estado y total). No le mandamos tu nombre de cuenta ni tu teléfono.
          Para leerte las respuestas en voz alta puede usar un servicio de voz (Microsoft Azure), que recibe solo el texto de la respuesta.
          Si hablás con la asistente desde la página, lo que se dice queda escrito en tu chat, pero no guardamos el audio.
        </p>
        <h2>WhatsApp</h2>
        <p>El local puede escribirte por WhatsApp para avisarte de tu pedido. No te mandamos publicidad.</p>
      </section>

      <section>
        <h2>Con quién compartimos tus datos</h2>
        <p>
          Con nadie para fines comerciales. Los datos se guardan en el sistema del restaurante. Los mensajes de WhatsApp
          pasan por Meta, según sus propias condiciones. Solo entregaríamos datos si una autoridad lo exige por ley.
        </p>
      </section>

      <section>
        <h2>Cuánto tiempo los guardamos</h2>
        <p>
          Mientras tengas tu cuenta. Si dejás de usarla o pedís que la borremos, eliminamos tu nombre y teléfono.
          Podemos conservar los totales de ventas sin datos personales, para la contabilidad del local.
        </p>
      </section>

      <section id="borrar-datos">
        <h2>Cómo pedir que borremos tus datos</h2>
        <p>Podés hacerlo de cualquiera de estas formas:</p>
        <ul>
          <li>Llamando al <a href={`tel:+549${TEL.replace(/\D/g, "")}`}>{TEL}</a>.</li>
          <li>Escribiéndonos por WhatsApp al mismo número con el texto “Quiero borrar mis datos”.</li>
          <li>Pidiéndolo en el mostrador, en Córdoba 613.</li>
        </ul>
        <p>Los borramos dentro de los 10 días hábiles y te avisamos cuando esté hecho.</p>
      </section>

      <section>
        <h2>Tus derechos</h2>
        <p>
          Según la Ley 25.326 de Protección de Datos Personales de Argentina, podés pedir ver, corregir o borrar tus datos
          en cualquier momento y sin costo. La Agencia de Acceso a la Información Pública es el organismo de control de
          esta ley y recibe denuncias si creés que no cumplimos.
        </p>
      </section>

      <section>
        <h2>Contacto</h2>
        <p>Sarita Restaurant · Córdoba 613, Salta Capital · Tel. {TEL}</p>
      </section>
    </main>
  );
}
