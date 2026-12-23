// Enero Samurai: renders the seasonal offer from data/promocion.json into the Home.
// The regular hero stays in the HTML; an inline script swaps it for the offer only
// while the offer is open, so the page reverts by itself without a new deploy.
const pesos = value => `$${String(value).replace(/\B(?=(\d{3})+$)/g, '.')}`;

function validatePromo(promo) {
    const fail = message => { throw new Error(`[Promoción] data/promocion.json: ${message}`); };
    if (typeof promo.activa !== 'boolean') fail('"activa" debe ser true o false.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(promo.hasta) || Number.isNaN(Date.parse(promo.hasta))) fail('"hasta" debe tener el formato AAAA-MM-DD.');
    if (!Number.isInteger(promo.cuposTotales) || promo.cuposTotales < 1) fail('"cuposTotales" debe ser un entero positivo.');
    if (!Number.isInteger(promo.cuposDisponibles) || promo.cuposDisponibles < 0 || promo.cuposDisponibles > promo.cuposTotales) {
        fail('"cuposDisponibles" debe ser un entero entre 0 y "cuposTotales".');
    }
    if (!Array.isArray(promo.planes) || !promo.planes.length) fail('falta "planes".');
    for (const { dias, precioNormal, precioPromo } of promo.planes) {
        if (![dias, precioNormal, precioPromo].every(Number.isInteger) || precioPromo >= precioNormal) fail('revisa los precios de "planes".');
    }
    return promo;
}

function spotsText({ cuposDisponibles: left, cuposTotales: total }) {
    if (left === total) return `${total} cupos`;
    return left === 1 ? 'Queda 1 cupo' : `Quedan ${left} de ${total} cupos`;
}

function deadlineText({ hasta }) {
    return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(hasta));
}

function renderPromoHero(promo) {
    const message = encodeURIComponent('ENERO. Hola, quiero mi cupo de Enero Samurai y coordinar mi clase de prueba gratis.');
    const prices = promo.planes.map(plan => `
              <div><dt>${plan.dias} días por semana</dt><dd><strong><span class="promo-sr">Primer mes </span>${pesos(plan.precioPromo)}</strong> <span class="promo-hero__regular">Normal <s>${pesos(plan.precioNormal)}</s></span></dd></div>`).join('');
    // Last instant of the closing day in Chile (summer time, UTC-3).
    const closes = `${promo.hasta}T23:59:59-03:00`;
    return `<template id="promo-template">
        <div class="promo-hero">
          <div class="promo-hero__stage">
            <img class="promo-hero__photo" src="/assets/galeria/golpe-puno-karate-07.webp"
                 srcset="/assets/galeria/golpe-puno-karate-07-800w.webp 800w, /assets/galeria/golpe-puno-karate-07.webp 1600w"
                 sizes="(max-width: 768px) 100vw, 66vw" fetchpriority="high" decoding="async"
                 alt="Practicante adulto de cinturón blanco lanza un golpe de puño con kiai en Dojo Samurai">
            <div class="home-shell promo-hero__content">
              <h1 class="promo-hero__title">Enero <br>Samurai</h1>
              <p class="promo-hero__lead">Karate para adultos en Villa Alemana. Sin experiencia previa. <strong>Tu clase de prueba es gratis.</strong></p>
              <a class="home-button home-button--red promo-hero__cta" href="https://wa.me/56942825617?text=${message}" target="_blank" rel="noopener noreferrer" data-track-event="click_whatsapp" data-track-intent="promo_enero" data-track-placement="hero_promo">Quiero mi cupo de enero</a>
            </div>
          </div>
          <div class="promo-hero__offer"><div class="home-shell promo-hero__offer-inner">
            <h2 class="promo-hero__offer-title">Tu primer mes</h2>
            <dl class="promo-hero__prices">${prices}
            </dl>
            <p class="promo-hero__limits"><strong>${spotsText(promo)}</strong> Inscripciones hasta el ${deadlineText(promo)}</p>
          </div></div>
        </div>
      </template>
      <script id="promo-switch">
        (function () {
          var offer = document.getElementById('promo-template');
          if (Date.now() > Date.parse('${closes}') || !offer.content) return;
          document.querySelector('[data-hero-video]').remove();
          offer.replaceWith(offer.content);
          document.documentElement.classList.add('promo-on');
        })();
      </script>`;
}

function renderPlanPromo(promo, plan) {
    return `<p class="home-plan__promo"><strong>Enero Samurai: primer mes a ${pesos(plan.precioPromo)}</strong> ${spotsText(promo)}, hasta el ${deadlineText(promo)}. Después, mensualidad normal.</p>`;
}

function compilePromo(html, source) {
    const promo = validatePromo(source);
    const open = promo.activa && promo.cuposDisponibles > 0;
    const place = (page, name, content) => {
        const marker = `<!-- ${name} -->`;
        if (page.split(marker).length !== 2) throw new Error(`[Promoción] Falta el marcador ${marker} en index.html.`);
        return page.replace(marker, () => open ? content : '');
    };
    return promo.planes.reduce((page, plan) => place(page, `PROMO_PLAN_${plan.dias}`, renderPlanPromo(promo, plan)),
        place(html, 'PROMO_HERO', renderPromoHero(promo)));
}

module.exports = { compilePromo };
