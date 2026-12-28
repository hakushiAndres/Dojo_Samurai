// Enquiry chat endpoint (Vercel Function). See docs/agente-consultas.md.
// It keeps no conversations: the browser sends the recent messages each time.
const { default: Anthropic } = require('@anthropic-ai/sdk');
const { instrucciones } = require('../chat/conocimiento');

const MODEL = 'claude-haiku-5-5';
const MAX_MESSAGES = 20;
const MAX_LENGTH = { visitante: 600, ia: 4000 };
const HOUR = 3600_000;
const PER_IP_HOUR = 30;
const PER_INSTANCE_DAY = 300;

class ChatError extends Error {
    constructor(status, message) { super(message); this.status = status; }
}

const unavailable = () => new ChatError(503, 'Ahora mismo no puedo responder. Puedes escribirle a Andrés por WhatsApp con el botón de abajo.');

// Best effort: counters live in this instance's memory, so they slow abuse down
// but do not cap it. The hard cap is the spend limit set in the Claude Console.
const counters = new Map();
function allow(key, limit, period, now) {
    for (const [name, entry] of counters) if (entry.until <= now) counters.delete(name);
    const entry = counters.get(key) ?? { count: 0, until: now + period };
    counters.set(key, entry);
    return ++entry.count <= limit;
}

function sameOrigin({ headers }) {
    try { return new URL(headers.origin).host === headers.host; } catch { return false; }
}

function readMessages(req) {
    let body;
    // Vercel parses the body on access and throws if the JSON is malformed.
    try { body = req.body; } catch { /* handled below */ }
    const list = body?.mensajes;
    const valid = Array.isArray(list) && list.length > 0 && list.length <= MAX_MESSAGES
        && list.every(item => Object.hasOwn(MAX_LENGTH, item?.autor ?? '') && typeof item.texto === 'string'
            && item.texto.trim() !== '' && item.texto.length <= MAX_LENGTH[item.autor])
        && list[0].autor === 'visitante' && list.at(-1).autor === 'visitante';
    if (!valid) throw new ChatError(422, `Escribe un mensaje de hasta ${MAX_LENGTH.visitante} caracteres.`);
    return list.map(({ autor, texto }) => ({ role: autor === 'visitante' ? 'user' : 'assistant', content: texto.trim() }));
}

async function answer(messages) {
    // Local preview without a key; never available once deployed.
    if (process.env.CHAT_SIMULADO && !process.env.VERCEL) {
        return `Respuesta simulada a «${messages.at(-1).content}». Los planes están en /#planes.`;
    }
    if (!process.env.ANTHROPIC_API_KEY) throw new Error('falta ANTHROPIC_API_KEY');

    const client = new Anthropic({ timeout: 20_000, maxRetries: 1 });
    const response = await client.messages.create({
        model: MODEL,
        // Includes the model's internal reasoning; brevity is asked for in the instructions.
        max_tokens: 3000,
        system: [{ type: 'text', text: instrucciones(), cache_control: { type: 'ephemeral' } }],
        output_config: { effort: 'low' },
        messages,
    });
    if (response.stop_reason === 'refusal') {
        return 'No puedo ayudarte con eso. Sí puedo orientarte sobre las clases, los planes y el Karate Shotokan.';
    }
    const text = response.content.filter(block => block.type === 'text').map(block => block.text).join('').trim();
    if (!text) throw new Error(`respuesta vacía (${response.stop_reason})`);
    return text.slice(0, MAX_LENGTH.ia);
}

// Only the kind of failure is logged, never what the person wrote.
function describe(error) {
    if (error instanceof Anthropic.AuthenticationError) return 'clave rechazada';
    if (error instanceof Anthropic.RateLimitError) return 'límite de uso alcanzado';
    if (error instanceof Anthropic.APIConnectionError) return 'sin conexión';
    if (error instanceof Anthropic.APIError) return `error ${error.status} ${error.type ?? ''}`.trim();
    return error.message;
}

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex');
    try {
        if (req.method !== 'POST') {
            res.setHeader('Allow', 'POST');
            throw new ChatError(405, 'Método no permitido.');
        }
        if (!sameOrigin(req)) throw new ChatError(403, 'Origen no permitido.');
        const messages = readMessages(req);
        const now = Date.now();
        if (!allow(`ip:${req.headers['x-real-ip'] ?? ''}`, PER_IP_HOUR, HOUR, now)) {
            throw new ChatError(429, 'Has enviado muchos mensajes seguidos. Prueba más tarde o escribe por WhatsApp.');
        }
        if (!allow('total', PER_INSTANCE_DAY, 24 * HOUR, now)) throw unavailable();
        let texto;
        try {
            texto = await answer(messages);
        } catch (error) {
            console.error(`Chat: sin respuesta (${describe(error)})`);
            throw unavailable();
        }
        res.status(200).json({ texto });
    } catch (error) {
        if (!(error instanceof ChatError)) throw error;
        res.status(error.status).json({ mensaje: error.message });
    }
};
