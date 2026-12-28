/* Homepage hero. Plain WebGL, no library.
   Every table cell gets one card. Scrolling moves the cards from a messy pile into their cells.
   Without WebGL, on very short screens, or with reduced motion, the finished table is shown instead. */
(function () {
  var hero = document.querySelector('.hero');
  var body = document.getElementById('recapBody');
  if (!hero || !body) return;
  var root = document.documentElement;
  var isID = function () { return root.lang === 'id'; };

  // Sample week. Plain number = clock-in time; o = overtime hours, l = leave, x = day off. Names are made up.
  var WEEK = [
    ['Budi', '07.48', '07.51', 'o2', '07.46', '07.50', 'x', '07.49'],
    ['Sari', '07.52', '07.49', '07.53', 'l', '07.47', '07.51', 'x'],
    ['Agus', '07.45', 'o3', '07.50', '07.52', '07.48', '07.46', 'x'],
    ['Dewi', 'x', '07.50', '07.47', '07.49', 'o2', '07.53', '07.51'],
    ['Joko', '07.51', '07.46', 'l', '07.48', '07.52', 'x', '07.47'],
    ['Rina', '07.49', '07.53', '07.51', 'x', '07.45', 'o2', '07.50']
  ];
  var KIND = { o: 'ot', l: 'leave', x: 'off' };
  var short = function (v) {
    if (v[0] === 'o') return '+' + v[1] + (isID() ? 'j' : 'h');
    if (v === 'l') return isID() ? 'Izin' : 'Leave';
    if (v === 'x') return isID() ? 'Libur' : 'Off';
    return v;
  };
  var long = function (v) {
    if (v[0] === 'o') return isID() ? 'Lembur ' + v[1] + ' jam' : 'Overtime ' + v[1] + 'h';
    if (v === 'l') return isID() ? 'Izin sakit' : 'Sick leave';
    if (v === 'x') return isID() ? 'Libur' : 'Day off';
    return (isID() ? 'Masuk ' : 'In ') + v;
  };

  var cells = [];
  WEEK.forEach(function (row, r) {
    var tr = body.insertRow();
    if (r > 4) tr.className = 'extra';
    var th = document.createElement('th');
    th.scope = 'row'; th.textContent = row[0]; tr.appendChild(th);
    row.slice(1).forEach(function (v, c) {
      var td = tr.insertCell();
      td.className = (KIND[v[0]] || '') + (c > 4 ? ' wkend' : '');
      cells.push({ td: td, v: v, col: c });
    });
  });
  var label = function () { cells.forEach(function (c) { c.td.textContent = short(c.v); }); };
  label();

  // Buttons: confirm the click while WhatsApp opens
  document.querySelectorAll('[data-wa]').forEach(function (a) {
    var t = a.querySelector('span'), timer;
    a.addEventListener('click', function () {
      if (timer) return;
      var was = t.textContent;
      a.style.minWidth = a.getBoundingClientRect().width + 'px';
      t.textContent = isID() ? 'Membuka…' : 'Opening…';
      timer = setTimeout(function () { t.textContent = was; a.style.minWidth = ''; timer = 0; }, 1600);
    });
  });

  /* ── WebGL ── */
  var stage = hero.querySelector('.stage'), canvas = hero.querySelector('canvas'), copy = hero.querySelector('.hero-copy');
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  var relabelOnly = function () { new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ['lang'] }); };
  if (!gl) { relabelOnly(); return; }

  var VS = 'attribute vec2 a;uniform vec2 res,pos,size;uniform float rot;varying vec2 p;' +
    'void main(){p=a*(size+4.);float c=cos(rot),s=sin(rot);vec2 q=pos+vec2(p.x*c-p.y*s,p.x*s+p.y*c);' +
    'gl_Position=vec4(q.x/res.x*2.-1.,1.-q.y/res.y*2.,0.,1.);}';
  var FS = 'precision highp float;varying vec2 p;uniform vec2 size,slot,grid,cardAt,cellAt;uniform float rad,t,px;' +
    'uniform vec3 fill,ink;uniform sampler2D tex;' +
    'float word(vec2 at){vec2 q=p/slot+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;return texture2D(tex,(at+q)/grid).a;}' +
    'void main(){vec2 d=abs(p)-size*.5+rad;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-rad;' +
    'float in_=clamp(.5-e/px,0.,1.);float edge=clamp(.5+(e+1.2)/px,0.,1.)*(1.-t)*.3;' +
    'float w=max(word(cardAt)*(1.-smoothstep(.45,.75,t)),word(cellAt)*smoothstep(.7,1.,t));' +
    'vec3 c=mix(mix(fill,vec3(.09,.075,.04),edge),ink,w);gl_FragColor=vec4(c*in_,in_);}';
  var U = {}, tex;
  var setup = function () {
    var prog = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(function (s) {
      var sh = gl.createShader(s[0]); gl.shaderSource(sh, s[1]); gl.compileShader(sh); gl.attachShader(prog, sh);
    });
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-.5, -.5, .5, -.5, -.5, .5, .5, .5]), gl.STATIC_DRAW);
    var a = gl.getAttribLocation(prog, 'a');
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    ['res', 'pos', 'size', 'rot', 'slot', 'grid', 'cardAt', 'cellAt', 'rad', 't', 'px', 'fill', 'ink'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
      .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    return true;
  };
  if (!setup()) { relabelOnly(); return; }

  var INK = [.09, .075, .04], GOLD = [.91, .702, .251];
  var LOOK = { '': [[1, 1, 1], INK], ot: [INK, GOLD], leave: [[.976, .89, .686], INK], off: [[.796, .596, .188], INK] };
  // Fixed pseudo-random numbers, so the pile looks the same on every visit
  var rnd = function (i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var SLOT = [150, 34], COLS = 8, dpr = 1, W = 0, H = 0, cards = [];

  var drawWords = function () {
    var c = document.createElement('canvas'), x = c.getContext('2d'), rows = Math.ceil(cards.length * 2 / COLS);
    c.width = SLOT[0] * COLS * dpr; c.height = SLOT[1] * rows * dpr;
    x.scale(dpr, dpr); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.font = '600 17px Archivo, "Helvetica Neue", Arial, sans-serif';
    if ('fontStretch' in x) x.fontStretch = 'semi-condensed';
    cards.forEach(function (k, i) {
      [long(k.v), short(k.v)].forEach(function (s, j) {
        var n = i * 2 + j; k.at[j] = [n % COLS, Math.floor(n / COLS)];
        x.fillText(s, (k.at[j][0] + .5) * SLOT[0], (k.at[j][1] + .5) * SLOT[1] + 1);
        if (!j) k.w = x.measureText(s).width + 34;
      });
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.uniform2f(U.grid, COLS, rows); gl.uniform2f(U.slot, SLOT[0], SLOT[1]);
  };

  var layout = function () {
    var s = stage.getBoundingClientRect(), t = copy.getBoundingClientRect();
    W = s.width; H = s.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, W, H); gl.uniform1f(U.px, 1 / dpr);
    var wide = W > 900;
    // Free area for the pile: right of the text on desktop, under it on phones
    var L = wide ? t.right - s.left + 84 : 40, T = wide ? 100 : t.bottom - s.top + 46, R = wide ? W + 10 : W - 40, B = H - 14;
    cards = cells.filter(function (c) { return c.td.offsetWidth; });
    var n = cards.length, nx = Math.max(2, Math.round(Math.sqrt(n * (R - L) / (B - T) / 2.4))), ny = Math.ceil(n / nx);
    cards.map(function (c, i) { return [rnd(i, 1), c]; }).sort(function (a, b) { return a[0] - b[0]; }).forEach(function (pair, i) {
      var c = pair[1], r = c.td.getBoundingClientRect();
      c.x1 = r.left - s.left + r.width / 2; c.y1 = r.top - s.top + r.height / 2; c.w1 = r.width; c.h1 = r.height;
      c.x0 = L + ((i % nx) + .5 + (rnd(i, 2) - .5) * .9) / nx * (R - L);
      c.y0 = T + (Math.floor(i / nx) + .5 + (rnd(i, 3) - .5) * .9) / ny * (B - T);
      c.r0 = (rnd(i, 4) - .5) * 1.1; c.ph = rnd(i, 5) * 6.28; c.delay = c.col * .05 + rnd(i, 6) * .12; c.at = [];
    });
    drawWords();
  };

  var ease = function (x) { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var goal = function () { var r = hero.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / ((r.height - H) * .82 || 1))); };
  var now = 0, mx = -999, my = -999, raf = 0, last = 0, seen = true;

  var frame = function (ms) {
    raf = 0;
    if (!hero.classList.contains('live')) return;
    var dt = Math.min(100, ms - last || 16); last = ms;
    var k = 1 - Math.exp(-dt / 95), j = 1 - Math.exp(-dt / 110);   // same speed on 60 Hz, 120 Hz and slow phones
    var g = goal(); now += (g - now) * k; if (Math.abs(g - now) < .0008) now = g;
    hero.style.setProperty('--tidy', ease((now - .7) / .25).toFixed(3));
    hero.classList.toggle('tidy', now > .62);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    cards.forEach(function (c) {
      var t = ease((now - c.delay) / .55), m = 1 - t;
      var x = c.x0 + (c.x1 - c.x0) * t + Math.sin(ms / 1500 + c.ph) * 4 * m, y = c.y0 + (c.y1 - c.y0) * t + Math.cos(ms / 1700 + c.ph) * 5 * m;
      var dx = x - mx, dy = y - my, d = Math.sqrt(dx * dx + dy * dy) || 1, push = Math.max(0, 1 - d / 150) * 34 * m;
      c.px = (c.px || 0) + (dx / d * push - (c.px || 0)) * j; c.py = (c.py || 0) + (dy / d * push - (c.py || 0)) * j;
      var look = LOOK[KIND[c.v[0]] || ''];
      gl.uniform2f(U.pos, x + c.px, y + c.py);
      gl.uniform2f(U.size, c.w + (c.w1 - c.w) * t, 46 + (c.h1 - 46) * t);
      gl.uniform1f(U.rot, c.r0 * m); gl.uniform1f(U.rad, 12 - 4 * t); gl.uniform1f(U.t, t);
      gl.uniform2f(U.cardAt, c.at[0][0], c.at[0][1]); gl.uniform2f(U.cellAt, c.at[1][0], c.at[1][1]);
      gl.uniform3fv(U.fill, look[0]); gl.uniform3fv(U.ink, look[1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    if (seen && !(now === 1 && g === 1)) kick();   // finished table needs no more frames
  };
  var kick = function () { if (!raf && seen) raf = requestAnimationFrame(frame); };

  var lost = false;
  var mode = function () {
    var on = !calm.matches && !lost && innerHeight >= 540;
    hero.classList.toggle('live', on);
    // The table must fit under the text without being cut or covered by the language switch
    var room = stage.getBoundingClientRect().bottom - body.getBoundingClientRect().bottom;
    if (on && room < (innerWidth > 820 ? 16 : 60)) { on = false; hero.classList.remove('live'); }
    if (on) { layout(); now = goal(); kick(); }
  };
  mode();
  if (document.fonts) {
    // Canvas text does not trigger a font download by itself
    document.fonts.load('600 17px Archivo').then(mode, mode);
    document.fonts.ready.then(mode);
  }
  addEventListener('resize', mode);
  if (calm.addEventListener) calm.addEventListener('change', mode);
  addEventListener('scroll', kick, { passive: true });
  stage.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    var r = stage.getBoundingClientRect(); mx = e.clientX - r.left; my = e.clientY - r.top;
  });
  stage.addEventListener('pointerleave', function () { mx = my = -999; });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; mode(); });
  canvas.addEventListener('webglcontextrestored', function () { lost = !setup(); mode(); });
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; kick(); }).observe(hero);
  new MutationObserver(function () { label(); mode(); }).observe(root, { attributes: true, attributeFilter: ['lang'] });
})();
