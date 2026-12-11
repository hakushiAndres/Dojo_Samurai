'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
const slug = 'karate-defensa-personal-hospital-quilpue';
const source = JSON.parse(fs.readFileSync(path.join(root, 'data/noticias.json'), 'utf8'));
const article = source.find(item => item.slug === slug);
const listingApi = require('../assets/js/news-listing');
const preamble = fs.readFileSync(path.join(root, 'build.js'), 'utf8').split("const siteUrl =")[0];
function validate(candidate, homepage) {
    const check = homepage ? 'withPublicHomePhotos(homepage)' : 'publicNews';
    return vm.runInNewContext(preamble + '\n' + check, {
        __dirname: root, process: {argv: []},
        homepage,
        require: name => name === 'fs' ? {readFileSync: () => JSON.stringify([candidate])} : require(name)
    });
}
test('photographic publication fails with each missing privacy approval and invalid dates', () => {
    const approved = { ...article, publicationMode: 'photos', publicationChecks: {participants: true, minorGuardian: true, certificatesReviewed: true} };
    assert.equal(validate(approved).length, 1);
    for (const key of Object.keys(approved.publicationChecks)) {
        assert.throws(() => validate({...approved, publicationChecks: {...approved.publicationChecks, [key]: false}}), /Hospital de Quilpu/);
    }
    for (const datePublished of [null, '2026-02-30', '2026-11-10']) {
        assert.throws(() => validate({...article, datePublished}), /Hospital de Quilpu/);
    }
    assert.throws(() => validate({...article, publicationMode: undefined}), /Hospital de Quilpu/);
});
test('Home publishes Hospital photograph references only in the approved photographic mode', () => {
    const homepage = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const approved = validate(article, homepage);
    assert.equal((approved.match(/<img\b[^>]*\/Hospital-Quilpue\//g) || []).length, 3);
    for (const candidate of [{...article, status: 'draft'}, {...article, publicationMode: 'text-only'}]) {
        const restricted = validate(candidate, homepage);
        assert.doesNotMatch(restricted, /Hospital-Quilpue|karate-defensa-personal-hospital-quilpue|HOSPITAL_PHOTOS_/);
        assert.match(restricted, /Andrés Castro Fernández/);
    }
});
test('text-only publication removes photo figures and references while retaining approved prose', () => {
    const [publicArticle] = validate({...article, publicationMode: 'text-only', publicationChecks: {participants:false,minorGuardian:false,certificatesReviewed:false}});
    assert.equal(publicArticle.content, article.content.replace(/<figure\b[^>]*>[\s\S]*?<\/figure>/g, ''));
    assert.doesNotMatch(JSON.stringify(publicArticle), /Hospital-Quilpue/);
    assert.equal(publicArticle.image, 'assets/ui/animacion/jka_logo.png');
    assert.equal(publicArticle.imageWidths, undefined);
    assert.deepEqual(article.publicationChecks, {participants: true, minorGuardian: true, certificatesReviewed: true});
});
test('built article, listing, public data and sitemap publish the authorized photographic version', () => {
    const html = fs.readFileSync(path.join(root, 'dist/noticias', slug, 'index.html'), 'utf8');
    const listing = fs.readFileSync(path.join(root, 'dist/noticias.html'), 'utf8');
    const json = fs.readFileSync(path.join(root, 'dist/data/noticias.json'), 'utf8');
    const sitemap = fs.readFileSync(path.join(root, 'dist/sitemap.xml'), 'utf8');
    const url = `https://www.samuraijkavalemana.cl/noticias/${slug}/`;
    assert.ok(html.includes(`<link rel="canonical" href="${url}"`));
    assert.ok(html.includes(`property="og:url" content="${url}"`));
    assert.doesNotMatch(html, /noindex|nofollow/);
    assert.doesNotMatch(json, /publicationChecks|publicationMode/);
    assert.ok(listing.includes('ACTIVIDAD DEL DOJO'));
    assert.match(listing, /class="news-card news-hero-card\s*" data-id="karate-defensa-personal-hospital-quilpue"/);
    assert.equal(article.featured, true);
    assert.equal(article.publicationMode, 'photos');
    assert.ok(listing.includes(`/noticias/${slug}/`));
    assert.ok(sitemap.includes(`<loc>${url}</loc>\n    <lastmod>2026-11-14</lastmod>`));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema['@type'], 'NewsArticle');
    assert.equal(schema.datePublished, '2026-11-14');
    assert.equal(schema.dateModified, '2026-11-14');
    assert.equal(schema.mainEntityOfPage['@id'], url);
    assert.equal(schema.image[0], 'https://www.samuraijkavalemana.cl/' + article.image);
    assert.equal(fs.existsSync(path.join(root, 'dist/assets/noticias/Hospital-Quilpue')), true);
    const images = [...html.matchAll(/<img[^>]+>/g)].map(match => match[0]).filter(tag => tag.includes('Hospital-Quilpue'));
    assert.equal(images.length, 3);
    assert.ok(images[0].includes('cierre-taller-'));
    for (const image of images) {
        assert.match(image, /srcset="[^"]+"/);
        assert.match(image, /sizes="[^"]+"/);
        assert.match(image, /width="\d+" height="\d+"/);
        assert.ok(image.includes('decoding="async"'));
        if (!image.includes('cierre-taller-')) {
            assert.ok(image.includes('loading="lazy"'));
            assert.ok(image.includes('-800w.webp 450w,'));
            assert.ok(image.includes('.webp 720w'));
        }
    }
    assert.ok(html.includes('property="og:image" content="' + schema.image[0] + '"'));
    assert.ok(html.includes('name="twitter:image" content="' + schema.image[0] + '"'));
    const assets = fs.readdirSync(path.join(root, 'dist/assets/noticias/Hospital-Quilpue'));
    assert.equal(assets.filter(name => name.includes('-display-')).length, 8);
    assert.equal(assets.filter(name => !name.includes('-display-')).length, 6);
    for (const asset of assets) assert.deepEqual(fs.readFileSync(path.join(root, 'dist/assets/noticias/Hospital-Quilpue', asset)), fs.readFileSync(path.join(root, 'assets/noticias/Hospital-Quilpue', asset)));
    assert.equal(fs.existsSync(path.join(root, 'dist/assets/noticias/noticia_hospital_quilpue_web')), false);
});

test('live listing renderer gives the hospital search result an institutional badge and responsive cover', () => {
    const {grid, search} = startListing();
    search.value = 'quilpué';
    search.handlers.input({target:search});
    assert.equal(cardIds(grid.innerHTML)[0], slug);
    const first = grid.innerHTML.split('</article>')[0];
    assert.ok(first.includes('ACTIVIDAD DEL DOJO'));
    assert.ok(first.includes('news-hero-card'));
    assert.ok(first.includes('-800w.webp 800w'));
    assert.doesNotMatch(first, /🔥|🏆|📜/);
    const {webpDimensions} = require('../scripts/gallery-build');
    for (const name of fs.readdirSync(path.join(root, 'assets/noticias/Hospital-Quilpue'))) {
        const size = webpDimensions(fs.readFileSync(path.join(root, 'assets/noticias/Hospital-Quilpue', name)));
        const landscape = name.startsWith('cierre-');
        const variant = name.match(/-display-(\d+)w\.webp$/);
        const width = variant ? Number(variant[1]) : name.includes('-800w') ? (landscape ? 800 : 450) : (landscape ? 1280 : 720);
        const height = Math.round(width * (landscape ? 9 / 16 : 16 / 9));
        assert.deepEqual(size, {width, height});
    }
});

const listingHtml = () => fs.readFileSync(path.join(root, 'dist/noticias.html'), 'utf8');
const initialCards = html => html.match(/<!-- NOTICIAS_INICIO -->([\s\S]*?)<!-- NOTICIAS_FIN -->/)[1];
const listingSnapshot = html => JSON.parse(html.match(/<script type="application\/json" id="news-listing-data">([\s\S]*?)<\/script>/)[1]);
const cardIds = html => [...html.matchAll(/<article\b[^>]*data-id="([^"]+)"/g)].map(match => match[1]);

test('initial HTML contains every public card exactly once in shared order, without manual or draft cards', () => {
    const html = listingHtml();
    const snapshot = listingSnapshot(html);
    const expected = listingApi.selectArticles(source).map(a => a.id);
    assert.deepEqual(cardIds(initialCards(html)), expected);
    assert.deepEqual(snapshot.map(a => a.id), expected);
    assert.equal(expected[0], 'primer-examen-de-grado-dojo-samurai-villa-alemana');
    assert.equal(new Set(expected).size, expected.length);
    assert.equal(initialCards(html).trim(), listingApi.renderCards(snapshot).trim());
    assert.doesNotMatch(JSON.stringify(snapshot), /publicationChecks|publicationMode/);
    const template = fs.readFileSync(path.join(root, 'noticias.html'), 'utf8');
    assert.equal(cardIds(template).length, 0);
    assert.ok(template.includes('<!-- NOTICIAS_INICIO -->'));
});

test('future publications use featured priority, publication/event date and a deterministic slug tie-break', () => {
    const make = (id, fields = {}) => ({...article, id, slug:id, datePublished:'2026-11-14', ...fields});
    const fixture = [
        make('zeta'), make('alfa'),
        make('future-featured', {datePublished:'2027-01-01'}),
        make('event-fallback', {datePublished:undefined, date:'2026-12-01'}),
        make('newer-unfeatured', {featured:false, datePublished:'2028-01-01'}),
        make('excluded-draft', {status:'draft', datePublished:'2030-01-01'})
    ];
    const original = fixture.slice();
    const expected = ['future-featured','event-fallback','alfa','zeta','newer-unfeatured'];
    assert.deepEqual(listingApi.selectArticles(fixture).map(a=>a.id), expected);
    assert.deepEqual(listingApi.selectArticles([...fixture].reverse()).map(a=>a.id), expected);
    assert.deepEqual(cardIds(listingApi.renderCards(fixture)), expected);
    assert.deepEqual(fixture, original);
});

// Execute the actual news initialization and event handlers, with the built
// snapshot and initial cards. Width cannot alter a single shared DOM order.
function startListing({width = 1440, snapshot, initial, missingApi = false} = {}) {
    const html = listingHtml();
    const elements = new Map();
    const element = (id, extra = {}) => {
        const handlers = {};
        const node = {handlers, addEventListener: (event, handler) => { handlers[event] = handler; }, ...extra};
        elements.set(id, node); return node;
    };
    const grid = element('noticias-grid-container', {innerHTML: initial ?? initialCards(html)});
    const search = element('news-search-input', {value:''});
    const announcements = [];
    Object.defineProperty(element('news-results-status'), 'textContent', {set: value => announcements.push(value)});
    element('news-listing-data', {textContent: snapshot === undefined ? JSON.stringify(listingSnapshot(html)) : snapshot});
    const categories = ['all','Comunidad','Eventos','Torneos'].map(category => {
        const attrs = {'data-category': category, 'aria-pressed': String(category === 'all')};
        return element(category, {
            classList: {toggle(){}},
            getAttribute: (name = 'data-category') => attrs[name],
            setAttribute: (name, value) => { attrs[name] = value; }
        });
    });
    const timers = new Map();
    let timerId = 0;
    let fetches = 0;
    const context = {
        window: {innerWidth:width,location:{search:''}},
        document: {getElementById:id=>elements.get(id)||null,querySelectorAll:()=>categories,addEventListener(){}},
        URLSearchParams, console:{warn(){},log(){}},
        setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
        clearTimeout: id => timers.delete(id),
        fetch: () => { fetches++; throw new Error('Listing must not fetch stale fallback data'); }
    };
    vm.createContext(context);
    if (!missingApi) {
        vm.runInContext(fs.readFileSync(path.join(root, 'assets/js/news-listing.js'), 'utf8'), context);
        vm.runInContext('window.DojoNewsListing = DojoNewsListing;', context);
    }
    const client = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
    const start = client.indexOf("    if (!document.getElementById('home-news-grid')");
    const end = client.lastIndexOf('});');
    vm.runInContext('(function(){\n' + client.slice(start,end) + '\n})();', context);
    return {grid, search, categories, context, announcements, fetches:()=>fetches,
        flushAnnouncements() { for (const callback of timers.values()) callback(); timers.clear(); }};
}

test('desktop and mobile initialization keep the initial order, featured cover and zero duplicate cards', () => {
    const initial = cardIds(initialCards(listingHtml()));
    for (const width of [1440, 375]) {
        const page = startListing({width});
        assert.deepEqual(cardIds(page.grid.innerHTML), initial);
        assert.equal(initial[0], 'primer-examen-de-grado-dojo-samurai-villa-alemana');
        assert.equal(new Set(cardIds(page.grid.innerHTML)).size, initial.length);
        const first = page.grid.innerHTML.split('</article>')[0];
        assert.match(first, /news-hero-card/);
        assert.ok(first.includes('assets/noticias/Examen-de-Grado/participantes-del-examen.jpg'));
        assert.equal(page.fetches(), 0);
    }
});

test('real category and search handlers filter and restore the ordered list without duplicates', () => {
    const page = startListing();
    const click = category => page.categories.find(node=>node.getAttribute()===category).handlers.click();
    click('Comunidad');
    assert.deepEqual(cardIds(page.grid.innerHTML), [slug]);
    page.search.value = '  hospital de quilpué  ';
    page.search.handlers.input({target:page.search});
    assert.deepEqual(cardIds(page.grid.innerHTML), [slug]);
    click('Eventos');
    assert.equal(cardIds(page.grid.innerHTML).length, 0);
    page.search.value = '';
    page.search.handlers.input({target:page.search});
    assert.deepEqual(cardIds(page.grid.innerHTML), listingApi.selectArticles(source, 'Eventos').map(a=>a.id));
    click('all');
    assert.deepEqual(cardIds(page.grid.innerHTML), cardIds(initialCards(listingHtml())));
    page.search.value = 'distancia y desescalamiento'; // excerpt search
    page.search.handlers.input({target:page.search});
    assert.deepEqual(cardIds(page.grid.innerHTML), [slug]);
});

test('search matches accented, unaccented, case and repeated-space variants', () => {
    const page = startListing();
    for (const value of ['quilpué', 'quilpue', 'QUILPUÉ', 'QUILPUE', '  HOSPITAL \t DE   QUILPUE  ']) {
        page.search.value = value;
        page.search.handlers.input({target:page.search});
        assert.deepEqual(cardIds(page.grid.innerHTML), [slug], value);
    }
});

test('empty matches use different wording from a genuinely unpublished listing', () => {
    const page = startListing();
    page.search.value = 'sin resultados 123';
    page.search.handlers.input({target:page.search});
    assert.match(page.grid.innerHTML, /No se encontraron coincidencias/);
    assert.doesNotMatch(page.grid.innerHTML, /No hay noticias publicadas/);

    const initial = listingApi.renderEmptyState(false);
    const unpublished = startListing({snapshot: '[]', initial});
    unpublished.search.value = 'quilpue';
    unpublished.search.handlers.input({target:unpublished.search});
    assert.equal(unpublished.grid.innerHTML, initial);
    assert.match(unpublished.grid.innerHTML, /No hay noticias publicadas aún/);
});

test('the selected filter is exposed and the status announces only settled result changes', () => {
    assert.match(listingHtml(), /id="news-results-status" role="status" aria-atomic="true"><\/p>/);
    assert.match(listingHtml(), /data-category="all" aria-pressed="true"/);
    const page = startListing();
    const type = value => { page.search.value = value; page.search.handlers.input({target:page.search}); };
    type('sin coincidencias 123');
    type('quilpue');
    assert.deepEqual(page.announcements, []);
    page.flushAnnouncements();
    assert.deepEqual(page.announcements, ['1 noticia encontrada para «quilpue».']);
    type('  QUILPUÉ  ');
    page.flushAnnouncements();
    assert.equal(page.announcements.length, 1);

    const selected = page.categories.find(button => button.getAttribute() === 'Eventos');
    selected.handlers.click();
    assert.deepEqual(page.categories.filter(button => button.getAttribute('aria-pressed') === 'true'), [selected]);
    page.flushAnnouncements();
    assert.match(page.announcements[1], /No se encontraron coincidencias/);
    selected.handlers.click();
    page.flushAnnouncements();
    assert.equal(page.announcements.length, 2);
});

test('missing enhancement or invalid snapshot preserves initial cards and never restores the legacy fallback', () => {
    for (const options of [{missingApi:true},{snapshot:'{invalid json'},{snapshot:'{}'}]) {
        const page = startListing(options);
        assert.equal(page.grid.innerHTML, initialCards(listingHtml()));
        assert.equal(cardIds(page.grid.innerHTML)[0], 'primer-examen-de-grado-dojo-samurai-villa-alemana');
        assert.equal(page.fetches(), 0);
    }
    const draft = {...article, id:'draft-hidden',slug:'draft-hidden',status:'draft'};
    const page = startListing({snapshot:JSON.stringify([...listingSnapshot(listingHtml()),draft])});
    assert.ok(!cardIds(page.grid.innerHTML).includes('draft-hidden'));
    const before = page.grid.innerHTML;
    page.context.window.openArticleModal('unknown-or-draft');
    assert.equal(page.grid.innerHTML, before);
    assert.equal(page.context.window.location.href, undefined);
});

test('listing script versions match content hashes and load shared logic before enhancement', () => {
    const {createHash} = require('crypto');
    const html = listingHtml();
    const assets = ['assets/js/news-listing.js','script.js'];
    const positions = assets.map(file => {
        const hash = createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex').slice(0,12);
        const ref = `<script defer src="/${file}?v=${hash}"></script>`;
        assert.ok(html.includes(ref));
        return html.indexOf(ref);
    });
    assert.ok(positions[0] < positions[1]);
    assert.doesNotMatch(html, /script\.js\?v=95\.0/);
    assert.doesNotMatch(initialCards(html), /@media|innerWidth|mobile/);
});
