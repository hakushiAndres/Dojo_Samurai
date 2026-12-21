'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const data = JSON.parse(fs.readFileSync(path.join(root, 'data/resenas.json'), 'utf8'));
const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
const script = fs.readFileSync(path.join(root, 'script.js'), 'utf8');
const section = home.match(/<section id="testimonios"[\s\S]*?<!-- RESENAS_FIN -->/)?.[0] ?? '';

test('every curated review is rendered statically with its source label', () => {
    assert.ok(section, 'la sección #testimonios debe existir en dist/index.html');
    assert.ok(data.resenas.length > 0);
    for (const review of data.resenas) {
        const card = section.match(new RegExp(`<article[^>]*data-review-id="${review.id}"[\\s\\S]*?</article>`))?.[0];
        assert.ok(card, review.id);
        assert.match(card, new RegExp(`data-review-source="${review.fuente}"`));
        assert.match(card, review.fuente === 'google' ? /Reseña en Google/ : /Testimonio en el dojo/);
    }
});

test('the Google block links out to the dojo profile and never loads Google content', () => {
    const block = section.match(/<aside class="reviews-google"[\s\S]*?<\/aside>/)?.[0];
    assert.ok(block);
    const links = [...block.matchAll(/<a [^>]*>/g)].map(match => match[0]);
    assert.equal(links.length, 2);
    for (const link of links) {
        assert.match(link, /href="https:\/\/(maps\.app\.goo\.gl|g\.page|(www\.)?google\.[a-z.]+|search\.google\.com)\//);
        assert.match(link, /target="_blank"/);
        assert.match(link, /rel="noopener noreferrer"/);
        assert.match(link, /data-track-event="click_review_google"/);
    }
    assert.match(block, /Dejar una reseña en Google/);
    assert.match(block, data.google.totalResenas > 0 ? /Ver todas las reseñas en Google/ : /Ver el dojo en Google Maps/);
    if (data.google.totalResenas === 0) assert.doesNotMatch(block, /reviews-google__rating/);
    assert.doesNotMatch(section, /<(script|iframe)\b/);
    assert.doesNotMatch(home, /aggregateRating/);
});

test('the testimonial submission form is gone from the page and the scripts', () => {
    assert.doesNotMatch(home, /testimonialForm|testimonial-disclosure|Nuevo Testimonio/);
    assert.doesNotMatch(script, /testimonialForm|testimonial_submit/);
    assert.equal((home.match(/formsubmit\.co/g) || []).length, 1, 'solo queda el formulario de contacto');
});
