# Agente de consultas (chat)

Origen: bitácora de Notion, «Implementar agente también en web DOJO». Sigue el diseño del chat de CREONIS, adaptado a Vercel.

## Qué hace
- Responde sobre planes, precios, horarios, promoción vigente, clase de prueba, lugar, grados y Karate Shotokan JKA, solo con datos ya publicados en el sitio.
- «Hablar con Andrés por WhatsApp» abre WhatsApp (+56 9 4282 5617) con las últimas cinco preguntas ya escritas. La persona decide si las envía.
- No reserva cupos, no inscribe y no avisa a nadie por su cuenta.

## Piezas
| Pieza | Dónde |
| --- | --- |
| Botón «Consultas» | `index.html` (pie compartido) y `script.js` |
| Panel, se descarga al abrirlo | `assets/js/chat.js`, `assets/css/chat.css` |
| Servidor (función de Vercel) | `api/chat.js` |
| Lo que sabe la IA | `chat/conocimiento.js` |

Los precios y la promoción salen de `data/promocion.json`, y los cinturones de `data/programa-grados.json`. La promoción deja de mencionarse sola al vencer. Si cambian horarios, dirección u otros textos, hay que editar también `chat/conocimiento.js`; una prueba avisa si los precios o la dirección ya no coinciden con la portada.

## Decisiones
- **Interruptor:** el chat solo se publica si Vercel tiene `ANTHROPIC_API_KEY` al compilar. Sin la clave, el sitio queda sin botón y sin el apartado de privacidad.
- **Modelo:** `claude-haiku-5-5` con esfuerzo bajo, el mismo de CREONIS.
- **Sin base de datos:** la conversación vive en la pestaña del navegador y se envía con cada pregunta. El dojo no la guarda.
- **Límites:** 600 caracteres por mensaje, los últimos 19 mensajes como contexto y 30 mensajes por hora por IP. Los contadores están en la memoria de cada instancia de Vercel: frenan abusos, pero el tope real es el límite de gasto de la consola de Claude.
- **Analítica:** solo con consentimiento, y solo el clic para abrir el chat o WhatsApp. Nunca el texto.

## Probar en local
`npm run chat` compila y abre http://localhost:4174 con respuestas simuladas. Con `ANTHROPIC_API_KEY` definida, usa la IA real.

## Publicar
1. En la [consola de Claude](https://platform.claude.com/), crear una clave exclusiva para este sitio, idealmente en un espacio de trabajo propio con límite de gasto.
2. En Vercel, proyecto `dojo-samurai` → Settings → Environment Variables: agregar `ANTHROPIC_API_KEY` solo en Production.
3. Subir los cambios a `main`. Si ya estaban subidos, volver a desplegar.
4. Probar con preguntas reales y revisar el paso a WhatsApp desde un teléfono.

**Reversión:** quitar `ANTHROPIC_API_KEY` y volver a desplegar.
