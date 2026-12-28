/* Shared behaviour: phone menu, staggered reveal, WhatsApp click feedback. */
(function () {
  var root = document.documentElement;

  // Phone menu
  var menu = document.getElementById('mobileMenu'), burger = document.getElementById('burger'), close = document.getElementById('burgerClose');
  if (menu && burger) {
    var toggle = function (open) {
      menu.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
      (open ? close : burger).focus({ preventScroll: true });
    };
    burger.addEventListener('click', function () { toggle(true); });
    close.addEventListener('click', function () { toggle(false); });
    menu.addEventListener('click', function (e) { if (e.target.closest('.mm-links a')) toggle(false); });
    addEventListener('keydown', function (e) { if (e.key === 'Escape' && menu.classList.contains('open')) toggle(false); });
    addEventListener('resize', function () { if (innerWidth > 820 && menu.classList.contains('open')) toggle(false); });
  }

  // Reveal once, when the block scrolls into view. Without IntersectionObserver, or with reduced motion, everything stays visible.
  var blocks = document.querySelectorAll('.reveal');
  if (blocks.length && 'IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    root.classList.add('anim');
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting || e.boundingClientRect.top < 0) { e.target.classList.add('in'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    blocks.forEach(function (b) { io.observe(b); });
  }

  // Confirm the click while WhatsApp opens
  document.querySelectorAll('[data-wa]').forEach(function (a) {
    var t = a.querySelector('span'), timer;
    a.addEventListener('click', function () {
      if (timer) return;
      var was = t.textContent;
      a.style.minWidth = a.getBoundingClientRect().width + 'px';
      t.textContent = root.lang === 'id' ? 'Membuka…' : 'Opening…';
      timer = setTimeout(function () { t.textContent = was; a.style.minWidth = ''; timer = 0; }, 1600);
    });
  });
})();
