/* Shared behaviour: phone menu, scroll-linked motion, WhatsApp click feedback. */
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

  // Scroll-linked motion: blocks move with the scroll, forwards and backwards. CSS does the drawing (see "Motion" in site.css).
  // Without JavaScript or with reduced motion nothing is hidden or moved.
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var items = [], H = 0, raf = 0, last = 0;
  var pick = function (sel, cls, fn) { document.querySelectorAll(sel).forEach(function (el, i) { el.classList.add(cls); items.push(fn(el, i)); }); };
  var TILT = [-3, 5, -5, 3];
  pick('section .big, .how, .about .mid, .contact .mid', 'sweep', function (el) { return { el: el, late: el.matches('.how') ? .16 : 0, span: .42 }; });
  pick('.job, .svc .item, .about .photo, .view, .next', 'rise', function (el, i) {
    if (el.matches('.job')) el.style.setProperty('--tilt', TILT[i % 4] + 'deg');
    if (el.matches('.item')) el.style.setProperty('--tilt', [-4, 2, 5][i % 3] + 'deg');
    return { el: el, late: el.matches('.item') ? [].indexOf.call(el.parentNode.querySelectorAll('.item'), el) * .07 : 0, span: el.matches('.item') ? .3 : .5 };
  });
  var pics = [].map.call(document.querySelectorAll('.thumb, .view'), function (el) { return { el: el }; });
  // offsetTop ignores the transforms above, so the measurement never chases itself
  var topOf = function (el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; };
  var measure = function () {
    H = innerHeight;
    var max = root.scrollHeight - H;
    items.forEach(function (o) {
      o.to = Math.min(topOf(o.el) - H * (.94 - o.span - o.late), max - 8);   // blocks near the page end still finish
      o.from = Math.min(topOf(o.el) - H * (.94 - o.late), o.to - H * .2);
    });
    pics.forEach(function (o) { o.mid = topOf(o.el) + o.el.offsetHeight / 2; });
    kick();
  };
  var step = function (ms) {
    raf = 0;
    if (!root.classList.contains('anim')) return;
    var k = 1 - Math.exp(-Math.min(100, ms - last || 16) / 90), y = scrollY, busy = false; last = ms;
    var glide = function (o, name, goal) {
      if (o.now === undefined) o.now = goal;
      if (o.now === goal && o.set) return;
      o.now += (goal - o.now) * k;
      if (Math.abs(goal - o.now) < .002) o.now = goal; else busy = true;
      o.el.style.setProperty(name, o.now.toFixed(4)); o.set = true;
    };
    items.forEach(function (o) { var t = Math.min(1, Math.max(0, (y - o.from) / (o.to - o.from))); glide(o, '--p', 1 - (1 - t) * (1 - t)); });
    pics.forEach(function (o) { glide(o, '--q', Math.min(1, Math.max(-1, (o.mid - y - H / 2) / H))); });
    if (busy) kick();
  };
  var kick = function () { if (!raf) raf = requestAnimationFrame(step); };
  var motion = function () { root.classList.toggle('anim', !calm.matches); measure(); };
  motion();
  if (calm.addEventListener) calm.addEventListener('change', motion);
  addEventListener('scroll', kick, { passive: true });
  addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body); else addEventListener('resize', measure);   // fonts, language and window size all change the height
  addEventListener('resize', measure);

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
