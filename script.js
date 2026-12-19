document.addEventListener('DOMContentLoaded', () => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    // Hero video: the poster <picture> is the real first paint; the clip is only fetched when motion is welcome,
    // fades in once it is actually playing, pauses off-screen and can be paused by the visitor.
    // Phones (max-width: 768px) get the vertical cut, everything else the 16:9 cut with the burned-in title.
    const heroMedia = document.querySelector('[data-hero-video]');
    const heroVideo = heroMedia?.querySelector('video');
    const heroToggle = heroMedia?.querySelector('.home-hero__video-toggle');
    if (heroVideo && heroToggle) {
        let pausedByUser = false;
        let visible = true;
        const saveData = navigator.connection?.saveData === true;
        const narrow = window.matchMedia('(max-width: 768px)');
        const wantedSrc = () => narrow.matches ? heroVideo.dataset.srcVertical : heroVideo.dataset.src;
        const shouldPlay = () => !saveData && !reducedMotion.matches && !pausedByUser && visible;
        const sync = () => {
            if (shouldPlay()) {
                if (heroVideo.getAttribute('src') !== wantedSrc()) {
                    heroMedia.classList.remove('is-playing');
                    heroVideo.src = wantedSrc();
                }
                heroVideo.play().catch(() => {});
            } else if (!heroVideo.paused) {
                heroVideo.pause();
            }
        };
        narrow.addEventListener?.('change', sync);
        const setPressed = (paused) => {
            heroToggle.setAttribute('aria-pressed', String(paused));
            heroToggle.setAttribute('aria-label', paused ? 'Reproducir video de fondo' : 'Pausar video de fondo');
        };
        heroVideo.addEventListener('playing', () => {
            heroMedia.classList.add('is-playing');
            heroToggle.hidden = false;
        });
        heroToggle.addEventListener('click', () => {
            pausedByUser = !pausedByUser;
            setPressed(pausedByUser);
            sync();
        });
        reducedMotion.addEventListener?.('change', sync);
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }, { threshold: 0.15 }).observe(heroMedia);
        }
        sync();
    }
    // GA4 Event Tracking Helper (Safe execution check)
    const trackGA4Event = (eventName, params = {}) => {
        if (typeof window.gtag === 'function') {
            window.gtag('event', eventName, params);
        }
    };

    // Delegated Click Event Listener for [data-track-event] semantic attributes
    document.addEventListener('click', (e) => {
        const trackElem = e.target.closest('[data-track-event]');
        if (!trackElem) return;

        // Do NOT process contact form elements via click delegation
        if (trackElem.tagName.toLowerCase() === 'form' || trackElem.id === 'contactForm') return;

        const eventName = trackElem.getAttribute('data-track-event');
        if (!eventName) return;

        const params = {};
        const intent = trackElem.getAttribute('data-track-intent');
        const placement = trackElem.getAttribute('data-track-placement');
        const network = trackElem.getAttribute('data-track-network');
        const account = trackElem.getAttribute('data-track-account');
        const contentType = trackElem.getAttribute('data-track-content-type');
        const contentSlug = trackElem.getAttribute('data-track-content-slug');
        const planDias = trackElem.getAttribute('data-track-plan-dias');

        if (intent) params.intent = intent;
        if (placement) params.placement = placement;
        if (network) params.network = network;
        if (account) params.account = account;
        if (contentType) params.content_type = contentType;
        if (contentSlug) params.content_slug = contentSlug;
        if (planDias) params.plan_dias = Number(planDias);

        trackGA4Event(eventName, params);
    });

    // Real-time SVG Kanji Stroke Animation (Shotokan / 松濤館)
    const kanjiSvg = document.querySelector('.kanji-svg');
    if (kanjiSvg) {
        const paths = kanjiSvg.querySelectorAll('path');
        paths.forEach((path, index) => {
            const length = Math.ceil(path.getTotalLength());
            path.style.setProperty('--path-length', length);
            path.style.strokeDasharray = length;
            path.style.strokeDashoffset = length;
            path.style.animationDelay = `${index * 0.07}s`;
        });

        setTimeout(() => {
            kanjiSvg.classList.add('animated');
        }, 150);
    }

    // Promotional Flyout Widget Logic (with localStorage persistence)
    const flyoutCard = document.getElementById('promo-flyout-widget');
    const closeFlyoutBtn = document.getElementById('close-flyout');
    const reopenBubble = document.getElementById('promo-reopen-bubble');

    if (flyoutCard && closeFlyoutBtn && reopenBubble) {
        const isClosed = localStorage.getItem('dojo_promo_closed') === 'true';

        if (isClosed) {
            // User previously closed the card; show minimized bubble directly
            reopenBubble.classList.add('visible');
        } else {
            // 1.5 seconds delay before entrance animation for first-time visitors
            setTimeout(() => {
                flyoutCard.classList.add('active');
            }, 1500);
        }

        // Close flyout card, save preference in localStorage & show reopen bubble
        closeFlyoutBtn.addEventListener('click', () => {
            flyoutCard.classList.remove('active');
            localStorage.setItem('dojo_promo_closed', 'true');
            setTimeout(() => {
                reopenBubble.classList.add('visible');
            }, 300);
        });

        // Re-open flyout card from bubble trigger
        reopenBubble.addEventListener('click', () => {
            reopenBubble.classList.remove('visible');
            flyoutCard.classList.add('active');
        });
    }

    // Inyo Symbol Tooltip Touch/Click Toggle
    const inyoContainer = document.querySelector('.inyo-symbol-container');
    const inyoTooltip = document.querySelector('.inyo-tooltip');

    if (inyoContainer) {
        inyoContainer.addEventListener('click', (e) => {
            // If clicking on the tooltip card itself while open, close it immediately
            if (inyoTooltip && inyoTooltip.contains(e.target)) {
                e.stopPropagation();
                inyoContainer.classList.remove('active');
                return;
            }
            inyoContainer.classList.toggle('active');
        });

        document.addEventListener('click', (e) => {
            if (!inyoContainer.contains(e.target)) {
                inyoContainer.classList.remove('active');
            }
        });
    }

    // Back to Top Button Functionality
    const backToTopBtn = document.getElementById('back-to-top');
    if (backToTopBtn) {
        window.addEventListener('scroll', () => {
            if (window.scrollY > 300) {
                backToTopBtn.classList.add('visible');
            } else {
                backToTopBtn.classList.remove('visible');
            }
        }, { passive: true });

        backToTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: reducedMotion.matches ? 'auto' : 'smooth'
            });
        });
    }

    // Hero IntersectionObserver: Manage floating elements while Hero is in viewport
    const heroElem = document.getElementById('hero');
    if (heroElem && 'IntersectionObserver' in window) {
        const heroObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    document.body.classList.add('in-hero-view');
                } else {
                    document.body.classList.remove('in-hero-view');
                }
            });
        }, { threshold: 0.1 });

        heroObserver.observe(heroElem);
    }

    // Testimonials IntersectionObserver: Temporarily hide floating navigation controls
    const testimonialsSection = document.getElementById('testimonios');
    if (testimonialsSection && 'IntersectionObserver' in window) {
        const testimonialsObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                document.body.classList.toggle('in-testimonials-view', entry.isIntersecting);
            });
        }, { threshold: 0 });

        testimonialsObserver.observe(testimonialsSection);
    }

    // Mobile menu toggle
    const menuToggle = document.getElementById('mobile-menu');
    const navLinks = document.querySelector('.nav-links');
    const links = document.querySelectorAll('.nav-links a');

    if (menuToggle && navLinks) {
        // The full-height mobile overlay is modal; desktop navigation is not.
        const mobileViewport = window.matchMedia(menuToggle.closest('.home-header')
            ? '(max-width: 1090px)' : '(max-width: 768px)');
        let menuOpener = null;
        let previousOverflow = '';
        let inertElements = [];
        const menuControls = () => [...links, menuToggle].filter(control => control.getClientRects().length > 0);
        const closeMenu = (restoreFocus = true) => {
            if (!navLinks.classList.contains('active')) return;
            menuToggle.classList.remove('active');
            navLinks.classList.remove('active');
            menuToggle.setAttribute('aria-expanded', 'false');
            inertElements.forEach(([element, wasInert]) => { element.inert = wasInert; });
            inertElements = [];
            document.body.style.overflow = previousOverflow;
            if (restoreFocus && menuOpener?.isConnected) menuOpener.focus();
        };

        const toggleMenu = (e) => {
            if (e) e.stopPropagation();
            if (!mobileViewport.matches) return;
            if (navLinks.classList.contains('active')) {
                closeMenu();
                return;
            }
            menuOpener = menuToggle;
            previousOverflow = document.body.style.overflow;
            menuToggle.classList.add('active');
            navLinks.classList.add('active');
            menuToggle.setAttribute('aria-expanded', 'true');
            // Disable background branches, preserving any pre-existing inert state.
            let branch = navLinks.parentElement;
            const background = [...branch.children].filter(element => element !== navLinks && element !== menuToggle);
            while (branch !== document.body) {
                background.push(...[...branch.parentElement.children].filter(element => element !== branch));
                branch = branch.parentElement;
            }
            inertElements = background.map(element => [element, element.inert]);
            inertElements.forEach(([element]) => { element.inert = true; });
            document.body.style.overflow = 'hidden';
            menuControls()[0]?.focus();
        };

        menuToggle.addEventListener('click', toggleMenu);

        menuToggle.addEventListener('keydown', (e) => {
            if (menuToggle.tagName !== 'BUTTON' && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                toggleMenu(e);
            }
        });

        links.forEach(link => {
            link.addEventListener('click', () => {
                if (!navLinks.classList.contains('active')) return;
                closeMenu();
                const destination = new URL(link.href, window.location.href);
                if (destination.origin === window.location.origin && destination.pathname === window.location.pathname && destination.hash) {
                    const target = document.getElementById(decodeURIComponent(destination.hash.slice(1)));
                    if (target) {
                        const temporaryTabindex = !target.hasAttribute('tabindex');
                        if (temporaryTabindex) target.setAttribute('tabindex', '-1');
                        target.focus({ preventScroll: true });
                        if (temporaryTabindex) target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true });
                    }
                }
            });
        });

        document.addEventListener('keydown', (e) => {
            if (!navLinks.classList.contains('active')) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                closeMenu();
            } else if (e.key === 'Tab') {
                const controls = menuControls();
                const first = controls[0];
                const last = controls[controls.length - 1];
                const outside = !controls.includes(document.activeElement);
                if (e.shiftKey && (document.activeElement === first || outside)) {
                    e.preventDefault();
                    last?.focus();
                } else if (!e.shiftKey && (document.activeElement === last || outside)) {
                    e.preventDefault();
                    first?.focus();
                }
            }
        });

        document.addEventListener('focusin', (e) => {
            if (navLinks.classList.contains('active') && !navLinks.contains(e.target) && e.target !== menuToggle) {
                menuControls()[0]?.focus();
            }
        });

        mobileViewport.addEventListener('change', () => {
            if (!mobileViewport.matches) {
                const toggleHadFocus = document.activeElement === menuToggle;
                closeMenu(false);
                if (toggleHadFocus) links[0]?.focus();
            }
        });

        document.addEventListener('click', (e) => {
            if (navLinks.classList.contains('active') && !navLinks.contains(e.target) && !menuToggle.contains(e.target)) {
                closeMenu();
            }
        });
    }

    // Form Validation & Dynamic Submit Button State
    const contactForm = document.getElementById('contactForm');
    const formMessage = document.getElementById('form-message');
    const nameInput = document.getElementById('name');
    const emailInput = document.getElementById('email');
    const phoneInput = document.getElementById('phone');
    const messageInput = document.getElementById('message');
    const charCountSpan = document.getElementById('char-count');
    const submitBtn = document.getElementById('submit-btn');
    const contactWhatsAppFallback = document.getElementById('contact-whatsapp-fallback');
    let isContactSubmitting = false;

    // A single, persistent polite status region announces each result once.
    const showContactMessage = (message, isError = false) => {
        if (!formMessage) return;
        formMessage.className = isError ? 'form-message error' : 'form-message';
        formMessage.textContent = message;
    };

    if (contactWhatsAppFallback) {
        contactWhatsAppFallback.addEventListener('click', () => {
            trackGA4Event('click_whatsapp', {
                intent: 'consulta_general',
                placement: 'contacto_formulario_respaldo'
            });
        });
    }

    // Email validation regex
    const isValidEmail = (email) => {
        return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
    };

    // Field-level validation. The submit button stays enabled so visitors always
    // get an explanation of what is missing instead of a silent grey button.
    let contactShowErrors = false;
    if (contactForm) contactForm.noValidate = true; // custom messages replace browser bubbles when JS runs

    const contactFieldChecks = () => [
        [nameInput, nameInput && nameInput.value.trim().length >= 2, 'Escribe tu nombre (al menos 2 letras).'],
        [emailInput, emailInput && isValidEmail(emailInput.value.trim()), 'Escribe un correo válido, por ejemplo nombre@correo.cl.'],
        [phoneInput, phoneInput && phoneInput.value.trim().length >= 8 && phoneInput.validity.valid, 'Escribe un teléfono de 8 a 15 dígitos, por ejemplo +56 9 1234 5678.'],
        [messageInput, messageInput && messageInput.value.trim().length > 0 && messageInput.value.trim().length <= 500, 'Cuéntanos brevemente tu consulta.']
    ];

    const setFieldError = (input, message) => {
        const error = document.getElementById(`${input.id}-error`);
        if (message) input.setAttribute('aria-invalid', 'true');
        else input.removeAttribute('aria-invalid');
        if (!error) return;
        error.textContent = message || '';
        error.hidden = !message;
    };

    const validateForm = () => {
        if (!nameInput || !emailInput || !phoneInput || !messageInput || !submitBtn) return false;
        let firstInvalid = null;
        for (const [input, isValid, message] of contactFieldChecks()) {
            if (!isValid && !firstInvalid) firstInvalid = input;
            setFieldError(input, contactShowErrors && !isValid ? message : '');
        }
        if (isContactSubmitting) submitBtn.setAttribute('disabled', 'true');
        else submitBtn.removeAttribute('disabled');
        contactForm.dataset.firstInvalid = firstInvalid ? firstInvalid.id : '';
        return !firstInvalid;
    };

    // Live character counter & input validation listeners
    if (messageInput && charCountSpan) {
        messageInput.addEventListener('input', () => {
            const charLength = messageInput.value.length;
            charCountSpan.textContent = charLength;
            if (charLength >= 500) {
                charCountSpan.classList.add('limit-reached');
            } else {
                charCountSpan.classList.remove('limit-reached');
            }
            validateForm();
        });
    }

    [nameInput, emailInput, phoneInput].forEach(input => {
        if (input) {
            input.addEventListener('input', validateForm);
            input.addEventListener('blur', validateForm);
        }
    });

    // Helper function to sanitize user inputs against XSS injections
    const sanitizeInput = (str) => {
        if (typeof str !== 'string') return '';
        return str.replace(/[<>]/g, '').trim();
    };

    let lastSubmitTime = 0;

    if (contactForm) {
        contactForm.addEventListener('submit', (e) => {
            e.preventDefault();
            if (isContactSubmitting) return;
            
            // 1. Anti-Spam Honeypot Verification
            const hpInput = document.getElementById('website_hp');
            if (hpInput && hpInput.value !== '') {
                // Silent block for automated bots
                showContactMessage('¡Gracias! Tu mensaje ha sido procesado.');
                return;
            }

            // 2. Client-Side Submission Cooldown (Rate Limiting)
            const now = Date.now();
            if (now - lastSubmitTime < 15000) { // 15 seconds cooldown
                showContactMessage('Por favor espera unos segundos antes de enviar otro mensaje.', true);
                return;
            }
            
            contactShowErrors = true;
            if (!validateForm()) {
                showContactMessage('Revisa los campos marcados para poder enviar tu solicitud.', true);
                document.getElementById(contactForm.dataset.firstInvalid)?.focus();
                return;
            }

            // 3. Input Sanitization
            const nameVal = sanitizeInput(nameInput.value);
            const emailVal = sanitizeInput(emailInput.value);
            const phoneVal = sanitizeInput(phoneInput.value);
            const messageVal = sanitizeInput(messageInput.value);

            const originalText = submitBtn.textContent;
            isContactSubmitting = true;
            submitBtn.setAttribute('aria-busy', 'true');
            if (contactWhatsAppFallback) contactWhatsAppFallback.hidden = true;
            showContactMessage('Enviando tu mensaje...');
            submitBtn.textContent = 'Enviando...';
            submitBtn.setAttribute('disabled', 'true');
            lastSubmitTime = Date.now();

            const formData = new FormData();
            formData.append('name', nameVal);
            formData.append('email', emailVal);
            formData.append('phone', phoneVal);
            formData.append('message', messageVal);
            formData.append('_subject', 'Nuevo Mensaje de Contacto - Dojo Samurai Villa Alemana');
            formData.append('_template', 'table');
            formData.append('_captcha', 'false');

            fetch("https://formsubmit.co/ajax/samurai.jka.valemana@gmail.com", {
                method: "POST",
                headers: { 
                    'Accept': 'application/json'
                },
                body: formData
            })
            .then(response => {
                if (!response.ok) {
                    throw new Error('FormSubmit HTTP status: ' + response.status);
                }
                return response.json();
            })
            .then(data => {
                const isSubmissionSuccessful = data && (data.success === true || data.success === 'true');
                if (!isSubmissionSuccessful) {
                    throw new Error('FormSubmit reported unsuccessful submission');
                }

                // GA4 Macroconversion: Lead confirmed via successful FormSubmit response
                trackGA4Event('generate_lead', {
                    form_name: 'contact',
                    placement: 'contact_section'
                });

                contactForm.reset();
                contactShowErrors = false;
                if (charCountSpan) charCountSpan.textContent = '0';
                showContactMessage('¡Gracias! Tu mensaje ha sido enviado exitosamente. Nos pondremos en contacto pronto.');
            })
            .catch(error => {
                console.error('FormSubmit Error:', error);

                // GA4 Diagnostic Event (Not a macroconversion)
                trackGA4Event('form_submit_error', {
                    form_name: 'contact',
                    placement: 'contact_section'
                });

                showContactMessage('No pudimos confirmar el envío. Tus datos siguen en el formulario. Puedes intentarlo nuevamente o continuar por WhatsApp.', true);
                if (contactWhatsAppFallback) {
                    const waMsg = encodeURIComponent(`Hola, intenté enviar una consulta desde el formulario de la web de Dojo Samurai JKA.\n\nNombre: ${nameVal}\nConsulta: ${messageVal}`);
                    contactWhatsAppFallback.href = `https://wa.me/56942825617?text=${waMsg}`;
                    contactWhatsAppFallback.hidden = false;
                }
            })
            .finally(() => {
                isContactSubmitting = false;
                submitBtn.removeAttribute('aria-busy');
                submitBtn.textContent = originalText;
                validateForm();
            });
        });
    }

    // Testimonial submission: independent from the contact/lead form.
    const testimonialForm = document.getElementById('testimonialForm');
    const testimonialNameInput = document.getElementById('testimonial-name');
    const testimonialTrainingTimeInput = document.getElementById('testimonial-training-time');
    const testimonialTextInput = document.getElementById('testimonial-text');
    const testimonialWebConsent = document.getElementById('testimonial-web-consent');
    const testimonialSocialConsent = document.getElementById('testimonial-social-consent');
    const testimonialCharCount = document.getElementById('testimonial-char-count');
    const testimonialSubmitBtn = document.getElementById('testimonial-submit-btn');
    const testimonialFormMessage = document.getElementById('testimonial-form-message');
    const testimonialDisclosure = document.getElementById('testimonial-disclosure');
    let lastTestimonialSubmitTime = 0;
    let isTestimonialSubmitting = false;
    let hasTrackedTestimonialStart = false;

    const testimonialControlsReady = testimonialForm
        && testimonialNameInput
        && testimonialTrainingTimeInput
        && testimonialTextInput
        && testimonialWebConsent
        && testimonialSubmitBtn
        && testimonialFormMessage;

    const showTestimonialMessage = (message, isError = false, moveFocus = false) => {
        if (!testimonialFormMessage) return;

        testimonialFormMessage.setAttribute('role', isError ? 'alert' : 'status');
        testimonialFormMessage.className = isError ? 'form-message error' : 'form-message';
        testimonialFormMessage.textContent = message;

        if (moveFocus) testimonialFormMessage.focus();
    };

    const clearTestimonialMessage = () => {
        if (!testimonialFormMessage) return;

        testimonialFormMessage.textContent = '';
        testimonialFormMessage.className = 'form-message hidden';
        testimonialFormMessage.setAttribute('role', 'status');
    };

    const validateTestimonialForm = () => {
        if (!testimonialControlsReady) return false;

        const nameLength = testimonialNameInput.value.trim().length;
        const trainingTimeLength = testimonialTrainingTimeInput.value.trim().length;
        const testimonialLength = testimonialTextInput.value.trim().length;

        const isNameValid = nameLength >= 2 && nameLength <= 80;
        const isTrainingTimeValid = trainingTimeLength >= 2 && trainingTimeLength <= 60;
        const isTestimonialValid = testimonialLength >= 40 && testimonialLength <= 800;
        const isWebConsentValid = testimonialWebConsent.checked;

        testimonialNameInput.setCustomValidity(isNameValid ? '' : 'Ingresa un nombre de entre 2 y 80 caracteres.');
        testimonialTrainingTimeInput.setCustomValidity(isTrainingTimeValid ? '' : 'Indica cuánto tiempo llevas entrenando.');
        testimonialTextInput.setCustomValidity(isTestimonialValid ? '' : 'El testimonio debe tener entre 40 y 800 caracteres, sin contar espacios al inicio o al final.');
        testimonialWebConsent.setCustomValidity(isWebConsentValid ? '' : 'Debes autorizar la publicación en el sitio web para enviar el testimonio.');

        const isFormValid = isNameValid
            && isTrainingTimeValid
            && isTestimonialValid
            && isWebConsentValid;

        testimonialSubmitBtn.disabled = isTestimonialSubmitting || !isFormValid;
        return isFormValid;
    };

    if (testimonialControlsReady) {
        validateTestimonialForm();

        if (testimonialDisclosure) {
            testimonialDisclosure.addEventListener('toggle', () => {
                if (testimonialDisclosure.open && !hasTrackedTestimonialStart) {
                    hasTrackedTestimonialStart = true;
                    trackGA4Event('testimonial_start', {
                        form_name: 'testimonial',
                        placement: 'testimonials_section'
                    });
                }
            });
        }

        [testimonialNameInput, testimonialTrainingTimeInput, testimonialWebConsent].forEach(input => {
            input.addEventListener('input', validateTestimonialForm);
            input.addEventListener('change', validateTestimonialForm);
            input.addEventListener('blur', validateTestimonialForm);
        });

        testimonialTextInput.addEventListener('input', () => {
            const characterLength = testimonialTextInput.value.length;
            if (testimonialCharCount) {
                testimonialCharCount.textContent = characterLength;
                testimonialCharCount.classList.toggle('limit-reached', characterLength >= 800);
            }
            validateTestimonialForm();
        });

        testimonialForm.addEventListener('submit', async (event) => {
            event.preventDefault();

            if (isTestimonialSubmitting) {
                showTestimonialMessage('Tu testimonio ya se está enviando. Espera un momento.', false);
                return;
            }

            clearTestimonialMessage();

            const testimonialHoneypot = document.getElementById('testimonial-company-hp');
            if (testimonialHoneypot && testimonialHoneypot.value !== '') {
                showTestimonialMessage('No pudimos procesar el envío. Revisa los campos e inténtalo nuevamente.', true, true);
                return;
            }

            const now = Date.now();
            if (now - lastTestimonialSubmitTime < 15000) {
                showTestimonialMessage('Por favor espera unos segundos antes de enviar otro testimonio.', true, true);
                return;
            }

            if (!validateTestimonialForm() || !testimonialForm.checkValidity()) {
                showTestimonialMessage('Revisa los campos indicados y acepta la autorización obligatoria para el sitio web.', true);
                testimonialForm.reportValidity();
                return;
            }

            const testimonialFormData = new FormData();
            testimonialFormData.append('Nombre', sanitizeInput(testimonialNameInput.value));
            testimonialFormData.append('Tiempo_entrenando', sanitizeInput(testimonialTrainingTimeInput.value));
            testimonialFormData.append('Testimonio', sanitizeInput(testimonialTextInput.value));
            testimonialFormData.append('Autorizacion_web', 'Sí, autorizo');
            testimonialFormData.append(
                'Autorizacion_redes_sociales',
                testimonialSocialConsent && testimonialSocialConsent.checked ? 'Sí, autorizo' : 'No'
            );
            testimonialFormData.append('_subject', 'Nuevo Testimonio para Revisión - Dojo Samurai Villa Alemana');
            testimonialFormData.append('_template', 'table');
            testimonialFormData.append('_captcha', 'false');

            const originalButtonText = testimonialSubmitBtn.textContent;
            isTestimonialSubmitting = true;
            lastTestimonialSubmitTime = now;
            testimonialForm.setAttribute('aria-busy', 'true');
            testimonialSubmitBtn.textContent = 'Enviando...';
            testimonialSubmitBtn.disabled = true;

            const testimonialAbortController = new AbortController();
            let didTestimonialTimeout = false;
            const testimonialTimeoutId = setTimeout(() => {
                didTestimonialTimeout = true;
                testimonialAbortController.abort();
            }, 20000);

            try {
                const response = await fetch('https://formsubmit.co/ajax/samurai.jka.valemana@gmail.com', {
                    method: 'POST',
                    headers: {
                        'Accept': 'application/json'
                    },
                    body: testimonialFormData,
                    signal: testimonialAbortController.signal
                });

                if (!response.ok) {
                    throw new Error('FormSubmit HTTP status: ' + response.status);
                }

                const data = await response.json();
                const isSubmissionSuccessful = data && (data.success === true || data.success === 'true');
                if (!isSubmissionSuccessful) {
                    throw new Error('FormSubmit reported unsuccessful testimonial submission');
                }

                trackGA4Event('testimonial_submit', {
                    form_name: 'testimonial',
                    placement: 'testimonials_section'
                });

                testimonialForm.reset();
                if (testimonialCharCount) {
                    testimonialCharCount.textContent = '0';
                    testimonialCharCount.classList.remove('limit-reached');
                }
                showTestimonialMessage('Gracias. Recibimos tu testimonio para revisión. No se publicará automáticamente.', false, true);
            } catch (error) {
                console.error('Testimonial FormSubmit Error:', error);

                trackGA4Event('testimonial_submit_error', {
                    form_name: 'testimonial',
                    placement: 'testimonials_section'
                });

                if (didTestimonialTimeout) {
                    showTestimonialMessage('No pudimos confirmar el envío dentro del tiempo esperado. Tus datos siguen en el formulario para que puedas intentarlo nuevamente.', true, true);
                } else {
                    showTestimonialMessage('No pudimos enviar tu testimonio en este momento. Tus datos siguen en el formulario para que puedas intentarlo nuevamente más tarde.', true, true);
                }
            } finally {
                clearTimeout(testimonialTimeoutId);
                isTestimonialSubmitting = false;
                testimonialForm.removeAttribute('aria-busy');
                testimonialSubmitBtn.textContent = originalButtonText;
                validateTestimonialForm();
            }
        });
    }

    // Gallery Filters
    const filterBtns = document.querySelectorAll('.filter-btn');
    const photosGrid = document.getElementById('photos-grid');
    const videosGrid = document.getElementById('videos-grid');

    // data/galeria.json is the only editorial source. Production HTML is built
    // ahead of time; the fetch fallback also supports previewing the source tree.
    let galleryPhotos = [];
    const gallerySections = { Entrenamiento: 'entrenamiento', 'Técnica': 'tecnica', Dojo: 'dojo' };
    const gallerySizes = (photo) => {
        const mobile = '(max-width: 767px) calc(100vw - 40px)';
        if (photo.layout === 'wide') return `${mobile}, (max-width: 1199px) calc(100vw - 64px), 1136px`;
        if (photo.layout === 'portrait') return `${mobile}, (max-width: 1199px) calc((100vw - 96px) / 3), 357px`;
        return `${mobile}, (max-width: 1199px) calc((100vw - 96px) * 2 / 3), 747px`;
    };
    const renderGalleryPreview = () => {
        const fragment = document.createDocumentFragment();
        [...new Set(galleryPhotos.map(photo => photo.section))].forEach((section, chapter) => {
            const block = document.createElement('section');
            const sectionId = gallerySections[section];
            block.className = `gallery-chapter gallery-chapter--${sectionId}`;
            block.setAttribute('aria-labelledby', `gallery-chapter-${sectionId}`);
            const heading = document.createElement('h3');
            heading.id = `gallery-chapter-${sectionId}`;
            heading.className = 'gallery-chapter-title';
            const number = document.createElement('span');
            number.setAttribute('aria-hidden', 'true');
            number.textContent = String(chapter + 1).padStart(2, '0');
            heading.append(number, section);
            const grid = document.createElement('div');
            grid.className = 'gallery-editorial-grid';
            galleryPhotos.forEach((photo, index) => {
                if (photo.section !== section) return;
                const figure = document.createElement('figure');
                figure.className = `gallery-photo gallery-photo--${photo.layout}`;
                figure.style.setProperty('--photo-ratio', `${photo.width} / ${photo.height}`);
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'gallery-photo-button';
                button.dataset.galleryIndex = index;
                button.setAttribute('aria-label', `Ampliar fotografía ${index + 1} de ${galleryPhotos.length}: ${photo.alt}`);
                const img = document.createElement('img');
                img.srcset = [...photo.sources, photo].sort((a, b) => a.width - b.width).map(source => `${source.image} ${source.width}w`).join(', ');
                img.sizes = gallerySizes(photo);
                img.src = photo.image;
                img.alt = photo.alt;
                img.width = photo.width;
                img.height = photo.height;
                img.loading = index === 0 ? 'eager' : 'lazy';
                if (index === 0) img.fetchPriority = 'high';
                img.decoding = 'async';
                button.append(img);
                figure.append(button);
                grid.append(figure);
            });
            block.append(heading, grid);
            fragment.append(block);
        });
        photosGrid.replaceChildren(fragment);
    };
    const loadEditorialGallery = async () => {
        if (!photosGrid) return;
        try {
            const embedded = document.getElementById('gallery-data');
            let data;
            if (embedded) data = JSON.parse(embedded.textContent);
            else {
                const response = await fetch('data/galeria.json');
                if (!response.ok) throw new Error(`Gallery HTTP ${response.status}`);
                data = await response.json();
            }
            if (!Array.isArray(data) || !data.length || data.some(photo => !Object.hasOwn(gallerySections, photo.section) || !['wide', 'landscape', 'portrait'].includes(photo.layout)
                || !/^assets\/galeria\/[a-z0-9-]+\.webp$/.test(photo.image) || typeof photo.alt !== 'string' || !Array.isArray(photo.sources))) throw new Error('Invalid gallery data');
            galleryPhotos = [...data].sort((a, b) => a.order - b.order);
            if (!embedded) renderGalleryPreview();
            photosGrid.addEventListener('click', (event) => {
                const button = event.target.closest('[data-gallery-index]');
                if (!button || !photosGrid.contains(button)) return;
                const index = Number(button.dataset.galleryIndex);
                if (Number.isInteger(index) && galleryPhotos[index]) {
                    button.focus({ preventScroll: true });
                    openLightboxWithImages(galleryPhotos, index);
                }
            });
        } catch (error) {
            console.error('No se pudo cargar la galería:', error);
            // Keep pre-rendered images visible if only enhancement failed.
            if (!photosGrid.querySelector('.gallery-photo')) {
                const message = document.createElement('p');
                message.setAttribute('role', 'status');
                message.textContent = 'No pudimos cargar las fotografías. ';
                const retry = document.createElement('button');
                retry.type = 'button';
                retry.className = 'gallery-retry';
                retry.textContent = 'Volver a intentar';
                retry.addEventListener('click', loadEditorialGallery, { once: true });
                message.append(retry);
                photosGrid.replaceChildren(message);
            }
        }
    };

    if (filterBtns.length > 0) {
        filterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                // Remove active class from all
                filterBtns.forEach(b => { b.classList.remove('active'); b.setAttribute('aria-pressed', 'false'); });
                // Add active to clicked
                btn.classList.add('active');
                btn.setAttribute('aria-pressed', 'true');
                
                const filter = btn.getAttribute('data-filter');
                if (filter === 'photos') {
                    photosGrid.hidden = false;
                    videosGrid.hidden = true;
                    // Pause all videos
                    const videos = videosGrid.querySelectorAll('video');
                    videos.forEach(v => v.pause());
                } else if (filter === 'videos') {
                    photosGrid.hidden = true;
                    videosGrid.hidden = false;
                }
            });
        });
    }

    // Lightbox & Dynamic Carousel Functionality
    const lightbox = document.getElementById('lightbox');
    const lightboxImg = document.getElementById('lightbox-img');
    const closeBtn = document.querySelector('.lightbox-close');
    const prevBtn = document.querySelector('.lightbox-prev');
    const nextBtn = document.querySelector('.lightbox-next');
    const lightboxCounter = document.getElementById('lightbox-counter');
    const editorialLightbox = lightbox?.classList.contains('lightbox-editorial');
    
    let currentCarouselImages = [];
    let currentImageIndex = 0;
    let focusBeforeLightbox = null;
    let overflowBeforeLightbox = '';
    let inertBeforeLightbox = [];

    const updateLightboxImage = () => {
        const item = currentCarouselImages[currentImageIndex];
        const photo = typeof item === 'string' ? { image: item, alt: '' } : item;
        lightboxImg.src = photo.image;
        lightboxImg.alt = photo.alt || '';
        for (const dimension of ['width', 'height']) {
            if (photo[dimension]) lightboxImg.setAttribute(dimension, photo[dimension]);
            else lightboxImg.removeAttribute(dimension);
        }
        const caption = document.getElementById('lightbox-caption');
        if (caption) caption.textContent = photo.description || '';
        if (lightboxCounter) lightboxCounter.textContent = `${String(currentImageIndex + 1).padStart(2, '0')} / ${String(currentCarouselImages.length).padStart(2, '0')}`;
        prevBtn.hidden = nextBtn.hidden = currentCarouselImages.length < 2;
    };

    const openLightboxWithImages = (imagesArray, startIndex = 0) => {
        const lb = document.getElementById('lightbox');
        const lbImg = document.getElementById('lightbox-img');
        if (!lb || !lbImg || !imagesArray || imagesArray.length === 0) return;

        currentCarouselImages = imagesArray;
        currentImageIndex = startIndex < 0 ? 0 : (startIndex >= imagesArray.length ? 0 : startIndex);

        focusBeforeLightbox = document.activeElement;
        overflowBeforeLightbox = document.body.style.overflow;
        updateLightboxImage();
        lb.style.zIndex = '10005';
        lb.hidden = false;
        lb.classList.add('active');
        lb.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
        closeBtn.focus();
        if (editorialLightbox) {
            inertBeforeLightbox = Array.from(document.body.children)
                .filter(element => element !== lb && !['SCRIPT', 'STYLE', 'LINK'].includes(element.tagName))
                .map(element => ({ element, inert: element.inert }));
            inertBeforeLightbox.forEach(({ element }) => { element.inert = true; });
        }
    };

    const showCarouselImage = (index) => {
        const lbImg = document.getElementById('lightbox-img');
        if (currentCarouselImages.length === 0 || !lbImg) return;

        if (index < 0) currentImageIndex = currentCarouselImages.length - 1;
        else if (index >= currentCarouselImages.length) currentImageIndex = 0;
        else currentImageIndex = index;
        
        updateLightboxImage();
    };

    const closeLightbox = () => {
        const lb = document.getElementById('lightbox');
        const lbImg = document.getElementById('lightbox-img');
        if (!lb) return;
        lb.classList.remove('active');
        lb.hidden = true;
        lb.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = overflowBeforeLightbox;
        inertBeforeLightbox.forEach(({ element, inert }) => { element.inert = inert; });
        inertBeforeLightbox = [];
        if (focusBeforeLightbox && focusBeforeLightbox.isConnected) focusBeforeLightbox.focus();
        if (lbImg) lbImg.removeAttribute('src');
    };

    if (closeBtn) closeBtn.addEventListener('click', closeLightbox);
    if (prevBtn) prevBtn.addEventListener('click', (e) => { e.stopPropagation(); showCarouselImage(currentImageIndex - 1); });
    if (nextBtn) nextBtn.addEventListener('click', (e) => { e.stopPropagation(); showCarouselImage(currentImageIndex + 1); });

    if (lightbox) {
        lightbox.addEventListener('click', (e) => {
            if (e.target === lightbox || e.target.classList.contains('lightbox-close')) {
                closeLightbox();
            }
        });
    }

    document.addEventListener('keydown', (e) => {
        const lb = document.getElementById('lightbox');
        if (lb && lb.classList.contains('active')) {
            if (['Escape', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
            if (e.key === 'Escape') closeLightbox();
            if (e.key === 'ArrowLeft') showCarouselImage(currentImageIndex - 1);
            if (e.key === 'ArrowRight') showCarouselImage(currentImageIndex + 1);
            if (e.key === 'Tab') {
                const controls = [closeBtn, prevBtn, nextBtn].filter(button => !button.hidden);
                const current = controls.indexOf(document.activeElement);
                if (e.shiftKey && current <= 0) { e.preventDefault(); controls[controls.length - 1].focus(); }
                else if (!e.shiftKey && current === controls.length - 1) { e.preventDefault(); controls[0].focus(); }
            }
        }
    });

    // Touch-only, horizontal gestures on the image. A vertical gesture or a
    // second pointer cancels navigation; mouse dragging remains unaffected.
    if (editorialLightbox && lightboxImg) {
        let swipeStart = null;
        lightboxImg.addEventListener('pointerdown', (event) => {
            if (event.pointerType !== 'touch') return;
            if (!event.isPrimary) { swipeStart = null; return; }
            swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
            lightboxImg.setPointerCapture(event.pointerId);
        });
        lightboxImg.addEventListener('pointerup', (event) => {
            if (!swipeStart || swipeStart.id !== event.pointerId) return;
            const dx = event.clientX - swipeStart.x;
            const dy = event.clientY - swipeStart.y;
            swipeStart = null;
            if (Math.abs(dx) >= 60 && Math.abs(dx) > Math.abs(dy) * 1.5 && lightbox.classList.contains('active')) {
                showCarouselImage(currentImageIndex + (dx < 0 ? 1 : -1));
            }
        });
        for (const name of ['pointercancel', 'lostpointercapture']) lightboxImg.addEventListener(name, () => { swipeStart = null; });
    }

    loadEditorialGallery();

    // Gallery Triggers on Homepage
    const galleryTriggers = document.querySelectorAll('.lightbox-trigger');
    if (galleryTriggers.length > 0) {
        const galleryImages = Array.from(galleryTriggers).map(trigger => {
            const img = trigger.querySelector('img') || trigger;
            return { image: img.src, alt: img.alt };
        });
        galleryTriggers.forEach((trigger, index) => {
            trigger.addEventListener('click', () => {
                trigger.focus();
                openLightboxWithImages(galleryImages, index);
            });
        });
    }

    // ==========================================
    // News module: editorial pages use static HTML and do not load news data.
    // ==========================================
    if (!document.getElementById('home-news-grid') && !document.getElementById('noticias-grid-container')) return;

    const defaultNewsData = [
        {
            "id": "xv-seminario-tecnico-jka-vina-del-mar-2026-shihan-mitsuo-inoue",
            "slug": "xv-seminario-tecnico-jka-vina-del-mar-2026-shihan-mitsuo-inoue",
            "title": "¡Todo listo para el XV Seminario Técnico JKA Viña del Mar 2026 junto a Shihan Mitsuo Inoue!",
            "date": "2026-08-13",
            "dateFormatted": "13 de Agosto, 2026",
            "category": "Eventos",
            "author": "Dojo Samurai Villa Alemana",
            "image": "assets/noticias/Seminario/INOUE_2026.jpg",
            "excerpt": "Confirmada la fecha para el magno evento del Karate JKA con la presencia del maestro Shihan Mitsuo Inoue (8° Dan JKA y Senior Advisor). Exámenes de Dan, Instructor y Juez.",
            "readTime": "3 min de lectura",
            "featured": true,
            "badgeText": "🔥 DESTACADO JKA 2026",
            "content": "<p class=\"news-lead-paragraph\"><strong>Nos llena de orgullo y emoción compartir una gran noticia con toda nuestra comunidad y apasionados del karate: Honbu Dojo Samurai JKA Viña del Mar ya tiene todo preparado para llevar a cabo una de las actividades más importantes de nuestro calendario anual.</strong></p><div class=\"news-highlight-box\" style=\"background: rgba(185,28,28,0.06); border-left: 4px solid #b91c1c; padding: 1.25rem 1.5rem; border-radius: 12px; margin: 1.5rem 0;\"><h4 style=\"margin-top: 0; color: #b91c1c; font-weight: 800; font-size: 1.1rem; margin-bottom: 0.5rem;\">📅 Detalle del Evento Principal</h4><p style=\"margin: 0; color: #0f172a; font-size: 1rem; line-height: 1.6;\">Este próximo <strong>sábado 12 y domingo 13 de septiembre de 2026</strong>, se llevará a cabo el <strong>XV Seminario Técnico JKA Viña del Mar</strong>, un encuentro imperdible que contará con la distinguida presencia del maestro <strong>Shihan Mitsuo Inoue (8° Dan JKA y Senior Advisor de la Japan Karate Association)</strong>.</p></div><p>El seminario se realizará en las instalaciones del <strong>Complejo Deportivo de Nueva Aurora</strong> (ubicado en <em>Av. 21 de Mayo 255, Viña del Mar</em>), donde practicantes de distintos niveles podrán entrenar, perfeccionar su técnica y compartir junto a un maestro de trayectoria internacional.</p><div class=\"news-info-card\" style=\"background: #f8fafc; border: 1px solid #e2e8f0; padding: 1.25rem 1.5rem; border-radius: 14px; margin: 1.5rem 0;\"><h4 style=\"margin-top: 0; color: #0f172a; font-weight: 800; font-size: 1.05rem; margin-bottom: 0.5rem;\">📜 Exámenes y Certificaciones Oficiales</h4><p style=\"margin: 0; color: #475569; font-size: 0.96rem; line-height: 1.6;\">Además, en la víspera del seminario —el día <strong>viernes 11 de septiembre</strong>— se llevarán a cabo las examinaciones para <strong>Dan, Instructor y Juez JKA</strong> en las dependencias de <strong>Samurai Honbu Dojo Viña del Mar</strong>.</p></div><p>Mantente atento a nuestro sitio web y a nuestras redes sociales, donde pronto estaremos compartiendo más detalles sobre los horarios específicos, costos e inscripciones. ¡Prepara tu dogi y acompáñanos a vivir un fin de semana lleno de karate y tradición! <em>Ossu.</em></p><div class=\"news-gallery-grid\" style=\"margin-top: 1.5rem;\"><img src=\"assets/noticias/Seminario/INOUE_2026.jpg\" alt=\"XV Seminario Técnico JKA Viña del Mar 2026 Shihan Mitsuo Inoue 8° Dan\" style=\"width:100%; border-radius:14px; max-height: 480px; object-fit: cover;\"></div>"
        },
        {
            "id": "50-aniversario-dojo-samurai-jka-vina-del-mar",
            "slug": "50-aniversario-dojo-samurai-jka-vina-del-mar",
            "title": "50 Años de Dojo Samurai JKA Viña del Mar: Clase Especial y Convivencia con Sensei Raúl Puchi",
            "date": "2026-08-08",
            "dateFormatted": "8 de Agosto, 2026",
            "category": "Aniversario",
            "author": "Dojo Samurai Villa Alemana",
            "image": "assets/noticias/Aniversario/IMG-20260810-WA0001.webp",
            "excerpt": "Celebración histórica de medio siglo del Honbu Dojo Samurai JKA Viña del Mar con una multitudinaria clase máster impartida por Sensei Raúl Puchi (6to Dan JKA) y una emotiva jornada de camaradería.",
            "readTime": "2 min de lectura",
            "featured": true,
            "badgeText": "🏆 DESTACADO DEL MES",
            "content": "<p class=\"news-lead-paragraph\"><strong>¡Celebración histórica de 50 Años de Trayectoria!</strong> El sábado 8 de agosto se realizó una clase especial con motivo de las bodas de oro del <strong>Dojo Samurai JKA Viña del Mar</strong>.</p><div class=\"news-highlight-box\" style=\"background: rgba(15,23,42,0.04); border-left: 4px solid #0f172a; padding: 1.25rem 1.5rem; border-radius: 12px; margin: 1.5rem 0;\"><h4 style=\"margin-top: 0; color: #0f172a; font-weight: 800; font-size: 1.05rem; margin-bottom: 0.5rem;\">🥋 Dirección de la Clase Especial</h4><p style=\"margin: 0; color: #334155; font-size: 0.98rem; line-height: 1.6;\">La clase estuvo magistralmente dirigida por <strong>Sensei Raúl Puchi (6to Dan JKA)</strong>, cuya presencia transmitió profunda energía, técnica y motivación a todos los alumnos asistentes. Posterior a la práctica, se compartió una inolvidable convivencia fraternal.</p></div><p>En este mes de aniversario queremos expresar nuestros más sinceros deseos y felicitaciones para el <strong>Honbu Dojo</strong> y para Sensei Raúl Puchi por sus 50 años de trayectoria ininterrumpida y su inquebrantable compromiso con la enseñanza del Karate Do Shotokan JKA en Chile. <em>Ossu.</em></p><div class=\"news-gallery-grid\" style=\"display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 1rem; margin-top: 1.5rem;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0001.webp\" alt=\"50 Años Dojo Samurai JKA\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0002.webp\" alt=\"Clase Especial Sensei Raúl Puchi\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0005.webp\" alt=\"Convivencia 50 Aniversario Dojo Samurai\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0006.webp\" alt=\"Alumnos en Clase Aniversario\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0007.webp\" alt=\"Celebración Honbu Dojo Samurai\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"><img src=\"assets/noticias/Aniversario/IMG-20260810-WA0008.webp\" alt=\"Sensei Raúl Puchi 6to Dan JKA\" style=\"width:100%; border-radius:12px; height: 180px; object-fit: cover;\"></div>"
        }
    ];
    const listingGrid = document.getElementById('noticias-grid-container');
    const listingApi = window.DojoNewsListing;
    let allNewsArticles;
    if (listingGrid) {
        try {
            const snapshot = JSON.parse(document.getElementById('news-listing-data').textContent);
            if (!Array.isArray(snapshot) || !listingApi) throw new Error('Listado sin datos o renderizador.');
            allNewsArticles = listingApi.selectArticles(snapshot);
        } catch (error) {
            // Preserve build-generated cards if enhancement cannot initialize.
            console.warn('Se conserva el listado de noticias generado durante el build.');
            return;
        }
    } else {
        allNewsArticles = [...defaultNewsData];
    }

    // Helper to render modern news cards HTML (Featured vs Standard)
    const createNewsCardHTML = (article, index = 0) => {
        const isFeatured = article.featured === true;
        const isGoldTheme = article.category === 'Aniversario' || article.id.includes('aniversario');
        const themeClass = isGoldTheme ? 'gold-theme' : '';
        const badgeStripText = article.badgeText || (isGoldTheme ? '🏆 DESTACADO DEL MES' : '🔥 NOTICIA DESTACADA');
        const badgeTag = isGoldTheme ? '🏆' : '📜';
        const articleSlug = article.slug || article.id;
        const articleUrl = `/noticias/${articleSlug}/`;
        const hospitalPhoto = articleSlug === 'karate-defensa-personal-hospital-quilpue';
        const photoAttributes = hospitalPhoto ? `srcset="${article.imageSmall} 800w, ${article.image} 1280w" sizes="(max-width: 768px) 100vw, 50vw" width="1280" height="720" decoding="async"` : '';

        if (isFeatured) {
            return `
                <article class="news-card news-hero-card ${themeClass}" data-id="${article.id}" style="grid-column: 1 / -1;">
                    <div class="news-hero-badge-strip">
                        <span>${badgeStripText}</span>
                        <span>JKA CHILE 2026</span>
                    </div>
                    <div class="news-hero-grid">
                        <div class="news-hero-img-wrapper">
                            <img src="${article.image}" alt="${article.imageAlt || article.title}" class="news-hero-img" loading="lazy" ${photoAttributes}>
                            <span class="news-category-badge badge-red">${hospitalPhoto ? '' : badgeTag + ' '}${article.category}</span>
                        </div>
                        <div class="news-hero-body">
                            <div class="news-card-meta">
                                <span class="news-date">📅 ${article.dateFormatted}</span>
                                <span class="news-read-time">⏱️ ${article.readTime}</span>
                            </div>
                            <h3 class="news-hero-title">${article.title}</h3>
                            <p class="news-hero-excerpt">${article.excerpt}</p>
                            <div class="news-card-footer-action">
                                <a href="${articleUrl}" class="btn btn-primary news-read-more-btn">
                                    Leer noticia completa ➔
                                </a>
                            </div>
                        </div>
                    </div>
                </article>
            `;
        }

        return `
            <article class="news-card modern-card" data-id="${article.id}">
                <div class="news-card-img-wrapper">
                    <img src="${article.image}" alt="${article.title}" class="news-card-img" loading="lazy">
                    <span class="news-category-badge">🏆 ${article.category}</span>
                </div>
                <div class="news-card-body">
                    <div class="news-card-meta">
                        <span class="news-date">📅 ${article.dateFormatted}</span>
                        <span class="news-read-time">⏱️ ${article.readTime}</span>
                    </div>
                    <h3 class="news-card-title">${article.title}</h3>
                    <p class="news-card-excerpt">${article.excerpt}</p>
                    <a href="${articleUrl}" class="btn btn-primary news-read-more-btn">Leer noticia completa ➔</a>
                </div>
            </article>
        `;
    };

    // Modal Reader Logic
    let currentOpenArticle = null;
    let focusBeforeArticleModal = null;
    let articleCloseTimeoutId = null;

    const openArticleModal = (articleId, opener = document.activeElement) => {
        let article = allNewsArticles.find(a => a.id === articleId || a.slug === articleId);
        if (!article && !listingGrid) {
            article = defaultNewsData.find(a => a.id === articleId || a.slug === articleId) || defaultNewsData[0];
        }
        if (!article) return;

        const modal = document.getElementById('article-reader-modal');
        if (!modal) {
            window.location.href = `noticias.html?article=${articleId}`;
            return;
        }

        clearTimeout(articleCloseTimeoutId);
        if (!modal.classList.contains('active')) {
            focusBeforeArticleModal = opener;
        }
        currentOpenArticle = article;
        const catEl = document.getElementById('modal-article-category');
        const dateEl = document.getElementById('modal-article-date');
        const titleEl = document.getElementById('modal-article-title');
        const authorEl = document.getElementById('modal-article-author');
        const timeEl = document.getElementById('modal-article-time');
        const imgEl = document.getElementById('modal-article-image');
        const bodyEl = document.getElementById('modal-article-body');

        if (catEl) catEl.textContent = article.category;
        if (dateEl) dateEl.textContent = article.dateFormatted;
        if (titleEl) titleEl.textContent = article.title;
        if (authorEl) authorEl.textContent = article.author;
        if (timeEl) timeEl.textContent = article.readTime;
        if (imgEl) imgEl.src = article.image;
        if (bodyEl) bodyEl.innerHTML = article.content;

        modal.classList.remove('hidden');
        modal.classList.add('active');
        modal.style.display = 'flex';
        modal.style.opacity = '1';
        modal.style.visibility = 'visible';
        modal.style.pointerEvents = 'auto';
        document.body.style.overflow = 'hidden';
        document.getElementById('close-article-modal').focus();
    };

    window.openArticleModal = openArticleModal;

    const closeArticleModal = () => {
        const modal = document.getElementById('article-reader-modal');
        if (!modal) return;
        modal.classList.remove('active');
        document.body.style.overflow = '';
        // News can be re-rendered while the modal is open; find its replacement opener.
        const replacementCard = Array.from(document.querySelectorAll('[data-id]'))
            .find(card => card.getAttribute('data-id') === currentOpenArticle?.id);
        const returnTarget = focusBeforeArticleModal?.isConnected
            ? focusBeforeArticleModal
            : replacementCard?.querySelector('a[href], button');
        if (returnTarget) returnTarget.focus();
        articleCloseTimeoutId = setTimeout(() => {
            modal.classList.add('hidden');
            modal.style.display = 'none';
        }, 300);
    };

    const articleModalControls = (modal) => Array.from(modal.querySelectorAll(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
    )).filter(control => control.tabIndex >= 0 && control.getClientRects().length > 0);

    document.addEventListener('keydown', (e) => {
        const modal = document.getElementById('article-reader-modal');
        // The existing lightbox handles its own keyboard controls above the news modal.
        if (!modal?.classList.contains('active') || lightbox?.classList.contains('active') || lightbox?.contains(e.target)) return;
        if (e.key === 'Escape') {
            e.preventDefault();
            closeArticleModal();
        } else if (e.key === 'Tab') {
            const controls = articleModalControls(modal);
            const first = controls[0];
            const last = controls[controls.length - 1];
            if (!first) return;
            const outside = !controls.includes(document.activeElement);
            if (e.shiftKey && (document.activeElement === first || outside)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (document.activeElement === last || outside)) {
                e.preventDefault();
                first.focus();
            }
        }
    });

    document.addEventListener('focusin', (e) => {
        const modal = document.getElementById('article-reader-modal');
        if (!modal?.classList.contains('active') || lightbox?.classList.contains('active')) return;
        // Keep the news overlay scroll lock when its nested lightbox returns focus.
        document.body.style.overflow = 'hidden';
        if (!modal.contains(e.target)) {
            document.getElementById('close-article-modal').focus();
        }
    });

    document.addEventListener('click', (e) => {
        const modal = document.getElementById('article-reader-modal');

        // WhatsApp Share Button Click Delegate
        const waShareBtn = e.target.closest('#modal-share-wa');
        if (waShareBtn) {
            e.preventDefault();
            e.stopPropagation();

            const slug = currentOpenArticle?.slug || currentOpenArticle?.id;
            if (!slug) return;
            const title = currentOpenArticle.title;
            // Match the canonical news route generated by build.js, even from a Home modal.
            const permalink = new URL(`/noticias/${encodeURIComponent(slug)}/`, 'https://www.samuraijkavalemana.cl').href;
            const messageText = `${title} — Dojo Samurai JKA Villa Alemana:\n${permalink}`;

            trackGA4Event('share_whatsapp', {
                placement: 'noticia_modal',
                content_type: 'noticia',
                content_slug: slug
            });

            const encodedText = encodeURIComponent(messageText);
            
            // Universal WhatsApp URL that works on Desktop & Mobile without popup blocking
            const waUrl = `https://api.whatsapp.com/send?text=${encodedText}`;

            const tempLink = document.createElement('a');
            tempLink.href = waUrl;
            tempLink.target = '_blank';
            tempLink.rel = 'noopener noreferrer';
            document.body.appendChild(tempLink);
            tempLink.click();
            document.body.removeChild(tempLink);
            return;
        }

        // Global News Card / Read More Button Click Delegate
        const isAnchorBtn = e.target.closest('a.news-read-more-btn, a[href^="/noticias/"]');
        if (isAnchorBtn) {
            // Allow natural browser navigation to static article page
            return;
        }

        const newsCardOrBtn = e.target.closest('button[data-id]');
        if (newsCardOrBtn && (!modal || !modal.classList.contains('active'))) {
            const articleId = newsCardOrBtn.getAttribute('data-id');
            if (articleId && articleId !== 'null' && articleId !== '') {
                e.preventDefault();
                e.stopPropagation();
                openArticleModal(articleId, newsCardOrBtn);
                return;
            }
        }
        
        // Article Modal Image Click -> Open Fullscreen Carousel
        if (modal && modal.classList.contains('active')) {
            const imgTarget = e.target.closest('#modal-article-image, .article-modal-body img');
            if (imgTarget) {
                e.stopPropagation();
                const modalImages = Array.from(modal.querySelectorAll('#modal-article-image, .article-modal-body img'))
                    .map(img => img.src)
                    .filter(src => src && src.length > 0 && !src.includes('jka_logo'));
                
                const clickedIndex = modalImages.indexOf(imgTarget.src);
                openLightboxWithImages(modalImages, clickedIndex !== -1 ? clickedIndex : 0);
                return;
            }

            if (e.target.id === 'close-article-modal' || e.target.id === 'modal-close-bottom' || e.target.closest('#close-article-modal') || e.target.closest('#modal-close-bottom')) {
                closeArticleModal();
            } else if (e.target === modal) {
                closeArticleModal();
            }
        }
    });

    // Render Homepage 3 Latest Articles
    const homeNewsContainer = document.getElementById('home-news-grid');
    const homeLeadPhoto = homeNewsContainer?.querySelector('[data-home-lead-photo]');
    const homeLeadId = homeLeadPhoto?.closest('[data-id]')?.dataset.id;
    const renderHomeNews = () => {
        if (!homeNewsContainer) return;
        if (allNewsArticles.length === 0) {
            homeNewsContainer.innerHTML = `
                <div class="news-no-results" style="grid-column: 1/-1; text-align: center; padding: 3rem 1.5rem; background: #f8fafc; border-radius: 16px; border: 1px dashed #cbd5e1;">
                    <span class="no-results-icon" style="font-size: 2.5rem; display: block; margin-bottom: 0.75rem;">📰</span>
                    <h3 style="color: #0f172a; margin-bottom: 0.5rem; font-size: 1.2rem; font-weight: 800;">Próximamente más novedades</h3>
                    <p style="color: #64748b; font-size: 0.95rem; margin: 0;">Pronto publicaremos los nuevos comunicados, fechas de exámenes y resultados de competencias.</p>
                </div>
            `;
        } else {
            const orderedNews = window.DojoNewsListing?.selectArticles(allNewsArticles) ?? allNewsArticles;
            const latestThree = orderedNews.slice(0, 3);
            homeNewsContainer.innerHTML = latestThree.map((art, idx) => createNewsCardHTML(art, idx)).join('');
            const featuredCard = homeNewsContainer.firstElementChild;
            if (homeLeadPhoto && featuredCard?.dataset.id === homeLeadId) {
                featuredCard.querySelector('.news-hero-img')?.replaceWith(homeLeadPhoto.cloneNode());
            }
        }
    };

    if (homeNewsContainer) {
        renderHomeNews();
        homeNewsContainer.addEventListener('click', (e) => {
            const btn = e.target.closest('[data-id]');
            if (btn) {
                const id = btn.getAttribute('data-id');
                const opener = e.target.closest('a[href], button') || btn.querySelector('a[href], button');
                openArticleModal(id, opener || document.activeElement);
            }
        });
    }

    // Render Full News Listing Page (/noticias)
    const noticiasGridContainer = listingGrid;
    const newsSearchInput = document.getElementById('news-search-input');
    const newsFilterBtns = document.querySelectorAll('.news-filter-btn');
    const newsResultsStatus = document.getElementById('news-results-status');
    const resultKey = articles => JSON.stringify(articles.map(article => article.slug || article.id));
    let activeCategory = 'all';
    let searchQuery = '';
    let renderedKey = resultKey(allNewsArticles);
    let announcedKey = renderedKey;
    let announcement;

    const filterAndRenderNoticias = () => {
        const filtered = listingApi.selectArticles(allNewsArticles, activeCategory, searchQuery);
        const key = resultKey(filtered);
        const hasPublishedArticles = allNewsArticles.length > 0;
        if (key !== renderedKey) {
            noticiasGridContainer.innerHTML = filtered.length
                ? listingApi.renderCards(filtered)
                : listingApi.renderEmptyState(hasPublishedArticles);
            renderedKey = key;
        }

        if (!newsResultsStatus) return;
        clearTimeout(announcement);
        if (key === announcedKey) return;
        const count = filtered.length;
        const queryContext = searchQuery ? ` para «${searchQuery}»` : '';
        const categoryContext = activeCategory === 'all' ? '' : ` en ${activeCategory}`;
        const context = queryContext + categoryContext;
        const message = count
            ? `${count} ${count === 1 ? 'noticia encontrada' : 'noticias encontradas'}${context}.`
            : `${listingApi.emptyTitle(hasPublishedArticles)}${hasPublishedArticles ? context : ''}.`;
        announcement = setTimeout(() => {
            newsResultsStatus.textContent = message;
            announcedKey = key;
        }, 300);
    };

    if (noticiasGridContainer) {
        if (newsSearchInput) {
            newsSearchInput.addEventListener('input', (e) => {
                searchQuery = e.target.value.trim().replace(/\s+/g, ' ');
                filterAndRenderNoticias();
            });
        }

        newsFilterBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                const category = btn.getAttribute('data-category');
                if (category === activeCategory) return;
                activeCategory = category;
                newsFilterBtns.forEach(button => {
                    const selected = button === btn;
                    button.classList.toggle('active', selected);
                    button.setAttribute('aria-pressed', String(selected));
                });
                filterAndRenderNoticias();
            });
        });

        noticiasGridContainer.addEventListener('click', (e) => {
            if (e.target.closest('a')) {
                // Allow natural anchor link navigation
                return;
            }
            const btn = e.target.closest('button[data-id]');
            if (btn) {
                const id = btn.getAttribute('data-id');
                openArticleModal(id, btn);
            }
        });

        // Check URL parameter for direct article auto-open (e.g. noticias.html?article=campeonato-zona-central-jka-2026)
        const urlParams = new URLSearchParams(window.location.search);
        const articleParam = urlParams.get('article') || urlParams.get('id');
        if (articleParam) {
            setTimeout(() => {
                openArticleModal(articleParam);
            }, 400);
        }
    }

    // The listing already has this build's complete public snapshot. Never let
    // an older network response or Home's legacy fallback replace those cards.
    if (noticiasGridContainer) return;

    // A direct fragment can move when the Home news cards finish loading.
    const fragmentId = window.location.hash.slice(1);
    const initialFragment = ['about', 'classes', 'planes', 'gallery', 'contact', 'location'].includes(fragmentId)
        ? document.getElementById(fragmentId)
        : null;
    const fragmentScroll = initialFragment && new AbortController();
    if (fragmentScroll) {
        const stop = () => fragmentScroll.abort();
        for (const event of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'hashchange']) {
            window.addEventListener(event, stop, { passive: true, signal: fragmentScroll.signal });
        }
    }

    const alignInitialFragment = () => {
        if (fragmentScroll.signal.aborted) return;
        fragmentScroll.abort();
        if (document.activeElement !== initialFragment || !initialFragment.matches(':target')) return;
        const margin = Number.parseFloat(getComputedStyle(initialFragment).scrollMarginTop);
        if (Math.abs(initialFragment.getBoundingClientRect().top - margin) > 1) {
            initialFragment.scrollIntoView({ block: 'start', behavior: 'instant' });
        }
    };

    fetch('data/noticias.json?v=' + Date.now())
        .then(res => {
            if (!res.ok) throw new Error('Noticias JSON offline');
            return res.json();
        })
        .then(data => {
            if (Array.isArray(data) && data.length > 0) {
                allNewsArticles = data;
                renderHomeNews();
            }
        })
        .catch(err => {
            console.log('Using pre-bundled news articles data.');
        })
        .finally(() => {
            if (!fragmentScroll) return;
            const afterLayout = () => window.requestAnimationFrame(alignInitialFragment);
            if (document.readyState === 'complete') afterLayout();
            else window.addEventListener('load', afterLayout, { once: true });
        });
});
