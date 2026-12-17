'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { webpDimensions } = require('../scripts/gallery-build');

const dist = path.resolve(__dirname, '../dist');
const read = file => fs.readFileSync(path.join(dist, file));
const news = JSON.parse(read('data/noticias.json'));
const primaryPages = ['index.html', 'noticias.html', ...news.map(article => `noticias/${article.slug || article.id}/index.html`)];

test('the generated pages start consent directly after the heading and use local Outfit subsets', () => {
    const consent = '/analytics-consent.js?v=1.3';
    const pages = [...primaryPages, 'karate-shotokan-jka/index.html', 'programa-de-grados/index.html', 'articulos/index.html', 'politica-de-privacidad.html'];
    for (const file of pages) {
        const html = read(file).toString();
        const heading = html.indexOf('<h1');
        const script = `\n    <script src="${consent}"></script>`;
        assert.equal(html.slice(html.indexOf('</header>', heading) + '</header>'.length).startsWith(script), true, file);
        assert.equal(html.split(script).length, 2, file);
        assert.ok(html.includes(`<link rel="preload" href="${consent}" as="script">`), file);
        assert.match(html, /<link rel="stylesheet" href="\/assets\/fonts\/outfit(?:-home)?\.css(?:\?v=[0-9a-f]{12})?">/);
        assert.doesNotMatch(html, /fonts\.googleapis\.com|fonts\.gstatic\.com/);
        assert.equal((html.match(/as="font"/g) || []).length, Number(primaryPages.includes(file)), file);
    }
    for (const subset of ['latin', 'latin-ext']) {
        assert.equal(read(`assets/fonts/outfit-${subset}.woff2`).subarray(0, 4).toString(), 'wOF2');
    }
    assert.match(read('assets/fonts/OFL-Outfit.txt').toString(), /SIL OPEN FONT LICENSE Version 1\.1/);
});

test('responsive derivatives exist in the build, keep the stated width and transfer fewer bytes than their sources', () => {
    const candidates = new Set();
    for (const file of primaryPages) {
        const html = read(file).toString();
        for (const image of html.matchAll(/<img\b[^>]*src="([^"]+)"[^>]*srcset="([^"]+)"[^>]*>/g)) {
            const original = image[1].replace(/^(?:\.\.\/)*\/?/, '');
            for (const source of image[2].matchAll(/(?:^|, )\/?([^ ,]+-display-(\d+)w\.webp) (\d+)w/g)) {
                const [ , fileName, widthFromName, declaredWidth] = source;
                const webp = read(fileName);
                assert.equal(webpDimensions(webp).width, Number(declaredWidth), fileName);
                assert.equal(widthFromName, declaredWidth, fileName);
                assert.ok(webp.length < read(original).length, fileName);
                candidates.add(fileName);
            }
        }
    }
    assert.equal(candidates.size, 17);
});
