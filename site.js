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
  var all = function (sel, el) { return [].slice.call((el || document).querySelectorAll(sel)); };
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var items = [], pics = [], fast = [], H = 0, raf = 0, last = 0, lastY = 0, speed = 0;
  var svc = document.querySelector('.svc');

  var bar = document.createElement('div');
  bar.className = 'bar'; document.body.appendChild(bar);

  // The strip needs a second and third set of bars to stay full on wide screens (before lang.js reads the page)
  all('.strip .row').forEach(function (row) { var set = row.innerHTML; row.innerHTML = set + set + set; });

  var pick = function (sel, cls, span, tune) {
    all(sel).forEach(function (el, i) { el.classList.add(cls); var o = { el: el, span: span, late: 0, nth: i }; if (tune) tune(o, el, i); items.push(o); });
  };
  var css = function (el, name, v) { el.style.setProperty(name, v); };
  pick('section .big', 'words', .5);
  pick('.how, .about .mid, .contact .mid, .part .mid', 'words', .45);
  pick('.job', 'rise', .58, function (o, el, i) { css(el, '--tilt', [-7, -12, 12, 7][i % 4] + 'deg'); css(el, '--dx', ['0px', '-22vw', '22vw', '0px'][i % 4]); });
  pick('.svc .item', 'rise', .36, function (o, el, i) { css(el, '--tilt', [-12, 9, 14][i % 3] + 'deg'); css(el, '--dx', ['-12vw', '0px', '12vw'][i % 3]); });
  pick('.about .photo', 'rise', .55, function (o, el) { css(el, '--tilt', '-14deg'); css(el, '--dx', '-14vw'); });
  pick('.view, .next', 'rise', .5, function (o, el, i) { css(el, '--tilt', (i % 2 ? 5 : -5) + 'deg'); });
  pick('.part li', 'rise', .32, function (o, el) { css(el, '--go', '60px'); css(el, '--dx', '60px'); });
  all('.thumb, .view, .strip').forEach(function (el) { pics.push({ el: el }); });
  fast = all('.job, .strip .tilt, .strip .row').map(function (el) { return { el: el, v: 0 }; });

  // Headlines and key sentences move word by word. The original text nodes are kept, because lang.js writes into them.
  var split = function () {
    all('.words, h1').forEach(function (el) {
      if (!el.querySelector('.w')) el.kept = [].slice.call(el.childNodes);
      var n = 0;
      var copy = function (node) {
        if (node.nodeType !== 3) { var c = node.cloneNode(false); [].forEach.call(node.childNodes, function (k) { c.appendChild(copy(k)); }); return c; }
        var out = document.createDocumentFragment();
        node.nodeValue.split(/(\s+)/).forEach(function (part) {
          if (!part.trim()) { out.appendChild(document.createTextNode(part)); return; }
          var w = document.createElement('span'); w.className = 'w'; w.textContent = part; css(w, '--i', n++); out.appendChild(w);
        });
        return out;
      };
      var made = el.kept.map(copy);
      el.textContent = ''; made.forEach(function (m) { el.appendChild(m); });
      css(el, '--n', n - 1);
    });
  };

  // offsetTop ignores the transforms above, so the measurement never chases itself
  var topOf = function (el) { var y = 0; while (el) { y += el.offsetTop; el = el.offsetParent; } return y; };
  var clamp = function (x, a, b) { return Math.min(b, Math.max(a, x)); };
  var tallest = 0;
  var measure = function () {
    H = innerHeight;
    if (svc) {   // hold the services still only when all of it fits on the screen
      svc.classList.remove('pin');
      var wrap = svc.querySelector('.wrap');
      svc.classList.toggle('pin', root.classList.contains('anim') && wrap.offsetHeight < H - 68 - 40);
    }
    var max = root.scrollHeight - H, pinned = svc && svc.classList.contains('pin');
    tallest = max;
    items.forEach(function (o) {
      if (pinned && svc.contains(o.el)) {
        var base = topOf(svc) - 0, D = svc.offsetHeight - H, is = o.el.classList;
        o.from = base + (is.contains('big') ? -H * .7 : is.contains('how') ? D * .58 : o.nth ? D * (o.nth * .22 - .16) : -H * .35);
        o.to = base + (is.contains('big') ? -H * .15 : is.contains('how') ? D * .92 : o.nth ? D * (o.nth * .22 + .16) : D * .1);
        return;
      }
      var y = topOf(o.el);
      o.to = Math.min(y - H * (.96 - o.span), max - 8);   // blocks near the page end still finish
      o.from = Math.min(y - H * .96, o.to - H * .25);
    });
    fast.forEach(function (o) { var b = o.el.closest('.job, .strip'); o.top = topOf(b); o.end = o.top + b.offsetHeight; });
    pics.forEach(function (o) { o.mid = topOf(o.el) + o.el.offsetHeight / 2; });
    kick();
  };
  var step = function (ms) {
    raf = 0;
    if (!root.classList.contains('anim')) return;
    var dt = Math.min(100, ms - last || 16), k = 1 - Math.exp(-dt / 100), y = scrollY, busy = false; last = ms;
    var glide = function (o, name, goal) {
      if (o.now === undefined) o.now = goal;
      if (o.now === goal && o.set) return;
      o.now += (goal - o.now) * k;
      if (Math.abs(goal - o.now) < .002) o.now = goal; else busy = true;
      css(o.el, name, o.now.toFixed(4)); o.set = true;
    };
    items.forEach(function (o) { var t = clamp((y - o.from) / (o.to - o.from), 0, 1); glide(o, '--p', 1 - (1 - t) * (1 - t)); });
    pics.forEach(function (o) { glide(o, '--q', clamp((o.mid - y - H / 2) / H, -1, 1)); });
    bar.style.transform = 'scaleX(' + clamp(y / tallest, 0, 1).toFixed(4) + ')';
    
    speed += (clamp((y - lastY) / dt / 4, -1, 1) - speed) * (1 - Math.exp(-dt / 120)); lastY = y;
    if (Math.abs(speed) < .004) speed = 0; else busy = true;
    fast.forEach(function (o) {   // only what is on screen
      var v = o.end > y && o.top < y + H ? +speed.toFixed(2) : 0;
      if (v !== o.v) { o.v = v; css(o.el, '--v', v); }
    });
    if (busy) kick();
  };
  var kick = function () { if (!raf) raf = requestAnimationFrame(step); };
  var motion = function () { root.classList.toggle('anim', !calm.matches); lastY = scrollY; measure(); };
  var start = function () {
    split(); motion();
    new MutationObserver(function () { split(); measure(); }).observe(root, { attributes: true, attributeFilter: ['lang'] });
    // Fonts, images and window size all change the height; the pin itself does too, so only react to width and content
    if (document.fonts) document.fonts.ready.then(measure);
  };
  document.addEventListener('DOMContentLoaded', start);   // after lang.js, which listens first
  if (calm.addEventListener) calm.addEventListener('change', motion);
  addEventListener('scroll', kick, { passive: true });
  // The held services section makes the page taller after the browser has already jumped to a #link: jump again
  var touched = false;
  ['wheel', 'touchstart', 'keydown', 'pointerdown'].forEach(function (n) { addEventListener(n, function () { touched = true; }, { once: true, passive: true }); });
  addEventListener('load', function () {
    measure();
    var aim = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (aim && !touched) aim.scrollIntoView({ behavior: 'instant' });
  });
  var width = innerWidth;
  addEventListener('resize', function () {   // a phone's address bar sliding away is not a new layout
    if (innerWidth === width && Math.abs(innerHeight - H) < 130 && matchMedia('(pointer: coarse)').matches) return;
    width = innerWidth; measure();
  });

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
