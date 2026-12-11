'use strict';

(() => {
    const article = document.querySelector('.editorial-news-detail article');
    if (!article || !window.HTMLDialogElement?.prototype.showModal) return;

    const dialog = document.createElement('dialog');
    dialog.className = 'news-photo-viewer';
    dialog.setAttribute('aria-label', 'Visor de fotografías');
    dialog.innerHTML = `
        <button type="button" data-close autofocus>Cerrar</button>
        <img alt="">
        <div class="news-photo-controls">
            <button type="button" data-prev>Anterior</button>
            <p role="status"></p>
            <button type="button" data-next>Siguiente</button>
        </div>`;
    document.body.append(dialog);

    const viewerImage = dialog.querySelector('img');
    const viewerStatus = dialog.querySelector('p');
    const viewerPrev = dialog.querySelector('[data-prev]');
    const viewerNext = dialog.querySelector('[data-next]');
    let viewerPhotos = [];
    let viewerIndex = 0;
    let opener;

    function showPhoto(index) {
        viewerIndex = (index + viewerPhotos.length) % viewerPhotos.length;
        const photo = viewerPhotos[viewerIndex];
        viewerImage.src = photo.src;
        viewerImage.alt = photo.alt;
        viewerStatus.textContent = `Foto ${viewerIndex + 1} de ${viewerPhotos.length}`;
    }

    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    viewerPrev.addEventListener('click', () => showPhoto(viewerIndex - 1));
    viewerNext.addEventListener('click', () => showPhoto(viewerIndex + 1));
    dialog.addEventListener('keydown', event => {
        if (viewerPhotos.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        showPhoto(viewerIndex + (event.key === 'ArrowLeft' ? -1 : 1));
    });
    let swipe;
    viewerImage.addEventListener('pointerdown', event => {
        if (event.pointerType !== 'touch' || viewerPhotos.length < 2) return;
        swipe = { x: event.clientX, y: event.clientY };
    });
    viewerImage.addEventListener('pointerup', event => {
        if (!swipe) return;
        const dx = event.clientX - swipe.x;
        const dy = event.clientY - swipe.y;
        swipe = undefined;
        if (Math.abs(dx) >= 50 && Math.abs(dx) > Math.abs(dy)) {
            showPhoto(viewerIndex + (dx < 0 ? 1 : -1));
        }
    });
    viewerImage.addEventListener('pointercancel', () => { swipe = undefined; });
    dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));

    function enableZoom(photos, pause = () => {}) {
        photos.forEach((photo, index) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'news-photo-zoom';
            button.setAttribute('aria-label', photo.alt ? `Ampliar foto: ${photo.alt}` : 'Ampliar foto');
            photo.before(button);
            button.append(photo);
            button.addEventListener('click', () => {
                pause();
                opener = button;
                viewerPhotos = photos;
                viewerPrev.hidden = viewerNext.hidden = photos.length < 2;
                showPhoto(index);
                dialog.showModal();
            });
        });
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    for (const gallery of article.querySelectorAll('.news-gallery-grid')) {
        const slides = [...gallery.children].filter(slide => slide.querySelector('img'));
        const photos = slides.map(slide => slide.querySelector('img'));
        if (photos.length < 2) {
            enableZoom(photos);
            continue;
        }

        gallery.classList.add('news-gallery-carousel');
        gallery.setAttribute('role', 'region');
        gallery.setAttribute('aria-label', 'Galería de fotografías');
        const controls = document.createElement('div');
        controls.className = 'news-photo-controls';
        controls.innerHTML = `
            <button type="button" data-prev>Anterior</button>
            <output aria-live="off"></output>
            <button type="button" data-next>Siguiente</button>
            <button type="button" data-rotation></button>`;
        gallery.append(controls);

        const counter = controls.querySelector('output');
        const rotation = controls.querySelector('[data-rotation]');
        let active = 0;
        let playing = !reducedMotion.matches;
        let hovered = false;
        let visible = !('IntersectionObserver' in window);
        let timer;

        function render() {
            slides.forEach((slide, index) => { slide.hidden = index !== active; });
            counter.value = `${active + 1} de ${slides.length}`;
        }

        function schedule() {
            window.clearTimeout(timer);
            rotation.textContent = playing ? 'Pausar' : 'Reanudar';
            counter.setAttribute('aria-live', playing ? 'off' : 'polite');
            if (playing && visible && !hovered && !document.hidden) {
                timer = window.setTimeout(() => {
                    active = (active + 1) % slides.length;
                    render();
                    schedule();
                }, 3000);
            }
        }

        function pause() {
            playing = false;
            schedule();
        }

        function move(offset) {
            pause();
            active = (active + offset + slides.length) % slides.length;
            render();
        }

        controls.querySelector('[data-prev]').addEventListener('click', () => move(-1));
        controls.querySelector('[data-next]').addEventListener('click', () => move(1));
        rotation.addEventListener('click', () => {
            playing = !playing;
            schedule();
        });
        gallery.addEventListener('focusin', event => {
            if (event.target !== rotation || rotation.matches(':focus-visible')) pause();
        });
        gallery.addEventListener('pointerenter', event => {
            if (event.pointerType !== 'mouse') return;
            hovered = true;
            schedule();
        });
        gallery.addEventListener('pointerleave', () => {
            hovered = false;
            schedule();
        });
        document.addEventListener('visibilitychange', schedule);
        reducedMotion.addEventListener('change', event => { if (event.matches) pause(); });
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(([entry]) => {
                visible = entry.isIntersecting;
                schedule();
            }).observe(gallery);
        }
        enableZoom(photos, pause);
        render();
        schedule();
    }

    for (const photo of article.querySelectorAll('.editorial-cover img, .single-article-body figure img')) {
        if (!photo.closest('.news-gallery-grid')) enableZoom([photo]);
    }
})();
