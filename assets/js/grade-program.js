'use strict';

// Shows one grade at a time and keeps it in the address (#7-kyu), so a student
// can share the exact sheet. Without this script every grade stays visible.
(() => {
    const grades = [...document.querySelectorAll('[data-grade]')];
    const links = [...document.querySelectorAll('[data-grade-link]')];
    if (!grades.length || !links.length) return;

    const byId = id => grades.find(grade => grade.id === id);

    function show(id, { focus = false } = {}) {
        const target = byId(id) || grades[0];
        grades.forEach(grade => { grade.hidden = grade !== target; });
        links.forEach(link => {
            if (link.dataset.gradeLink === target.id) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        });
        if (focus) {
            target.setAttribute('tabindex', '-1');
            target.focus({ preventScroll: true });
        }
        return target;
    }

    links.forEach(link => link.addEventListener('click', event => {
        event.preventDefault();
        const target = show(link.dataset.gradeLink, { focus: true });
        history.replaceState(null, '', `#${target.id}`);
    }));

    window.addEventListener('hashchange', () => show(location.hash.slice(1)));

    document.querySelectorAll('[data-grade-print]').forEach(button => {
        button.hidden = false;
        button.addEventListener('click', () => {
            const grade = button.closest('[data-grade]');
            grade.setAttribute('data-printing', '');
            document.body.classList.add('is-printing');
            const done = () => {
                grade.removeAttribute('data-printing');
                document.body.classList.remove('is-printing');
                window.removeEventListener('afterprint', done);
            };
            window.addEventListener('afterprint', done);
            window.print();
        });
    });

    show(location.hash.slice(1));
})();
