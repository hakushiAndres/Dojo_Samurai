'use strict';
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.DojoNewsListing = factory();
})(typeof globalThis === 'object' ? globalThis : this, function () {
    const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[character]));
    const compareText = (a, b) => a < b ? -1 : a > b ? 1 : 0;
    const articleKey = article => String(article.slug || article.id || '');
    function compareArticles(a, b) {
        return Number(b.featured === true) - Number(a.featured === true)
            || compareText(String(b.datePublished || b.date || ''), String(a.datePublished || a.date || ''))
            || compareText(articleKey(a), articleKey(b));
    }
    const normalizeSearch = value => String(value || '').normalize('NFD')
        .replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
    function selectArticles(articles, category = 'all', search = '') {
        const query = normalizeSearch(search);
        return articles.filter(article => article.status !== 'draft'
            && (category === 'all' || article.category === category)
            && (!query || normalizeSearch(article.title).includes(query)
                || normalizeSearch(article.excerpt).includes(query)))
            .sort(compareArticles);
    }
    function responsiveImageAttributes(article, sizes) {
        if (!Array.isArray(article.imageWidths) || !article.imageWidths.length) return '';
        const stem = article.image.replace(/\.(?:jpe?g|webp)$/i, '');
        const sources = article.imageWidths.map(width => `/${escapeHtml(stem)}-display-${Number(width)}w.webp ${Number(width)}w`);
        if (article.imageWidths.at(-1) < article.imageWidth) {
            sources.push(`/${escapeHtml(article.image)} ${Number(article.imageWidth)}w`);
        }
        return `srcset="${sources.join(', ')}" sizes="${sizes}" width="${Number(article.imageWidth)}" height="${Number(article.imageHeight)}"`;
    }
    function renderCard(input, index = 0) {
        const article = Object.fromEntries(Object.entries(input).map(([key, value]) => [key, typeof value === 'string' ? escapeHtml(value) : value]));
        const isFeatured = article.featured === true;
        const lead = isFeatured && index === 0;
        const url = '/noticias/' + (article.slug || article.id) + '/';
        const badge = lead ? article.badgeText || 'Noticia destacada' : '';
        const sizes = lead
            ? '(max-width: 760px) calc(100vw - 2.5rem), (max-width: 1280px) 54vw, 676px'
            : '(max-width: 760px) calc(100vw - 2.5rem), (max-width: 1280px) 48vw, 592px';
        const dimensions = responsiveImageAttributes(input, sizes)
            || (article.imageWidth && article.imageHeight ? `width="${Number(article.imageWidth)}" height="${Number(article.imageHeight)}"` : '');

        return `
            <article class="news-card ${isFeatured ? 'news-hero-card' : 'modern-card'}" data-id="${article.id}">
                <div class="editorial-news-card__media">
                    <img src="/${article.image}" alt="${article.imageAlt || article.title}" class="${lead ? 'news-hero-img' : 'news-card-img'}" loading="${index === 0 ? 'eager' : 'lazy'}" decoding="async" ${dimensions}>
                </div>
                <div class="editorial-news-card__body">
                    <p class="home-label">${article.category}${badge && badge !== article.category ? ' · ' + badge : ''}</p>
                    <p class="editorial-meta"><time datetime="${article.date || article.datePublished}">${article.dateFormatted}</time> · ${article.readTime}</p>
                    <h2><a href="${url}">${article.title}</a></h2>
                    <p class="editorial-news-card__excerpt">${article.excerpt}</p>
                    <a href="${url}" class="home-text-link news-read-more-btn">Leer noticia completa <span aria-hidden="true">→</span></a>
                </div>
            </article>
        `;
    }

    const renderCards = articles => selectArticles(articles).map(renderCard).join('');
    const emptyTitle = hasPublishedArticles => hasPublishedArticles
        ? 'No se encontraron coincidencias'
        : 'No hay noticias publicadas aún';
    const renderEmptyState = hasPublishedArticles => `
                <div class="news-no-results">
                    <h2>${emptyTitle(hasPublishedArticles)}</h2>
                    <p>${hasPublishedArticles ? 'Prueba con otra búsqueda o cambia el filtro.' : 'Pronto compartiremos novedades del dojo.'}</p>
                </div>`;
    return { compareArticles, selectArticles, responsiveImageAttributes, renderCard, renderCards, emptyTitle, renderEmptyState };
});
