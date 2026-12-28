const fs = require('fs');
const path = require('path');

const rootDir = __dirname;
// Draft previews are local artifacts, outside the deployment directory.
const previewNews = process.argv.includes('--preview-news');
// --out=<dir> lets a test build elsewhere while others read dist/.
const outDir = process.argv.find(arg => arg.startsWith('--out='))?.slice(6);
const distDir = outDir || path.join(rootDir, previewNews ? 'scratch/quilpue-preview' : 'dist');
const allNews = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/noticias.json'), 'utf8'));
const hospitalSlug = 'karate-defensa-personal-hospital-quilpue';
const hospitalNews = allNews.find(article => article.slug === hospitalSlug);
const hospitalPhotosAuthorized = ['participants', 'minorGuardian', 'certificatesReviewed']
    .every(key => hospitalNews?.publicationChecks?.[key] === true);
if (hospitalNews && hospitalNews.status !== 'draft') {
    const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
        && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value;
    if (hospitalNews.status !== 'published' || !validDate(hospitalNews.date) || !validDate(hospitalNews.datePublished)
        || hospitalNews.datePublished < hospitalNews.date
        || (hospitalNews.dateModified !== undefined && (!validDate(hospitalNews.dateModified) || hospitalNews.dateModified < hospitalNews.datePublished))
        || !['text-only', 'photos'].includes(hospitalNews.publicationMode)
        || (hospitalNews.publicationMode === 'photos' && !hospitalPhotosAuthorized)) {
        throw new Error('[Noticias] Hospital de Quilpué: faltan fechas reales o autorizaciones de publicación. Mantener status: draft.');
    }
}
// Keep approved source prose intact. The text-only projection removes photo
// figures and uses the existing institutional mark, including in public JSON.
function publicArticle(article) {
    if (article.slug !== hospitalSlug || article.publicationMode !== 'text-only') return article;
    return { ...article, content: article.content.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/g, ''),
        image: 'assets/ui/animacion/jka_logo.png', imageSmall: 'assets/ui/animacion/jka_logo.png',
        imageAlt: 'Emblema institucional de la Japan Karate Association (JKA)', imageWidth: 84, imageHeight: 84, imageWidths: undefined };
}
const publicNews = allNews.filter(article => article.status !== 'draft').map(publicArticle);
const buildNews = previewNews ? allNews.map(article => article.status === 'draft' ? article : publicArticle(article)) : publicNews;

function withPublicHomePhotos(html) {
    const showHospitalPhotos = hospitalPhotosAuthorized && hospitalNews?.publicationMode === 'photos'
        && publicNews.some(article => article.slug === hospitalSlug);
    return html.replace(/<!-- HOSPITAL_PHOTOS_BEGIN -->([\s\S]*?)<!-- HOSPITAL_PHOTOS_END -->/g,
        (_, markup) => showHospitalPhotos ? markup : '');
}

const siteUrl = 'https://www.samuraijkavalemana.cl';
const newsListing = require('./assets/js/news-listing');
const { createHash } = require('crypto');
const { compilePromo } = require('./scripts/promocion');
const { readGallery, compileGallery } = require('./scripts/gallery-build');
const contentHash = file => createHash('sha256').update(fs.readFileSync(path.join(rootDir, file))).digest('hex').slice(0, 12);
const homeSource = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf8');
const siteNav = readSitePart('NAV');
const siteFooter = readSitePart('FOOTER');
const siteNoscript = readSitePart('NOSCRIPT');
// Fail before replacing dist if selected gallery files or metadata are invalid.
const galleryPhotos = readGallery(rootDir);
// Validate public editorial input before replacing the previous distribution.
const editorialArticles = readEditorialArticles();

console.log('Building static site distribution to dist/...');

// Ensure dist directory exists and is clean
if (fs.existsSync(distDir)) {
    fs.rmSync(distDir, { recursive: true, force: true });
}
fs.mkdirSync(distDir, { recursive: true });

// List of files and folders to include in dist output
const staticItems = [
    'index.html',
    'noticias.html',
    'styles.css',
    'script.js',
    'analytics-consent.js',
    'politica-de-privacidad.html',
    '404.html',
    'robots.txt',
    'site.webmanifest',
    'favicon.ico',
    'favicon-48x48.png',
    'favicon-96x96.png',
    'favicon-192x192.png',
    'apple-touch-icon.png',
    'og-image.jpg',
    'comunicado_oficial_popup.jpg',
    'assets',
    'public',
    'data'
];

staticItems.forEach(item => {
    const src = path.join(rootDir, item);
    const dest = path.join(distDir, item);

    if (fs.existsSync(src)) {
        const stat = fs.statSync(src);
        if (stat.isDirectory()) {
            copyDirSync(src, dest);
        } else if (item.endsWith('.html')) {
            const html = item === 'index.html' ? withPublicHomePhotos(homeSource) : withInteriorLayout(fs.readFileSync(src, 'utf8'));
            fs.writeFileSync(dest, withEarlyConsent(html));
        } else {
            fs.copyFileSync(src, dest);
        }
        console.log(`✓ Copied ${item} -> dist/${item}`);
    }
});

// Never ship editorial drafts or their approval checklist through the public JSON.
fs.writeFileSync(path.join(distDir, 'data/noticias.json'), JSON.stringify(buildNews.map(({ status, publicationChecks, publicationMode, ...article }) => article), null, 2) + '\n');

// Compile approved testimonials into the copied homepage. The JSON contains
// public display data only; submitted form data is never read or published.
const galleryHomepagePath = path.join(distDir, 'index.html');
fs.writeFileSync(galleryHomepagePath, compileGallery(fs.readFileSync(galleryHomepagePath, 'utf8'), galleryPhotos), 'utf8');
console.log(`✓ Compiled ${galleryPhotos.length} editorial gallery photographs -> dist/index.html`);
fs.writeFileSync(galleryHomepagePath, compilePromo(fs.readFileSync(galleryHomepagePath, 'utf8'), JSON.parse(fs.readFileSync(path.join(rootDir, 'data/promocion.json'), 'utf8'))), 'utf8');
compileReviews();
compileEditorialArticles();

// The approved Home is the source of the shared navigation, footer and controls.
function readSitePart(name) {
    const parts = homeSource.split(`<!-- SITE_${name}_BEGIN -->`);
    const end = `<!-- SITE_${name}_END -->`;
    if (parts.length !== 2 || parts[1].split(end).length !== 2) {
        throw new Error(`Marcadores inválidos para el componente compartido ${name}.`);
    }
    return parts[1].split(end)[0].trim();
}

function withInteriorLayout(html, mainId = 'main-content') {
    const homeLinks = part => part.replace(/href="#/g, 'href="/#');
    return html.replace('<!-- SITE_NAV -->', () => `<a class="home-skip" href="#${mainId}">Saltar al contenido</a>\n    ${homeLinks(siteNav)}`)
        .replace('<!-- SITE_FOOTER -->', () => homeLinks(siteFooter))
        .replace('</head>', () => `    <link rel="stylesheet" href="/assets/css/home-editorial.css">
    <link rel="stylesheet" href="/assets/css/interior-editorial.css">
    ${siteNoscript}
</head>`)
        .replace('</body>', `    <script defer src="/script.js?v=${contentHash('script.js')}"></script>\n</body>`);
}

function withEarlyConsent(html) {
    const consent = '/analytics-consent.js?v=1.3';
    const heading = html.indexOf('<h1');
    const header = html.indexOf('</header>', heading);
    const source = `<script defer src="${consent}"></script>`;
    if (heading < 0 || header < 0 || !html.includes(source)) return html;
    const end = header + '</header>'.length;
    const preload = `<link rel="preload" href="${consent}" as="script">`;
    return html.slice(0, end).replace(source, preload)
        + `\n    <script src="${consent}"></script>` + html.slice(end);
}

function copyDirSync(src, dest) {
    fs.mkdirSync(dest, { recursive: true });
    const entries = fs.readdirSync(src, { withFileTypes: true });
    for (const entry of entries) {
        const srcPath = path.join(src, entry.name);
        const destPath = path.join(dest, entry.name);
        // Full-resolution originals are local editorial input, never web output.
        if (srcPath === path.join(rootDir, 'assets', 'galeria', 'web')) continue;
        // The supplied package is local input; only selected WebP assets may ship.
        if (srcPath === path.join(rootDir, 'assets/noticias/noticia_hospital_quilpue_web')) continue;
        if (srcPath === path.join(rootDir, 'assets/noticias/Examen de Grado')) continue;
        if (srcPath === path.join(rootDir, 'assets/noticias/Hospital-Quilpue')
            && (!hospitalPhotosAuthorized || hospitalNews?.publicationMode !== 'photos'
                || !buildNews.some(article => article.slug === hospitalSlug))) continue;
        if (entry.isDirectory()) {
            copyDirSync(srcPath, destPath);
        } else {
            fs.copyFileSync(srcPath, destPath);
        }
    }
}

function compileReviews() {
    const sourcePath = path.join(rootDir, 'data', 'resenas.json');
    const homepagePath = path.join(distDir, 'index.html');

    if (!fs.existsSync(homepagePath)) {
        console.warn('Homepage not found; reviews were not compiled.');
        return;
    }

    const reviews = readReviews(sourcePath);
    const homepage = fs.readFileSync(homepagePath, 'utf-8');
    const startMarker = '<!-- RESENAS_INICIO -->';
    const endMarker = '<!-- RESENAS_FIN -->';
    const startIndex = homepage.indexOf(startMarker);
    const endIndex = homepage.indexOf(endMarker);

    if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
        throw new Error('[Reseñas] Faltan los marcadores RESENAS_INICIO / RESENAS_FIN en index.html.');
    }

    const replacement = `${startMarker}\n${renderReviews(reviews)}            ${endMarker}`;
    const compiledHomepage = homepage.slice(0, startIndex)
        + replacement
        + homepage.slice(endIndex + endMarker.length);

    fs.writeFileSync(homepagePath, compiledHomepage, 'utf-8');
    console.log(`✓ Compiled ${reviews.resenas.length} review(s) -> dist/index.html`);
}

// data/resenas.json holds curated, public display data only: dojo testimonials
// published with the author's consent and Google reviews chosen by hand. Google
// reviews are never fetched or scraped; the Google block only links out.
function readReviews(sourcePath) {
    const fail = message => { throw new Error(`[Reseñas] ${message}`); };
    if (!fs.existsSync(sourcePath)) fail('Falta el archivo requerido data/resenas.json.');

    let data;
    try {
        data = JSON.parse(fs.readFileSync(sourcePath, 'utf-8'));
    } catch (err) {
        fail(`JSON mal formado en data/resenas.json: ${err.message}`);
    }

    const isObject = value => value && typeof value === 'object' && !Array.isArray(value);
    const isText = value => typeof value === 'string' && value.trim() !== '';
    const isGoogleUrl = value => isText(value) && /^https:\/\/(maps\.app\.goo\.gl|g\.page|(www\.)?google\.[a-z.]+|search\.google\.com|maps\.google\.com)\//.test(value);

    if (!isObject(data)) fail('La raíz de data/resenas.json debe ser un objeto con "google" y "resenas".');
    const { google, resenas } = data;

    if (!isObject(google)) fail('Falta el objeto "google".');
    ['perfil', 'dejarResena'].forEach(field => {
        if (!isGoogleUrl(google[field])) fail(`"google.${field}" debe ser un enlace https de Google.`);
    });
    if (!Number.isInteger(google.totalResenas) || google.totalResenas < 0) {
        fail('"google.totalResenas" debe ser un entero mayor o igual a 0.');
    }
    if (google.totalResenas > 0) {
        if (typeof google.calificacion !== 'number' || google.calificacion < 1 || google.calificacion > 5) {
            fail('"google.calificacion" debe ser un número entre 1 y 5 cuando hay reseñas en Google.');
        }
    } else if (google.calificacion !== null) {
        fail('"google.calificacion" debe ser null mientras no haya reseñas en Google.');
    }

    if (!Array.isArray(resenas)) fail('"resenas" debe ser un array.');
    const ids = new Set();
    resenas.forEach((item, index) => {
        const entry = `La entrada ${index + 1}`;
        if (!isObject(item)) fail(`${entry} debe ser un objeto.`);
        ['id', 'fuente', 'nombre', 'detalle', 'texto'].forEach(field => {
            if (!isText(item[field])) fail(`${entry} necesita el campo de texto "${field}".`);
        });
        if (!['dojo', 'google'].includes(item.fuente)) fail(`${entry}: "fuente" debe ser "dojo" o "google".`);
        if (ids.has(item.id)) fail(`El id "${item.id}" está duplicado.`);
        ids.add(item.id);
    });

    return data;
}

function renderReviews({ google, resenas }) {
    const sourceLabels = { dojo: 'Testimonio en el dojo', google: 'Reseña en Google' };
    const cards = resenas.map(item => `
                    <article class="testimonial-card testimonials-editorial__item" data-review-id="${escapeHtml(item.id)}" data-review-source="${item.fuente}">
                        <span class="testimonials-editorial__mark" aria-hidden="true">“</span>
                        <blockquote class="testimonial-card__quote testimonials-editorial__quote">
                            <p>${escapeHtml(item.texto)}</p>
                        </blockquote>
                        <footer class="testimonial-card__attribution">
                            <span class="testimonial-card__name testimonials-editorial__author">${escapeHtml(item.nombre)}</span>
                            <span class="testimonial-card__training-time testimonials-editorial__meta">${escapeHtml(item.detalle)}</span>
                            <span class="review-source review-source--${item.fuente}">${sourceLabels[item.fuente]}</span>
                        </footer>
                    </article>`).join('');

    const grid = resenas.length === 0 ? '' : `            <div class="published-testimonials" aria-label="Testimonios y reseñas publicados">
                <div class="published-testimonials__grid testimonials-editorial__grid" data-count="${resenas.length}">${cards}
                </div>
            </div>

`;

    const hasGoogleReviews = google.totalResenas > 0;
    const rating = hasGoogleReviews
        ? google.calificacion.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
        : '';
    const countLabel = `${google.totalResenas} ${google.totalResenas === 1 ? 'reseña' : 'reseñas'}`;
    const summary = hasGoogleReviews
        ? `<p class="reviews-google__rating"><span class="reviews-google__score">${rating}</span> <span aria-hidden="true">★</span><span class="reviews-google__sr"> de 5</span> · ${countLabel} en Google</p>`
        : '';
    const title = hasGoogleReviews
        ? '¿Entrenas con nosotros? Comparte tu experiencia en Google'
        : '¿Entrenas con nosotros? Sé la primera persona en reseñarnos en Google';
    const secondaryLabel = hasGoogleReviews ? 'Ver todas las reseñas en Google' : 'Ver el dojo en Google Maps';

    return `${grid}            <aside class="reviews-google" aria-labelledby="reviews-google-title">
                <div class="reviews-google__intro">
                    <p class="home-label reviews-google__eyebrow">Reseñas en Google</p>
                    ${summary}
                    <h3 id="reviews-google-title">${title}</h3>
                    <p>Tu opinión ayuda a otras personas de Villa Alemana a conocer cómo se vive la práctica en el dojo.</p>
                </div>
                <div class="reviews-google__actions">
                    <a class="btn btn-primary reviews-google__cta" href="${escapeHtml(google.dejarResena)}" target="_blank" rel="noopener noreferrer" data-track-event="click_review_google" data-track-intent="write_review" data-track-placement="testimonials_section">Dejar una reseña en Google<span class="reviews-google__sr"> (se abre en una pestaña nueva)</span></a>
                    <a class="reviews-google__link" href="${escapeHtml(google.perfil)}" target="_blank" rel="noopener noreferrer" data-track-event="click_review_google" data-track-intent="view_reviews" data-track-placement="testimonials_section">${secondaryLabel}<span class="reviews-google__sr"> (se abre en una pestaña nueva)</span></a>
                </div>
            </aside>
`;
}

function escapeHtml(value) {
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// This collection contains public, approved content only. Unknown fields fail
// validation, including draft/status flags: data/ is copied to the public build.
function readEditorialArticles() {
    const fail = message => { throw new Error(`[Artículos] ${message}`); };
    let articles;
    try {
        articles = JSON.parse(fs.readFileSync(path.join(rootDir, 'data', 'articulos.json'), 'utf-8'));
    } catch (err) {
        fail(`No se pudo leer data/articulos.json: ${err.message}`);
    }
    if (!Array.isArray(articles)) fail('La raíz debe ser un array.');
    const required = ['slug', 'title', 'seoTitle', 'description', 'excerpt', 'label', 'author', 'datePublished', 'dateModified', 'contentHtml'];
    const allowed = new Set([...required, 'featured', 'image', 'imageAlt', 'imageWidth', 'imageHeight']);
    const slugs = new Set();
    articles.forEach((article, index) => {
        if (!article || typeof article !== 'object' || Array.isArray(article)) fail(`Entrada ${index + 1}: se esperaba un objeto.`);
        for (const key of Object.keys(article)) {
            if (!allowed.has(key)) fail(`Entrada ${index + 1}: campo no admitido "${key}". Solo contenido público aprobado.`);
        }
        for (const key of required) {
            if (typeof article[key] !== 'string' || !article[key].trim()) fail(`Entrada ${index + 1}: "${key}" debe ser texto no vacío.`);
        }
        if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(article.slug)) fail(`Slug inválido: ${article.slug}`);
        if (slugs.has(article.slug)) fail(`Slug duplicado: ${article.slug}`);
        slugs.add(article.slug);
        for (const key of ['datePublished', 'dateModified']) {
            const value = article[key];
            if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) fail(`Fecha inválida en ${article.slug}: ${key}`);
        }
        if (article.dateModified < article.datePublished) fail(`dateModified anterior a datePublished: ${article.slug}`);
        if (article.featured !== undefined && typeof article.featured !== 'boolean') fail(`featured debe ser booleano: ${article.slug}`);
        if (article.image !== undefined) {
            if (typeof article.image !== 'string' || !/^\/assets\/[a-zA-Z0-9_/-]+\.(jpg|jpeg|png|webp)$/.test(article.image) || !fs.existsSync(path.join(rootDir, article.image.slice(1)))) fail(`Imagen local inválida o inexistente: ${article.slug}`);
            if (typeof article.imageAlt !== 'string' || !article.imageAlt.trim()) fail(`Falta imageAlt: ${article.slug}`);
            if (![article.imageWidth, article.imageHeight].every(value => Number.isInteger(value) && value > 0)) fail(`Dimensiones de imagen inválidas: ${article.slug}`);
        } else if (['imageAlt', 'imageWidth', 'imageHeight'].some(key => article[key] !== undefined)) {
            fail(`Los metadatos de imagen requieren image: ${article.slug}`);
        }
        // Small explicit HTML vocabulary for approved prose. All other fields
        // are escaped at rendering; embedded content cannot add scripts/styles.
        const stack = [];
        const tags = article.contentHtml.match(/<[^>]*>/g) || [];
        if (!tags.includes('<h2>')) fail(`Faltan subtítulos h2: ${article.slug}`);
        if (article.contentHtml.replace(/<[^>]*>/g, '').includes('<')) fail(`HTML incompleto: ${article.slug}`);
        for (const tag of tags) {
            if (!/^<(?:\/?(?:p|h2|h3|ul|ol|li|strong|em)|p class="articles-lead"|a href="(?:\/(?:[a-z0-9/#-]*)|https:\/\/(?:www\.)?jka\.or\.jp\/[a-zA-Z0-9_./-]+)"|\/a)>$/.test(tag)) fail(`HTML no permitido en ${article.slug}: ${tag}`);
            const name = tag.match(/^<\/?([a-z0-9]+)/)[1];
            if (tag.startsWith('</')) {
                if (stack.pop() !== name) fail(`HTML mal anidado: ${article.slug}`);
            } else {
                stack.push(name);
            }
        }
        if (stack.length) fail(`HTML sin cerrar: ${article.slug}`);
    });
    return articles.sort((a, b) => b.datePublished.localeCompare(a.datePublished) || a.slug.localeCompare(b.slug));
}

function editorialJson(value) {
    return JSON.stringify(value, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function renderEditorialTemplate(name, values) {
    return fs.readFileSync(path.join(rootDir, 'templates', name), 'utf-8').replace(/\{\{(\w+)\}\}/g, (_, key) => {
        if (!Object.prototype.hasOwnProperty.call(values, key)) throw new Error(`[Artículos] Variable de plantilla desconocida: ${key}`);
        return values[key];
    });
}

function editorialHead({ title, description, url, schema, article }) {
    const imageUrl = article?.image ? siteUrl + article.image : siteUrl + '/og-image.jpg';
    return `    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <link rel="canonical" href="${escapeHtml(url)}">
    <meta property="og:type" content="${article ? 'article' : 'website'}">
    <meta property="og:locale" content="es_CL">
    <meta property="og:site_name" content="Dojo Samurai JKA Villa Alemana">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${escapeHtml(url)}">
    <meta property="og:image" content="${escapeHtml(imageUrl)}">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${escapeHtml(imageUrl)}">
    ${article ? `<meta name="author" content="${escapeHtml(article.author)}">
    <meta property="article:published_time" content="${article.datePublished}">
    <meta property="article:modified_time" content="${article.dateModified}">` : ''}
    <link rel="icon" href="/favicon.ico">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">
    <link rel="manifest" href="/site.webmanifest">
    <link rel="stylesheet" href="/assets/fonts/outfit.css">
    <link rel="stylesheet" href="/styles.css?v=95.2">
    <script defer src="/analytics-consent.js?v=1.3"></script>
    <script type="application/ld+json">${editorialJson(schema)}</script>`;
}

function editorialCard(article, { home = false, lead = false } = {}) {
    const url = `/articulos/${article.slug}/`;
    const heading = home ? 'h3' : 'h2';
    const loading = lead ? 'fetchpriority="high"' : 'loading="lazy"';
    return `                <article class="articles-card${article.image ? '' : ' articles-card-text'}${!home && article.featured ? ' editorial-library__featured' : ''}">
                    ${article.image ? `<div class="articles-card-image"><img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.imageAlt)}" ${loading} decoding="async" width="${article.imageWidth}" height="${article.imageHeight}"></div>` : ''}
                    <div class="articles-card-body">
                        <p class="articles-eyebrow">${escapeHtml(article.label)}</p>
                        <${heading}><a href="${url}">${escapeHtml(article.title)}</a></${heading}>
                        <p class="articles-excerpt">${escapeHtml(article.excerpt)}</p>
                        <a class="articles-read" href="${url}">Leer artículo <span aria-hidden="true">→</span></a>
                    </div>
                </article>`;
}

function compileEditorialArticles() {
    const hubUrl = siteUrl + '/articulos/';
    const outputDir = path.join(distDir, 'articulos');
    fs.mkdirSync(outputDir, { recursive: true });
    const hubSchema = {
        '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Artículos', url: hubUrl,
        mainEntity: { '@type': 'ItemList', itemListElement: editorialArticles.map((article, index) => ({ '@type': 'ListItem', position: index + 1, name: article.title, url: `${hubUrl}${article.slug}/` })) }
    };
    const indexHtml = renderEditorialTemplate('articulos-index.html', {
        head: editorialHead({ title: 'Artículos de Karate Shotokan JKA | Dojo Samurai JKA Villa Alemana', description: 'Artículos sobre Karate Shotokan JKA, entrenamiento, Budō y orientación para quienes desean comenzar a practicar Karate en Villa Alemana.', url: hubUrl, schema: hubSchema }),
        cards: editorialArticles.map((article, index) => editorialCard(article, { lead: index === 0 })).join('\n') || '<p>Próximamente compartiremos nuevos artículos.</p>'
    });
    fs.writeFileSync(path.join(outputDir, 'index.html'), withEarlyConsent(withInteriorLayout(indexHtml, 'contenido')), 'utf-8');
    for (const article of editorialArticles) {
        const url = `${hubUrl}${article.slug}/`;
        const whatsappTopics = {
            'empezar-karate-siendo-adulto': 'empezar Karate siendo adulto',
            'que-es-karate-shotokan-que-se-aprende-en-una-clase': 'Karate Shotokan'
        };
        const whatsappTopic = whatsappTopics[article.slug] || article.title;
        const whatsappMessage = `Hola, leí el artículo sobre ${whatsappTopic} en la web de Dojo Samurai JKA. Quisiera consultar por una clase de prueba.`;
        const schema = { '@context': 'https://schema.org', '@graph': [
            { '@type': 'Article', '@id': url + '#article', headline: article.title, description: article.description, datePublished: article.datePublished, dateModified: article.dateModified, author: { '@type': 'Person', name: article.author }, publisher: { '@type': 'Organization', name: 'Dojo Samurai JKA Villa Alemana', url: siteUrl + '/' }, mainEntityOfPage: { '@type': 'WebPage', '@id': url }, ...(article.image ? { image: [siteUrl + article.image] } : {}) },
            { '@type': 'BreadcrumbList', itemListElement: [ { '@type': 'ListItem', position: 1, name: 'Inicio', item: siteUrl + '/' }, { '@type': 'ListItem', position: 2, name: 'Artículos', item: hubUrl }, { '@type': 'ListItem', position: 3, name: article.title, item: url } ] }
        ] };
        const html = renderEditorialTemplate('articulo.html', {
            head: editorialHead({ title: article.seoTitle, description: article.description, url, schema, article }),
            title: escapeHtml(article.title), label: escapeHtml(article.label), author: escapeHtml(article.author), datePublished: article.datePublished,
            dateFormatted: new Intl.DateTimeFormat('es-CL', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(article.datePublished)),
            image: article.image ? `<figure class="editorial-cover home-media"><img src="${escapeHtml(article.image)}" alt="${escapeHtml(article.imageAlt)}" width="${article.imageWidth}" height="${article.imageHeight}" decoding="async"></figure>` : '',
            content: article.contentHtml,
            slug: escapeHtml(article.slug),
            whatsappHref: escapeHtml(`https://wa.me/56942825617?text=${encodeURIComponent(whatsappMessage)}`)
        });
        const articleDir = path.join(outputDir, article.slug);
        fs.mkdirSync(articleDir, { recursive: true });
        fs.writeFileSync(path.join(articleDir, 'index.html'), withEarlyConsent(withInteriorLayout(html, 'contenido')), 'utf-8');
    }
    const homepagePath = path.join(distDir, 'index.html');
    const homepage = fs.readFileSync(homepagePath, 'utf-8');
    const marker = /<!-- ARTICULOS_INICIO -->[\s\S]*?<!-- ARTICULOS_FIN -->/g;
    if ((homepage.match(marker) || []).length !== 1) throw new Error('[Artículos] Se requiere un único par de marcadores en Home.');
    const featured = editorialArticles.find(article => article.featured) || editorialArticles[0];
    fs.writeFileSync(homepagePath, homepage.replace(marker, () => `<!-- ARTICULOS_INICIO -->\n${featured ? editorialCard(featured, { home: true }) : ''}\n            <!-- ARTICULOS_FIN -->`), 'utf-8');
    console.log(`✓ Generated editorial index + ${editorialArticles.length} article(s); compiled featured Home card`);
}

// Generate individual static HTML pages for news articles
const noticiasJsonPath = path.join(rootDir, 'data', 'noticias.json');
const compiledArticles = [];

if (fs.existsSync(noticiasJsonPath)) {
    try {
        const newsArticles = buildNews;
        const noticiasDistDir = path.join(distDir, 'noticias');
        if (!fs.existsSync(noticiasDistDir)) {
            fs.mkdirSync(noticiasDistDir, { recursive: true });
        }

        newsArticles.forEach(article => {
            if (!article.slug && !article.id) return;
            const slug = article.slug || article.id;
            const articleDir = path.join(noticiasDistDir, slug);
            fs.mkdirSync(articleDir, { recursive: true });

            const articleHtml = generateArticleHtml(article);
            const articleFilePath = path.join(articleDir, 'index.html');
            fs.writeFileSync(articleFilePath, withEarlyConsent(withInteriorLayout(articleHtml)), 'utf-8');
            
            compiledArticles.push(article);
            console.log(`✓ Generated article page -> dist/noticias/${slug}/index.html`);
        });
    } catch (err) {
        throw new Error(`Error generating static article pages: ${err.message}`);
    }
}

// One public snapshot and renderer for initial HTML, search and category filters.
// Draft previews may generate individual pages, but never enter this listing.
const listingPath = path.join(distDir, 'noticias.html');
const listingArticles = newsListing.selectArticles(publicNews)
    .map(({ status, publicationChecks, publicationMode, ...article }) => article);
const listingMarker = /<!-- NOTICIAS_INICIO -->[\s\S]*?<!-- NOTICIAS_FIN -->/g;
let listing = fs.readFileSync(listingPath, 'utf8');
if ((listing.match(listingMarker) || []).length !== 1
    || ['<!-- NOTICIAS_DATOS -->', '<!-- NOTICIAS_SCRIPTS -->'].some(marker => listing.split(marker).length !== 2)) {
    throw new Error('[Noticias] Se requieren marcadores únicos de tarjetas, datos y scripts.');
}
const initialNewsCards = listingArticles.length ? newsListing.renderCards(listingArticles) : newsListing.renderEmptyState(false);
listing = listing.replace(listingMarker, () => `<!-- NOTICIAS_INICIO -->\n${initialNewsCards}\n                <!-- NOTICIAS_FIN -->`)
    .replace('<!-- NOTICIAS_DATOS -->', () => `<script type="application/json" id="news-listing-data">${editorialJson(listingArticles)}</script>`);
// Content hashes keep a refreshed document from reusing an older JS renderer.
listing = listing.replace('<!-- NOTICIAS_SCRIPTS -->',
    `<script defer src="/assets/js/news-listing.js?v=${contentHash('assets/js/news-listing.js')}"></script>`);
// Describe the hub and its public news for search engines.
const listingSchema = {
    '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Noticias y novedades de Dojo Samurai JKA Villa Alemana',
    url: 'https://www.samuraijkavalemana.cl/noticias', inLanguage: 'es-CL',
    isPartOf: { '@type': 'WebSite', name: 'Dojo Samurai JKA Villa Alemana', url: 'https://www.samuraijkavalemana.cl/' },
    mainEntity: { '@type': 'ItemList', itemListElement: listingArticles.map((article, index) => ({
        '@type': 'ListItem', position: index + 1, name: article.title,
        url: `https://www.samuraijkavalemana.cl/noticias/${article.slug || article.id}/`
    })) }
};
listing = listing.replace('</head>', () => `    <script type="application/ld+json">${editorialJson(listingSchema)}</script>\n</head>`);
if (previewNews) listing = listing.replace('index, follow, max-image-preview:large', 'noindex, nofollow');
fs.writeFileSync(listingPath, listing);

// Dynamically generate dist/sitemap.xml during build
try {
    const sitemapUrls = [];

    // 1. Home page URL (lastmod is filled in once news and article dates are known)
    sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/</loc>\n  </url>`);

    const validArticles = [];
    const dates = [];

    compiledArticles.forEach(article => {
        if (article.status === 'draft') return;
        const slug = article.slug || article.id;
        const generatedFilePath = path.join(distDir, 'noticias', slug, 'index.html');
        
        // Verify physical file existence before adding to sitemap
        if (fs.existsSync(generatedFilePath)) {
            validArticles.push(article);
            if (article.datePublished || article.date) {
                dates.push(article.datePublished || article.date);
            }
        } else {
            console.error(`❌ Error: Article page dist/noticias/${slug}/index.html missing. Excluded from sitemap.`);
        }
    });

    // Find latest date among valid articles for /noticias/ hub lastmod
    dates.sort((a, b) => b.localeCompare(a));
    const latestDate = dates.length > 0 ? dates[0] : null;

    // 2. News hub URL (/noticias)
    if (latestDate) {
        sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/noticias</loc>\n    <lastmod>${latestDate}</lastmod>\n  </url>`);
    } else {
        sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/noticias</loc>\n  </url>`);
    }

    // 3. Individual news article URLs
    validArticles.forEach(article => {
        const slug = article.slug || article.id;
        const articleUrl = `https://www.samuraijkavalemana.cl/noticias/${slug}/`;
        if (article.datePublished || article.date) {
            sitemapUrls.push(`  <url>\n    <loc>${articleUrl}</loc>\n    <lastmod>${article.datePublished || article.date}</lastmod>\n  </url>`);
        } else {
            sitemapUrls.push(`  <url>\n    <loc>${articleUrl}</loc>\n  </url>`);
        }
    });

    // Grading syllabus for current students (/programa-de-grados/)
    sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/programa-de-grados/</loc>\n    <lastmod>2026-12-17</lastmod>\n  </url>`);

    // 4. Educational Pillar Page URL (/karate-shotokan-jka/)
    sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/karate-shotokan-jka/</loc>\n    <lastmod>2026-08-14</lastmod>\n  </url>`);

    // 5. Privacy policy
    sitemapUrls.push(`  <url>\n    <loc>https://www.samuraijkavalemana.cl/politica-de-privacidad</loc>\n    <lastmod>2026-12-28</lastmod>\n  </url>`);

    // Public editorial pages have already been generated successfully.
    const editorialLastmod = editorialArticles.map(article => article.dateModified).sort().at(-1);
    sitemapUrls.push(`  <url>\n    <loc>${siteUrl}/articulos/</loc>${editorialLastmod ? `\n    <lastmod>${editorialLastmod}</lastmod>` : ''}\n  </url>`);
    for (const article of editorialArticles) {
        const articlePath = path.join(distDir, 'articulos', article.slug, 'index.html');
        if (!fs.existsSync(articlePath)) throw new Error(`[Artículos] Falta la página generada: ${article.slug}`);
        sitemapUrls.push(`  <url>\n    <loc>${siteUrl}/articulos/${article.slug}/</loc>\n    <lastmod>${article.dateModified}</lastmod>\n  </url>`);
    }

    // Home shows the latest news and articles, so its lastmod is the newest of
    // those dates and the last commit that touched index.html (when git exists).
    let homeCommitDate = null;
    try {
        homeCommitDate = require('child_process')
            .execFileSync('git', ['log', '-1', '--format=%cs', '--', 'index.html'], { cwd: rootDir, stdio: ['ignore', 'pipe', 'ignore'] })
            .toString().trim() || null;
    } catch { /* No git history (e.g. a plain copy): fall back to content dates. */ }
    const homeLastmod = [latestDate, editorialLastmod, homeCommitDate].filter(Boolean).sort().at(-1);
    if (homeLastmod) sitemapUrls[0] = `  <url>\n    <loc>https://www.samuraijkavalemana.cl/</loc>\n    <lastmod>${homeLastmod}</lastmod>\n  </url>`;

    const sitemapContent = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapUrls.join('\n')}\n</urlset>\n`;
    const sitemapDistPath = path.join(distDir, 'sitemap.xml');
    fs.writeFileSync(sitemapDistPath, sitemapContent, 'utf-8');
    console.log(`✓ Generated dynamic sitemap -> dist/sitemap.xml (${sitemapUrls.length} URLs)`);
} catch (err) {
    throw new Error(`Error generating dynamic sitemap.xml: ${err.message}`);
}

// Grading syllabus page, generated from the official JKA Chile programme data.
{
    const { renderGradeProgramPage } = require('./scripts/grade-program');
    const program = JSON.parse(fs.readFileSync(path.join(rootDir, 'data/programa-grados.json'), 'utf8'));
    const gradesDir = path.join(distDir, 'programa-de-grados');
    fs.mkdirSync(gradesDir, { recursive: true });
    fs.writeFileSync(path.join(gradesDir, 'index.html'), withEarlyConsent(withInteriorLayout(renderGradeProgramPage(program))), 'utf-8');
    console.log(`✓ Generated grading syllabus -> dist/programa-de-grados/index.html (${program.grades.length} grades)`);
}

// Generate static pillar page for Karate Shotokan JKA
try {
    const pillarDistDir = path.join(distDir, 'karate-shotokan-jka');
    if (!fs.existsSync(pillarDistDir)) {
        fs.mkdirSync(pillarDistDir, { recursive: true });
    }
    const pillarHtml = generateShotokanPillarHtml();
    const pillarFilePath = path.join(pillarDistDir, 'index.html');
    fs.writeFileSync(pillarFilePath, withEarlyConsent(withInteriorLayout(pillarHtml)), 'utf-8');
    console.log(`✓ Generated pillar page -> dist/karate-shotokan-jka/index.html`);
} catch (err) {
    console.error('Error generating static pillar page:', err);
}

function generateArticleHtml(article) {
    const slug = article.slug || article.id;
    const whatsappTopics = {
        '50-aniversario-dojo-samurai-jka-vina-del-mar': 'el 50.º aniversario de Dojo Samurai JKA Viña del Mar',
        'xv-seminario-tecnico-jka-vina-del-mar-2026-shihan-mitsuo-inoue': 'el XV Seminario Técnico JKA Viña del Mar 2026 con Shihan Mitsuo Inoue'
    };
    const whatsappTopic = whatsappTopics[slug] || article.title;
    const whatsappMessage = `Hola, leí la noticia sobre ${whatsappTopic} en la web de Dojo Samurai JKA y quisiera hacer una consulta.`;
    const fullUrl = `https://www.samuraijkavalemana.cl/noticias/${slug}/`;
    const imageUrl = `https://www.samuraijkavalemana.cl/${article.image}`;
    const authorName = article.author || 'Dojo Samurai Villa Alemana';
    const seoTitle = article.seoTitle || article.title;
    const seoDescription = article.seoDescription || article.excerpt;
    
    // Resolve relative asset paths in content HTML
    let resolvedContent = (article.content || '')
        .replace(/src=["']assets\//g, 'src="../../assets/')
        .replace(/src=["']\/assets\//g, 'src="../../assets/');
    const articleImageSize = '(max-width: 980px) calc(100vw - 2 * clamp(20px, 3vw, 32px)), 912px';

    // Contextual internal link (max 1 per article) to pillar page /karate-shotokan-jka/
    if (slug === 'xv-seminario-tecnico-jka-vina-del-mar-2026-shihan-mitsuo-inoue') {
        resolvedContent = resolvedContent.replace(
            'Japan Karate Association',
            '<a href="/karate-shotokan-jka/">Japan Karate Association</a>'
        );
    } else if (slug === '50-aniversario-dojo-samurai-jka-vina-del-mar') {
        resolvedContent = resolvedContent.replace(
            'Karate Do Shotokan JKA',
            '<a href="/karate-shotokan-jka/">Karate Do Shotokan JKA</a>'
        );
    }

    // Enrich article body images with explicit dimensions, loading="lazy", and decoding="async"
    resolvedContent = resolvedContent
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Seminario\/INOUE_2026\.jpg["']/g,
            `src="../../assets/noticias/Seminario/INOUE_2026.jpg" ${newsListing.responsiveImageAttributes(article, articleImageSize)} loading="lazy" decoding="async"`
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0001\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0001.webp" width="1600" height="1204" loading="lazy" decoding="async"'
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0002\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0002.webp" width="1204" height="1600" loading="lazy" decoding="async"'
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0005\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0005.webp" width="1600" height="1204" loading="lazy" decoding="async"'
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0006\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0006.webp" width="1600" height="1204" loading="lazy" decoding="async"'
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0007\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0007.webp" width="1600" height="1204" loading="lazy" decoding="async"'
        )
        .replace(
            /src=["']\.\.\/\.\.\/assets\/noticias\/Aniversario\/IMG-20260810-WA0008\.webp["']/g,
            'src="../../assets/noticias/Aniversario/IMG-20260810-WA0008.webp" width="1204" height="1600" loading="lazy" decoding="async"'
        );

    const coverSource = `src="../../${article.image}"`;
    const imageCaption = image => image?.match(/\balt="([^"]*)"/)?.[1];
    const sourceCover = [...resolvedContent.matchAll(/<img\b[^>]+>/g)].find(([image]) => image.includes(coverSource));
    const coverDescription = article.imageAlt || imageCaption(sourceCover?.[0]);
    const alt = escapeHtml(coverDescription || article.title);
    const coverCaption = slug === hospitalSlug ? 'Participantes e instructor al cierre del taller en el Hospital de Quilpué.' : coverDescription;
    const coverAttributes = newsListing.responsiveImageAttributes(article, articleImageSize);
    const cover = article.publicationMode === 'text-only' ? '' : `
            <figure class="editorial-cover">
                <div class="home-media"><img src="/${escapeHtml(article.image)}" ${coverAttributes} decoding="async" alt="${alt}"></div>
                ${coverCaption ? `<figcaption>${escapeHtml(coverCaption)}</figcaption>` : ''}
            </figure>`;

    if (slug === hospitalSlug) {
        // These portrait variants are 450 × 800 despite their legacy suffix.
        const portraitSize = '(max-width: 760px) calc(100vw - 2.5rem), 696px';
        resolvedContent = resolvedContent.replace(/(<img src="\.\.\/\.\.\/assets\/noticias\/Hospital-Quilpue\/([^"/]+)\.webp")/g,
            '$1 srcset="/assets/noticias/Hospital-Quilpue/$2-800w.webp 450w, /assets/noticias/Hospital-Quilpue/$2-display-560w.webp 560w, /assets/noticias/Hospital-Quilpue/$2-display-720w.webp 720w" sizes="' + portraitSize + '"');
    } else {
        // The image now leads the page, so keep only the other gallery photographs in the body.
        resolvedContent = resolvedContent.replace(/<div class="news-gallery-grid"[^>]*>((?:\s*<img\b[^>]+>)+\s*)<\/div>/g, (_, photos) => {
            const figures = [...photos.matchAll(/<img\b[^>]+>/g)]
                .filter(([image]) => !image.includes(coverSource))
                .map(([image]) => {
                    const caption = imageCaption(image);
                    return `<figure>${image}${caption ? `<figcaption>${escapeHtml(caption)}</figcaption>` : ''}</figure>`;
                });
            return figures.length ? `<div class="news-gallery-grid">${figures.join('')}</div>` : '';
        });
    }

    const relatedNews = newsListing.selectArticles(publicNews).filter(item => (item.slug || item.id) !== slug).slice(0, 2);
    const relatedLinks = relatedNews.map(item => `<li><a href="/noticias/${escapeHtml(item.slug || item.id)}/"><span class="home-label">${escapeHtml(item.category)}</span><strong>${escapeHtml(item.title)}</strong></a></li>`).join('\n');

    const ldJson = {
        "@context": "https://schema.org",
        "@type": "NewsArticle",
        "headline": article.title,
        "image": [imageUrl],
        "datePublished": article.date,
        "dateModified": article.date,
        "author": {
            "@type": "Organization",
            "name": authorName,
            "url": "https://www.samuraijkavalemana.cl/"
        },
        "publisher": {
            "@type": "Organization",
            "name": "Dojo Samurai JKA Villa Alemana"
        },
        "description": seoDescription,
        "mainEntityOfPage": {
            "@type": "WebPage",
            "@id": fullUrl
        }
    };

    let html = `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${seoTitle}</title>
    <meta name="description" content="${seoDescription}">
    <meta name="author" content="${authorName}">
    <meta name="robots" content="index, follow, max-image-preview:large">

    <!-- Canonical URL -->
    <link rel="canonical" href="${fullUrl}" />

    <!-- Open Graph Meta Tags -->
    <meta property="og:type" content="article" />
    <meta property="og:locale" content="es_CL" />
    <meta property="og:site_name" content="Dojo Samurai Villa Alemana" />
    <meta property="og:title" content="${article.title}" />
    <meta property="og:description" content="${seoDescription}" />
    <meta property="og:url" content="${fullUrl}" />
    <meta property="og:image" content="${imageUrl}" />
    <meta property="og:image:alt" content="${article.title}" />

    <!-- Twitter Card Meta Tags -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${article.title}" />
    <meta name="twitter:description" content="${seoDescription}" />
    <meta name="twitter:image" content="${imageUrl}" />

    <!-- App Favicons -->
    <link rel="icon" type="image/x-icon" href="../../favicon.ico">
    <link rel="icon" type="image/png" sizes="48x48" href="../../favicon-48x48.png">
    <link rel="icon" type="image/png" sizes="96x96" href="../../favicon-96x96.png">
    <link rel="icon" type="image/png" sizes="192x192" href="../../favicon-192x192.png">
    <link rel="apple-touch-icon" sizes="180x180" href="../../apple-touch-icon.png">
    <link rel="manifest" href="../../site.webmanifest">

    <!-- Stylesheets & Fonts -->
    <link rel="preload" href="/assets/fonts/outfit-latin.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/assets/fonts/outfit.css">
    <link rel="stylesheet" href="../../styles.css?v=95.2">

    <!-- Optional analytics are loaded only after the visitor grants consent. -->
    <script defer src="/analytics-consent.js?v=1.3"></script>

    <!-- Schema.org NewsArticle JSON-LD -->
    <script type="application/ld+json">
${JSON.stringify(ldJson, null, 4)}
    </script>
</head>
<body class="home-editorial editorial-page editorial-reading editorial-news-detail">
    <!-- SITE_NAV -->
    <main id="main-content" tabindex="-1">
        <article>
            <header class="single-article-header editorial-masthead">
                <div class="home-shell editorial-masthead__inner">
                    <nav class="editorial-breadcrumb" aria-label="Ruta de navegación"><a href="/">Inicio</a><span aria-hidden="true">/</span><a href="/noticias">Noticias</a></nav>
                    <p class="home-label">${escapeHtml(article.category)}</p>
                    <h1>${escapeHtml(article.title)}</h1>
                    <p class="editorial-meta"><time datetime="${escapeHtml(article.date || article.datePublished)}">${escapeHtml(article.dateFormatted)}</time> · ${escapeHtml(article.readTime)}</p>
                    <p class="editorial-meta">Publicado por: ${escapeHtml(authorName)}</p>
                </div>
            </header>
            <div class="editorial-surface editorial-reading__surface">
${cover}
                <div class="editorial-prose">
                    <div class="single-article-body">
${resolvedContent}
                    </div>
                    <section class="news-share" aria-labelledby="news-share-title" hidden>
                        <div class="news-share__intro">
                            <h2 id="news-share-title">¿Te pareció interesante esta noticia?</h2>
                            <p>Compártela con otras personas interesadas en el Karate-Do.</p>
                        </div>
                        <button type="button" class="news-share__trigger" aria-expanded="false" aria-controls="news-share-options">
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true" focusable="false"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4"/></svg>
                            Compartir noticia
                        </button>
                        <div id="news-share-options" class="news-share__menu" role="group" aria-label="Opciones para compartir noticia" hidden>
                            <a class="news-share__option" data-share-method="whatsapp" target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>
                            <a class="news-share__option" data-share-method="facebook" target="_blank" rel="noopener noreferrer">Compartir en Facebook</a>
                            <button type="button" class="news-share__option" data-share-method="copy">Copiar enlace</button>
                        </div>
                        <p class="news-share__status" role="status" aria-live="polite" aria-atomic="true"></p>
                    </section>

                    <aside class="editorial-callout" aria-labelledby="news-visit-title">
                        <h2 id="news-visit-title">¡Entrena Karate Shotokan JKA en Villa Alemana!</h2>
                        <p>Únete a nuestras clases presenciales para adultos desde los 18 años en Balmaceda 188, Casa 2 (Gimnasio VIPALU). ¡Primera clase de prueba totalmente gratuita!</p>
                        <div class="home-actions">
                            <a class="home-button home-button--red" href="${escapeHtml(`https://wa.me/56942825617?text=${encodeURIComponent(whatsappMessage)}`)}" data-track-event="click_whatsapp" data-track-intent="consulta_noticia" data-track-placement="noticia" data-track-content-type="noticia" data-track-content-slug="${escapeHtml(slug)}" target="_blank" rel="noopener noreferrer">Consultar por WhatsApp</a>
                            <a class="home-button home-button--outline" href="/#contact">Ver Horarios y Ubicación</a>
                        </div>
                    </aside>
                </div>
            </div>
        </article>
        <section class="home-band editorial-related" aria-labelledby="related-news-title">
            <div class="home-shell">
                <div class="editorial-related__heading">
                    <h2 id="related-news-title">Más noticias del dojo</h2>
                    <a class="home-text-link" href="/noticias">Ver todas las noticias <span aria-hidden="true">→</span></a>
                </div>
                ${relatedLinks ? `<ul>${relatedLinks}</ul>` : ""}
            </div>
        </section>
    </main>
    <!-- SITE_FOOTER -->
    <script defer src="/assets/js/news-share.js?v=1.0"></script>
    <script defer src="/assets/js/news-gallery.js?v=${contentHash('assets/js/news-gallery.js')}"></script>
</body>
</html>`;
    if (slug === hospitalSlug) {
        ldJson.datePublished = article.datePublished || undefined;
        ldJson.dateModified = article.dateModified || article.datePublished || undefined;
        html = html.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/, `<script type="application/ld+json">${JSON.stringify(ldJson, null, 4)}</script>`);
        html = html.replace('</head>', `${article.datePublished ? `<meta property="article:published_time" content="${article.datePublished}"><meta property="article:modified_time" content="${ldJson.dateModified}">` : ''}</head>`)
            .replace(`<meta property="og:image:alt" content="${article.title}" />`, `<meta property="og:image:alt" content="${alt}" />\n    <meta property="og:image:width" content="${article.imageWidth}"><meta property="og:image:height" content="${article.imageHeight}">`);
        if (article.status === 'draft') html = html.replace('index, follow, max-image-preview:large', 'noindex, nofollow');
    }
    return html;
}

function generateShotokanPillarHtml() {
    const fullUrl = "https://www.samuraijkavalemana.cl/karate-shotokan-jka/";
    const imageUrl = "https://www.samuraijkavalemana.cl/og-image.jpg";

    const graphSchema = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "WebPage",
                "@id": "https://www.samuraijkavalemana.cl/karate-shotokan-jka/#webpage",
                "url": fullUrl,
                "name": "Karate-Do Shotokan JKA: Historia, Principios y Tradición | Dojo Samurai",
                "description": "Historia, filosofía y técnica del Karate-Do Shotokan JKA: el legado de Gichin Funakoshi, el Dojo Kun y la formación en Dojo Samurai Villa Alemana.",
                "isPartOf": {
                    "@type": "WebSite",
                    "@id": "https://www.samuraijkavalemana.cl/#website",
                    "url": "https://www.samuraijkavalemana.cl/",
                    "name": "Dojo Samurai Villa Alemana"
                }
            },
            {
                "@type": "BreadcrumbList",
                "@id": "https://www.samuraijkavalemana.cl/karate-shotokan-jka/#breadcrumb",
                "itemListElement": [
                    {
                        "@type": "ListItem",
                        "position": 1,
                        "name": "Inicio",
                        "item": "https://www.samuraijkavalemana.cl/"
                    },
                    {
                        "@type": "ListItem",
                        "position": 2,
                        "name": "Karate Shotokan JKA",
                        "item": fullUrl
                    }
                ]
            }
        ]
    };

    return `<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Karate Shotokan JKA: Historia y Principios | Dojo Samurai</title>
    <meta name="description" content="Historia, filosofía y técnica del Karate-Do Shotokan JKA: el legado de Gichin Funakoshi, el Dojo Kun y la formación en Dojo Samurai Villa Alemana.">
    <meta name="author" content="Dojo Samurai Villa Alemana">
    <meta name="robots" content="index, follow, max-image-preview:large">

    <!-- Canonical URL -->
    <link rel="canonical" href="${fullUrl}" />

    <!-- Open Graph Meta Tags -->
    <meta property="og:type" content="article" />
    <meta property="og:locale" content="es_CL" />
    <meta property="og:site_name" content="Dojo Samurai Villa Alemana" />
    <meta property="og:title" content="Karate-Do Shotokan JKA: Historia, Principios y Tradición" />
    <meta property="og:description" content="Descubre la historia, filosofía y técnica del Karate-Do Shotokan JKA. Conoce el legado de Gichin Funakoshi, el Dojo Kun y la formación marcial." />
    <meta property="og:url" content="${fullUrl}" />
    <meta property="og:image" content="${imageUrl}" />
    <meta property="og:image:alt" content="Insignia oficial Japan Karate Association JKA Chile" />

    <!-- Twitter Card Meta Tags -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="Karate-Do Shotokan JKA: Historia, Principios y Tradición" />
    <meta name="twitter:description" content="Referencia educativa e institucional sobre el Karate-Do Shotokan JKA y el Dojo Samurai Villa Alemana." />
    <meta name="twitter:image" content="${imageUrl}" />

    <!-- App Favicons -->
    <link rel="icon" type="image/x-icon" href="../favicon.ico">
    <link rel="icon" type="image/png" sizes="48x48" href="../favicon-48x48.png">
    <link rel="icon" type="image/png" sizes="96x96" href="../favicon-96x96.png">
    <link rel="icon" type="image/png" sizes="192x192" href="../favicon-192x192.png">
    <link rel="apple-touch-icon" sizes="180x180" href="../apple-touch-icon.png">
    <link rel="manifest" href="../site.webmanifest">

    <!-- Stylesheets & Fonts -->
    <link rel="stylesheet" href="/assets/fonts/outfit.css">
    <link rel="stylesheet" href="../styles.css?v=95.2">

    <!-- Optional analytics are loaded only after the visitor grants consent. -->
    <script defer src="/analytics-consent.js?v=1.3"></script>

    <!-- Schema.org WebPage & BreadcrumbList JSON-LD -->
    <script type="application/ld+json">
${JSON.stringify(graphSchema, null, 4)}
    </script>
</head>
<body class="home-editorial editorial-page editorial-reading editorial-guide">
    <!-- SITE_NAV -->
    <main id="main-content" tabindex="-1">
        <article>
            <header class="editorial-masthead editorial-masthead--dark">
                <div class="home-shell editorial-masthead__inner editorial-guide__intro">
                    <div class="home-stack">
                        <nav class="editorial-breadcrumb" aria-label="Ruta de navegación"><a href="/">Inicio</a><span aria-hidden="true">/</span><span aria-current="page">Karate-Do Shotokan JKA</span></nav>
                        <p class="home-label">Guía Educativa e Institucional</p>
                        <h1>Karate-Do Shotokan JKA: Historia, Principios y Tradición</h1>
                        <p class="editorial-meta">Publicado por: Dojo Samurai JKA Villa Alemana</p>
                    </div>
                    <figure class="home-media editorial-guide__hero">
                        <img src="/assets/galeria/grupo-karate-seiza-05.webp" srcset="/assets/galeria/grupo-karate-seiza-05-800w.webp 800w, /assets/galeria/grupo-karate-seiza-05.webp 1600w" sizes="(max-width: 767px) calc(100vw - 40px), (max-width: 1279px) 40vw, 490px" width="1600" height="1067" alt="Grupo del dojo sentado en seiza" decoding="async" fetchpriority="high">
                    </figure>
                </div>
            </header>
            <div class="editorial-surface editorial-reading__surface">
                <div class="editorial-prose">
                    <!-- Lead Paragraph -->
                    <p class="news-lead-paragraph">
                        <strong>El Karate-Do Shotokan JKA es una disciplina marcial tradicional orientada a la formación integral del ser humano. A través del rigor técnico, la etiqueta marcial y la superación constante, el Shotokan preserva el espíritu genuino del Budo: perfeccionar el carácter y promover el autocontrol antes que la confrontación.</strong>
                    </p>

                    <!-- Section 1 -->
                    <h2>
                        1. ¿Qué es el Karate Shotokan Tradicional?
                    </h2>
                    <p>
                        El Karate-Do Shotokan es una de las escuelas marciales más difundidas y respetadas globalmente. Originado en Okinawa y estructurado metodológicamente en Japón continental, se caracteriza por sus posturas estables, la generación biomecánica de potencia (<em>Kime</em>), el uso dinámico de la cadera (<em>Koshi no Kaiten</em>) y la ejecución limpia de técnicas lineales de ataque y defensa.
                    </p>
                    <p>
                        El término <em>Karate-Do</em> significa literalmente "El camino de la mano vacía", reflejando tanto la naturaleza de un sistema de autodefensa sin armas como una filosofía de desapego del ego. Más allá del ámbito físico, la práctica busca cultivar la compostura mental, la templanza y el respeto mutuo en todo momento.
                    </p>

                    <!-- Section 2 -->
                    <h2>
                        2. Orígenes e Historia: El Legado de Gichin Funakoshi
                    </h2>
                    <div class="editorial-guide__history">
                        <img src="../assets/ui/animacion/Funakoshi1.webp" alt="Maestro Gichin Funakoshi promotor del Karate Shotokan tradicional" width="473" height="648" loading="lazy" decoding="async">
                        <div>
                            <p>
                                El maestro <strong>Gichin Funakoshi</strong> (1868-1957), nacido en Shuri, Okinawa, fue la figura fundamental en la transmisión y desarrollo del arte que posteriormente se consolidó como Shotokan. Tras formarse en Okinawa bajo la tutela de los maestros Ankō Asato y Ankō Itosu, Funakoshi dedicó su vida a sistematizar la enseñanza del karate e integrarlo en la educación física e intelectual.
                            </p>
                            <p>
                                En <strong>1922</strong>, Funakoshi realizó la primera demostración pública oficial de karate en Tokio por invitación del Ministerio de Educación de Japón, hito que marcó el inicio de la expansión masiva del arte marcial en Japón continental.
                            </p>
                        </div>
                    </div>
                    <p>
                        Etimológicamente, la palabra <strong>Shotokan</strong> combina el seudónimo poético <em>Shoto</em> (松濤, que se traduce como "ondas de pino" o "el viento entre los pinos"), con el cual Funakoshi firmaba sus escritos y poemas de juventud, y el vocablo <em>Kan</em> (館, que significa "edificio", "salón" o "casa de entrenamiento"). De este modo, <em>Shotokan</em> se entiende literalmente como <strong>"La casa o el salón de Shoto"</strong>, nombre con el que sus estudiantes bautizaron el primer dojo oficial establecido en Tokio en <strong>1939</strong>.
                    </p>
                    <p>
                        Funakoshi inmortalizó el propósito moral de su instrucción en la premisa: <em>"Karate ni sente nashi"</em> (En el Karate no existe el primer ataque), subrayando que el conocimiento técnico debe acompañarse siempre de la prudencia, la cortesía y la búsqueda de la paz.
                    </p>

                    <!-- Section 3 -->
                    <h2>
                        3. La Japan Karate Association (JKA)
                    </h2>
                    <p>
                        La <strong>Japan Karate Association (JKA)</strong> (<em>Nihon Karate Kyokai</em>) fue fundada en <strong>noviembre de 1948</strong> y desempeñó un papel fundamental en la sistematización, enseñanza y difusión internacional del Karate Shotokan.
                    </p>
                    <p>
                        A través de su histórico programa de formación de instructores y su normativa técnica uniforme, la JKA ha impulsado la preservación de los valores tradicionales del Budo, promoviendo estándares de exigencia en la práctica, evaluaciones de grado y capacitación marcial a nivel global.
                    </p>

                    <!-- Section 4 -->
                    <h2>
                        4. Los Tres Pilares del Entrenamiento: Kihon, Kata y Kumite
                    </h2>
                    <p>
                        La práctica del Karate Shotokan JKA se estructura sobre tres pilares interconectados que aseguran un desarrollo técnico progresivo y seguro:
                    </p>

                    <div class="editorial-guide__pillars">
                        <section class="editorial-guide__pillar">
                            <h3>🥋 Kihon: Fundamentos y Construcción Técnica</h3>
                            <p>
                                El <strong>Kihon</strong> es la práctica consciente y repetitiva de las técnicas básicas: posturas (<em>dachi</em>), desplazamientos, bloqueos (<em>uke</em>), golpes de puño (<em>tsuki</em>), ataques de mano abierta (<em>uchi</em>) y patadas (<em>geri</em>). En el Kihon se ejercitan la alineación corporal, la trayectoria precisa, el equilibrio, la velocidad, la potencia, la coordinación y el control del impacto. Constituye la base indispensable sobre la que se construyen la forma y el combate.
                            </p>
                        </section>
                        <section class="editorial-guide__pillar">
                            <h3>📜 Kata: Estructura, Expresión y Aplicación</h3>
                            <p>
                                El <strong>Kata</strong> es una secuencia formal predeterminada que integra desplazamientos, giros, cambios de dirección, ritmo, control de la respiración y concentración mental. Lejos de ser una rutina estática, el Kata encierra la memoria técnica y táctica de la escuela. El estudio de sus aplicaciones prácticas reales frente a situaciones de autodefensa se denomina <em>Bunkai</em> o <em>Oyo</em>.
                            </p>
                        </section>
                        <section class="editorial-guide__pillar">
                            <h3>⚔️ Kumite: Aplicación Práctica y Etiqueta Marcial</h3>
                            <p>
                                El <strong>Kumite</strong> es el trabajo con compañero donde se ponen a prueba la distancia adecuada (<em>Ma-ai</em>), la oportunidad o timing (<em>De-ai</em>), la capacidad de reacción, la precisión técnica y el autocontrol absoluto para no causar daño.
                            </p>
                            <p>La JKA aplica una progresión pedagógica gradual que garantiza el aprendizaje seguro:</p>
                            <ul>
                                <li><strong>Gohon / Sanbon Kumite:</strong> Combate estructurado a cinco o tres pasos para fijar distancia y bloqueos básicos.</li>
                                <li><strong>Kihon Ippon Kumite:</strong> Combate básico a un paso con ataque prefijado para entrenar la respuesta inmediata con máxima potencia y control.</li>
                                <li><strong>Jiyu Ippon Kumite:</strong> Combate semi-libre a un paso con movilidad continua y distancia real.</li>
                                <li><strong>Jiyu Kumite:</strong> Combate libre supervisado donde se aplican combinaciones tácticas bajo estricto autocontrol y normas de etiqueta marcial.</li>
                            </ul>
                        </section>
                    </div>

                    <!-- Section 5: Unity -->
                    <div class="news-highlight-box">
                        <h3>
                            🔄 La Unidad Formativa: Kihon + Kata + Kumite
                        </h3>
                        <p>
                            Kihon, Kata y Kumite no representan disciplinas aisladas ni independientes. Forman una <strong>tríada pedagógica indivisible</strong>: el <em>Kihon</em> construye la técnica, el <em>Kata</em> la organiza y expresa en movimiento formal, y el <em>Kumite</em> la valida en el intercambio dinámico con un compañero. El dominio en uno fortalece inevitablemente a los otros dos.
                        </p>
                    </div>

                    <!-- Section 6: Dojo Kun -->
                    <h2 id="dojo-kun">
                        5. El Dojo Kun: Filosofía y Código Marcial
                    </h2>
                    <p>
                        El <strong>Dojo Kun</strong> es el conjunto de principios filosóficos formulados para orientar el comportamiento del estudiante tanto dentro del dojo como en su vida personal y social. Cada precepto comienza con el término <em>Hitotsu</em> (Uno / Primero), denotando que cada principio posee la misma máxima prioridad espiritual:
                    </p>

                    <div class="dojokun-list">
                        <div class="dojokun-item">
                            <span>1</span>
                            <div>
                                <p lang="ja">一、人格完成に努むること</p>
                                <p lang="ja-Latn">Hitotsu, jinkaku kansei ni tsutomuru koto.</p>
                                <p class="dojokun-translation">Intentar perfeccionar el carácter.</p>
                            </div>
                        </div>
                        <div class="dojokun-item">
                            <span>2</span>
                            <div>
                                <p lang="ja">一、誠の道を守ること</p>
                                <p lang="ja-Latn">Hitotsu, makoto no michi o mamoru koto.</p>
                                <p class="dojokun-translation">Ser correcto, leal, puntual.</p>
                            </div>
                        </div>
                        <div class="dojokun-item">
                            <span>3</span>
                            <div>
                                <p lang="ja">一、努力の精神を養うこと</p>
                                <p lang="ja-Latn">Hitotsu, doryoku no seishin o yashinau koto.</p>
                                <p class="dojokun-translation">Tratar de superarse.</p>
                            </div>
                        </div>
                        <div class="dojokun-item">
                            <span>4</span>
                            <div>
                                <p lang="ja">一、礼儀を重んずること</p>
                                <p lang="ja-Latn">Hitotsu, reigi o omonzuru koto.</p>
                                <p class="dojokun-translation">Respetar a los demás.</p>
                            </div>
                        </div>
                        <div class="dojokun-item">
                            <span>5</span>
                            <div>
                                <p lang="ja">一、血気の勇を戒むること</p>
                                <p lang="ja-Latn">Hitotsu, kekki no yū o imashimuru koto.</p>
                                <p class="dojokun-translation">Abstenerse de procederes violentos.</p>
                            </div>
                        </div>
                    </div>

                    <!-- Section 7: Grados -->
                    <h2>
                        6. Sistema de Grados y Progresión Técnica JKA
                    </h2>
                    <p>
                        El sistema de grados estandariza la progresión técnica y personal del estudiante a lo largo de su formación:
                    </p>
                    <ul>
                        <li><strong>Grados Kyu (Etapas de Aprendizaje):</strong> Etapas formacionales previas a los grados Dan, desde 10º Kyu (cinturón blanco) hasta 1º Kyu (cinturón marrón). En esta fase se adquieren las bases biomecánicas, la coordinación y las formas iniciales.</li>
                        <li><strong>Grados Dan (Cinturón Negro):</strong> Niveles avanzados de desarrollo técnico y conocimiento marcial que inician en 1er Dan (<em>Shodan</em>), marcando el comienzo del estudio profundo del Budo.</li>
                    </ul>
                    <div>
                        <a href="../index.html#grados">
                            🥋 Ver esquema detallado de grados en la Home ➔
                        </a>
                    </div>
                    <div class="editorial-guide__grades">
                        <img src="../assets/ui/grados_jka.png" alt="Esquema oficial de grados Kyu y Dan Karate Shotokan JKA Chile" width="551" height="513" loading="lazy" decoding="async">
                    </div>

                    <!-- Section 8: What Karate Develops -->
                    <h2>
                        7. ¿Qué desarrolla la práctica del Karate Shotokan?
                    </h2>
                    <p>
                        La práctica continuada y metódica del Karate Shotokan JKA —a través del trabajo integrado de Kihon, Kata y Kumite— contribuye de manera progresiva al desarrollo integral del practicante en múltiples dimensiones:
                    </p>
                    <div class="editorial-guide__benefits">
                        <div>
                            <h3>💪 Desarrollo Físico</h3>
                            <p>Mejora la coordinación motriz, el equilibrio, la fuerza funcional, la flexibilidad articular, la movilidad corporal y la condición física general.</p>
                        </div>
                        <div>
                            <h3>🧠 Enfoque Mental</h3>
                            <p>Favorece la concentración, la capacidad de reacción rápida, la memoria neuromuscular y la claridad bajo presión.</p>
                        </div>
                        <div>
                            <h3>🛡️ Formación del Carácter</h3>
                            <p>Fomenta la disciplina, la perseverancia, el respeto ético, la autoconfianza y el autocontrol emocional.</p>
                        </div>
                    </div>

                    <!-- Section 9: Target Audience -->
                    <h2>
                        8. ¿Para quién es el Karate Shotokan JKA?
                    </h2>
                    <p>
                        La metodología del Karate-Do Shotokan JKA es progresiva y adaptable, convirtiéndola en una práctica de alto valor formativo para diversos perfiles de practicantes:
                    </p>
                    <ul>
                        <li><strong>Personas sin experiencia previa:</strong> Quienes desean iniciarse desde cero en un arte marcial tradicional bajo una enseñanza paso a paso estructurada y segura.</li>
                        <li><strong>Practicantes que retoman el camino:</strong> Quienes entrenaron en el pasado y buscan reacondicionarse y reencontrarse con la disciplina marcial.</li>
                        <li><strong>Practicantes de otros estilos:</strong> Quienes provienen de otras escuelas y desean explorar la biomecánica, precisión y profundidad técnica del Shotokan JKA.</li>
                        <li><strong>Adultos enfocados en salud y superación personal:</strong> Personas interesadas en fortalecer la condición física, flexibilidad, coordinación motor, templanza y manejo del estrés diario.</li>
                    </ul>
                    <p class="editorial-note">
                        ℹ️ <strong>Información importante sobre nuestra oferta actual:</strong> Dojo Samurai JKA Villa Alemana ofrece <a href="/#planes">planes para adultos desde los 18 años</a> y un <a href="/#programa-infantil">programa infantil</a> los sábados de 12:15 a 13:15 hrs.
                    </p>

                    <!-- Section 10: Dojo Samurai vs VIPALU -->
                    <h2>
                        9. Formación en Dojo Samurai JKA Villa Alemana
                    </h2>
                    <p>
                        <strong>Dojo Samurai JKA Villa Alemana</strong> es una organización deportiva y escuela marcial dedicada a la enseñanza técnica del Karate-Do Shotokan tradicional. La enseñanza del dojo está a cargo de <strong>Andrés Castro Fernández, 2.º Dan JKA</strong>, siguiendo la línea de formación en Karate Shotokan JKA que tiene como maestro y referente técnico a <strong>Sensei Raúl Puchi Zarecht, 6.º Dan JKA</strong>.
                    </p>
                    <p>
                        Nuestras clases presenciales se desarrollan en las instalaciones del <strong>Centro Universo VIPALU</strong>, ubicado en <em>Balmaceda 188, Casa 2, Villa Alemana</em>. El recinto Centro Universo VIPALU actúa únicamente como el recinto físico anfitrión que acoge el espacio de entrenamiento de nuestro dojo.
                    </p>

                    <!-- CTA Box -->
                    <aside class="editorial-callout" aria-label="Clases en el dojo">
                        <h3>
                            🥋 Entrena Karate Shotokan JKA en Villa Alemana
                        </h3>
                        <p>
                            Clases para adultos desde los 18 años, de 21:00 a 22:00 hrs. Arma tu semana eligiendo 2 o 3 días entre lunes y viernes, según tu plan y los cupos. Los planes de adultos no incluyen sábados ni domingos. Solicita tu clase de prueba sin costo.
                        </p>
                        <div class="home-actions">
                            <a class="home-button home-button--red" href="https://wa.me/56942825617?text=Hola%2C%20le%C3%AD%20la%20gu%C3%ADa%20de%20Karate%20Shotokan%20JKA%20en%20la%20web%20del%20dojo%20y%20quisiera%20consultar%20c%C3%B3mo%20comenzar."
                               target="_blank" rel="noopener noreferrer"
                               data-track-event="click_whatsapp" data-track-intent="comenzar_karate" data-track-placement="guia_jka">
                                💬 Consultar por WhatsApp
                            </a>
                            <a class="home-button home-button--outline" href="/#planes"
                              >
                                Ver planes y horarios
                            </a>
                            <a class="home-button home-button--outline" href="/noticias"
                              >
                                📰 Ver Noticias y Eventos
                            </a>
                        </div>
                    </aside>
                </div>
            </div>
        </article>
    </main>
    <!-- SITE_FOOTER -->
</body>
</html>`;
}

// Version shared stylesheets and the main script by content so browsers never
// keep a stale copy after a deploy (replaces hand-edited ?v= numbers).
function withContentVersions(html) {
    const shared = /(["'])((?:\.\.\/|\/)*)(styles\.css|script\.js|assets\/js\/chat\.js|assets\/(?:css|fonts)\/[\w-]+\.css)(?:\?v=[^"']*)?\1/g;
    return html.replace(shared, (match, quote, prefix, file) => `${quote}${prefix}${file}?v=${contentHash(file)}${quote}`);
}

// The enquiry chat needs its server key, so without one the site is published
// without the button and without its privacy notice (docs/agente-consultas.md).
const chatEnabled = Boolean(process.env.ANTHROPIC_API_KEY || process.env.CHAT_SIMULADO);
function withChat(html) {
    return html.replace(/[ \t]*<!-- CHAT_BEGIN -->\r?\n?([\s\S]*?)[ \t]*<!-- CHAT_END -->\r?\n?/g, (_, markup) => chatEnabled ? markup : '');
}

function versionDistHtml(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) versionDistHtml(file);
        else if (entry.name.endsWith('.html')) {
            const html = fs.readFileSync(file, 'utf8');
            const versioned = withContentVersions(withChat(html));
            if (versioned !== html) fs.writeFileSync(file, versioned, 'utf8');
        }
    }
}

versionDistHtml(distDir);
console.log(`✓ Enquiry chat ${chatEnabled ? 'included' : 'left out (no ANTHROPIC_API_KEY)'}`);
console.log('✓ Versioned shared CSS and script references by content hash');

console.log('✅ Static build complete! dist/index.html, article pages, and pillar page are ready.');

