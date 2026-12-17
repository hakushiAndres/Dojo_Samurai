'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateProgram, techniqueKey } = require('../scripts/grade-program');

const root = path.resolve(__dirname, '..');
const program = JSON.parse(fs.readFileSync(path.join(root, 'data/programa-grados.json'), 'utf8'));
const page = fs.readFileSync(path.join(root, 'dist/programa-de-grados/index.html'), 'utf8');

test('the syllabus covers 10.º Kyu to 3.º Dan in order and passes validation', () => {
    validateProgram(program);
    assert.deepEqual(program.grades.map(grade => grade.id),
        ['10-kyu', '9-kyu', '8-kyu', '7-kyu', '6-kyu', '5-kyu', '4-kyu', '3-kyu', '2-kyu', '1-kyu', '1-dan', '2-dan', '3-dan']);
    assert.throws(() => validateProgram({ ...program, grades: [...program.grades, program.grades[0]] }), /duplicado/);
    assert.throws(() => validateProgram({ ...program, grades: [{ ...program.grades[3], kata: ['no-existe'] }] }), /kata desconocido/);
});

test('every grade is rendered in the static HTML, visible without JavaScript and reachable from the belt path', () => {
    for (const grade of program.grades) {
        const section = page.match(new RegExp(`<section class="grade" id="${grade.id}"[\\s\\S]*?</section>`))?.[0];
        assert.ok(section, grade.id);
        assert.doesNotMatch(section.split('>')[0], /\bhidden\b/, grade.id);
        assert.equal((section.match(/<li[ >]/g) || []).length >= grade.kihon.length, true, grade.id);
        assert.match(page, new RegExp(`href="#${grade.id}" data-grade-link="${grade.id}"`), grade.id);
    }
    assert.match(page, /<h1>Programa de examen de grado<\/h1>/);
    assert.match(page, /<link rel="canonical" href="https:\/\/www\.samuraijkavalemana\.cl\/programa-de-grados\/">/);
    assert.match(page, /<script defer src="\/assets\/js\/grade-program\.js"><\/script>/);
});

test('"Nuevo" marks only kihon techniques missing from the previous exam', () => {
    const section = id => page.match(new RegExp(`<section class="grade" id="${id}"[\\s\\S]*?</section>`))[0];
    assert.doesNotMatch(section('10-kyu'), /grade-new/);
    const sevenNew = [...section('7-kyu').matchAll(/<span class="grade-tech">([^<]+) <span class="grade-new">/g)].map(match => match[1]);
    assert.deepEqual(sevenNew, ['Chūdan uchi uke', 'Yoko geri keage', 'Yoko geri kekomi']);
    assert.equal(techniqueKey('Chūdan uchi uke, gyaku zuki (retrocede)'), 'chudan uchi uke, gyaku zuki');
});

test('kata videos open YouTube in a new tab and the page is linked from the home and the sitemap', () => {
    for (const link of page.match(/<a class="grade-kata__video"[^>]*>/g)) {
        assert.match(link, /href="https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}"/);
        assert.match(link, /target="_blank" rel="noopener noreferrer"/);
    }
    assert.doesNotMatch(page, /<iframe/);
    const home = fs.readFileSync(path.join(root, 'dist/index.html'), 'utf8');
    assert.ok((home.match(/href="\/programa-de-grados\/"/g) || []).length >= 3);
    assert.match(fs.readFileSync(path.join(root, 'dist/sitemap.xml'), 'utf8'), /<loc>https:\/\/www\.samuraijkavalemana\.cl\/programa-de-grados\/<\/loc>/);
});

test('Dan grades above Shodan show the free-choice kata, jiyū kumite and the seminar requirement', () => {
    for (const id of ['2-dan', '3-dan']) {
        const section = page.match(new RegExp(`<section class="grade" id="${id}"[\\s\\S]*?</section>`))[0];
        assert.match(section, /Tokui kata/);
        assert.match(section, /Jiyū kumite\./);
        assert.match(section, /<p class="grade__note">[^<]*seminario internacional/);
    }
    assert.throws(() => validateProgram({ ...program, grades: [{ ...program.grades[11], kata: ['jion'] }] }), /kata y kataText/);
});
