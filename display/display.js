/* BLACK & RICH — orders screen.
   Shows what is waiting, being prepared and ready, and the Treasure Hour that is running (if any).
   Reads one public database function (display_board) every few seconds. Nothing here can change an order.
   Preview the looks without starting a real Treasure Hour:  display/#demo=normal  #demo=super  #demo=ultimate  #demo=none */
(function () {
  'use strict';
  var CFG = window.DISPLAY_CONFIG || {};
  var POLL_MS = 4000;
  var REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* The names shown on screen. Change the words here if you want a different name. */
  var MODES = {
    normal:   { title: 'Treasure Hour',          sub: 'Rare coins drop more often' },
    super:    { title: 'Super Treasure Hour',    sub: 'Rare coins drop much more often' },
    ultimate: { title: 'Ultimate Treasure Hour', sub: 'Rare coins drop like never before' },
    infinity: { title: 'Infinity Treasure Hour', sub: 'The rarest hour of all. Rare coins everywhere' }
  };
  var MINS = { normal: 60, super: 60, ultimate: 15, infinity: 10 };   /* only used by the preview (#demo=...) */

  /* The crown that rests, tilted, on the first letter of "Ultimate". */
  var CROWN = '<svg class="crown" viewBox="0 0 64 50" aria-hidden="true" focusable="false"><defs><linearGradient id="gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#ffd24a"/><stop offset="1" stop-color="#b9780a"/></linearGradient></defs>' +
    '<path d="M5 40 L1.5 12 L18 26 L32 5 L46 26 L62.5 12 L59 40 Z" fill="url(#gold)" stroke="#fff4c7" stroke-width="1" stroke-linejoin="round"/>' +
    '<rect x="6" y="42" width="52" height="6" rx="2" fill="url(#gold)" stroke="#fff4c7" stroke-width="1"/>' +
    '<circle cx="1.5" cy="11" r="2.6" fill="#fff1b8"/><circle cx="32" cy="4" r="3" fill="#fff1b8"/><circle cx="62.5" cy="11" r="2.6" fill="#fff1b8"/>' +
    '<circle cx="32" cy="34" r="3" fill="#7c3aed" stroke="#fff4c7" stroke-width=".8"/><circle cx="17" cy="35" r="2" fill="#fff4c7"/><circle cx="47" cy="35" r="2" fill="#fff4c7"/></svg>';

  /* The infinity sign that stands in place of the word "Infinity" in the title (blue). */
  var INF = '<svg class="inf" viewBox="0 0 100 52" aria-hidden="true" focusable="false"><defs><linearGradient id="infG" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#38bdf8"/><stop offset=".5" stop-color="#eaf6ff"/><stop offset="1" stop-color="#3b82f6"/></linearGradient></defs>' +
    '<path d="M50 26 C 38 7, 7 7, 7 26 C 7 45, 38 45, 50 26 C 62 7, 93 7, 93 26 C 93 45, 62 45, 50 26 Z" fill="none" stroke="#1d4ed8" stroke-opacity=".6" stroke-width="12" stroke-linejoin="round"/>' +
    '<path d="M50 26 C 38 7, 7 7, 7 26 C 7 45, 38 45, 50 26 C 62 7, 93 7, 93 26 C 93 45, 62 45, 50 26 Z" fill="none" stroke="url(#infG)" stroke-width="8" stroke-linejoin="round"/>' +
    '<path d="M50 26 C 38 7, 7 7, 7 26 C 7 45, 38 45, 50 26 C 62 7, 93 7, 93 26 C 93 45, 62 45, 50 26 Z" fill="none" stroke="#ffffff" stroke-opacity=".9" stroke-width="1.8" stroke-linejoin="round"/></svg>';

  function $(s) { return document.querySelector(s); }
  var body = document.body, eventEl = $('#event'), titleEl = $('#evTitle'), subEl = $('#evSub'), timeEl = $('#evTime');
  var lists = { 'new': $('#lNew'), preparing: $('#lPreparing'), ready: $('#lReady') };
  var counts = { 'new': $('#nNew'), preparing: $('#nPreparing'), ready: $('#nReady') };
  var dot = $('#dot'), conn = $('#conn');

  /* ---------- clock ---------- */
  function tick() { var e = $('#clock'); if (e) e.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  tick(); setInterval(tick, 10000);

  /* ---------- order board (keyed, so cards do not flicker on every refresh) ---------- */
  var nodes = {}, prev = {}, firstLoad = true;
  function mk(o) {
    var li = document.createElement('li'); li.className = 'ord';
    var n = document.createElement('span'); n.className = 'nm'; n.textContent = o.name || 'Guest';
    var c = document.createElement('span'); c.className = 'cd'; c.textContent = o.code || '';
    li.appendChild(n); li.appendChild(c);
    return li;
  }
  function syncOrders(orders) {
    var seen = {};
    orders.forEach(function (o) {
      if (!lists[o.status]) return;
      seen[o.id] = 1;
      var n = nodes[o.id];
      if (!n) { n = nodes[o.id] = mk(o); }
      var list = lists[o.status];
      if (n.parentNode !== list) {
        list.appendChild(n);
        if (o.status === 'ready' && !firstLoad && prev[o.id] && prev[o.id] !== 'ready') {
          n.classList.add('flash'); (function (x) { setTimeout(function () { x.classList.remove('flash'); }, 9000); })(n);
        }
      }
      prev[o.id] = o.status;
    });
    Object.keys(nodes).forEach(function (id) {
      if (!seen[id]) { nodes[id].remove(); delete nodes[id]; delete prev[id]; }
    });
    ['new', 'preparing', 'ready'].forEach(function (k) {
      var n = lists[k].children.length;
      counts[k].textContent = n;
      lists[k].parentNode.classList.toggle('dense', n > 8);
    });
    firstLoad = false;
  }

  /* ---------- Treasure Hour banner ---------- */
  var cur = null, endsAt = 0, offset = 0, reloadSoon = false, lastTx = '';
  /* "14 minutes and 59 seconds", "1 hour 59 minutes and 59 seconds" */
  function fmt(ms) {
    var t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
    function u(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
    if (h) return u(h, 'hour') + ' ' + u(m, 'minute') + ' and ' + u(x, 'second');
    if (m) return u(m, 'minute') + ' and ' + u(x, 'second');
    return u(x, 'second');
  }
  function setKind(k) {
    if (k === cur) return;
    cur = k; lastTx = '';
    body.className = 'fx-' + (k || 'none') + (body.classList.contains('idle') ? ' idle' : '');
    if (!k) { eventEl.hidden = true; stopFx(); return; }
    var m = MODES[k];
    titleEl.setAttribute('aria-label', m.title);
    if (k === 'ultimate') titleEl.innerHTML = '<span class="u1">U' + CROWN + '</span>ltimate Treasure Hour';
    else if (k === 'infinity') titleEl.innerHTML = INF + '<span class="txt">Treasure Hour</span>';
    else titleEl.textContent = m.title;
    eventEl.hidden = false;
    eventEl.classList.remove('enter'); void eventEl.offsetWidth; eventEl.classList.add('enter');
    startFx(k);
  }
  function updateCountdown() {
    if (!cur) return;
    var left = endsAt - (Date.now() + offset);
    if (left <= 0) {
      if (isDemo) { endsAt = Date.now() + offset + MINS[cur] * 60000; left = endsAt - (Date.now() + offset); }
      else {
        /* Time is up: ask the server what runs now (another Treasure Hour may continue). Hide if it cannot answer. */
        if (left < -12000) { setKind(null); return; }
        if (!reloadSoon) { reloadSoon = true; setTimeout(function () { reloadSoon = false; poll(); }, 700); }
      }
    }
    var tx = fmt(left) + ' remaining'; if (tx !== lastTx) { lastTx = tx; timeEl.textContent = tx; }
    if (subEl.textContent !== MODES[cur].sub) subEl.textContent = MODES[cur].sub;
  }
  setInterval(updateCountdown, 1000);

  function applyBoost(b) {
    if (b && b.kind && MODES[b.kind] && b.ends_at) {
      offset = b.now ? Date.parse(b.now) - Date.now() : 0;
      endsAt = Date.parse(b.ends_at);
      setKind(b.kind);
      updateCountdown();
    } else {
      setKind(null);
    }
  }

  /* ---------- effects: yellow lightning from the sides (Super) and golden sparks (Ultimate) ---------- */
  var fxRaf = 0, fxKind = null;
  var boltsC = $('#bolts'), sparksC = $('#sparks');
  var bctx = boltsC.getContext('2d'), sctx = sparksC.getContext('2d');
  var DPR = .5, W = 0, H = 0;   /* the glow does not need sharp pixels: half size = a quarter of the work */

  function resize() {
    W = innerWidth; H = innerHeight;
    [boltsC, sparksC].forEach(function (c) { c.width = Math.round(W * DPR); c.height = Math.round(H * DPR); });
  }
  addEventListener('resize', resize);
  resize();

  function jag(x1, y1, x2, y2, disp, out) {
    if (disp < 2.5) { out.push([x2, y2]); return; }
    var mx = (x1 + x2) / 2 + (Math.random() - .5) * disp, my = (y1 + y2) / 2 + (Math.random() - .5) * disp;
    jag(x1, y1, mx, my, disp / 2, out); jag(mx, my, x2, y2, disp / 2, out);
  }
  function path(x1, y1, x2, y2, disp) { var p = [[x1, y1]]; jag(x1, y1, x2, y2, disp, p); return p; }
  function stroke(ctx, pts, w, col, a) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
    ctx.lineWidth = w; ctx.strokeStyle = col; ctx.globalAlpha = a; ctx.stroke();
  }
  function drawBolt(ctx, pts, s) {
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    stroke(ctx, pts, 13 * s, '#ff9d00', .2);
    stroke(ctx, pts, 5.5 * s, '#ffd400', .65);
    stroke(ctx, pts, 2 * s, '#fffbe0', 1);
    ctx.globalAlpha = 1;
  }
  /* one bolt that starts on a screen edge (mostly the left and right sides) and reaches inward, with side branches */
  function edgeBolt(ctx, w, h, big) {
    var r = Math.random(), e = r < .36 ? 3 : r < .72 ? 1 : r < .86 ? 0 : 2, t = Math.random(), x, y, ang;
    if (e === 0) { x = t * w; y = 0; ang = Math.PI / 2; }
    else if (e === 1) { x = w; y = t * h; ang = Math.PI; }
    else if (e === 2) { x = t * w; y = h; ang = -Math.PI / 2; }
    else { x = 0; y = t * h; ang = 0; }
    ang += (Math.random() - .5) * 1.3;
    var L = (big ? .2 + Math.random() * .12 : .06 + Math.random() * .12) * Math.min(w, h);
    var ex = x + Math.cos(ang) * L, ey = y + Math.sin(ang) * L, pts = path(x, y, ex, ey, L * .6);
    drawBolt(ctx, pts, 1);
    var nb = big ? 3 : 2;
    for (var i = 0; i < nb; i++) {
      if (Math.random() < .7) {
        var k = pts[Math.floor(pts.length * (.15 + Math.random() * .7))], a2 = ang + (Math.random() < .5 ? -1 : 1) * (.45 + Math.random() * .7), L2 = L * (.3 + Math.random() * .35);
        drawBolt(ctx, path(k[0], k[1], k[0] + Math.cos(a2) * L2, k[1] + Math.sin(a2) * L2, L2 * .55), .65);
      }
    }
  }

  var sparks = [], sprites = {};
  function sprite(rgb) {
    if (sprites[rgb]) return sprites[rgb];
    var c = document.createElement('canvas'); c.width = c.height = 32;
    var g = c.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.25, 'rgba(' + rgb + ',.95)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return (sprites[rgb] = c);
  }
  function spawnSpark() {
    var e = Math.floor(Math.random() * 4), t = Math.random(), x, y, vx, vy, sp = .5 + Math.random() * 1.2;
    if (e === 0) { x = t * W; y = 0; vx = 0; vy = sp; }
    else if (e === 1) { x = W; y = t * H; vx = -sp; vy = 0; }
    else if (e === 2) { x = t * W; y = H; vx = 0; vy = -sp; }
    else { x = 0; y = t * H; vx = sp; vy = 0; }
    sparks.push({ x: x, y: y, vx: vx + (Math.random() - .5) * .6, vy: vy + (Math.random() - .5) * .6, life: 0, max: 70 + Math.random() * 80, r: 4 + Math.random() * 7, ph: Math.random() * 6.28 });
  }
  function drawSparks() {
    sctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    sctx.clearRect(0, 0, W, H);
    sctx.globalCompositeOperation = 'lighter';
    var sp = sprite(fxKind === 'infinity' ? '70,150,255' : '255,200,61');
    while (sparks.length < 40) spawnSpark();
    for (var i = sparks.length - 1; i >= 0; i--) {
      var p = sparks[i]; p.life++; p.x += p.vx; p.y += p.vy;
      if (p.life > p.max) { sparks.splice(i, 1); continue; }
      var f = Math.sin(Math.PI * p.life / p.max), tw = .6 + .4 * Math.sin(p.life * .3 + p.ph);
      sctx.globalAlpha = f * tw;
      sctx.drawImage(sp, p.x - p.r, p.y - p.r, p.r * 2, p.r * 2);
    }
    sctx.globalAlpha = 1; sctx.globalCompositeOperation = 'source-over';
  }

  var last = 0;
  function loop(ts) {
    fxRaf = requestAnimationFrame(loop);
    if (ts - last < 50) return; last = ts;
    if (fxKind === 'super') {
      bctx.setTransform(1, 0, 0, 1, 0, 0);
      bctx.globalCompositeOperation = 'destination-out'; bctx.fillStyle = 'rgba(0,0,0,.38)'; bctx.fillRect(0, 0, boltsC.width, boltsC.height);
      bctx.globalCompositeOperation = 'lighter';
      bctx.setTransform(DPR, 0, 0, DPR, 0, 0);
      var n = Math.random() < .9 ? 1 : 0; if (Math.random() < .4) n += 2;
      for (var i = 0; i < n; i++) edgeBolt(bctx, W, H, false);
      if (Math.random() < .05) edgeBolt(bctx, W, H, true);
      bctx.globalCompositeOperation = 'source-over';
    } else if (fxKind === 'ultimate' || fxKind === 'infinity') {
      drawSparks();
    }
  }
  function startFx(k) {
    stopFx();
    resize();
    if (REDUCED) return;
    fxKind = k; sparks = [];
    if (k === 'super' || k === 'ultimate' || k === 'infinity') fxRaf = requestAnimationFrame(loop);
  }
  function stopFx() {
    cancelAnimationFrame(fxRaf); fxRaf = 0; fxKind = null;
    bctx.setTransform(1, 0, 0, 1, 0, 0); bctx.clearRect(0, 0, boltsC.width, boltsC.height);
    sctx.setTransform(1, 0, 0, 1, 0, 0); sctx.clearRect(0, 0, sparksC.width, sparksC.height);
  }

  /* ---------- data ---------- */
  var isDemo = false, busy = false;
  function online(ok) {
    dot.classList.toggle('off', !ok); conn.textContent = ok ? 'Live' : 'Reconnecting…';
  }
  async function poll() {
    if (isDemo || busy) return;
    busy = true;
    var ctl = window.AbortController ? new AbortController() : null, to = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    try {
      var r = await fetch(CFG.url + '/rest/v1/rpc/display_board', {
        method: 'POST', cache: 'no-store', signal: ctl ? ctl.signal : undefined,
        headers: { apikey: CFG.key, Authorization: 'Bearer ' + CFG.key, 'Content-Type': 'application/json' }, body: '{}'
      });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      var d = await r.json();
      syncOrders(Array.isArray(d.orders) ? d.orders : []);
      applyBoost(d.boost);
      online(true);
    } catch (e) { online(false); }
    clearTimeout(to); busy = false;
  }

  /* ---------- demo (look only, no database) ---------- */
  function demo(kind) {
    isDemo = true;
    var sample = [
      ['Fahad', 'BR-2041', 'new'], ['Elias', 'BR-2042', 'new'], ['Sara', 'BR-2043', 'new'],
      ['Nawaf', 'BR-2038', 'preparing'], ['Baraa', 'BR-2039', 'preparing'], ['Layla', 'BR-2040', 'preparing'],
      ['Omar', 'BR-2035', 'ready'], ['Huda', 'BR-2036', 'ready']
    ].map(function (x, i) { return { id: i + 1, name: x[0], code: x[1], status: x[2] }; });
    syncOrders(sample);
    if (MODES[kind]) { offset = 0; endsAt = Date.now() + MINS[kind] * 60000; setKind(kind); updateCountdown(); } else { setKind(null); }
    online(true);
  }

  /* ---------- full screen and idle cursor ---------- */
  function fullscreen() {
    var d = document, el = d.documentElement;
    if (d.fullscreenElement) { d.exitFullscreen && d.exitFullscreen(); } else if (el.requestFullscreen) { el.requestFullscreen().catch(function () {}); }
  }
  $('#fs').addEventListener('click', fullscreen);
  addEventListener('keydown', function (e) { if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) fullscreen(); });
  var idleT = 0;
  function wake() { body.classList.remove('idle'); clearTimeout(idleT); idleT = setTimeout(function () { body.classList.add('idle'); }, 4000); }
  ['mousemove', 'keydown', 'touchstart'].forEach(function (ev) { addEventListener(ev, wake, { passive: true }); });
  wake();

  /* ---------- go ---------- */
  var m = /demo(?:=(\w+))?/.exec(location.hash);
  if (m) demo(m[1] || 'normal');
  else { poll(); setInterval(poll, POLL_MS); }
  addEventListener('hashchange', function () { location.reload(); });
})();
