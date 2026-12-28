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
    const kids = promo.infantil;
    if (!kids || ![kids.precioNormal, kids.precioPromo].every(Number.isInteger) || kids.precioPromo >= kids.precioNormal) fail('revisa los precios de "infantil".');
    return promo;
}

const kidsDiscount = ({ infantil }) => Math.round((1 - infantil.precioPromo / infantil.precioNormal) * 100);

function spotsText({ cuposDisponibles: left, cuposTotales: total }) {
    if (left === total) return `${total} cupos`;
    return left === 1 ? 'Queda 1 cupo' : `Quedan ${left} de ${total} cupos`;
}

function deadlineText({ hasta }) {
    return new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(hasta));
}

// Phones never need the 1067px original: 800px already covers them behind the gradient.
const PHOTO = '/assets/galeria/golpe-puno-karate-07';
const PHOTO_PHONE = { media: '(max-width: 768px)', srcset: `${PHOTO}-display-672w.webp 672w, ${PHOTO}-800w.webp 800w`, sizes: '100vw' };
const PHOTO_WIDE = { media: '(min-width: 768.02px)', srcset: `${PHOTO}-800w.webp 800w, ${PHOTO}.webp 1067w`, sizes: '66vw' };

const isPromoOpen = promo => promo.activa && promo.cuposDisponibles > 0;

// Last instant of the closing day in Chile (summer time, UTC-3).
const closesAt = promo => `${promo.hasta}T23:59:59-03:00`;

// The photo lives in a <template>, invisible to the browser's preload scanner, so
// it is requested from the head, and only while the offer is open.
function renderPromoPreload(promo) {
    return `<script id="promo-preload">
        if (Date.now() <= Date.parse('${closesAt(promo)}')) ${JSON.stringify([PHOTO_PHONE, PHOTO_WIDE])}.forEach(function (photo) {
            var link = document.createElement('link');
            link.rel = 'preload'; link.as = 'image'; link.media = photo.media;
            link.setAttribute('imagesrcset', photo.srcset);
            link.setAttribute('imagesizes', photo.sizes);
            link.setAttribute('fetchpriority', 'high');
            document.head.appendChild(link);
        });
    </script>`;
}

// Lazy images are skipped by the preload scanner, so the regular poster is only
// downloaded if the switch below leaves it in the page.
function deferRegularPoster(html) {
    const poster = /(<picture class="home-hero__poster">[\s\S]*?<img )/;
    if (!poster.test(html)) throw new Error('[Promoción] No se encontró el póster de la portada en index.html.');
    return html.replace(poster, '$1loading="lazy" ');
}

// Second row of the offer: the children's promotion, with its own price and WhatsApp message.
function renderKidsStrip(promo) {
    const { precioNormal, precioPromo } = promo.infantil;
    const message = encodeURIComponent('ENERO. Hola, quiero consultar por la promoción Enero Pequeños Samuráis para el programa infantil de los sábados.');
    return `
        <section class="promo-hero__offer promo-kids" aria-labelledby="promo-kids-title"><div class="home-shell promo-hero__offer-inner">
          <h2 class="promo-hero__offer-title" id="promo-kids-title">Enero Pequeños Samuráis</h2>
          <dl class="promo-hero__prices">
            <div><dt>Niños, sábados</dt><dd><strong><span class="promo-sr">Primer mes </span>${pesos(precioPromo)}</strong> <span class="promo-hero__regular">Normal <s>${pesos(precioNormal)}</s></span></dd></div>
          </dl>
          <p class="promo-kids__detail"><strong>${kidsDiscount(promo)}% de descuento en su primer mes</strong> Una clase semanal, de 12:15 a 13:15. Inscripciones hasta el ${deadlineText(promo)}.</p>
          <a class="home-button home-button--navy promo-kids__cta" href="https://wa.me/56942825617?text=${message}" target="_blank" rel="noopener noreferrer" data-track-event="click_whatsapp" data-track-intent="promo_enero_infantil" data-track-placement="hero_promo_infantil">Consultar para mi hijo o hija</a>
        </div></section>`;
}

function renderPromoHero(promo) {
    const message = encodeURIComponent('ENERO. Hola, quiero mi cupo de Enero Samurai y coordinar mi clase de prueba gratis.');
    const prices = promo.planes.map(plan => `
              <div><dt>${plan.dias} días por semana</dt><dd><strong><span class="promo-sr">Primer mes </span>${pesos(plan.precioPromo)}</strong> <span class="promo-hero__regular">Normal <s>${pesos(plan.precioNormal)}</s></span></dd></div>`).join('');
    return `<template id="promo-template">
        <div class="promo-hero">
          <div class="promo-hero__stage">
            <picture class="promo-hero__picture">
              <source media="${PHOTO_PHONE.media}" srcset="${PHOTO_PHONE.srcset}" sizes="${PHOTO_PHONE.sizes}">
              <img class="promo-hero__photo" src="${PHOTO}.webp" srcset="${PHOTO_WIDE.srcset}" sizes="${PHOTO_WIDE.sizes}"
                   width="1067" height="1600" fetchpriority="high" decoding="async"
                   alt="Practicante adulto de cinturón blanco lanza un golpe de puño con kiai en Dojo Samurai">
            </picture>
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
        </div>${renderKidsStrip(promo)}
      </template>
      <script id="promo-switch">
        (function () {
          var offer = document.getElementById('promo-template');
          if (Date.now() > Date.parse('${closesAt(promo)}') || !offer.content) return;
          document.querySelector('[data-hero-video]').remove();
          offer.replaceWith(offer.content);
          document.documentElement.classList.add('promo-on');
          // script.js keeps this class in sync; starting with it stops the WhatsApp bubble flashing over the deadline.
          document.body.classList.add('in-hero-view');
        })();
      </script>`;
}

function renderPlanPromo(promo, plan) {
    return `<p class="home-plan__promo"><strong>Enero Samurai: primer mes a ${pesos(plan.precioPromo)}</strong> ${spotsText(promo)}, hasta el ${deadlineText(promo)}. Después, mensualidad normal.</p>`;
}

// The 10 places belong to the adult offer, so the children's note only states the deadline.
function renderKidsPromo(promo) {
    return `<p class="home-plan__promo"><strong>Enero Pequeños Samuráis: primer mes a ${pesos(promo.infantil.precioPromo)}</strong> ${kidsDiscount(promo)}% de descuento, hasta el ${deadlineText(promo)}. Después, mensualidad normal.</p>`;
}

function compilePromo(html, source) {
    const promo = validatePromo(source);
    const open = isPromoOpen(promo);
    const place = (page, name, content) => {
        const marker = `<!-- ${name} -->`;
        if (page.split(marker).length !== 2) throw new Error(`[Promoción] Falta el marcador ${marker} en index.html.`);
        return page.replace(marker, () => open ? content : '');
    };
    return promo.planes.reduce((page, plan) => place(page, `PROMO_PLAN_${plan.dias}`, renderPlanPromo(promo, plan)),
        place(place(place(open ? deferRegularPoster(html) : html, 'PROMO_PRELOAD', renderPromoPreload(promo)), 'PROMO_HERO', renderPromoHero(promo)), 'PROMO_PLAN_INFANTIL', renderKidsPromo(promo)));
}

module.exports = { compilePromo, pesos, closesAt, deadlineText, spotsText, isPromoOpen };
