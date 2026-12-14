'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const consentSource = fs.readFileSync(path.join(root, 'analytics-consent.js'), 'utf8');

function consentFixture(saved, session = new Map(), readyState = 'complete') {
    let banner;
    let placement;
    let focus;
    let reloaded = false;
    let mounts = 0;
    let onReady;
    const scripts = [];
    const buttons = new Map();
    const mount = name => ({ after(node) { banner = node; placement = name; mounts++; } });
    const header = mount('header');
    const footer = mount('footer');
    const preferences = {
        closest: () => footer,
        addEventListener: (type, listener) => buttons.set(type, listener),
        focus: () => { focus = 'preferences'; }
    };
    const document = {
        readyState,
        head: { appendChild: script => scripts.push(script.src) },
        getElementById: () => banner,
        querySelector: selector => selector === 'h1' ? { closest: () => header } : null,
        querySelectorAll: () => [preferences],
        addEventListener(type, listener) {
            if (type === 'DOMContentLoaded') onReady = listener;
        },
        createElement: () => ({
            setAttribute() {}, scrollIntoView() {},
            addEventListener(type, listener) { this[type] = listener; },
            remove: () => { banner = undefined; },
            focus: () => { focus = 'banner'; }
        }),
        dispatchEvent() {}
    };
    const window = { location: { pathname: '/', reload() { reloaded = true; } } };
    const localStorage = {
        getItem: () => saved,
        setItem: (key, value) => { saved = value; },
        removeItem: () => { saved = undefined; }
    };
    const sessionStorage = {
        getItem: key => session.get(key) ?? null,
        setItem: (key, value) => session.set(key, value),
        removeItem: key => session.delete(key)
    };
    vm.runInNewContext(consentSource, { document, window, localStorage, sessionStorage, CustomEvent: class {} });
    return {
        scripts,
        mounts: () => mounts,
        ready: () => onReady(),
        state: () => ({ placement, focus, reloaded, visible: !!banner, choice: window.DojoConsent.getChoice() }),
        open: () => buttons.get('click')(),
        choose: choice => banner.click({ target: { closest: () => ({ dataset: { consentChoice: choice } }) } }),
        saved: () => saved
    };
}

test('the parser mounts consent before the content paints and initialization leaves it in place', () => {
    const firstVisit = consentFixture(undefined, new Map(), 'loading');
    assert.equal(firstVisit.state().placement, 'header');
    assert.equal(firstVisit.state().focus, undefined);
    firstVisit.ready();
    assert.equal(firstVisit.mounts(), 1);
    assert.deepEqual(firstVisit.scripts, []);

    const returning = consentFixture(JSON.stringify({ choice: 'granted', version: 1 }), new Map(), 'loading');
    assert.equal(returning.state().visible, false);
    assert.deepEqual(returning.scripts, []);
    returning.ready();
    assert.equal(returning.scripts.length, 3);
    assert.equal(returning.mounts(), 0);
});

test('inline consent preserves the initial focus and loads providers only after acceptance', () => {
    const fixture = consentFixture();
    assert.deepEqual(fixture.state(), { placement: 'header', focus: undefined, reloaded: false, visible: true, choice: null });
    assert.deepEqual(fixture.scripts, []);

    fixture.open();
    assert.equal(fixture.state().placement, 'footer');
    assert.equal(fixture.state().focus, 'banner');
    fixture.choose('denied');
    assert.equal(fixture.state().choice, 'denied');
    assert.equal(fixture.state().focus, 'preferences');
    assert.equal(fixture.state().visible, false);
    assert.deepEqual(fixture.scripts, []);

    fixture.open();
    fixture.choose('granted');
    assert.equal(fixture.state().choice, 'granted');
    assert.equal(fixture.state().focus, 'preferences');
    assert.deepEqual(fixture.scripts, [
        'https://www.googletagmanager.com/gtag/js?id=G-J390P89D7E',
        '/_vercel/insights/script.js',
        '/_vercel/speed-insights/script.js'
    ]);

    const returning = consentFixture(fixture.saved());
    assert.deepEqual(returning.scripts, fixture.scripts);
    returning.open();
    returning.choose('denied');
    assert.equal(returning.state().reloaded, true);
    const revoked = consentFixture(returning.saved());
    assert.equal(revoked.state().choice, 'denied');
    assert.deepEqual(revoked.scripts, []);
});

test('revoking analytics returns focus to the opener once after reloading', () => {
    const session = new Map();
    const granted = consentFixture(JSON.stringify({ choice: 'granted', version: 1 }), session);
    granted.open();
    granted.choose('denied');
    assert.equal(granted.state().reloaded, true);
    const reloaded = consentFixture(granted.saved(), session);
    assert.equal(reloaded.state().focus, 'preferences');
    assert.equal(reloaded.state().choice, 'denied');
    assert.deepEqual(reloaded.scripts, []);
    assert.equal(session.size, 0);
    assert.equal(consentFixture(granted.saved(), session).state().focus, undefined);
});

test('primary Home fragment targets support native focus without adding tab stops', () => {
    const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
    for (const id of ['about', 'classes', 'planes', 'gallery', 'location', 'contact']) {
        assert.match(home, new RegExp(`<[^>]+id="${id}"[^>]+tabindex="-1"`), id);
    }
});

test('generated Home and Shotokan guide preserve the approved programmes and schedules', () => {
    const readPage = relative => fs.readFileSync(path.join(root, 'dist', relative), 'utf8');
    const home = readPage('index.html');
    const guide = readPage('karate-shotokan-jka/index.html');
    const plans = home.match(/<section\b[^>]*\bid="classes"[^>]*>[\s\S]*?<\/section>/)?.[0];
    for (const [days, price] of [[2, '$38.000'], [3, '$45.000']]) {
        const plan = plans.match(new RegExp(`<article[^>]+aria-labelledby="plan-${days}-title"[^>]*>[\\s\\S]*?</article>`))?.[0];
        assert.match(plan, /Adultos · Desde 18 años/);
        assert.match(plan, /lunes y viernes, de 21:00 a 22:00/);
        assert.ok(plan.includes(`${days} días por semana`));
        assert.ok(plan.includes(price));
    }
    const kids = home.match(/<article\b[^>]*\bid="programa-infantil"[^>]*>[\s\S]*?<\/article>/)?.[0];
    const kidsPlan = plans.match(/<article\b[^>]*\bid="plan-infantil"[^>]*>[\s\S]*?<\/article>/)?.[0];
    assert.match(kids, /Sábados de 12:15 a 13:15/);
    assert.match(kids, /href="#plan-infantil"/);
    assert.match(kidsPlan, /Sábados[\s\S]*\$25\.000[\s\S]*12:15 a 13:15/);
    assert.match(kidsPlan, /class="[^"]*kids-program__cta"[^>]+>Consultar cupos por WhatsApp /);
    assert.doesNotMatch(kidsPlan.match(/<a[^>]+kids-program__cta[^>]+>/)[0], /aria-label=/);
    assert.doesNotMatch(guide, /forma exclusiva a/);
    assert.match(guide, /href="\/#planes"[^>]*>planes para adultos desde los 18 años/);
    assert.match(guide, /href="\/#programa-infantil"[^>]*>programa infantil<\/a> los sábados de 12:15 a 13:15/);
    assert.match(guide, /21:00 a 22:00 hrs\.[^<]+lunes y viernes/);

    const schema = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/)[1]);
    assert.deepEqual(schema['@type'], ['SportsActivityLocation', 'SportsOrganization']);
    assert.equal(schema.address.addressLocality, 'Villa Alemana');
    assert.deepEqual(schema.makesOffer.map(offer => offer.price), ['38000', '45000', '25000', '0']);
    assert.deepEqual(schema.openingHoursSpecification.map(({ dayOfWeek, opens, closes }) => [dayOfWeek, opens, closes]), [
        [['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'].map(day => `https://schema.org/${day}`), '21:00', '22:00'],
        ['https://schema.org/Saturday', '12:15', '13:15']
    ]);
});

test('home Dojo Kun shows each precept in Japanese, romaji and Spanish', () => {
    const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
    const list = home.match(/<ul class="home-principles" id="dojokun"[^>]*>([\s\S]*?)<\/ul>/)?.[1];
    const items = [...list.matchAll(/<li><span class="home-principles__line"><span class="home-principles__ja" lang="ja">([^<]+)<\/span><span class="home-principles__romaji" lang="ja-Latn">([^<]+)<\/span><\/span><span class="home-principles__es">([^<]+)<\/span><\/li>/g)];
    assert.deepEqual(items.map(([, ja]) => ja), ['一、人格完成に努むること', '一、誠の道を守ること', '一、努力の精神を養うこと', '一、礼儀を重んずること', '一、血気の勇を戒むること']);
    assert.ok(items.every(([, , romaji, es]) => romaji.startsWith('Hitotsu, ') && es.endsWith('.')));
});

test('generated Shotokan guide contains the five ordered Dojo Kun precepts with romanization and translation', () => {
    const guide = fs.readFileSync(path.join(root, 'dist/karate-shotokan-jka/index.html'), 'utf8');
    const cards = [...guide.matchAll(/<div class="dojokun-item">\s*<span>([1-5])<\/span>\s*<div>([\s\S]*?)<\/div>/g)];
    assert.deepEqual(cards.map(([, number]) => Number(number)), [1, 2, 3, 4, 5]);
    const expected = [
        ["一、人格完成に努むること","Hitotsu, jinkaku kansei ni tsutomuru koto.","Intentar perfeccionar el carácter."],
        ["一、誠の道を守ること","Hitotsu, makoto no michi o mamoru koto.","Ser correcto, leal, puntual."],
        ["一、努力の精神を養うこと","Hitotsu, doryoku no seishin o yashinau koto.","Tratar de superarse."],
        ["一、礼儀を重んずること","Hitotsu, reigi o omonzuru koto.","Respetar a los demás."],
        ["一、血気の勇を戒むること","Hitotsu, kekki no yū o imashimuru koto.","Abstenerse de procederes violentos."]
    ];
    for (const [, number, content] of cards) {
        const lines = content.trim().match(/^<p lang="ja">([^<]+)<\/p>\s*<p lang="ja-Latn">([^<]+)<\/p>\s*<p class="dojokun-translation">([^<]+)<\/p>$/);
        assert.deepEqual(lines?.slice(1), expected[Number(number) - 1], `Dojo Kun precept ${number}`);
    }
});
