/* BLACK & RICH — app (routing, views, interactions) */
(function () {
  'use strict';
  var C = window.BR_CONFIG, Store = window.BRStore;
  var view = document.getElementById('view');
  var ROUTES = ['home', 'menu', 'cart', 'rewards', 'leaderboard', 'team', 'account', 'admin'];
  var state = { user: null, query: '', activeCat: 'all', authTab: 'signin', afterAuth: null, lastOrder: null, redeem: 0, pendingCat: null, token: 0, route: null, note: '', table: '', adminTab: 'open', top: [] };

  /* ---------- helpers ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function num(n) { return String(Math.round(n * 100) / 100); }
  function price(n) { return '<span class="price">' + num(n) + '<small>' + C.currency + '</small></span>'; }
  function sar(n) { return num(n) + ' ' + C.currency; }
  function svg(name) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + '</svg>'; }
  var ICONS = {
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    cart: '<path d="M6 6h15l-1.6 8.4a2 2 0 0 1-2 1.6H9.1a2 2 0 0 1-2-1.6L5 3H2"/><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    close: '<path d="M5 5l14 14M19 5L5 19"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>'
  };
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function cat(id) { return C.categories.filter(function (c) { return c.id === id; })[0]; }
  function fromPrice(catId) { var l = C.products.filter(function (p) { return p.cat === catId; }).map(function (p) { return p.price; }); return l.length ? Math.min.apply(null, l) : null; }
  function cartCount() { var c = Store.getCart(), n = 0; for (var k in c) n += c[k]; return n; }
  function cartTotal() { return Store.cartLines().reduce(function (s, l) { return s + l.price * l.qty; }, 0); }
  function dateStr(ts) { try { return new Date(ts).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }); } catch (e) { return new Date(ts).toISOString(); } }
  function toast(msg) {
    var t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(function () { t.remove(); }, 2600);
  }
  function route() {
    var h = (location.hash || '').replace('#', '');
    return ROUTES.indexOf(h) > -1 ? h : 'home';
  }
  function initial(name) { return esc(String(name).trim().charAt(0).toUpperCase() || '?'); }
  var rate = C.points.redeemPointsPerSar;
  var CN = C.coins;
  var KINDS = ['onyx', 'amethyst', 'royal', 'crown'];
  function coinsOf(u) {
    var k = { onyx: u.onyx !== undefined ? u.onyx : u.balance, amethyst: u.amethyst || 0, royal: u.royal || 0, crown: u.crown || 0 }, v = 0;
    KINDS.forEach(function (n) { v += k[n] * CN[n].value; });
    k.value = v; return k;
  }
  function coinIcon(kind) {
    if (kind === 'amethyst') return '<svg class="coin am" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10l5 6-10 12L2 9z"/><path class="f" d="M2 9h20M9 3l3 6 3-6M12 9v12"/></svg>';
    if (kind === 'royal') return '<svg class="coin ro" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.3l-6.1 3.3 1.4-6.8L2.2 9.1l6.9-.8z"/></svg>';
    if (kind === 'crown') return '<svg class="coin cr" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path class="f" d="M5.5 19h13"/></svg>';
    return '<svg class="coin on" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><circle class="f" cx="12" cy="12" r="5.5"/></svg>';
  }
  function coinName(kind, n) { var c = CN[kind]; return n === 1 ? c.name : c.plural; }
  function bonusText(b) {
    var parts = [];
    ['crown', 'royal', 'amethyst', 'onyx'].forEach(function (n) { if (b[n]) parts.push(b[n] + ' ' + coinName(n, b[n])); });
    return parts.join(' + ');
  }
  function isCloud() { return Store.mode === 'cloud'; }
  /* Treasure Hours. The chances and lengths are enforced by the database (see MIGRATION-v9.sql); this is only the text. */
  var BOOST = {
    normal:   { name: 'Treasure Hour',          mins: 60,  odds: 5,  look: 'a purple glow around the screen' },
    super:    { name: 'Super Treasure Hour',    mins: 60,  odds: 10, look: 'strong yellow electricity from the sides' },
    ultimate: { name: 'Ultimate Treasure Hour', mins: 15,  odds: 20, look: 'gold, with a crown on the first letter' },
    infinity: { name: 'Infinity Treasure Hour', mins: 10,  odds: 30, look: 'colour-shifting, with the infinity sign' }
  };
  var BOOST_ORDER = ['normal', 'super', 'ultimate', 'infinity'];
  function mmss(ms) {
    var s = Math.max(0, Math.round(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    function p(v) { return (v < 10 ? '0' : '') + v; }
    return h ? h + ':' + p(m) + ':' + p(x) : p(m) + ':' + p(x);
  }
  /* "14 minutes and 59 seconds", "1 hour 59 minutes and 59 seconds" */
  function longTime(ms) {
    var t = Math.max(0, Math.round(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = t % 60;
    function u(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
    if (h) return u(h, 'hour') + ' ' + u(m, 'minute') + ' and ' + u(x, 'second');
    if (m) return u(m, 'minute') + ' and ' + u(x, 'second');
    return u(x, 'second');
  }
  var STATUS = { new: 'Received', preparing: 'Preparing', ready: 'Ready', done: 'Completed', cancelled: 'Cancelled' };
  var STEPS = ['new', 'preparing', 'ready', 'done'];
  function tracker(st) {
    if (st === 'cancelled') return '<div class="track-x">This order was cancelled.</div>';
    var i = STEPS.indexOf(st);
    return '<ol class="track" aria-label="Order progress">' + STEPS.map(function (x, n) { return '<li class="' + (n < i ? 'past' : n === i ? 'now' : '') + '"><i></i><span>' + STATUS[x] + '</span></li>'; }).join('') + '</ol>';
  }
  function badges(p) {
    return (p.featured ? '<span class="tagp feat">★ Featured</span>' : '') + (state.top.indexOf(p.id) > -1 ? '<span class="tagp top">Most ordered</span>' : '');
  }
  var adminTimer = null;

  /* ---------- theme ---------- */
  function applyTheme(t) {
    document.documentElement.setAttribute('data-theme', t);
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', t === 'light' ? '#faf8fc' : '#0a090c');
    var b = $('#themeBtn');
    b.innerHTML = svg(t === 'light' ? 'moon' : 'sun');
    b.setAttribute('aria-label', t === 'light' ? 'Switch to dark mode' : 'Switch to light mode');
    b.title = t === 'light' ? 'Switch to dark mode' : 'Switch to light mode';
  }

  /* ---------- header / chrome ---------- */
  function updateChrome() {
    var n = cartCount();
    $('#cartBtn').innerHTML = svg('cart') + (n ? '<b>' + n + '</b>' : '');
    $('#cartBtn').setAttribute('aria-label', n ? 'Cart, ' + n + (n === 1 ? ' item' : ' items') : 'Cart, empty');
    var a = $('#acctBtn');
    if (state.user) { a.innerHTML = '<span class="ini">' + initial(state.user.name) + '</span>'; a.setAttribute('aria-label', 'My account, ' + state.user.name); }
    else { a.innerHTML = svg('user'); a.setAttribute('aria-label', 'My account, sign in'); }
    var cb = $('#coinBar'), el = $('#coinsEL'), er = $('#coinsER');
    function chip(n, k, short) { return '<span class="hc" title="' + esc(CN[n].plural) + (state.user ? '' : ' (sign in to collect)') + '" aria-label="' + k[n] + ' ' + esc(CN[n].plural) + '">' + coinIcon(n) + '<b>' + k[n] + '</b>' + (short ? '<span class="cn">' + esc(CN[n].name.replace(' Coin', '')) + '</span>' : '') + '</span>'; }
    var guest = !state.user;
    var k = guest ? { onyx: 0, amethyst: 0, royal: 0, crown: 0, value: 0 } : coinsOf(state.user);
    el.hidden = false; el.innerHTML = chip('onyx', k) + chip('amethyst', k);
    er.hidden = false; er.innerHTML = chip('royal', k) + chip('crown', k);
    cb.hidden = false; cb.innerHTML = '<div class="container coin-row">' + KINDS.map(function (n) { return chip(n, k, true); }).join('') + (guest ? '<a class="coin-total" href="#account">Sign in to collect coins</a>' : '<span class="coin-total">= ' + k.value + ' points</span>') + '</div>';
    [cb, el, er].forEach(function (e) { e.classList.toggle('is-guest', guest); });
    var al = $('#adminLink'); if (al) al.hidden = !(state.user && state.user.isAdmin);
    var r = state.route;
    $$('[data-route]').forEach(function (el) { if (el.dataset.route === r) el.setAttribute('aria-current', 'page'); else el.removeAttribute('aria-current'); });
    var bar = $('#cartBar');
    if (r === 'menu' && n) { bar.hidden = false; bar.innerHTML = '<span>' + n + (n === 1 ? ' item' : ' items') + ' · ' + sar(cartTotal()) + '</span><span>View cart →</span>'; }
    else bar.hidden = true;
    $('#navBtn').innerHTML = svg(document.body.classList.contains('nav-open') ? 'close' : 'menu');
  }
  function setNav(open) {
    document.body.classList.toggle('nav-open', open);
    $('#navBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    $('#navBtn').setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    $('#navBtn').innerHTML = svg(open ? 'close' : 'menu');
  }

  /* ---------- shared view pieces ---------- */
  function stepper(id, q) {
    var p = C.products.filter(function (x) { return x.id === Number(id); })[0];
    var nm = esc(p ? p.name : 'item');
    return '<div class="stepper" role="group" aria-label="Quantity of ' + nm + '">' +
      '<button type="button" data-act="dec" data-id="' + id + '" aria-label="Remove one ' + nm + '">' + svg('minus') + '</button>' +
      '<output aria-live="polite">' + q + '</output>' +
      '<button type="button" data-act="inc" data-id="' + id + '" aria-label="Add one ' + nm + '">' + svg('plus') + '</button></div>';
  }
  function ctl(id, q) {
    var p = C.products.filter(function (x) { return x.id === Number(id); })[0];
    if (p && p.soldout) return '<span class="soldout">Sold out</span>';
    if (q > 0) return stepper(id, q);
    return '<button type="button" class="btn sm" data-act="add" data-id="' + id + '" aria-label="Add ' + esc(p.name) + ' to cart">Add</button>';
  }
  function podium(board, meId) {
    var n = Math.min(3, board.length);
    return '<div class="podium' + (n === 3 ? ' three' : '') + '" style="--n:' + n + '">' + board.slice(0, 3).map(function (u) {
      return '<div class="card pod p' + u.rank + (u.id === meId ? ' me' : '') + '"><div class="medal">' + u.rank + '</div><div class="nm">' + esc(u.name) + '</div><div class="muted">' + esc(u.level) + '</div><div class="pt">' + u.lifetime + ' pts</div></div>';
    }).join('') + '</div>';
  }
  function boardRows(board, meId) {
    return '<ol class="board">' + board.map(function (u) {
      return '<li class="row' + (u.id === meId ? ' me' : '') + '"><span class="rk">#' + u.rank + '</span><span class="nm">' + esc(u.name) + (u.id === meId ? ' <span class="badge">You</span>' : '') + '<span class="lv">' + esc(u.level) + '</span></span><span class="pts">' + u.lifetime + ' pts</span></li>';
    }).join('') + '</ol>';
  }
  function emptyBoard() {
    return '<div class="card empty"><h3>No one is on the board yet</h3><p>Create an account, place an order and be the first to earn points.</p><a class="btn" href="#account">Create an account</a></div>';
  }
  function levelBlock(lifetime) {
    var L = Store.levelFor(lifetime);
    return '<div class="card pad"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:12px"><strong>' + esc(L.cur.name) + ' level</strong><span class="muted">' + (L.next ? L.toNext + ' pts to ' + esc(L.next.name) : 'Top level reached') + '</span></div><div class="bar-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + L.pct + '" aria-label="Progress to next level"><div class="bar-fill" style="width:' + L.pct + '%"></div></div></div>';
  }

  function coinCards(u) {
    var k = coinsOf(u);
    return '<div class="stats coin-stats">' + KINDS.map(function (n) { return '<div class="card stat"><div class="v">' + coinIcon(n) + k[n] + '</div><div class="l">' + esc(CN[n].plural) + ' · ' + CN[n].value + (CN[n].value === 1 ? ' point' : ' points') + ' each</div></div>'; }).join('') + '</div>';
  }

  /* ---------- views ---------- */
  var views = {};

  views.home = async function () {
    var board = await Store.leaderboard();
    var cards = C.categories.map(function (c) {
      return '<button type="button" class="cat-card" data-act="cat-jump" data-cat="' + c.id + '"><div class="photo"><img src="' + c.img + '" alt="' + esc(c.alt) + '" loading="lazy"></div><div class="txt"><h3>' + esc(c.name) + '</h3><p>' + (fromPrice(c.id) === null ? 'Coming soon' : 'From ' + sar(fromPrice(c.id))) + '</p></div></button>';
    }).join('');
    return '' +
      '<section class="hero"><div class="container hero-in"><div>' +
        '<p class="eyebrow">Welcome to BLACK &amp; RICH</p>' +
        '<h1><span>Play. Eat.</span><span class="grad">Chill. Repeat.</span></h1>' +
        '<p class="lead">PS5 sessions, lughoza, cocktails and ice cream. Order here, earn coins on every riyal and climb the leaderboard.</p>' +
        '<div class="cta"><a class="btn" href="#menu">View the menu</a><a class="btn ghost" href="#account">Join rewards</a></div>' +
      '</div><div class="collage" aria-hidden="true"><figure><img src="assets/ps5.jpg" alt=""></figure><figure><img src="assets/lughoza.jpg" alt=""></figure><figure><img src="assets/cocktail.jpg" alt=""></figure></div></div></section>' +

      '<section class="section"><div class="container"><div class="sec-head"><div><p class="eyebrow">Menu</p><h2 class="h2">What we serve</h2></div><a class="btn ghost sm" href="#menu">Full menu</a></div><div class="cats">' + cards + '</div></div></section>' +

      '<section class="section alt"><div class="container"><div class="sec-head"><div><p class="eyebrow">Rewards</p><h2 class="h2">Earn points. Spend them.</h2><p>Every order adds to your points. Use them to take money off your next order.</p></div><a class="btn ghost sm" href="#rewards">How it works</a></div>' +
        '<div class="steps"><div class="card step-card"><div class="n">1</div><h3>Order</h3><p>Add items to your cart and place your order.</p></div>' +
        '<div class="card step-card"><div class="n">2</div><h3>Earn</h3><p>Get ' + C.points.earnPerSar + ' point for every 1 ' + C.currency + ' you pay.</p></div>' +
        '<div class="card step-card"><div class="n">3</div><h3>Redeem</h3><p>' + rate + ' points = 1 ' + C.currency + ' off your next order.</p></div></div></div></section>' +

      '<section class="section"><div class="container"><div class="sec-head"><div><p class="eyebrow">Leaderboard</p><h2 class="h2">Top customers</h2></div><a class="btn ghost sm" href="#leaderboard">See the board</a></div>' +
        (board.length ? podium(board, state.user && state.user.id) : emptyBoard()) + '</div></section>' +

      '<section class="section tight alt"><div class="container"><div class="sec-head" style="margin-bottom:18px"><div><p class="eyebrow">Football</p><h2 class="h2">Football at BLACK &amp; RICH</h2></div></div><div class="pills">' +
        C.football.map(function (f) { return '<div class="pill">' + esc(f) + '</div>'; }).join('') + '</div></div></section>' +

      '<section class="section"><div class="container card pad" style="text-align:center;padding:44px 20px"><h2 class="h2" style="margin-bottom:12px">Hungry? Bored? Both?</h2><p class="muted" style="margin-bottom:22px">Pick your session and your snacks, we handle the rest.</p><a class="btn" href="#menu">Start your order</a></div></section>';
  };

  function sectionsHtml() {
    var q = state.query.trim().toLowerCase(), cart = Store.getCart(), out = '';
    C.categories.forEach(function (c) {
      var items = C.products.filter(function (p) {
        return p.cat === c.id && (!q || p.name.toLowerCase().indexOf(q) > -1 || c.name.toLowerCase().indexOf(q) > -1 || String(p.no) === q);
      });
      if (!items.length) return;
      out += '<section class="cat" id="cat-' + c.id + '" aria-labelledby="h-' + c.id + '"><div class="photo"><img src="' + c.img + '" alt="' + esc(c.alt) + '" loading="lazy"></div><div><h2 id="h-' + c.id + '">' + esc(c.name) + '</h2><ul class="items">' +
        items.map(function (p) {
          var qty = cart[p.id] || 0;
          return '<li class="item' + (qty ? ' in-cart' : '') + (p.soldout ? ' is-out' : '') + '" data-pid="' + p.id + '"><span class="no" aria-hidden="true">' + p.no + '</span><h3>' + esc(p.name) + badges(p) + '</h3>' + price(p.price) + '<div class="ctl">' + ctl(p.id, qty) + '</div></li>';
        }).join('') + '</ul></div></section>';
    });
    if (!out) out = '<div class="empty"><h3>Nothing matches “' + esc(state.query) + '”</h3><p>Try another word, or clear the search.</p><button type="button" class="btn ghost sm" data-act="clear-search">Clear search</button></div>';
    else if (!q) out += '<section class="cat" style="display:block" aria-label="Football"><div><p class="eyebrow">Football</p><div class="pills">' + C.football.map(function (f) { return '<div class="pill">' + esc(f) + '</div>'; }).join('') + '</div></div></section>';
    return out;
  }
  views.menu = async function () {
    var chips = '<button type="button" class="chip' + (state.activeCat === 'all' ? ' on' : '') + '" data-act="cat-jump" data-cat="all">All</button>' +
      C.categories.map(function (c) { return '<button type="button" class="chip' + (state.activeCat === c.id ? ' on' : '') + '" data-act="cat-jump" data-cat="' + c.id + '">' + esc(c.name) + '</button>'; }).join('');
    return '<div class="container page-head"><h1>Menu</h1><p>Prices are in Saudi riyals (' + C.currency + '). Add what you like, then check out from your cart.</p></div>' +
      '<div class="menu-tools"><div class="container tools-row"><div class="chips" role="group" aria-label="Jump to a category">' + chips + '</div><input class="search" id="q" type="search" placeholder="Search the menu" aria-label="Search the menu" value="' + esc(state.query) + '"></div></div>' +
      '<div class="container" id="menuSections">' + sectionsHtml() + '</div><div style="height:90px"></div>';
  };

  /* --- cart --- */
  function calc() {
    var lines = Store.cartLines(), subtotal = lines.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
    var max = Store.maxRedeemPoints(state.user, subtotal);
    var used = Math.min(Math.floor(state.redeem / rate) * rate, max);
    state.redeem = used;
    var discount = used / rate, total = subtotal - discount;
    return { lines: lines, subtotal: subtotal, max: max, used: used, discount: discount, total: total, earned: state.user ? Math.floor(total * C.points.earnPerSar) : 0 };
  }
  function ticket(o) {
    var u = state.user;
    return '<div class="container"><div class="card pad ticket view-in"><p class="eyebrow">Order placed</p><div class="code">' + esc(o.code) + '</div><p class="muted">' + esc(dateStr(o.date)) + '</p>' +
      '<ul>' + o.lines.map(function (l) { return '<li><span>' + l.qty + ' × ' + esc(l.name) + '</span><span>' + sar(l.price * l.qty) + '</span></li>'; }).join('') +
      (o.discount ? '<li><span>Points discount (' + o.pointsUsed + ' pts)</span><span>− ' + sar(o.discount) + '</span></li>' : '') +
      '<li><strong>Total</strong><strong>' + sar(o.total) + '</strong></li></ul>' +
      (o.tableNo ? '<p class="muted" style="margin-bottom:6px">Table: <strong>' + esc(o.tableNo) + '</strong></p>' : '') + (o.note ? '<p class="muted" style="margin-bottom:10px">Your note: ' + esc(o.note) + '</p>' : '') +
      '<p class="eyebrow" style="margin-top:6px">Order status</p>' + tracker(o.status || 'new') +
      '<p style="margin:14px 0 16px"><strong>Show this order number at the counter.</strong></p>' +
      (o.userId && u ? (o.pending ? '<div class="earn"><strong>+' + o.earned + ' ' + esc(CN.onyx.plural) + ' coming</strong><div class="muted">They are added to your account when your order is completed, and you get a draw for a lucky drop.' + (o.pointsUsed ? ' ' + o.pointsUsed + ' points were used on this order.' : '') + '</div></div>' : '<div class="earn"><strong>+' + o.earned + ' ' + esc(CN.onyx.plural) + ' earned</strong><div class="muted">New balance: ' + u.balance + ' points</div></div>')
        : '<div class="earn"><strong>No points on this order</strong><div class="muted">You ordered as a guest. <a href="#account" style="color:var(--accent);font-weight:700">Create an account</a> to earn points next time.</div></div>') +
      '<div class="acts"><a class="btn" href="#menu" data-act="order-done">Order more</a><button type="button" class="btn ghost" data-act="order-done">Done</button></div></div></div>';
  }
  views.cart = async function () {
    if (state.lastOrder) return '<div class="container page-head"><h1>Thank you!</h1></div>' + ticket(state.lastOrder);
    var k = calc();
    if (!k.lines.length) {
      return '<div class="container page-head"><h1>Your cart</h1></div><div class="container"><div class="card empty" style="margin-bottom:60px"><h3>Your cart is empty</h3><p>Pick something from the menu and it will show up here.</p><a class="btn" href="#menu">Browse the menu</a></div></div>';
    }
    var lines = k.lines.map(function (l) {
      return '<div class="line"><div><h3>' + esc(l.name) + '</h3><div class="sub">' + sar(l.price) + ' each</div></div><div class="right">' + stepper(l.id, l.qty) + '<span class="lt">' + price(l.price * l.qty) + '</span><button type="button" class="rm" data-act="remove" data-id="' + l.id + '" aria-label="Remove ' + esc(l.name) + ' from cart">' + svg('trash') + '</button></div></div>';
    }).join('');
    var pts;
    if (state.user) {
      pts = k.max >= rate
        ? '<div class="redeem"><label for="redeemRange">Use points <span class="muted">(you have ' + state.user.balance + ' from your coins)</span></label><input type="range" id="redeemRange" min="0" max="' + k.max + '" step="' + rate + '" value="' + k.used + '"><div class="rrow"><span id="rrVal">' + k.used + ' pts = ' + sar(k.discount) + ' off</span><span><button type="button" class="link-btn" data-act="redeem-max">Use max</button> · <button type="button" class="link-btn" data-act="redeem-none">None</button></span></div></div>'
        : '<p class="note" style="margin:12px 0">You have ' + state.user.balance + ' points. You can use points once you have at least ' + rate + '.</p>';
    } else {
      pts = '<p class="note" style="margin:12px 0">Orders need an account, so we can give you your coins. <a href="#account" data-act="auth-from-cart" style="color:var(--accent);font-weight:700">Sign in or create one</a> (it takes a few seconds).</p>';
    }
    var extras = state.user ? '<div class="field"><label for="oTable">Table or seat number <span class="muted">(optional)</span></label><input id="oTable" type="text" maxlength="10" placeholder="e.g. 5" autocomplete="off" value="' + esc(state.table) + '"></div><div class="field"><label for="oNote">Notes for the staff <span class="muted">(optional)</span></label><textarea id="oNote" rows="2" maxlength="200" placeholder="e.g. no sugar, extra spicy, less ice">' + esc(state.note) + '</textarea></div>' : '';
    return '<div class="container page-head"><h1>Your cart</h1></div><div class="container cart-grid"><div class="card">' + lines + '</div>' +
      '<aside class="card pad summary" aria-label="Order summary"><h2 style="font-size:1.3rem;margin-bottom:10px">Summary</h2>' +
      '<div class="sum-row"><span>Subtotal</span><span id="sumSub">' + sar(k.subtotal) + '</span></div>' +
      '<div class="sum-row" id="discRow"' + (k.used ? '' : ' hidden') + '><span>Points discount</span><span class="ok" id="sumDisc">− ' + sar(k.discount) + '</span></div>' +
      pts + extras +
      '<div class="sum-row total"><span>Total</span><span id="sumTotal">' + sar(k.total) + '</span></div>' +
      (state.user ? '<p class="note" id="sumEarn" style="margin-top:6px">You will earn ' + k.earned + ' ' + esc(CN.onyx.plural) + (isCloud() ? ' when your order is completed, plus a draw for a lucky drop.' : '.') + '</p>' : '') +
      (function () {
        var bad = Store.orderProblem(k.lines, state.user);
        if (!state.user) return '<a class="btn block" style="margin-top:16px" href="#account" data-act="auth-from-cart">Sign in to place your order</a>';
        return (bad ? '<p class="note" role="alert" style="margin-top:12px;color:var(--danger,#e5484d)">' + esc(bad) + '</p>' : '') + '<button type="button" class="btn block" style="margin-top:16px" data-act="checkout"' + (bad ? ' disabled' : '') + '>Place order</button>';
      })() +
      '<button type="button" class="btn ghost block sm" style="margin-top:10px" data-act="clear-cart">Clear cart</button></aside></div>';
  };
  function refreshSummary() {
    var k = calc();
    var set = function (id, t) { var e = document.getElementById(id); if (e) e.textContent = t; };
    set('sumDisc', '− ' + sar(k.discount)); set('sumTotal', sar(k.total)); set('rrVal', k.used + ' pts = ' + sar(k.discount) + ' off');
    set('sumEarn', 'You will earn ' + k.earned + ' ' + CN.onyx.plural + (isCloud() ? ' when your order is completed, plus a draw for a lucky drop.' : '.'));
    var d = $('#discRow'); if (d) d.hidden = !k.used;
  }

  /* --- rewards --- */
  views.rewards = async function () {
    var u = state.user;
    var top = u
      ? coinCards(u) + '<div class="stats" style="margin-top:12px"><div class="card stat"><div class="v">' + sar(Math.floor(u.balance / rate)) + '</div><div class="l">Value of your coins (' + u.balance + ' points)</div></div><div class="card stat"><div class="v">' + esc(Store.levelFor(u.lifetime).cur.name) + '</div><div class="l">Your level</div></div></div><div style="margin-top:14px">' + levelBlock(u.lifetime) + '</div>'
      : '<div class="card pad" style="display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap"><div><h2 style="font-size:1.3rem">Start earning today</h2><p class="muted">Create a free account and every order adds points.</p></div><a class="btn" href="#account">Create an account</a></div>';
    var cur = u ? Store.levelFor(u.lifetime).cur.name : null;
    var levels = C.levels.map(function (l) {
      return '<div class="card level' + (cur === l.name ? ' cur' : '') + '"><h3>' + esc(l.name) + '</h3><p class="muted">' + (l.min === 0 ? 'Where everyone starts' : l.min + ' lifetime points') + '</p>' + (cur === l.name ? '<span class="tag">Your level</span>' : '') + '</div>';
    }).join('');
    return '<div class="container page-head"><h1>Rewards</h1><p>Earn points on every order and use them to save on the next one.</p></div>' +
      '<div class="container" style="padding-bottom:60px">' + top +
      '<h2 class="h2" style="margin:44px 0 6px">How to earn coins</h2><p class="muted" style="margin-bottom:16px">Four easy steps. Coins are never given before the staff confirm your order, so nobody can cheat the system.</p>' +
      '<div class="steps four"><div class="card step-card"><div class="n">1</div><h3>Create an account</h3><p>Pick a name and a password. It is free and takes a few seconds.</p></div>' +
      '<div class="card step-card"><div class="n">2</div><h3>Place an order</h3><p>Add items to your cart while signed in, then press Place order. You can add your table number and a note.</p></div>' +
      '<div class="card step-card"><div class="n">3</div><h3>Pay and collect</h3><p>Pay at the counter. When the staff confirm your order it is marked Completed.</p></div>' +
      '<div class="card step-card"><div class="n">4</div><h3>Get your coins</h3><p>You get 1 ' + esc(CN.onyx.name) + ' (1 point) for every 1 ' + C.currency + ' you paid, plus one draw for a lucky drop.</p></div></div>' +
      '<div class="card pad" style="margin-top:14px"><strong>Spending coins:</strong> <span class="muted">' + rate + ' points = 1 ' + C.currency + ' off. Choose how many points to use in your cart before you place the order.</span></div>' +
      '<h2 class="h2" style="margin:44px 0 12px">Good to know</h2><div class="faq">' +
      '<details class="card pad"><summary>When do I get my coins?</summary><p class="muted">As soon as the staff confirm your order. You will also see a message on the site when it happens.</p></details>' +
      '<details class="card pad"><summary>Do I earn coins on the part I paid with points?</summary><p class="muted">No. Coins are earned on the amount you actually pay, after the points discount.</p></details>' +
      '<details class="card pad"><summary>What if my order is cancelled?</summary><p class="muted">Any points you used are returned to you, and no coins are earned for that order.</p></details>' +
      '<details class="card pad"><summary>What is a Treasure Hour?</summary><p class="muted">Now and then we run a Treasure Hour. While one is on, you will see a banner at the top of the site, and every order we confirm has a much better chance to drop Amethyst, Royal and Crown coins: 5% each in a Treasure Hour, 10% each in a Super Treasure Hour, 20% each in an Ultimate Treasure Hour and 30% each in the very rare Infinity Treasure Hour. The draw happens when we confirm your order at the counter.</p></details><details class="card pad"><summary>Can coins be taken back?</summary><p class="muted">Only if the staff confirmed your order by mistake and then undo it. Your coins and rank always match your confirmed orders.</p></details></div>' +
      '<h2 class="h2" style="margin:44px 0 6px">Four kinds of coins</h2><p class="muted" style="margin-bottom:16px">Every coin is worth points, and you can spend them all at checkout. The rarer the coin, the more it is worth.</p><div class="coins-info">' + KINDS.map(function (n) { return '<div class="card pad coin-card">' + coinIcon(n) + '<div><h3>' + esc(CN[n].name) + '</h3><p class="muted">Worth ' + CN[n].value + (CN[n].value === 1 ? ' point.' : ' points.') + (n === 'onyx' ? ' Earned on every order.' : ' Comes from lucky drops.') + '</p></div></div>'; }).join('') + '</div>' +
      '<h2 class="h2" style="margin:44px 0 6px">Lucky drops</h2><p class="muted" style="margin-bottom:16px">Every completed order gets one draw for a bonus, on top of your Onyx Coins.</p><div class="card drops">' + C.drops.map(function (d) { return '<div class="drop"><span class="ch">' + esc(d.chance) + '</span><span class="pz">' + esc(d.prize) + '</span><span class="nt muted">' + esc(d.note) + '</span></div>'; }).join('') + '</div>' +
      '<h2 class="h2" style="margin:44px 0 16px">Levels</h2><div class="levels">' + levels + '</div>' +
      '<h2 class="h2" style="margin:44px 0 16px">Points calculator</h2><div class="card pad calc"><label for="calcIn" style="font-weight:700">If I spend</label><input id="calcIn" type="number" min="0" step="1" inputmode="numeric" placeholder="0"><span>' + C.currency + '</span><span class="res" id="calcOut">I earn 0 Onyx Coins</span></div>' +
      '<div style="margin-top:30px"><a class="btn" href="#menu">Start ordering</a></div></div>';
  };

  /* --- leaderboard --- */
  views.leaderboard = async function () {
    var board = await Store.leaderboard(), me = state.user && state.user.id;
    var mine = me ? board.filter(function (b) { return b.id === me; })[0] : null;
    return '<div class="container page-head"><h1>Leaderboard</h1><p>Ranked by lifetime points earned. Spending points never lowers your rank.</p></div>' +
      '<div class="container" style="padding-bottom:60px">' +
      (mine ? '<div class="card pad" style="margin-bottom:18px"><strong>Your rank: #' + mine.rank + '</strong> <span class="muted">with ' + mine.lifetime + ' points</span></div>' : '') +
      (board.length ? podium(board, me) + (board.length > 3 ? boardRows(board.slice(3), me) : '') : emptyBoard()) + '</div>';
  };

  /* --- team --- */
  views.team = async function () {
    return '<div class="container page-head"><h1>Our Team</h1><p>The people behind BLACK &amp; RICH.</p></div><div class="container team">' +
      C.team.map(function (m) { return '<div class="card member"><div class="avatar" aria-hidden="true">' + initial(m.name) + '</div><h3>' + esc(m.name) + '</h3>' + (m.role ? '<span class="badge">' + esc(m.role) + '</span>' : '') + '</div>'; }).join('') + '</div>';
  };

  /* --- account --- */
  views.account = async function () {
    var u = state.user;
    if (!u) {
      var up = state.authTab === 'signup';
      return '<div class="container page-head"><h1>My Account</h1><p>' + (up ? 'Create a free account to earn points and appear on the leaderboard.' : 'Sign in to see your points, orders and rank.') + '</p></div>' +
        '<div class="container">' + coinCards({ onyx: 0, amethyst: 0, royal: 0, crown: 0 }) + '<p class="note" style="margin:10px 0 16px">These are your coins. They fill up after you sign in and your orders are completed.</p><div class="card pad auth"><div class="tabs" role="tablist"><button type="button" role="tab" data-act="auth-tab" data-tab="signin" aria-selected="' + !up + '">Sign in</button><button type="button" role="tab" data-act="auth-tab" data-tab="signup" aria-selected="' + up + '">Create account</button></div>' +
        '<form id="authForm" data-mode="' + (up ? 'signup' : 'signin') + '" novalidate>' +
        '<div class="field"><label for="aName">' + (up ? 'Display name (shown on the leaderboard)' : 'Name') + '</label><input id="aName" name="name" type="text" autocomplete="username" maxlength="20" required></div>' +
        '<div class="field"><label for="aPw">Password' + (up ? ' (6+ characters)' : '') + '</label><input id="aPw" name="password" type="password" autocomplete="' + (up ? 'new-password' : 'current-password') + '" required></div>' +
        '<div class="form-error" id="formError" role="alert"></div>' +
        '<button class="btn block" type="submit">' + (up ? 'Create account' : 'Sign in') + '</button></form></div></div>';
    }
    var board = await Store.leaderboard(), mine = board.filter(function (b) { return b.id === u.id; })[0] || { rank: '-' };
    var orders = await Store.ordersFor(u.id);
    var L = Store.levelFor(u.lifetime);
    return '<div class="container page-head"><h1>My Account</h1></div><div class="container" style="padding-bottom:60px">' +
      '<div class="profile"><div class="avatar" aria-hidden="true">' + initial(u.name) + '</div><div style="flex:1;min-width:0"><h2 style="font-size:1.6rem;overflow-wrap:anywhere">' + esc(u.name) + '</h2><div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px"><span class="badge">' + esc(L.cur.name) + '</span><span class="muted" style="font-size:.9rem">Member since ' + esc(new Date(u.created).toLocaleDateString(undefined, { dateStyle: 'medium' })) + '</span></div></div><button type="button" class="btn ghost sm" data-act="signout">Sign out</button></div>' +
      coinCards(u) + '<div class="stats" style="margin-top:12px"><div class="card stat"><div class="v">' + u.balance + '</div><div class="l">Points to spend</div></div><div class="card stat"><div class="v">' + u.lifetime + '</div><div class="l">Lifetime points</div></div><div class="card stat"><div class="v">#' + mine.rank + '</div><div class="l">Leaderboard rank of ' + board.length + '</div></div><div class="card stat"><div class="v">' + u.orderCount + '</div><div class="l">Orders</div></div></div>' +
      '<div style="margin-top:14px">' + levelBlock(u.lifetime) + '</div>' +
      '<h2 class="h2" style="margin:40px 0 4px;font-size:1.6rem">Order history</h2>' +
      (orders.length ? '<div class="orders">' + orders.map(function (o) {
        return '<div class="card order"><span class="code">' + esc(o.code) + '</span><span>' + price(o.total) + '</span>' + (o.status ? '<span class="badge st-' + esc(o.status) + '">' + esc(STATUS[o.status] || o.status) + '</span>' : '') + '<span class="ds">' + esc(dateStr(o.date)) + ' · ' + o.lines.map(function (l) { return l.qty + '× ' + esc(l.name); }).join(', ') + (o.earned ? ' · ' + (o.status && o.status !== 'done' ? (o.status === 'cancelled' ? '' : o.earned + ' ' + esc(CN.onyx.plural) + ' on completion') : '+' + o.earned + ' ' + esc(CN.onyx.plural)) : '') + (o.bonus ? ' · <span class="lucky">Lucky drop: ' + esc(bonusText(o.bonus)) + '</span>' : '') + '</span>' + (o.tableNo ? '<span class="ds">Table ' + esc(o.tableNo) + (o.note ? ' · Note: ' + esc(o.note) : '') + '</span>' : (o.note ? '<span class="ds">Note: ' + esc(o.note) + '</span>' : '')) + (o.status === 'new' || o.status === 'preparing' || o.status === 'ready' ? '<div class="ds">' + tracker(o.status) + '</div>' : '') + '<button type="button" class="btn ghost sm" data-act="reorder" data-code="' + esc(o.code) + '">Order again</button></div>';
      }).join('') + '</div>' : '<div class="card empty" style="margin-top:14px"><h3>No orders yet</h3><p>Your orders will show up here.</p><a class="btn" href="#menu">Browse the menu</a></div>') + '</div>';
  };

  /* --- admin (orders, menu, numbers) --- */
  function adminList(list, blocked, tab) {
    blocked = blocked || [];
    if (!list.length) return '<div class="card empty"><h3>' + (tab === 'done' ? 'No confirmed orders yet' : 'No orders to show') + '</h3><p>' + (tab === 'done' ? 'Orders you confirm with the secret code show up here.' : 'New orders appear here automatically.') + '</p></div>';
    return (tab === 'done' ? '<p class="note">Confirmed by mistake? Press Unconfirm. The coins from that order are taken back from the customer and the order goes back to Ready. You can confirm it again later with your secret code.</p>' : '') + list.map(function (o) {
      var st = o.status, open = st === 'new' || st === 'preparing' || st === 'ready';
      var who = esc(o.userName || 'Guest'), ex = ' data-code="' + esc(o.code) + '" data-who="' + who + '" data-total="' + num(o.total) + '"';
      var btns = '';
      if (st === 'new') btns += '<button type="button" class="btn sm" data-act="ord" data-id="' + o.id + '" data-st="preparing">Start preparing</button>';
      if (st === 'new' || st === 'preparing') btns += '<button type="button" class="btn sm" data-act="ord" data-id="' + o.id + '" data-st="ready">Mark ready</button>';
      if (open) btns += '<button type="button" class="btn sm" data-act="ord" data-id="' + o.id + '" data-st="done"' + ex + '>Mark done</button><button type="button" class="btn ghost sm" data-act="ord" data-id="' + o.id + '" data-st="cancelled"' + ex + '>Cancel</button>';
      if (st === 'done') btns += '<button type="button" class="btn ghost sm" data-act="unconfirm" data-id="' + o.id + '"' + ex + '>Unconfirm</button>';
      var isBlocked = o.userId && blocked.indexOf(o.userId) > -1;
      if (o.userId) btns += '<button type="button" class="btn ghost sm" data-act="block" data-uid="' + esc(o.userId) + '" data-flag="' + (isBlocked ? '0' : '1') + '" data-who="' + who + '">' + (isBlocked ? 'Unblock customer' : 'Block customer') + '</button>';
      return '<div class="card pad adm-order"><div class="adm-top"><span class="code">' + esc(o.code) + '</span><span class="badge st-' + esc(st) + '">' + esc(STATUS[st] || st) + '</span>' + (o.tableNo ? '<span class="tbl">Table ' + esc(o.tableNo) + '</span>' : '') + '<span class="muted">' + esc(dateStr(o.date)) + '</span></div>' +
        '<div class="adm-who"><strong>' + esc(o.userName || 'Guest') + '</strong>' + (o.userId ? '' : ' <span class="muted">(no account)</span>') + (isBlocked ? ' <span class="badge st-cancelled">Blocked</span>' : '') + '</div>' +
        '<ul class="adm-lines">' + o.lines.map(function (l) { return '<li>' + l.qty + ' × ' + esc(l.name) + '</li>'; }).join('') + '</ul>' +
        (o.note ? '<p class="adm-note"><b>Note:</b> ' + esc(o.note) + '</p>' : '') +
        '<div class="adm-sum"><span>Total ' + price(o.total) + (o.discount ? ' <span class="muted">(after ' + o.pointsUsed + ' pts)</span>' : '') + '</span>' + (o.userId ? '<span class="muted">' + (o.bonus ? 'Lucky drop: ' + esc(bonusText(o.bonus)) : (st === 'done' ? o.earned + ' ' + esc(CN.onyx.plural) + ' given' : (st === 'cancelled' ? 'No coins' : o.earned + ' ' + esc(CN.onyx.plural) + ' on completion'))) + '</span>' : '') + '</div>' +
        (btns ? '<div class="adm-acts">' + btns + '</div>' : '') + '</div>';
    }).join('');
  }
  function statsHtml(s) {
    if (!s) return '';
    function c(v, l) { return '<div class="card stat"><div class="v">' + v + '</div><div class="l">' + l + '</div></div>'; }
    var top = (s.top_today || []).map(function (t) { return esc(t.name) + ' × ' + t.qty; }).join(' · ');
    return '<div class="stats adm-stats">' + c(s.orders_today, 'Orders today') + c(s.open_now, 'Open now') + c(sar(Number(s.sales_today)), 'Sales today (confirmed)') + c(s.points_today, 'Onyx Coins given today') + '</div>' +
      '<p class="note" style="margin:8px 0 0">' + s.customers + ' customers · ' + s.done_today + ' confirmed and ' + s.cancelled_today + ' cancelled today' + (top ? ' · Top today: ' + top : '') + '</p>';
  }
  async function loadAdmin() {
    if (!Store.adminOrders || state.route !== 'admin') return;
    if (Store.adminStats) Store.adminStats().then(function (s) { var e = $('#admStats'); if (e && state.route === 'admin') e.innerHTML = statsHtml(s); });
    var tab = state.adminTab || 'open', box = $('#admList');
    if (tab === 'boost' && Store.boost) { state.boostAdmin = await Store.boost(true); var bb = $('#boostBox'); if (bb && state.route === 'admin' && (state.adminTab || 'open') === 'boost') bb.innerHTML = boostHtml(state.boostAdmin); return; }
    if (tab === 'menu' || !box) return;
    var r = await Store.adminOrders(tab === 'open' ? 'active' : tab === 'done' ? 'done' : 'all');
    if (state.route !== 'admin' || !$('#admList') || (state.adminTab || 'open') !== tab) return;
    if (r.ok) state.blocked = r.blocked || [];
    $('#admList').innerHTML = r.ok ? adminList(r.orders, state.blocked, tab) : '<div class="card empty"><h3>Could not load orders</h3><p>' + esc(r.error) + '</p></div>';
  }
  function prodForm(p) {
    var opts = C.categories.map(function (c) { return '<option value="' + c.id + '"' + (p && p.cat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
    return '<form class="card pad prod-form" data-pid="' + (p ? p.id : '') + '" novalidate>' +
      '<div class="pf-row"><input name="name" type="text" maxlength="60" placeholder="Item name" aria-label="Item name" value="' + (p ? esc(p.name) : '') + '" required><input name="price" type="number" min="0" max="300" step="0.5" inputmode="decimal" placeholder="Price" aria-label="Price in ' + C.currency + '" value="' + (p ? p.price : '') + '" required><select name="cat" aria-label="Category">' + opts + '</select></div>' +
      '<div class="pf-row"><label class="chk"><input type="checkbox" name="featured"' + (p && p.featured ? ' checked' : '') + '> Featured</label><label class="chk"><input type="checkbox" name="soldout"' + (p && p.soldout ? ' checked' : '') + '> Sold out</label>' +
      '<button class="btn sm" type="submit">' + (p ? 'Save' : 'Add item') + '</button>' + (p ? '<button type="button" class="btn ghost sm" data-act="prod-del" data-pid="' + p.id + '" data-name="' + esc(p.name) + '">Delete</button>' : '') + '</div>' +
      '<div class="form-error" role="alert"></div></form>';
  }
  function boostHtml(b) {
    var running = (b && b.running) || [], now = Date.now();
    function runOf(k) { return running.filter(function (r) { return r.kind === k && r.endsAt > now; })[0]; }
    var cards = BOOST_ORDER.map(function (k) {
      var m = BOOST[k], r = runOf(k);
      var len = m.mins === 60 ? '1 hour' : m.mins + ' minutes';
      return '<div class="card pad bo-card bo-' + k + (r ? ' on' : '') + '"><div class="bo-head"><h3>' + esc(m.name) + '</h3><span class="badge' + (r ? ' st-ready' : '') + '">' + (r ? 'Running' : 'Off') + '</span></div>' +
        '<p class="muted">Lasts ' + len + '. Every order you confirm has a ' + m.odds + '% chance for each rare coin: Amethyst, Royal and Crown (one prize at most per order). On the orders screen: ' + esc(m.look) + '.</p>' +
        (r ? '<p class="bo-left"><b data-endsat="' + r.endsAt + '">' + longTime(r.endsAt - now) + '</b> remaining</p>' : '') +
        '<div class="adm-acts"><button type="button" class="btn sm" data-act="boost-start" data-kind="' + k + '" data-name="' + esc(m.name) + '" data-len="' + len + '" data-odds="' + m.odds + '">' + (r ? 'Restart' : 'Start') + '</button>' +
        (r ? '<button type="button" class="btn ghost sm" data-act="boost-stop" data-id="' + r.id + '" data-name="' + esc(m.name) + '">Stop</button>' : '') + '</div></div>';
    }).join('');
    var any = running.some(function (r) { return r.endsAt > now; });
    return '<p class="note">Start a Treasure Hour whenever you like, as many times as you like. While one runs, the chance of rare coins goes up for every order you confirm. Open the orders screen on the counter laptop to show the effect and the countdown. If a stronger one starts while another runs, the stronger one counts, and the other carries on after it ends. Without a Treasure Hour the usual small chances apply.</p>' +
      '<div class="adm-acts" style="margin:6px 0 14px"><a class="btn ghost sm" href="display/" target="_blank" rel="noopener">Open the orders screen</a>' + (any ? '<button type="button" class="btn ghost sm" data-act="boost-stop" data-id="" data-name="every running Treasure Hour">Stop all</button>' : '') + '</div>' +
      '<div class="bo-grid">' + cards + '</div>';
  }
  function adminMenu() {
    return '<p class="note">Change a price, rename an item, mark it Featured or Sold out, or add a new one. Changes show on the menu right away. Old orders keep the price they were ordered at. New items use their category photo.</p>' +
      '<h3 class="adm-h">Add a new item</h3>' + prodForm(null) +
      '<h3 class="adm-h">Current menu</h3><div class="adm-list">' + C.products.map(prodForm).join('') + '</div>';
  }
  views.admin = async function () {
    var u = state.user;
    if (!isCloud()) return '<div class="container page-head"><h1>Orders</h1></div><div class="container"><div class="card empty"><h3>Admin tools need the online database</h3><p>This copy is running in local mode.</p></div></div>';
    if (!u || !u.isAdmin) return '<div class="container page-head"><h1>Orders</h1></div><div class="container"><div class="card empty"><h3>Admins only</h3><p>' + (u ? 'This account is not an admin.' : 'Sign in with the admin account to manage orders.') + '</p><a class="btn" href="#account">' + (u ? 'My account' : 'Sign in') + '</a></div></div>';
    var tab = state.adminTab || 'open';
    if (tab === 'menu' && Store.loadProducts) await Store.loadProducts(true);
    if (tab === 'boost' && Store.boost) state.boostAdmin = await Store.boost(true);
    setTimeout(function () { loadAdmin(); if (adminTimer) clearInterval(adminTimer); adminTimer = setInterval(function () { if (state.route === 'admin') loadAdmin(); }, 15000); }, 0);
    function tb(id, label) { return '<button type="button" class="chip' + (tab === id ? ' on' : '') + '" data-act="adm-tab" data-tab="' + id + '">' + label + '</button>'; }
    return '<div class="container page-head"><h1>Orders</h1><p>New orders show up here every few seconds. Coins are added to the customer only when you mark an order done with your secret code.</p></div>' +
      '<div class="container" style="padding-bottom:60px"><div id="admStats"></div>' +
      '<div class="chips adm-tabs" role="group" aria-label="Admin sections">' + tb('open', 'Open') + tb('done', 'Confirmed') + tb('all', 'All recent') + tb('menu', 'Menu') + tb('boost', 'Treasure Hours') + '<button type="button" class="chip" data-act="adm-refresh">Refresh</button><button type="button" class="chip" data-act="alerts-on">Sound and pop-up alerts</button></div>' +
      (tab === 'menu' ? '<div id="admMenu">' + adminMenu() + '</div>' : tab === 'boost' ? '<div id="boostBox">' + boostHtml(state.boostAdmin) + '</div>' : '<p class="note" style="margin:12px 0 0">You hear a sound and see a pop-up when a new order arrives, as long as this site is open in a browser tab.</p><div id="admList" class="adm-list" aria-live="polite"><div class="card empty"><p>Loading orders…</p></div></div>') +
      '<details class="card pad" style="margin-top:28px"><summary style="cursor:pointer;font-weight:700">Change the secret code</summary><form id="codeForm" style="margin-top:14px;display:grid;gap:10px;max-width:320px"><input name="old" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="Current code" aria-label="Current code" required><input name="new" type="password" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="New code (4 to 8 digits)" aria-label="New code" required><div class="form-error" id="codeMsg" role="alert"></div><button class="btn sm" type="submit">Save new code</button></form></details></div>';
  };

  function luckyNotice() {
    var u = state.user, lb = u && u.lastBonus;
    if (!lb) return;
    var key = 'br_seen_bonus_' + u.id, seen = null;
    try { seen = localStorage.getItem(key); } catch (e) {}
    if (seen === lb.code) return;
    try { localStorage.setItem(key, lb.code); } catch (e) {}
    setTimeout(function () { toast('Lucky drop on ' + lb.code + ': you won ' + bonusText(lb.bonus) + '!'); }, 400);
  }

  /* ---------- secret-code dialog ---------- */
  function askCode(msg, err) {
    return new Promise(function (resolve) {
      var ov = document.createElement('div'); ov.className = 'modal-ov';
      ov.innerHTML = '<div class="card pad modal" role="dialog" aria-modal="true" aria-labelledby="mdT"><h3 id="mdT">Secret code</h3><p class="muted">' + esc(msg) + '</p>' +
        '<input id="mdIn" type="password" inputmode="numeric" autocomplete="off" maxlength="8" aria-label="Secret code"><div class="form-error" id="mdErr" role="alert">' + esc(err || '') + '</div>' +
        '<div class="adm-acts"><button type="button" class="btn" id="mdOk">Confirm</button><button type="button" class="btn ghost" id="mdNo">Cancel</button></div></div>';
      document.body.appendChild(ov);
      var inp = ov.querySelector('#mdIn');
      function done(v) { ov.remove(); resolve(v); }
      ov.querySelector('#mdOk').onclick = function () { if (inp.value) done(inp.value); else ov.querySelector('#mdErr').textContent = 'Enter the code.'; };
      ov.querySelector('#mdNo').onclick = function () { done(null); };
      ov.addEventListener('keydown', function (e) { if (e.key === 'Enter') ov.querySelector('#mdOk').click(); if (e.key === 'Escape') done(null); });
      inp.focus();
    });
  }

  /* ---------- new-order alerts for the admin (works while the site is open in a tab) ---------- */
  var watch = { timer: null, seen: null, ctx: null, title: document.title };
  function audio() {
    try { watch.ctx = watch.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (watch.ctx.state === 'suspended') watch.ctx.resume(); } catch (e) {}
    return watch.ctx;
  }
  document.addEventListener('click', function () { if (state.user) audio(); });
  function beep() {
    var ctx = audio(); if (!ctx) return;
    try {
      [0, 0.28].forEach(function (t, i) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'sine'; o.frequency.value = i ? 1046 : 784; o.connect(g); g.connect(ctx.destination);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + t); g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.25);
        o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.27);
      });
    } catch (e) {}
  }
  function setOrderBadge(n) {
    var al = $('#adminLink'); if (al) al.textContent = 'Orders' + (n ? ' (' + n + ')' : '');
    document.title = n ? '(' + n + ') New order · ' + watch.title : watch.title;
  }
  async function pollNew() {
    if (!state.user || !state.user.isAdmin || !Store.newOrders) return;
    var list = await Store.newOrders(); if (!list) return;
    var first = !watch.seen; watch.seen = watch.seen || {};
    var fresh = list.filter(function (o) { return !watch.seen[o.id]; });
    list.forEach(function (o) { watch.seen[o.id] = 1; });
    setOrderBadge(list.length);
    if (first && list.length) toast(list.length + (list.length === 1 ? ' new order is waiting' : ' new orders are waiting'));
    else if (fresh.length) {
      fresh.forEach(function (o) {
        toast('New order ' + o.code + ' · ' + o.name + ' · ' + sar(o.total));
        try { if ('Notification' in window && Notification.permission === 'granted') new Notification('New order ' + o.code, { body: o.name + ' · ' + sar(o.total) }); } catch (e) {}
      });
      beep();
    }
    if ((fresh.length || first) && state.route === 'admin') loadAdmin();
  }
  function watchAdmin() {
    var on = !!(state.user && state.user.isAdmin && isCloud());
    if (on && !watch.timer) { pollNew(); watch.timer = setInterval(pollNew, 12000); }
    if (!on && watch.timer) { clearInterval(watch.timer); watch.timer = null; watch.seen = null; setOrderBadge(0); }
  }

  /* ---------- order progress for customers (works while the site is open) ---------- */
  var mine = { timer: null, seen: null };
  async function pollMine() {
    if (!state.user || state.user.isAdmin || !isCloud()) return;
    var list = await Store.ordersFor(state.user.id);
    if (!list || !list.length && mine.seen) return;
    mine.seen = mine.seen || {};
    var changed = false;
    list.forEach(function (o) {
      var prev = mine.seen[o.id];
      if (prev !== undefined && prev !== o.status) {
        changed = true;
        if (prev === 'done' && o.status !== 'cancelled') toast('Order ' + o.code + ' was reopened by the staff.');
        else if (o.status === 'ready') { toast('Your order ' + o.code + ' is ready! Come and get it.'); beep(); }
        else if (o.status === 'preparing') toast('Your order ' + o.code + ' is being prepared.');
        else if (o.status === 'done') toast('Order ' + o.code + ' is complete. Your coins were added.');
        else if (o.status === 'cancelled') toast('Order ' + o.code + ' was cancelled.');
        if (state.lastOrder && state.lastOrder.id === o.id) { state.lastOrder.status = o.status; state.lastOrder.pending = o.status !== 'done'; state.lastOrder.earned = o.earned; }
      }
      mine.seen[o.id] = o.status;
    });
    if (changed) {
      state.user = await Store.currentUser(true); updateChrome();
      if (state.route === 'account' || state.route === 'cart') await render();
    }
  }
  function watchMine() {
    var on = !!(state.user && !state.user.isAdmin && isCloud());
    if (on && !mine.timer) { pollMine(); mine.timer = setInterval(pollMine, 15000); }
    if (!on && mine.timer) { clearInterval(mine.timer); mine.timer = null; mine.seen = null; }
  }

  /* ---------- render ---------- */
  async function render(opts) {
    opts = opts || {};
    var token = ++state.token;
    state.route = route();
    state.user = await Store.currentUser(!!opts.nav);
    if (state.route !== 'admin' && adminTimer) { clearInterval(adminTimer); adminTimer = null; }
    luckyNotice();
    if (Store.loadProducts && state.route !== 'admin') await Store.loadProducts();
    if (Store.topItems && (state.route === 'menu' || state.route === 'home')) state.top = await Store.topItems() || [];
    var html = await views[state.route]();
    if (token !== state.token) return;
    view.innerHTML = html;
    if (opts.nav) {
      view.classList.remove('view-in'); void view.offsetWidth; view.classList.add('view-in');
      if (state.route === 'menu' && state.pendingCat) { var c = state.pendingCat; state.pendingCat = null; scrollToCat(c); }
      else window.scrollTo({ top: 0, behavior: 'instant' });
      if (opts.focus !== false) { try { view.focus({ preventScroll: true }); } catch (e) {} }
    }
    updateChrome();
    watchAdmin();
    watchMine();
  }
  function scrollToCat(id) {
    state.activeCat = id;
    $$('.chip').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === id); });
    if (id === 'all') { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    var el = document.getElementById('cat-' + id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function syncMenuControls(focusSel) {
    var cart = Store.getCart();
    $$('.item').forEach(function (li) {
      var id = li.dataset.pid, q = cart[id] || 0;
      li.classList.toggle('in-cart', q > 0);
      li.querySelector('.ctl').innerHTML = ctl(id, q);
    });
    if (focusSel) { var f = $(focusSel); if (f) f.focus(); }
  }

  /* ---------- events ---------- */
  document.addEventListener('click', async function (e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act, id = el.dataset.id;
    var cart = Store.getCart();
    switch (act) {
      case 'skip': e.preventDefault(); view.focus(); break;
      case 'theme': var t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light'; applyTheme(t); Store.setTheme(t); break;
      case 'nav': setNav(!document.body.classList.contains('nav-open')); break;
      case 'add':
        Store.setQty(id, 1); toast('Added to cart');
        updateChrome(); if (state.route === 'menu') syncMenuControls('[data-act="inc"][data-id="' + id + '"]'); break;
      case 'inc': case 'dec':
        if (act === 'inc' && (cart[id] || 0) >= C.limits.maxPerItem) { toast('You can order up to ' + C.limits.maxPerItem + ' of each item'); break; }
        Store.setQty(id, (cart[id] || 0) + (act === 'inc' ? 1 : -1));
        if (state.route === 'menu') { updateChrome(); syncMenuControls(((cart[id] || 0) + (act === 'inc' ? 1 : -1)) > 0 ? '[data-act="' + act + '"][data-id="' + id + '"]' : '[data-act="add"][data-id="' + id + '"]'); }
        else { await render(); updateChrome(); var again = $('[data-act="' + act + '"][data-id="' + id + '"]'); if (again) again.focus(); }
        break;
      case 'remove': Store.setQty(id, 0); toast('Removed from cart'); await render(); break;
      case 'clear-cart': Store.clearCart(); state.redeem = 0; toast('Cart cleared'); await render(); break;
      case 'cat-jump':
        if (state.route === 'menu') {
          if (state.query) { state.query = ''; var qi = $('#q'); if (qi) qi.value = ''; $('#menuSections').innerHTML = sectionsHtml(); }
          scrollToCat(el.dataset.cat);
        } else { state.pendingCat = el.dataset.cat; location.hash = '#menu'; }
        break;
      case 'clear-search': state.query = ''; $('#q').value = ''; $('#menuSections').innerHTML = sectionsHtml(); break;
      case 'redeem-max': state.redeem = Store.maxRedeemPoints(state.user, cartTotal()); await render(); break;
      case 'redeem-none': state.redeem = 0; await render(); break;
      case 'checkout':
        if (!state.user) { toast('Please sign in to place an order'); location.hash = '#account'; break; }
        el.disabled = true;
        var r = await Store.placeOrder(state.redeem, { note: state.note, table: state.table });
        if (!r.ok) { toast(r.error); el.disabled = false; break; }
        state.lastOrder = r.order; state.redeem = 0; state.note = ''; state.table = ''; if (r.order && r.order.id != null) { mine.seen = mine.seen || {}; mine.seen[r.order.id] = r.order.status; } window.scrollTo({ top: 0, behavior: 'instant' }); await render(); view.focus({ preventScroll: true });
        break;
      case 'order-done': state.lastOrder = null; if (el.tagName !== 'A') await render(); break;
      case 'auth-from-cart': state.afterAuth = 'cart'; break;
      case 'auth-tab': state.authTab = el.dataset.tab; await render(); break;
      case 'signout': await Store.signOut(); state.user = null; state.redeem = 0; state.authTab = 'signin'; toast('Signed out'); await render(); break;
      case 'adm-tab': state.adminTab = el.dataset.tab; await render(); break;
      case 'adm-refresh': await loadAdmin(); toast('Orders refreshed'); break;
      case 'ord':
        var st = el.dataset.st, ar;
        if (st === 'cancelled' && !confirm('Cancel ' + el.dataset.code + '? No coins are given, and any points used are returned.')) break;
        if (st === 'done') {
          var code = null, codeErr = '';
          for (;;) {
            code = await askCode('Order ' + el.dataset.code + ' · ' + el.dataset.who + ' · ' + el.dataset.total + ' SAR. Enter your secret code to confirm the payment and give the customer their coins.', codeErr);
            if (code === null) break;
            el.disabled = true; ar = await Store.setOrderStatus(Number(id), st, code); el.disabled = false;
            if (ar.ok || !/^Wrong secret code/.test(ar.error)) break;
            codeErr = ar.error;
          }
          if (code === null) break;
        } else { el.disabled = true; ar = await Store.setOrderStatus(Number(id), st); }
        if (!ar.ok) { toast(ar.error); el.disabled = false; break; }
        toast('Order ' + ar.order.code + ': ' + (STATUS[ar.order.status] || ar.order.status) + (ar.order.bonus ? '. Lucky drop: ' + bonusText(ar.order.bonus) + '!' : '')); await loadAdmin(); pollNew();
        break;
      case 'unconfirm':
        if (!confirm('Unconfirm ' + el.dataset.code + ' (' + el.dataset.who + ', ' + el.dataset.total + ' SAR)?\n\nThe coins from this order are taken back from the customer and the order goes back to Ready. You can confirm it again later with your secret code.')) break;
        el.disabled = true;
        var ur = await Store.unconfirmOrder(Number(id));
        if (!ur.ok) { toast(ur.error); el.disabled = false; break; }
        toast('Order ' + ur.order.code + ' is unconfirmed. Coins taken back.' + (ur.order.shortfall ? ' The customer had already spent ' + ur.order.shortfall + ' points of them.' : ''));
        await loadAdmin(); pollNew();
        break;
      case 'boost-start':
        if (!confirm('Start ' + el.dataset.name + '?\n\nIt lasts ' + el.dataset.len + '. Every order you confirm gets a ' + el.dataset.odds + '% chance for each rare coin (Amethyst, Royal, Crown).')) break;
        el.disabled = true;
        var bs = await Store.startBoost(el.dataset.kind);
        if (!bs.ok) { toast(bs.error); el.disabled = false; break; }
        state.boostAdmin = bs.boost; toast(el.dataset.name + ' is on'); await render(); refreshStrip();
        break;
      case 'boost-stop':
        el.disabled = true;
        var bp = await Store.stopBoost(el.dataset.id === '' ? null : el.dataset.id);
        if (!bp.ok) { toast(bp.error); el.disabled = false; break; }
        state.boostAdmin = bp.boost; toast('Stopped'); await render(); refreshStrip();
        break;
      case 'prod-del':
        if (!confirm('Delete "' + el.dataset.name + '" from the menu?\n\nOld orders keep it. You can add it again later.')) break;
        el.disabled = true;
        var dr = await Store.deleteProduct(el.dataset.pid);
        if (!dr.ok) { toast(dr.error); el.disabled = false; break; }
        toast('Deleted ' + el.dataset.name); await render();
        break;
      case 'alerts-on':
        audio(); beep();
        if ('Notification' in window) { var perm = await Notification.requestPermission(); toast(perm === 'granted' ? 'Alerts are on' : 'Sound is on. Desktop pop-ups are blocked in this browser.'); } else toast('Sound is on');
        break;
      case 'block':
        var blk = el.dataset.flag === '1';
        if (!confirm((blk ? 'Block ' : 'Unblock ') + el.dataset.who + '?' + (blk ? '\n\nThey will not be able to place orders, and their open orders are cancelled (points used are returned).' : ''))) break;
        el.disabled = true;
        var br = await Store.setBlocked(el.dataset.uid, blk);
        if (!br.ok) { toast(br.error); el.disabled = false; break; }
        toast(el.dataset.who + (blk ? ' is blocked' : ' is unblocked')); await loadAdmin();
        break;
      case 'reorder':
        var list = await Store.ordersFor(state.user.id), o = list.filter(function (x) { return x.code === el.dataset.code; })[0];
        if (o) { o.lines.forEach(function (l) { Store.setQty(l.id, (Store.getCart()[l.id] || 0) + l.qty); }); toast('Items added to cart'); location.hash = '#cart'; }
        break;
    }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'q') { state.query = t.value; $('#menuSections').innerHTML = sectionsHtml(); }
    else if (t.id === 'oNote') state.note = t.value;
    else if (t.id === 'oTable') state.table = t.value;
    else if (t.id === 'redeemRange') { state.redeem = Number(t.value); refreshSummary(); }
    else if (t.id === 'calcIn') {
      var v = Math.max(0, parseFloat(t.value) || 0), p = Math.floor(v * C.points.earnPerSar);
      $('#calcOut').textContent = 'I earn ' + p + ' Onyx Coins (worth ' + sar(Math.floor(p / rate)) + ' later)';
    }
  });

  document.addEventListener('submit', async function (e) {
    if (e.target.id === 'codeForm') {
      e.preventDefault();
      var cf = e.target, msg = $('#codeMsg'); msg.textContent = '';
      var cr = await Store.changeAdminCode(cf.old.value, cf.new.value);
      if (!cr.ok) { msg.textContent = cr.error; return; }
      cf.reset(); toast('Secret code changed'); return;
    }
    if (e.target.classList && e.target.classList.contains('prod-form')) {
      e.preventDefault();
      var pf = e.target, perr = pf.querySelector('.form-error'), pbtn = pf.querySelector('button[type=submit]'), nm = pf.name.value.trim(), pr = parseFloat(pf.price.value);
      perr.textContent = '';
      if (!nm) { perr.textContent = 'Enter a name.'; pf.name.focus(); return; }
      if (!isFinite(pr) || pr < 0 || pr > 300) { perr.textContent = 'Enter a price between 0 and 300.'; pf.price.focus(); return; }
      pbtn.disabled = true;
      var sr = await Store.saveProduct({ id: pf.dataset.pid || null, name: nm, price: pr, cat: pf.cat.value, featured: pf.featured.checked, soldout: pf.soldout.checked });
      pbtn.disabled = false;
      if (!sr.ok) { perr.textContent = sr.error; return; }
      toast(pf.dataset.pid ? 'Saved ' + nm : 'Added ' + nm);
      await render();
      return;
    }
    if (e.target.id !== 'authForm') return;
    e.preventDefault();
    var f = e.target, mode = f.dataset.mode, err = $('#formError');
    var btn = f.querySelector('button[type=submit]'); btn.disabled = true;
    var r = await (mode === 'signup' ? Store.signUp : Store.signIn)(f.name.value, f.password.value);
    btn.disabled = false;
    if (!r.ok) { err.textContent = r.error; (f.name.value.trim() ? f.password : f.name).focus(); return; }
    toast(mode === 'signup' ? 'Welcome, ' + r.user.name + '!' : 'Welcome back, ' + r.user.name);
    state.user = r.user; state.authTab = 'signin';
    if (state.afterAuth) { var dest = state.afterAuth; state.afterAuth = null; location.hash = '#' + dest; } else await render();
  });

  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setNav(false); $('#navBtn').focus(); } });
  window.addEventListener('resize', function () { if (window.innerWidth >= 900 && document.body.classList.contains('nav-open')) setNav(false); });
  window.addEventListener('hashchange', function () { setNav(false); if (route() !== 'account') state.afterAuth = null; render({ nav: true }); });


  /* ---------- Treasure Hour strip (everyone sees it while one is running) ---------- */
  var strip = { val: null, t: 0 };
  function paintStrip() {
    var el = $('#boostStrip'); if (!el) return;
    var b = strip.val, left = b && b.kind ? b.endsAt - Date.now() : 0;
    if (!b || !b.kind || left <= 0 || !BOOST[b.kind]) { if (!el.hidden) { el.hidden = true; el.className = 'boost-strip'; el.innerHTML = ''; } return; }
    var m = BOOST[b.kind], cls = 'boost-strip bs-' + b.kind;
    if (el.hidden || el.className !== cls) {
      el.className = cls; el.hidden = false;
      el.innerHTML = '<span class="bs-ic" aria-hidden="true">' + (b.kind === 'ultimate' ? '\u265B' : b.kind === 'infinity' ? '\u221E' : '\u2726') + '</span><span><b>' + esc(m.name) + '</b> is active right now</span><span class="bs-sub">Rare coins drop more often. Order now! Ends in <b class="bs-t"></b></span>';
    }
    var t = el.querySelector('.bs-t'); if (t) t.textContent = mmss(left);
  }
  async function refreshStrip(force) {
    if (!Store.boost) return;
    strip.val = await Store.boost(!!force); paintStrip();
  }
  setInterval(paintStrip, 1000);
  setInterval(function () { document.querySelectorAll('[data-endsat]').forEach(function (e) { e.textContent = longTime(Number(e.dataset.endsat) - Date.now()); }); }, 1000);
  setInterval(function () { refreshStrip(); }, 20000);

  /* ---------- start ---------- */
  applyTheme(document.documentElement.getAttribute('data-theme') || 'dark');
  $('#copy').textContent = '© ' + new Date().getFullYear() + ' ' + C.brand + '. All rights reserved.';
  render({ nav: true, focus: false });
  refreshStrip();
})();
