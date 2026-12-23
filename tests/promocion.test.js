const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { compilePromo } = require('../scripts/promocion');

const page = '<!-- PROMO_HERO --><!-- PROMO_PLAN_2 --><!-- PROMO_PLAN_3 -->';
const promo = {
    activa: true, hasta: '2027-01-15', cuposTotales: 10, cuposDisponibles: 10,
    planes: [{ dias: 2, precioNormal: 38000, precioPromo: 29990 }, { dias: 3, precioNormal: 45000, precioPromo: 35990 }]
};

function promoShownAt(iso) {
    const script = compilePromo(page, promo).match(/<script id="promo-switch">([\s\S]*?)<\/script>/)[1];
    const calls = [];
    const offer = { content: {}, replaceWith: () => calls.push('offer') };
    vm.runInNewContext(script, {
        Date: { now: () => Date.parse(iso), parse: Date.parse },
        document: {
            getElementById: () => offer,
            querySelector: () => ({ remove: () => calls.push('hero removed') }),
            documentElement: { classList: { add: name => calls.push(name) } }
        }
    });
    return calls;
}

test('the offer replaces the hero until the end of 15 January in Chile, then the regular hero returns', () => {
    assert.deepEqual(promoShownAt('2027-01-15T23:59:00-03:00'), ['hero removed', 'offer', 'promo-on']);
    assert.deepEqual(promoShownAt('2027-01-16T00:00:00-03:00'), []);
});

test('the offer states its prices, deadline and remaining places', () => {
    const html = compilePromo(page, promo);
    for (const text of ['2 días por semana', '3 días por semana', '$38.000', '$29.990', '$45.000', '$35.990', '10 cupos', '15 de enero', '?text=ENERO.']) assert.ok(html.includes(text), text);
    assert.ok(compilePromo(page, { ...promo, cuposDisponibles: 4 }).includes('Quedan 4 de 10 cupos'));
    assert.ok(compilePromo(page, { ...promo, cuposDisponibles: 1 }).includes('Queda 1 cupo'));
});

test('a sold-out or disabled offer leaves no trace, and bad data stops the build', () => {
    assert.equal(compilePromo(page, { ...promo, cuposDisponibles: 0 }), '');
    assert.equal(compilePromo(page, { ...promo, activa: false }), '');
    assert.throws(() => compilePromo(page, { ...promo, cuposDisponibles: 11 }), /cuposDisponibles/);
    assert.throws(() => compilePromo(page, { ...promo, hasta: '15 de enero' }), /hasta/);
});

test('the built Home keeps the regular hero in its HTML', () => {
    const home = fs.readFileSync(path.join(__dirname, '../dist/index.html'), 'utf8');
    assert.match(home, /data-hero-video/);
    assert.doesNotMatch(home, /<!-- PROMO_/);
});
