// Local preview of dist/ plus the chat endpoint, on http://localhost:4174.
// Without ANTHROPIC_API_KEY the answers are simulated.
if (!process.env.ANTHROPIC_API_KEY) process.env.CHAT_SIMULADO ??= '1';
const http = require('http');
const fs = require('fs');
const path = require('path');
require('../build.js');
const chat = require('../api/chat.js');

const dist = path.resolve(__dirname, '../dist');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

async function api(req, res) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { req.body = JSON.parse(raw); } catch { req.body = undefined; }
    res.status = code => { res.statusCode = code; return res; };
    res.json = data => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(data)); };
    await chat(req, res);
}

http.createServer((req, res) => {
    const { pathname } = new URL(req.url, 'http://localhost');
    if (pathname === '/api/chat') return api(req, res);
    const base = path.join(dist, decodeURIComponent(pathname));
    const file = [base, path.join(base, 'index.html'), `${base}.html`]
        .find(item => item.startsWith(dist) && fs.existsSync(item) && fs.statSync(item).isFile());
    if (!file) { res.writeHead(404); return res.end('404'); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
}).listen(4174, '127.0.0.1', () => console.log('Chat: http://localhost:4174'));
