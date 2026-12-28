// Enquiry chat panel. script.js downloads it the first time someone opens the chat.
const ENDPOINT = '/api/chat';
const SESSION_KEY = 'dojo.chat.v1';
const MAX_LENGTH = 600;
const HISTORY = 19; // Odd, so the slice starts and ends with the visitor (the server accepts up to 20).
const WHATSAPP = 'https://wa.me/56942825617';
const INTRO = 'Hola, Andrés. Vengo del chat de la web de Dojo Samurai.';
const UNAVAILABLE = 'No hay conexión con el chat. Inténtalo de nuevo o escribe por WhatsApp.';
const AUTHORS = { visitante: 'Tú', ia: 'Asistente', sistema: 'Aviso' };

// The only paths that become links inside an answer, with the name shown.
const LINKS = {
    '/#planes': 'Planes y horarios',
    '/#primera-clase': 'Tu primera clase',
    '/#contact': 'Contacto',
    '/#location': 'Cómo llegar',
    '/karate-shotokan-jka/': 'Guía de Karate Shotokan JKA',
    '/programa-de-grados/': 'Programa de examen de grado',
    '/articulos/empezar-karate-siendo-adulto/': 'Empezar karate siendo adulto',
    '/articulos/que-es-karate-shotokan-que-se-aprende-en-una-clase/': 'Qué se aprende en una clase',
    '/articulos/': 'Artículos',
    '/noticias': 'Noticias',
    '/politica-de-privacidad': 'Política de privacidad',
};
const LINK_PATTERN = new RegExp(`(${Object.keys(LINKS).sort((a, b) => b.length - a.length).join('|')})(?![\\w/-])`, 'g');

const TEMPLATE = `
  <header class="chat-header">
    <div><h2 id="chat-title">Consultas</h2><p>Asistente con inteligencia artificial</p></div>
    <button type="button" class="chat-close" data-close aria-label="Cerrar el chat"><svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m5 5 14 14M19 5 5 19"/></svg></button>
  </header>
  <div class="chat-log" data-log role="log" aria-label="Conversación" tabindex="0">
    <p class="chat-message chat-message--ia">Hola, soy el asistente virtual del dojo. Puedo contarte sobre planes, horarios, la clase de prueba y el Karate Shotokan JKA.</p>
    <div class="chat-suggestions" data-suggestions>
      <button type="button">¿Qué planes y precios tienen?</button>
      <button type="button">¿Cómo es la clase de prueba?</button>
      <button type="button">¿Qué es el Shotokan JKA?</button>
    </div>
  </div>
  <p class="chat-error" data-error role="alert"></p>
  <div class="chat-actions">
    <button type="button" data-whatsapp data-track-event="click_whatsapp" data-track-intent="consulta_general" data-track-placement="chat">Hablar con Andrés por WhatsApp</button>
    <button type="button" data-delete hidden>Borrar conversación</button>
  </div>
  <form class="chat-form">
    <label for="chat-text">Tu mensaje</label>
    <div><textarea id="chat-text" rows="2" maxlength="${MAX_LENGTH}" required></textarea><button type="submit">Enviar</button></div>
  </form>
  <p class="chat-note">Respuestas generadas con IA; pueden tener errores. No escribas datos sensibles. <a href="/politica-de-privacidad#chat">Privacidad</a></p>`;

// The person's own latest questions: they can edit them in WhatsApp before sending.
function whatsappUrl(questions) {
    const recent = questions.slice(-5).map(question => {
        const characters = [...question.replace(/\s+/g, ' ')];
        return `- ${characters.length > 200 ? `${characters.slice(0, 199).join('')}…` : characters.join('')}`;
    });
    const text = recent.length ? `${INTRO} Consulté esto:\n${recent.join('\n')}` : INTRO;
    return `${WHATSAPP}?text=${encodeURIComponent(text)}`;
}

function loadStyles(href) {
    return new Promise((resolve, reject) => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = resolve;
        link.onerror = () => { link.remove(); reject(new Error('No se pudieron cargar los estilos del chat')); };
        document.head.append(link);
    });
}

function readSession() {
    try {
        const saved = JSON.parse(sessionStorage.getItem(SESSION_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch { return []; }
}

export async function createChat(launcher) {
    await loadStyles(launcher.dataset.styles);
    const panel = document.createElement('section');
    panel.className = 'chat-panel';
    panel.id = 'chat-panel';
    panel.tabIndex = -1;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-labelledby', 'chat-title');
    panel.hidden = true;
    panel.innerHTML = TEMPLATE;
    launcher.after(panel);
    launcher.setAttribute('aria-controls', panel.id);

    const find = selector => panel.querySelector(selector);
    const log = find('[data-log]');
    const errorBox = find('[data-error]');
    const suggestions = find('[data-suggestions]');
    const form = find('form');
    const text = find('textarea');
    const remove = find('[data-delete]');

    let messages = readSession();
    let busy = false;

    function save() {
        // Without storage, the conversation lasts as long as the page.
        try { sessionStorage.setItem(SESSION_KEY, JSON.stringify(messages)); } catch { /* ignored */ }
    }

    // Text always goes in as text, never as HTML; only known site paths become links.
    function add(autor, texto) {
        const item = document.createElement('p');
        item.className = `chat-message chat-message--${autor}`;
        const name = document.createElement('span');
        name.className = 'chat-author';
        name.textContent = `${AUTHORS[autor]}: `;
        item.append(name);
        (autor === 'ia' ? texto.split(LINK_PATTERN) : [texto]).forEach((part, index) => {
            if (index % 2 === 0) { item.append(part); return; }
            const link = document.createElement('a');
            link.href = part;
            link.textContent = LINKS[part];
            item.append(link);
        });
        log.append(item);
        log.scrollTop = log.scrollHeight;
        return item;
    }

    function render() {
        suggestions.hidden = busy || messages.length > 0;
        remove.hidden = busy || messages.length === 0;
        find('[type=submit]').disabled = busy;
    }

    async function ask(mensajes) {
        let response;
        let data;
        try {
            response = await fetch(ENDPOINT, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ mensajes }),
                signal: AbortSignal.timeout(60_000),
            });
            data = await response.json();
        } catch { throw new Error(UNAVAILABLE); }
        if (!response.ok || typeof data?.texto !== 'string') throw new Error(data?.mensaje ?? UNAVAILABLE);
        return data.texto;
    }

    async function send(content) {
        if (busy || !content) return;
        busy = true;
        errorBox.textContent = '';
        const question = { autor: 'visitante', texto: content };
        messages.push(question);
        render();
        const draft = add('visitante', content);
        const typing = add('sistema', 'Escribiendo…');
        text.value = '';
        try {
            const texto = await ask(messages.slice(-HISTORY));
            typing.remove();
            messages.push({ autor: 'ia', texto });
            add('ia', texto);
            save();
        } catch (error) {
            // Unanswered: give the question back so it can be sent again.
            messages.pop();
            draft.remove();
            typing.remove();
            text.value ||= content;
            errorBox.textContent = error.message;
        } finally {
            busy = false;
            render();
        }
    }

    form.addEventListener('submit', event => { event.preventDefault(); send(text.value.trim()); });
    text.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
        event.preventDefault();
        send(text.value.trim());
    });
    suggestions.addEventListener('click', event => {
        const option = event.target.closest('button');
        if (!option) return;
        log.focus({ preventScroll: true });
        send(option.textContent);
    });

    // A button, not a link: that keeps the questions out of any URL analytics could record.
    find('[data-whatsapp]').addEventListener('click', () => {
        const asked = messages.filter(({ autor }) => autor === 'visitante').map(({ texto }) => texto);
        window.open(whatsappUrl([...asked, text.value.trim()].filter(Boolean)), '_blank', 'noopener,noreferrer');
    });

    remove.addEventListener('click', () => {
        if (!window.confirm('¿Borrar esta conversación? No se puede deshacer.')) return;
        messages = [];
        save();
        errorBox.textContent = '';
        log.querySelectorAll('.chat-message:not(:first-child)').forEach(item => item.remove());
        render();
        text.focus();
    });

    function open() {
        panel.hidden = false;
        launcher.setAttribute('aria-expanded', 'true');
        log.scrollTop = log.scrollHeight;
        // On phones, focusing the field would raise the keyboard over the greeting.
        (window.matchMedia('(pointer: coarse)').matches ? panel : text).focus({ preventScroll: true });
    }

    function close() {
        panel.hidden = true;
        launcher.setAttribute('aria-expanded', 'false');
        launcher.focus({ preventScroll: true });
    }

    find('[data-close]').addEventListener('click', close);
    panel.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
    // Links to a section of this page would otherwise stay hidden behind the panel.
    log.addEventListener('click', event => { if (event.target.closest('a')) close(); });

    messages.forEach(({ autor, texto }) => add(autor, texto));
    render();
    return { toggle: () => (panel.hidden ? open() : close()) };
}
