/* BLACK & RICH — data layer.
   Today everything is saved in this browser (localStorage), so accounts, points and the
   leaderboard only exist on the device they were created on.
   Every method that touches customers or orders is async on purpose: a shared backend
   (e.g. Supabase) can replace this file later without touching the UI. */
(function () {
  'use strict';
  var C = window.BR_CONFIG;
  var PFX = 'br_v1_';
  var mem = {};

  function read(k, def) {
    if (k in mem) return mem[k];
    var v = def;
    try {
      var raw = localStorage.getItem(PFX + k);
      if (raw != null) v = JSON.parse(raw);
    } catch (e) { /* storage unavailable: stay in memory */ }
    mem[k] = v;
    return v;
  }
  function write(k, v) {
    mem[k] = v;
    try { localStorage.setItem(PFX + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
  }

  function product(id) {
    for (var i = 0; i < C.products.length; i++) if (C.products[i].id === Number(id)) return C.products[i];
    return null;
  }

  async function hashPw(pw, salt, method) {
    var data = salt + ':' + pw;
    if (method !== 'd') {
      try {
        if (window.crypto && crypto.subtle) {
          var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
          return 's:' + Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
        }
      } catch (e) { /* fall through */ }
    }
    var h = 5381;
    for (var i = 0; i < data.length; i++) h = ((h << 5) + h + data.charCodeAt(i)) | 0;
    return 'd:' + (h >>> 0).toString(16);
  }
  function rid() { return Math.random().toString(36).slice(2, 10); }

  function users() { return read('users', []); }
  function orders() { return read('orders', []); }

  function publicUser(u) {
    return u && { id: u.id, name: u.name, balance: u.balance, lifetime: u.lifetime, orderCount: u.orderCount, spent: u.spent, created: u.created };
  }

  var Store = {
    /* ---------- theme ---------- */
    getTheme: function () { return read('theme', null); },
    setTheme: function (t) { write('theme', t); },

    /* ---------- cart (per device) ---------- */
    getCart: function () { return Object.assign({}, read('cart', {})); },
    setQty: function (id, q) {
      var c = read('cart', {});
      q = Math.max(0, Math.min(C.limits.maxPerItem, Math.floor(q)));
      if (q === 0) delete c[id]; else c[id] = q;
      write('cart', c);
      return Store.getCart();
    },
    clearCart: function () { write('cart', {}); },
    cartLines: function () {
      var c = read('cart', {}), out = [];
      Object.keys(c).forEach(function (id) {
        var p = product(id);
        if (p && c[id] > 0) out.push({ id: p.id, no: p.no, name: p.name, price: p.price, qty: c[id], soldout: !!p.soldout });
      });
      return out;
    },

    /* ---------- accounts ---------- */
    sessionId: function () { return read('session', null); },
    currentUser: async function () {
      var id = read('session', null);
      if (!id) return null;
      var u = users().find(function (x) { return x.id === id; });
      if (!u) { write('session', null); return null; }
      return publicUser(u);
    },
    signUp: async function (name, password) {
      name = String(name || '').trim().replace(/\s+/g, ' ');
      if (name.length < 2 || name.length > 20) return { ok: false, error: 'Choose a name between 2 and 20 characters.' };
      if (String(password || '').length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
      var list = users();
      var key = name.toLowerCase();
      if (list.some(function (u) { return u.key === key; })) return { ok: false, error: 'That name is already taken. Try another one or sign in.' };
      var salt = rid() + rid();
      var u = { id: 'u_' + rid(), name: name, key: key, salt: salt, hash: await hashPw(password, salt), balance: 0, lifetime: 0, orderCount: 0, spent: 0, created: Date.now() };
      list.push(u);
      write('users', list);
      write('session', u.id);
      return { ok: true, user: publicUser(u) };
    },
    signIn: async function (name, password) {
      var key = String(name || '').trim().replace(/\s+/g, ' ').toLowerCase();
      var u = users().find(function (x) { return x.key === key; });
      if (!u) return { ok: false, error: 'No account with that name. Check the spelling or create an account.' };
      var method = u.hash.slice(0, 2) === 'd:' ? 'd' : 's';
      var h = await hashPw(password || '', u.salt, method);
      if (h !== u.hash) return { ok: false, error: 'Wrong password. Please try again.' };
      write('session', u.id);
      return { ok: true, user: publicUser(u) };
    },
    signOut: function () { write('session', null); },

    /* ---------- points ---------- */
    maxRedeemPoints: function (user, subtotal) {
      if (!user) return 0;
      var rate = C.points.redeemPointsPerSar;
      var byBalance = Math.floor(user.balance / rate) * rate;
      var byTotal = Math.floor(subtotal) * rate;
      return Math.max(0, Math.min(byBalance, byTotal));
    },
    levelFor: function (lifetime) {
      var L = C.levels, cur = L[0], next = null;
      for (var i = 0; i < L.length; i++) {
        if (lifetime >= L[i].min) { cur = L[i]; next = L[i + 1] || null; }
      }
      var pct = next ? Math.min(100, Math.round(((lifetime - cur.min) / (next.min - cur.min)) * 100)) : 100;
      return { cur: cur, next: next, pct: pct, toNext: next ? next.min - lifetime : 0 };
    },

    /* ---------- orders ---------- */
    /* Why this cart cannot be ordered right now (or null). Shared by the cart screen and both backends. */
    orderProblem: function (lines, user) {
      var lim = C.limits, n = 0, sub = 0;
      if (!lines.length) return 'Your cart is empty.';
      lines.forEach(function (l) { n += l.qty; sub += l.price * l.qty; });
      var so = lines.filter(function (l) { return l.soldout; })[0];
      if (so) return so.name + ' is sold out right now. Please remove it from your cart.';
      if (!user) return 'Please sign in to place an order.';
      if (user.blocked) return 'This account cannot place orders. Please talk to the staff.';
      if (n > lim.maxItems) return 'You can order up to ' + lim.maxItems + ' items at a time.';
      if (sub > lim.maxTotal) return 'This order is too large. Please keep it under ' + lim.maxTotal + ' SAR or talk to the staff.';
      return null;
    },
    placeOrder: async function (pointsUsed) {
      var lines = Store.cartLines();
      if (!lines.length) return { ok: false, error: 'Your cart is empty.' };
      var cur = read('session', null);
      var bad = Store.orderProblem(lines, cur ? users().find(function (x) { return x.id === cur; }) : null);
      if (bad) return { ok: false, error: bad };
      var subtotal = lines.reduce(function (s, l) { return s + l.price * l.qty; }, 0);
      var list = users();
      var uid = read('session', null);
      var u = uid ? list.find(function (x) { return x.id === uid; }) : null;
      var rate = C.points.redeemPointsPerSar;
      var used = 0;
      if (u && pointsUsed > 0) {
        used = Math.min(Math.floor(pointsUsed / rate) * rate, Store.maxRedeemPoints(u, subtotal));
      }
      var discount = used / rate;
      var total = subtotal - discount;
      var earned = u ? Math.floor(total * C.points.earnPerSar) : 0;
      var all = orders();
      var seq = read('orderSeq', 1000) + 1;
      write('orderSeq', seq);
      var order = {
        code: 'BR-' + seq, date: Date.now(), userId: u ? u.id : null, userName: u ? u.name : null,
        lines: lines, subtotal: subtotal, pointsUsed: used, discount: discount, total: total, earned: earned
      };
      all.push(order);
      write('orders', all.slice(-200));
      if (u) {
        u.balance = u.balance - used + earned;
        u.lifetime += earned;
        u.orderCount += 1;
        u.spent += total;
        write('users', list);
      }
      Store.clearCart();
      return { ok: true, order: order, user: publicUser(u) };
    },
    ordersFor: async function (userId) {
      return orders().filter(function (o) { return o.userId === userId; }).sort(function (a, b) { return b.date - a.date; });
    },

    /* ---------- leaderboard ---------- */
    leaderboard: async function () {
      return users().slice().sort(function (a, b) {
        return (b.lifetime - a.lifetime) || (a.created - b.created);
      }).map(function (u, i) {
        return { rank: i + 1, id: u.id, name: u.name, lifetime: u.lifetime, level: Store.levelFor(u.lifetime).cur.name };
      });
    }
  };

  window.BRStore = Store;
})();
