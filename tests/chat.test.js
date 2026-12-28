const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const { instrucciones } = require('../chat/conocimiento');
const promo = require('../data/promocion.json');
const handler = require('../api/chat');

const january = Date.parse('2027-01-10T12:00:00-03:00');
const february = Date.parse('2027-02-01T12:00:00-03:00');
const hello = [{ autor: 'visitante', texto: 'Hola' }];
let visitors = 0;

async function call({ mensajes = hello, method = 'POST', origin = 'https://dojo.test', ip = `10.0.0.${++visitors}`, body = { mensajes } } = {}) {
    const res = {
        headers: {},
        setHeader(name, value) { this.headers[name] = value; },
        status(code) { this.code = code; return this; },
        json(data) { this.data = data; },
    };
    await handler({ method, body, headers: { origin, host: 'dojo.test', 'x-real-ip': ip } }, res);
    return res;
}

// Runs the real SDK against a local stand-in for the Claude API.
async function withClaude(reply, run) {
    const requests = [];
    const server = http.createServer(async (req, res) => {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        requests.push(JSON.parse(raw));
        const { status = 200, ...body } = reply;
        res.writeHead(status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(status === 200 ? { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', usage: { input_tokens: 1, output_tokens: 1 }, ...body } : body));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const before = { ...process.env };
    const log = console.error;
    const logged = [];
    console.error = line => logged.push(line);
    delete process.env.CHAT_SIMULADO;
    process.env.ANTHROPIC_API_KEY = 'test-key';
    process.env.ANTHROPIC_BASE_URL = `http://127.0.0.1:${server.address().port}`;
    try { await run(requests, logged); } finally {
        console.error = log;
        process.env = before;
        server.close();
        server.closeAllConnections();
    }
}

test('the assistant knows the same prices, schedules and address the Home publishes', () => {
    const home = read('index.html');
    const text = instrucciones(february);
    for (const price of ['$38.000', '$45.000', '$25.000']) {
        assert.ok(home.includes(`home-plan__price">${price}`), price);
        assert.ok(text.includes(price), price);
    }
    assert.match(home, /21:00 a 22:00/);
    assert.match(text, /21:00 a 22:00/);
    for (const fact of ['12:15 a 13:15', 'Balmaceda 188, Casa 2', '2.º Dan JKA', 'samurai.jka.valemana@gmail.com']) {
        assert.ok(home.includes(fact), fact);
        assert.ok(text.includes(fact), fact);
    }
});

test('the children programme starts at eight years old', () => {
    assert.match(instrucciones(february), /Infantil, desde los 8 años/);
    assert.match(read('index.html'), /Desde los 8 años[\s\S]*Infantil · Desde 8 años/);
});

test('the offer is only mentioned while it is open', () => {
    assert.match(instrucciones(january), /\$29\.990[\s\S]*\$35\.990[\s\S]*\$20\.000/);
    assert.match(instrucciones(january), /15 de enero/);
    for (const text of [instrucciones(february), instrucciones(january, { ...promo, activa: false }), instrucciones(january, { ...promo, cuposDisponibles: 0 })]) {
        assert.match(text, /No hay promociones vigentes/);
        assert.doesNotMatch(text, /\$29\.990|Enero Samurai/);
    }
});

test('every path the assistant can mention is a link the panel knows, and exists', () => {
    const panel = read('assets/js/chat.js');
    const paths = new Set(instrucciones(january).match(/(?<=[\s(])\/[#a-z][\w#/-]*/g));
    assert.ok(paths.size > 8);
    for (const item of paths) {
        assert.ok(panel.includes(`'${item}':`), item);
        if (item.startsWith('/#')) assert.ok(read('dist/index.html').includes(`id="${item.slice(2)}"`), item);
        else assert.ok([`dist${item}index.html`, `dist${item}.html`].some(file => fs.existsSync(path.join(root, file))), item);
    }
});

test('the endpoint rejects other origins, methods and malformed conversations', async () => {
    assert.equal((await call({ method: 'GET' })).code, 405);
    assert.equal((await call({ origin: 'https://otro.test' })).code, 403);
    assert.equal((await call({ origin: undefined, ip: 'x', body: null })).code, 422);
    const invalid = [[], [{ autor: 'ia', texto: 'a' }], [{ autor: 'system', texto: 'a' }], [{ autor: 'visitante', texto: ' ' }],
        [{ autor: 'visitante', texto: 'a'.repeat(601) }], [...hello, { autor: 'ia', texto: 'a' }], Array(21).fill(hello[0]), [null]];
    for (const mensajes of invalid) assert.equal((await call({ mensajes })).code, 422, JSON.stringify(mensajes).slice(0, 80));
});

test('a question reaches Claude with the instructions apart from the conversation', async () => {
    await withClaude({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '', signature: 'x' }, { type: 'text', text: ' Son $38.000. ' }] }, async requests => {
        const res = await call({ mensajes: [...hello, { autor: 'ia', texto: 'Hola' }, { autor: 'visitante', texto: '¿Precio?' }] });
        assert.equal(res.code, 200);
        assert.deepEqual(res.data, { texto: 'Son $38.000.' });
        assert.equal(res.headers['Cache-Control'], 'no-store');
        const [request] = requests;
        assert.equal(request.model, 'claude-haiku-5-5');
        assert.deepEqual(request.output_config, { effort: 'low' });
        assert.deepEqual(request.messages.map(({ role }) => role), ['user', 'assistant', 'user']);
        assert.match(request.system[0].text, /asistente virtual de Dojo Samurai/);
        assert.deepEqual(request.system[0].cache_control, { type: 'ephemeral' });
    });
});

test('refusals and API errors end in a useful message, without logging the question', async () => {
    await withClaude({ stop_reason: 'refusal', content: [] }, async () => {
        assert.match((await call()).data.texto, /No puedo ayudarte con eso/);
    });
    await withClaude({ status: 401, type: 'error', error: { type: 'authentication_error', message: 'x' } }, async (_, logged) => {
        const res = await call({ mensajes: [{ autor: 'visitante', texto: 'dato privado' }] });
        assert.equal(res.code, 503);
        assert.match(res.data.mensaje, /WhatsApp/);
        assert.deepEqual(logged, ['Chat: sin respuesta (clave rechazada)']);
    });
});

test('one visitor cannot send more than 30 messages an hour', async () => {
    await withClaude({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'ok' }] }, async () => {
        for (let i = 0; i < 30; i++) assert.equal((await call({ ip: 'repetida' })).code, 200);
        assert.equal((await call({ ip: 'repetida' })).code, 429);
        assert.equal((await call({ ip: 'otra' })).code, 200);
    });
});

test('the chat is published only when the server has its key', () => {
    const { ANTHROPIC_API_KEY, CHAT_SIMULADO, ...env } = process.env;
    const pages = ['index.html', 'noticias.html', 'politica-de-privacidad.html'];
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dojo-chat-'));
    const build = extra => {
        execFileSync(process.execPath, ['build.js', `--out=${dir}`], { cwd: root, env: { ...env, ...extra }, stdio: 'pipe' });
        return pages.map(page => fs.readFileSync(path.join(dir, page), 'utf8'));
    };
    try {
        const active = build({ CHAT_SIMULADO: '1' });
        for (const html of active) assert.match(html, /data-chat-launcher data-script="\/assets\/js\/chat\.js\?v=\w+" data-styles="\/assets\/css\/chat\.css\?v=\w+"/);
        assert.match(active[2], /<section id="chat">/);
        for (const html of build({})) assert.doesNotMatch(html, /data-chat-launcher|id="chat"|CHAT_BEGIN/);
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
