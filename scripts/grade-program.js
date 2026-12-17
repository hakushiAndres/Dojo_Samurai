'use strict';

// Renders the JKA Chile grading syllabus (data/programa-grados.json) as a
// static page. Every grade is in the HTML; the page script only narrows the
// view to one grade, so the content stays readable without JavaScript.

const SITE = 'https://www.samuraijkavalemana.cl';
const PAGE_PATH = '/programa-de-grados/';

const escapeHtml = value => String(value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// "Chūdan uchi uke, gyaku zuki (retrocede)" -> "chudan uchi uke, gyaku zuki"
const techniqueKey = text => text.split(' (')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

function splitTechnique(text) {
    const at = text.indexOf(' (');
    return at < 0 ? { name: text, detail: '' } : { name: text.slice(0, at), detail: text.slice(at + 2, -1) };
}

function validateProgram(program) {
    const fail = message => { throw new Error(`[Programa de grados] ${message}`); };
    if (!program || !Array.isArray(program.grades) || program.grades.length === 0) fail('falta la lista de grados.');
    const ids = new Set();
    for (const grade of program.grades) {
        if (!/^\d{1,2}-(kyu|dan)$/.test(grade.id || '')) fail(`id inválido: ${grade.id}`);
        if (ids.has(grade.id)) fail(`id duplicado: ${grade.id}`);
        ids.add(grade.id);
        for (const key of ['name', 'belt', 'color', 'kihonIntro']) if (!grade[key]) fail(`${grade.id} no tiene ${key}.`);
        if (!/^#[0-9a-f]{6}$/i.test(grade.color) || (grade.stripe && !/^#[0-9a-f]{6}$/i.test(grade.stripe))) fail(`${grade.id} tiene un color inválido.`);
        if (!Array.isArray(grade.kihon) || grade.kihon.length === 0) fail(`${grade.id} no tiene kihon.`);
        if (grade.kataText && grade.kata?.length) fail(`${grade.id} define kata y kataText a la vez.`);
        for (const kata of grade.kata || []) {
            const ref = program.kata?.[kata];
            if (!ref) fail(`${grade.id} usa un kata desconocido: ${kata}`);
            if (!/^[\w-]{11}$/.test(ref.video || '')) fail(`el kata ${kata} no tiene un video válido.`);
        }
    }
}

function belt(grade, size = '') {
    const stripe = grade.stripe ? ` style="--belt:${grade.color};--stripe:${grade.stripe}"` : ` style="--belt:${grade.color}"`;
    return `<span class="grade-belt${grade.stripe ? ' grade-belt--stripe' : ''}${size}"${stripe} aria-hidden="true"></span>`;
}

function renderKihon(grade, previous) {
    const known = new Set((previous?.kihon || []).map(techniqueKey));
    const items = grade.kihon.map(text => {
        const { name, detail } = splitTechnique(text);
        const isNew = previous && !known.has(techniqueKey(text));
        return `<li${isNew ? ' class="is-new"' : ''}><span class="grade-tech">${escapeHtml(name)}${isNew ? ' <span class="grade-new">Nuevo</span>' : ''}</span>${detail ? `<span class="grade-tech__detail">${escapeHtml(detail)}</span>` : ''}</li>`;
    }).join('\n                        ');
    return `<p class="grade-col__intro">${escapeHtml(grade.kihonIntro)}</p>
                    <ol class="grade-list">
                        ${items}
                    </ol>${grade.kihonNote ? `\n                    <p class="grade-col__note">${escapeHtml(grade.kihonNote)}</p>` : ''}`;
}

function renderKata(grade, program) {
    if (grade.kataText) return `<p>${escapeHtml(grade.kataText)}</p>`;
    if (!grade.kata?.length) return '<p class="grade-col__empty">El programa no exige kata para este grado.</p>';
    const cards = grade.kata.map(id => {
        const kata = program.kata[id];
        return `<li class="grade-kata">
                            <span class="grade-kata__ja" lang="ja">${escapeHtml(kata.ja)}</span>
                            <span class="grade-kata__name">${escapeHtml(kata.name)}</span>
                            <a class="grade-kata__video" href="https://www.youtube.com/watch?v=${escapeHtml(kata.video)}" data-video="${escapeHtml(kata.video)}" target="_blank" rel="noopener noreferrer" data-track-event="click_kata_video" data-track-placement="${escapeHtml(grade.id)}">Ver video de referencia<span class="sr-only"> de ${escapeHtml(kata.name)} (YouTube, se abre en otra pestaña)</span></a>
                        </li>`;
    }).join('\n                        ');
    return `${grade.kataChoice ? '<p class="grade-col__intro">Un kata a elección:</p>\n                    ' : ''}<ul class="grade-katas">
                        ${cards}
                    </ul>`;
}

function renderGrade(grade, previous, program) {
    const from = previous
        ? `${belt(previous, ' grade-belt--sm')}<span>Desde ${escapeHtml(previous.name)} · ${escapeHtml(previous.belt.toLowerCase())}</span>`
        : '<span>Primer examen: desde el inicio de la práctica</span>';
    return `<section class="grade" id="${grade.id}" aria-labelledby="${grade.id}-title" data-grade>
                <header class="grade__head">
                    ${belt(grade, ' grade-belt--lg')}
                    <div class="grade__title">
                        <p class="home-label">Examen de grado</p>
                        <h2 id="${grade.id}-title">${escapeHtml(grade.name)} <span>· cinturón ${escapeHtml(grade.belt.toLowerCase())}</span></h2>
                        <p class="grade__from">${from}</p>
                    </div>
                    <button type="button" class="home-button home-button--outline grade__print" data-grade-print hidden>Imprimir ficha</button>
                </header>
                <div class="grade__cols">
                    <div class="grade-col">
                        <h3>Kihon <span lang="ja">基本</span></h3>
                    ${renderKihon(grade, previous)}
                    </div>
                    <div class="grade-col">
                        <h3>Kata <span lang="ja">形</span></h3>
                    ${renderKata(grade, program)}
                    </div>
                    <div class="grade-col">
                        <h3>Kumite <span lang="ja">組手</span></h3>
                        ${grade.kumite ? `<p>${escapeHtml(grade.kumite)}</p>` : '<p class="grade-col__empty">El programa no exige kumite para este grado.</p>'}
                    </div>
                </div>${grade.note ? `\n                <p class="grade__note">${escapeHtml(grade.note)}</p>` : ''}
            </section>`;
}

function renderGradeProgramPage(program) {
    validateProgram(program);
    const url = SITE + PAGE_PATH;
    const title = 'Programa de examen de grado Karate JKA | Dojo Samurai';
    const description = 'Programa oficial de exámenes de grado de JKA Chile, de 10.º Kyu a 3.º Dan: kihon, kata y kumite por cinturón, para alumnos de Dojo Samurai Villa Alemana.';
    const schema = {
        '@context': 'https://schema.org',
        '@graph': [
            {
                '@type': 'WebPage', '@id': `${url}#webpage`, url, name: title, description, inLanguage: 'es-CL',
                isPartOf: { '@type': 'WebSite', '@id': `${SITE}/#website`, url: `${SITE}/`, name: 'Dojo Samurai Villa Alemana' },
                breadcrumb: { '@id': `${url}#breadcrumb` }
            },
            {
                '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
                itemListElement: [
                    { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${SITE}/` },
                    { '@type': 'ListItem', position: 2, name: 'Programa de grados', item: url }
                ]
            }
        ]
    };
    const path = program.grades.map(grade => `<li><a href="#${grade.id}" data-grade-link="${grade.id}">${belt(grade)}<span class="grades-path__name">${escapeHtml(grade.name.replace('.º ', '.º\u00a0'))}</span></a></li>`).join('\n                    ');
    const grades = program.grades.map((grade, i) => renderGrade(grade, program.grades[i - 1], program)).join('\n            ');

    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${title}</title>
    <meta name="description" content="${description}">
    <meta name="author" content="Dojo Samurai Villa Alemana">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <link rel="canonical" href="${url}">
    <meta property="og:type" content="website">
    <meta property="og:locale" content="es_CL">
    <meta property="og:site_name" content="Dojo Samurai Villa Alemana">
    <meta property="og:title" content="Programa de examen de grado Karate JKA">
    <meta property="og:description" content="${description}">
    <meta property="og:url" content="${url}">
    <meta property="og:image" content="${SITE}/og-image.jpg">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="Programa de examen de grado Karate JKA">
    <meta name="twitter:description" content="${description}">
    <meta name="twitter:image" content="${SITE}/og-image.jpg">
    <link rel="icon" type="image/x-icon" href="/favicon.ico">
    <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png">
    <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
    <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
    <link rel="manifest" href="/site.webmanifest">
    <link rel="stylesheet" href="/assets/fonts/outfit.css">
    <link rel="stylesheet" href="/styles.css">
    <link rel="stylesheet" href="/assets/css/grade-program.css">
    <script defer src="/analytics-consent.js?v=1.3"></script>
    <script defer src="/assets/js/grade-program.js"></script>
    <script type="application/ld+json">
${JSON.stringify(schema, null, 4)}
    </script>
</head>
<body class="home-editorial editorial-page grade-page">
    <!-- SITE_NAV -->
    <main id="main-content" tabindex="-1">
        <header class="editorial-masthead editorial-masthead--dark">
            <div class="home-shell editorial-masthead__inner">
                <nav class="editorial-breadcrumb" aria-label="Ruta de navegación"><a href="/">Inicio</a><span aria-hidden="true">/</span><span aria-current="page">Programa de grados</span></nav>
                <p class="home-label">Para alumnos · JKA Chile</p>
                <h1>Programa de examen de grado</h1>
                <p class="editorial-deck">Lo que se evalúa en cada examen, de 10.º Kyu a 3.º Dan, según el programa oficial de la Federación Deportiva Nacional Karate JKA-Chile.</p>
            </div>
        </header>
        <div class="grade-program">
            <div class="home-shell">
                <ol class="grade-pillars">
                    <li><span lang="ja">基本</span><strong>Kihon</strong><p>Las técnicas fundamentales: posiciones, golpes, defensas y patadas, en el lugar o en desplazamiento.</p></li>
                    <li><span lang="ja">形</span><strong>Kata</strong><p>Formas establecidas que encadenan técnicas contra adversarios imaginarios.</p></li>
                    <li><span lang="ja">組手</span><strong>Kumite</strong><p>Aplicación con un compañero, desde el ataque acordado hasta el combate de un solo intercambio.</p></li>
                </ol>
                <nav class="grades-path" aria-label="Elegir grado">
                    <p class="grades-path__hint">Elige el grado al que postulas</p>
                    <ol>
                    ${path}
                    </ol>
                </nav>
            </div>
            <div class="home-shell grade-program__list">
            ${grades}
            </div>
            <div class="home-shell">
                <aside class="grade-note" aria-label="Antes de inscribirte">
                    <div>
                        <h2>Antes de inscribirte al examen</h2>
                        <p>Además de la técnica, el programa considera tiempo mínimo en el grado actual, asistencia y el registro del grado en la federación. El programa infantil adapta las exigencias a la edad de cada alumno. Consulta con tu instructor qué te corresponde.</p>
                        <p class="grade-note__legend"><span class="grade-new">Nuevo</span> marca las técnicas de kihon que no estaban en el examen anterior.</p>
                    </div>
                    <a class="home-button home-button--red" href="https://wa.me/56942825617?text=Hola%20Sensei%2C%20quisiera%20consultar%20por%20mi%20pr%C3%B3ximo%20examen%20de%20grado." target="_blank" rel="noopener noreferrer" data-track-event="click_whatsapp" data-track-intent="examen_grado" data-track-placement="programa_grados">Consultar por WhatsApp</a>
                </aside>
            </div>
        </div>
    </main>
    <!-- SITE_FOOTER -->
</body>
</html>`;
}

module.exports = { renderGradeProgramPage, validateProgram, techniqueKey, PAGE_PATH };
