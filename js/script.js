/* ============================================================
   AI ENGINEERING MASTERCLASS — SCRIPT
   Vanilla JS only. Each feature is a self-contained IIFE.
   ============================================================= */

document.addEventListener('DOMContentLoaded', () => {

  /* ------------------------------------------------------------
     1. MOBILE MENU TOGGLE
  ------------------------------------------------------------- */
  (function mobileMenu() {
    const burger = document.getElementById('burgerBtn');
    const links = document.getElementById('navLinks');
    if (!burger || !links) return;

    burger.addEventListener('click', () => {
      const isOpen = links.classList.toggle('is-open');
      burger.setAttribute('aria-expanded', String(isOpen));
    });

    links.querySelectorAll('a').forEach(link => {
      link.addEventListener('click', () => {
        links.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
      });
    });
  })();

  /* ------------------------------------------------------------
     2. CURRICULUM ACCORDION
     Only one module open at a time.
  ------------------------------------------------------------- */
  (function accordion() {
    const group = document.getElementById('curriculumAccordion');
    if (!group) return;

    const triggers = group.querySelectorAll('.accordion__trigger');

    triggers.forEach(trigger => {
      trigger.addEventListener('click', () => {
        const panel = trigger.nextElementSibling;
        const isOpen = trigger.getAttribute('aria-expanded') === 'true';

        triggers.forEach(other => {
          if (other !== trigger) {
            other.setAttribute('aria-expanded', 'false');
            other.nextElementSibling.style.maxHeight = null;
          }
        });

        trigger.setAttribute('aria-expanded', String(!isOpen));
        panel.style.maxHeight = isOpen ? null : panel.scrollHeight + 'px';
      });
    });
  })();

  /* ------------------------------------------------------------
     3. TESTIMONIAL CAROUSEL (auto-sliding, with dots)
  ------------------------------------------------------------- */
  (function testimonialCarousel() {
    const track = document.getElementById('testiTrack');
    const dotsContainer = document.getElementById('testiDots');
    if (!track || !dotsContainer) return;

    const slides = Array.from(track.children);
    let current = 0;
    let timer = null;
    const AUTOPLAY_MS = 4500;

    slides.forEach((_, i) => {
      const dot = document.createElement('button');
      dot.setAttribute('aria-label', `Go to testimonial ${i + 1}`);
      if (i === 0) dot.classList.add('is-active');
      dot.addEventListener('click', () => goTo(i, true));
      dotsContainer.appendChild(dot);
    });
    const dots = Array.from(dotsContainer.children);

    function render() {
      track.style.transform = `translateX(-${current * 100}%)`;
      dots.forEach((dot, i) => dot.classList.toggle('is-active', i === current));
    }

    function goTo(index, userInitiated) {
      current = (index + slides.length) % slides.length;
      render();
      if (userInitiated) restart();
    }

    function next() { goTo(current + 1); }

    function restart() {
      clearInterval(timer);
      timer = setInterval(next, AUTOPLAY_MS);
    }

    const card = track.closest('.testi-card');
    card.addEventListener('mouseenter', () => clearInterval(timer));
    card.addEventListener('mouseleave', restart);

    render();
    restart();
  })();

  /* ------------------------------------------------------------
     4. BUTTON RIPPLE MICRO-INTERACTION
  ------------------------------------------------------------- */
  (function buttonRipple() {
    document.querySelectorAll('.ripple').forEach(btn => {
      btn.addEventListener('click', function (e) {
        const rect = btn.getBoundingClientRect();
        const span = document.createElement('span');
        const size = Math.max(rect.width, rect.height);

        span.className = 'ripple-span';
        span.style.width = span.style.height = size + 'px';
        span.style.left = (e.clientX - rect.left - size / 2) + 'px';
        span.style.top = (e.clientY - rect.top - size / 2) + 'px';

        btn.appendChild(span);
        span.addEventListener('animationend', () => span.remove());
      });
    });
  })();

  /* ------------------------------------------------------------
     5. BACK TO TOP BUTTON
  ------------------------------------------------------------- */
  (function backToTop() {
    const btn = document.getElementById('backToTop');
    if (!btn) return;

    window.addEventListener('scroll', () => {
      btn.hidden = window.scrollY < 500;
    }, { passive: true });

    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  })();

  /* ------------------------------------------------------------
     6. SMOOTH SCROLL WITH STICKY-NAV OFFSET
  ------------------------------------------------------------- */
  (function smoothScrollOffset() {
    const navbar = document.getElementById('navbar');
    document.querySelectorAll('a[href^="#"]').forEach(link => {
      link.addEventListener('click', (e) => {
        const targetId = link.getAttribute('href');
        if (targetId.length <= 1) return;
        const target = document.querySelector(targetId);
        if (!target) return;

        e.preventDefault();
        const navHeight = navbar ? navbar.offsetHeight : 0;
        const top = target.getBoundingClientRect().top + window.scrollY - navHeight - 12;
        window.scrollTo({ top, behavior: 'smooth' });
      });
    });
  })();

});
