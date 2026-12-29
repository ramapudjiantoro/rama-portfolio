/* Homepage hero. Plain WebGL, no library.
   Every bar in the week gets one card. The cards drop in, lie in a messy pile, can be pushed or
   thrown with the pointer, and scrolling spins them into the week.
   Without WebGL, on very short screens, or with reduced motion, the finished table is shown instead. */
(function () {
  var hero = document.querySelector('.hero');
  var body = document.getElementById('recapBody');
  if (!hero || !body) return;
  var root = document.documentElement;
  var isID = function () { return root.lang === 'id'; };

  // Sample week, names are made up. Every bar is one card in the pile.
  // [days, colour, card text, bar text, short bar text, [x, y, tilt] in the pile, stacking order in the pile]. Texts are [Indonesian, English].
  var OK = ['Tepat waktu', 'On time'], OK_ = ['Hadir', 'On time'], SICK = ['Izin sakit', 'Sick leave'], SICK_ = ['Sakit', 'Sick'], OFF = ['Libur', 'Day off'];
  var late = function (n) { return [[ 'Telat ' + n + ' menit', n + ' minutes late'], ['Telat ' + n + "'", 'Late ' + n + "'"], ['+' + n + "'", '+' + n + "'"]]; };
  var L10 = late(10), L15 = late(15), L5 = late(5);
  var WEEK = [
    ['Raihan', [3, 'here', OK, OK, OK_, [.78, .02, .13], 2],
               [1, 'late', L10[0], L10[1], L10[2], [.22, .98, .13], 1],
               [1, 'leave', ['Cuti', 'Annual leave'], ['Cuti', 'Leave'], ['Cuti', 'PTO'], [.08, .55, .17], 8]],
    ['Nabila', [2, 'leave', ['Acara keluarga', 'Family event'], ['Acara keluarga', 'Family event'], ['Keluarga', 'Family'], [.8, .23, .14], 5],
               [2, 'here', OK, OK, OK_, [.03, .3, .24], 3],
               [1, 'late', L15[0], L15[1], L15[2], [.34, .38, -.2], 4]],
    ['Aldo', [2, 'leave', ['Ngonser', 'Concert'], ['Ngonser', 'Concert'], ['Ngonser', 'Concert'], [.62, .5, -.22], 7],
             [3, 'extra-time', ['Lembur', 'Overtime'], ['Lembur', 'Overtime'], ['Lembur', 'Overtime'], [.95, .63, .16], 11]],
    ['Zahra', [3, 'leave', ['Nggak enak badan', 'Not feeling well'], SICK, SICK_, [.2, .1, -.16], 0],
              [2, 'here', OK, OK, OK_, [.97, .42, -.3], 6]],
    ['Daffa', [2, 'off', OFF, OFF, OFF, [.36, .62, -.1], 9],
              [3, 'leave', ['Saudara nikahan', 'Cousin\'s wedding'], ['Saudara nikahan', 'Cousin\'s wedding'], ['Nikahan', 'Wedding'], [.56, .73, -.07], 10]],
    ['Salsa', [1, 'late', L5[0], L5[1], L5[2], [.02, .79, -.24], 13],
              [3, 'leave', SICK, SICK, SICK_, [.62, 1, -.12], 14],
              [1, 'off', ['Pulang kampung', 'Visiting home'], OFF, OFF, [1, .88, .17], 12]]
  ];
  var say = function (pair) { return pair[isID() ? 0 : 1]; };

  var cells = [];
  WEEK.forEach(function (row, r) {
    var tr = body.insertRow();
    if (r > 4) tr.className = 'extra';
    var th = document.createElement('th');
    th.scope = 'row'; th.textContent = row[0]; tr.appendChild(th);
    row.slice(1).forEach(function (bar) {
      var td = tr.insertCell();
      td.colSpan = bar[0];
      td.className = bar[1] + (bar[0] === 1 ? ' one' : '');
      var a = td.appendChild(document.createElement('span')), b = td.appendChild(document.createElement('span'));
      a.className = 'roomy'; b.className = 'tight';
      cells.push({ td: td, a: a, b: b, bar: bar, row: r });
    });
  });
  var label = function () {
    cells.forEach(function (c) { c.a.textContent = say(c.bar[3]); c.b.textContent = say(c.bar[4]); });
  };
  label();

  /* ── WebGL ── */
  var stage = hero.querySelector('.stage'), canvas = hero.querySelector('canvas'), copy = hero.querySelector('.hero-copy');
  var calm = matchMedia('(prefers-reduced-motion: reduce)');
  var gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  var relabelOnly = function () { new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ['lang'] }); };
  if (!gl) { relabelOnly(); return; }

  var VS = 'attribute vec2 a;uniform vec2 res,pos,size;uniform float rot,zoom;varying vec2 p;' +
    'void main(){p=a*(size+90.);float c=cos(rot),s=sin(rot);vec2 q=pos+vec2(p.x*c-p.y*s,p.x*s+p.y*c)*zoom;' +
    'gl_Position=vec4(q.x/res.x*2.-1.,1.-q.y/res.y*2.,0.,1.);}';
  var FS = 'precision highp float;varying vec2 p;uniform vec2 size,slot,grid,cardAt,cellAt;uniform float rad,t,px,left,lift;' +
    'uniform vec3 fill,ink;uniform sampler2D tex;' +
    'float word(vec2 at,float x){vec2 q=(p-vec2(x,0.))/slot+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 0.;return texture2D(tex,(at+q)/grid).a;}' +
    'void main(){vec2 d=abs(p)-size*.5+rad;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-rad;' +
    'float in_=clamp(.5-e/px,0.,1.);' +
    'float w=max(word(cardAt,0.)*(1.-smoothstep(.12,.36,t)),word(cellAt,left)*smoothstep(.36,.62,t));' +
    'vec3 c=mix(fill,ink,w);float sh=lift*.5*pow(clamp(1.-e/40.,0.,1.),2.)*(1.-in_);gl_FragColor=vec4(c*in_,in_+sh);}';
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
    ['res', 'pos', 'size', 'rot', 'slot', 'grid', 'cardAt', 'cellAt', 'rad', 't', 'px', 'left', 'fill', 'ink', 'zoom', 'lift'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]
      .forEach(function (x) { gl.texParameteri(gl.TEXTURE_2D, x[0], x[1]); });
    return true;
  };
  if (!setup()) { relabelOnly(); return; }

  // Fixed pseudo-random numbers, so the pile looks the same on every visit
  var rnd = function (i, k) { var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var SLOT = [420, 44], COLS = 4, big = 26, dpr = 1, W = 0, H = 0, cards = [];

  var drawWords = function () {
    var c = document.createElement('canvas'), x = c.getContext('2d'), rows = Math.ceil(cards.length * 2 / COLS);
    c.width = SLOT[0] * COLS * dpr; c.height = SLOT[1] * rows * dpr;
    x.scale(dpr, dpr); x.textAlign = 'center'; x.textBaseline = 'middle';
    var small = W <= 900;
    cards.forEach(function (k, i) {
      [say(k.bar[2]), say(k.bar[small ? 4 : 3])].forEach(function (s, j) {
        var n = i * 2 + j; k.at[j] = [n % COLS, Math.floor(n / COLS)];
        x.font = '600 ' + (j ? 16 : big) + 'px Montserrat, "Helvetica Neue", Arial, sans-serif';
        x.fillText(s, (k.at[j][0] + .5) * SLOT[0], (k.at[j][1] + .5) * SLOT[1] + 1);
        var w = x.measureText(s).width;
        if (j) k.left = -k.w1 / 2 + w / 2 + parseFloat(getComputedStyle(k.td).paddingLeft); else k.w = w + big * (small ? 1.8 : 2.2);
      });
    });
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.uniform2f(U.grid, COLS, rows); gl.uniform2f(U.slot, SLOT[0], SLOT[1]);
  };

  var rgb = function (hex) { hex = parseInt(hex.trim().slice(1), 16); return [(hex >> 16) / 255, (hex >> 8 & 255) / 255, (hex & 255) / 255]; };
  var tall = 72;
  var layout = function () {
    var s = stage.getBoundingClientRect(), t = copy.getBoundingClientRect();
    W = s.width; H = s.height; dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, W, H); gl.uniform1f(U.px, 1 / dpr);
    var wide = W > 900;
    // Free area for the messages: right of the text on desktop, above it on phones
    var box = body.closest('.recap').getBoundingClientRect();
    var L = box.left - s.left, R = box.right - s.left, T = wide ? 88 : parseFloat(getComputedStyle(stage).paddingTop), B = wide ? H - 24 : t.top - s.top;
    // On-time cards lie at the bottom of the pile, so the ones that cause the work stay readable
    cards = cells.filter(function (c) { return c.td.offsetWidth; })
      .sort(function (a, b) { return (b.bar[1] === 'here') - (a.bar[1] === 'here') || a.bar[6] - b.bar[6]; });
    // Cards follow the room: smaller on short phones so the words stay readable, larger on tablets
    var fit = W > 520 ? 1.35 : Math.min(1, Math.max(.8, (B - T) / 390));
    big = wide ? 23 : 17 * fit;
    tall = wide ? 72 : 46 * fit;
    var spare = Math.max(0, B - T - (wide ? 590 : W > 520 ? 540 : 450)) / 2;   // tall screens: keep the pile tight
    T += tall * .7 + spare; B -= tall * .7 + spare;
    cards.forEach(function (c, i) {
      var r = c.td.getBoundingClientRect(), look = getComputedStyle(c.td);
      c.x1 = r.left - s.left + r.width / 2; c.y1 = r.top - s.top + r.height / 2; c.w1 = r.width; c.h1 = r.height;
      c.fill = rgb(look.getPropertyValue('--fill')); c.ink = rgb(look.getPropertyValue('--on'));
      c.r0 = c.bar[5][2]; c.ph = rnd(i, 5) * 6.28; c.delay = rnd(i, 6) * .3; c.at = [];
      c.turn = [-1, 1, 0][i % 3] * Math.PI * 2; c.arc = (rnd(i, 7) - .5) * 2; c.order = i;
    });
    drawWords();
    var rows = cards.some(function (c) { return c.row > 4; }) ? 1 : .88;   // phones show five people
    cards.forEach(function (c) {
      c.x0 = L + c.w / 2 + (R - L - c.w) * c.bar[5][0]; c.y0 = T + (B - T) * Math.min(1, c.bar[5][1] / rows);
    });
  };

  var ease = function (x) { x = Math.min(1, Math.max(0, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  var goal = function () { var r = hero.getBoundingClientRect(); return Math.min(1, Math.max(0, -r.top / ((r.height - H) * .82 || 1))); };
  var now = 0, mx = -999, my = -999, raf = 0, last = 0, seen = true;

  var shown = '', born = 0, FALL = 1000, GAP = 75;   // the drop on arrival: one card every 75 ms
  var land = function (x) {   // falls, bounces twice, rests
    if (x < .55) return x * x / .3025;
    if (x < .82) { x = (x - .685) / .135; return .9 + .1 * x * x; }
    x = (x - .91) / .09; return .97 + .03 * x * x;
  };
  var frame = function (ms) {
    raf = 0;
    if (!hero.classList.contains('live')) return;
    var dt = Math.min(33, ms - last || 16), sec = dt / 1000; last = ms;
    if (!born) born = goal() > .1 ? -1e6 : ms;   // arriving mid-page: no drop
    var g = goal(); now += (g - now) * (1 - Math.exp(-dt / 95)); if (Math.abs(g - now) < .0008) now = g;
    var tidy = ease((now - .74) / .22).toFixed(3);
    if (tidy !== shown) hero.style.setProperty('--tidy', shown = tidy);
    hero.classList.toggle('tidy', now > .62);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    var moving = false, wide = W > 900;
    cards.forEach(function (c) {
      var t = ease((now - c.delay) / .62), m = 1 - t, mid = Math.sin(Math.PI * t);
      var d0 = Math.min(1, Math.max(0, (ms - born - c.order * GAP) / FALL)), up = 1 - land(d0);
      var x = c.x0 + (c.x1 - c.x0) * t + Math.sin(ms / 1300 + c.ph) * 7 * m + mid * c.arc * (wide ? 190 : 60);
      var y = c.y0 + (c.y1 - c.y0) * t + Math.cos(ms / 1500 + c.ph) * 8 * m - mid * Math.abs(c.arc) * (wide ? 120 : 50) - up * (c.y0 + 140) * m;
      // Springs: the pointer shoves cards away, a click or tap throws them, they swing back
      var dx = x + (c.px || 0) - mx, dy = y + (c.py || 0) - my, d = Math.sqrt(dx * dx + dy * dy) || 1, push = Math.max(0, 1 - d / 210) * 95 * m;
      ['px', 'py', 'pr'].forEach(function (k, n) {
        var goalAt = n === 2 ? push * .006 * (dx > 0 ? 1 : -1) : (n ? dy : dx) / d * push, v = c['v' + k] || 0, at = c[k] || 0;
        v += ((goalAt - at) * 95 - v * 9) * sec; c['v' + k] = v; c[k] = at + v * sec;
        if (Math.abs(v) > (n === 2 ? .01 : 1)) moving = true;
      });
      gl.uniform2f(U.pos, x + c.px, y + c.py);
      gl.uniform2f(U.size, c.w + (c.w1 - c.w) * t, tall + (c.h1 - tall) * t);
      gl.uniform1f(U.rot, c.r0 * m + c.turn * t + c.pr + (1 - d0) * (1 - d0) * c.arc * 3 + Math.sin(ms / 1700 + c.ph) * .025 * m);
      var zoom = 1 + mid * (wide ? .38 : .2);
      gl.uniform1f(U.zoom, zoom); gl.uniform1f(U.px, 1 / dpr / zoom); gl.uniform1f(U.lift, Math.min(1, m * .8 + mid));
      gl.uniform1f(U.rad, 16 - (wide ? 6 : 8) * t); gl.uniform1f(U.left, c.left);
      gl.uniform3fv(U.fill, c.fill); gl.uniform3fv(U.ink, c.ink); gl.uniform1f(U.t, t);
      gl.uniform2f(U.cardAt, c.at[0][0], c.at[0][1]); gl.uniform2f(U.cellAt, c.at[1][0], c.at[1][1]);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    });
    if (seen && (moving || !(now === 1 && g === 1))) kick();   // finished table needs no more frames
  };
  var kick = function () { if (!raf && seen) raf = requestAnimationFrame(frame); };

  var lost = false;
  var mode = function () {
    var on = !calm.matches && !lost && innerHeight >= 540;
    hero.classList.toggle('live', on);
    // Table and text must both fit without being cut
    var room = stage.getBoundingClientRect().bottom - Math.max(body.getBoundingClientRect().bottom, copy.getBoundingClientRect().bottom);
    if (on && room < 16) { on = false; hero.classList.remove('live'); }
    if (on) { layout(); now = goal(); kick(); }
  };
  mode();
  if (document.fonts) {
    // Canvas text does not trigger a font download by itself
    document.fonts.load('600 16px Montserrat').then(mode, mode);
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
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('a, button')) return;
    var r = stage.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    cards.forEach(function (c) {
      var dx = c.x0 + (c.px || 0) - x, dy = c.y0 + (c.py || 0) - y, d = Math.sqrt(dx * dx + dy * dy) || 1, f = Math.max(0, 1 - d / 460) * (1 - now);
      c.vpx = (c.vpx || 0) + dx / d * f * 2300; c.vpy = (c.vpy || 0) + dy / d * f * 2300; c.vpr = (c.vpr || 0) + (dx > 0 ? 1 : -1) * f * 9;
    });
    kick();
  });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); lost = true; mode(); });
  canvas.addEventListener('webglcontextrestored', function () { lost = !setup(); mode(); });
  new IntersectionObserver(function (e) { seen = e[0].isIntersecting; kick(); }).observe(hero);
  new MutationObserver(function () { label(); mode(); }).observe(root, { attributes: true, attributeFilter: ['lang'] });
})();
