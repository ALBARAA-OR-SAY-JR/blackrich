/* BLACK & RICH — Supabase data layer.
   Replaces the local (this-browser-only) store when a Supabase URL + public key are set in
   config.js AND the Supabase library loaded. If either is missing the site keeps working in
   local mode. Prices, totals and points are always calculated on the server (see the SQL
   functions place_order / set_order_status), never trusted from the browser.
   Points rule: points for an order are added when the admin marks it Done. Points a customer
   spends are held at checkout and returned if the order is cancelled. */
(function () {
  'use strict';
  var C = window.BR_CONFIG, L = window.BRStore;
  if (!C.supabase || !C.supabase.url || !C.supabase.key) return;
  if (!window.supabase || !window.supabase.createClient) { console.warn('Supabase library not loaded: using local mode.'); return; }

  var sb = window.supabase.createClient(C.supabase.url, C.supabase.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });

  var NET = 'Could not reach the server. Check your connection and try again.';
  var cache = { user: undefined, at: 0 };
  var prodAt = 0, topAt = 0, topIds = [], boostAt = 0, boostVal = null;
  function invalidate() { cache.at = 0; }
  function clean(s) { return String(s || '').trim().replace(/\s+/g, ' '); }

  /* Customers sign in with a display name, so each name maps to a private internal email. */
  async function mkEmail(name) {
    var key = clean(name).toLowerCase(), hex = '';
    try {
      var buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('blackrich:' + key));
      hex = Array.prototype.map.call(new Uint8Array(buf), function (b) { return b.toString(16).padStart(2, '0'); }).join('').slice(0, 40);
    } catch (e) {
      new TextEncoder().encode(key).forEach(function (b) { hex += b.toString(16).padStart(2, '0'); });
      hex = hex.slice(0, 40);
    }
    return 'u' + hex + '@blackrich.example';
  }

  function mapOrder(r) {
    if (!r) return null;
    return {
      id: r.id, code: r.code, date: Date.parse(r.created_at), userId: r.user_id, userName: r.user_name,
      lines: (r.lines || []).map(function (l) { return { id: l.id, no: l.no, name: l.name, price: Number(l.price), qty: l.qty }; }),
      subtotal: Number(r.subtotal), pointsUsed: r.points_used, discount: Number(r.discount), total: Number(r.total),
      earned: r.earned, bonus: r.bonus || null, status: r.status, pending: r.status !== 'done',
      note: r.note || '', tableNo: r.table_no || '', readyAt: r.ready_at ? Date.parse(r.ready_at) : null, shortfall: r.shortfall || 0
    };
  }
  /* Server times are turned into this computer's clock so countdowns are right even if the clock is off. */
  function parseBoost(d) {
    var off = d && d.now ? Date.parse(d.now) - Date.now() : 0;
    return {
      kind: d && d.kind || null,
      endsAt: d && d.ends_at ? Date.parse(d.ends_at) - off : 0,
      running: ((d && d.running) || []).map(function (x) { return { id: x.id, kind: x.kind, endsAt: Date.parse(x.ends_at) - off }; })
    };
  }
  function errMsg(e) {
    var m = e && e.message ? String(e.message) : '';
    if (!m || /fetch|network|failed to|load failed/i.test(m)) return NET;
    return m;
  }

  async function loadUser(force) {
    if (!force && cache.at && Date.now() - cache.at < 20000) return cache.user;
    try {
      var s = await sb.auth.getSession();
      var session = s && s.data && s.data.session;
      if (!session) { cache = { user: null, at: Date.now() }; return null; }
      var r = await sb.from('profiles').select('id,name,balance,onyx,amethyst,royal,crown,blocked,lifetime,order_count,spent,is_admin,created_at').eq('id', session.user.id).maybeSingle();
      if (r.error) throw r.error;
      if (!r.data) { cache = { user: null, at: Date.now() }; return null; }
      var p = r.data;
      var u = { id: p.id, name: p.name, balance: p.balance, onyx: p.onyx, amethyst: p.amethyst, royal: p.royal, crown: p.crown, blocked: !!p.blocked, lastBonus: null, lifetime: p.lifetime, orderCount: p.order_count, spent: Number(p.spent), created: Date.parse(p.created_at), isAdmin: !!p.is_admin };
      try {
        var lb = await sb.from('orders').select('code,bonus').eq('user_id', p.id).not('bonus', 'is', null).order('created_at', { ascending: false }).limit(1);
        if (lb.data && lb.data[0]) u.lastBonus = lb.data[0];
      } catch (e) { /* the lucky-drop notice is optional */ }
      cache = { user: u, at: Date.now() };
      return u;
    } catch (e) {
      return cache.user || null;
    }
  }

  var Cloud = {
    mode: 'cloud',

    currentUser: function (force) { return loadUser(force); },

    signUp: async function (name, password) {
      name = clean(name);
      if (name.length < 2 || name.length > 20) return { ok: false, error: 'Choose a name between 2 and 20 characters.' };
      if (String(password || '').length < 6) return { ok: false, error: 'Password must be at least 6 characters.' };
      try {
        var av = await sb.rpc('name_available', { p_name: name });
        if (av.error) throw av.error;
        if (av.data === false) return { ok: false, error: 'That name is already taken. Try another one or sign in.' };
        var r = await sb.auth.signUp({ email: await mkEmail(name), password: password, options: { data: { name: name } } });
        if (r.error) {
          if (/already registered/i.test(r.error.message)) return { ok: false, error: 'That name is already taken. Try another one or sign in.' };
          return { ok: false, error: errMsg(r.error) };
        }
        if (!r.data.session) return { ok: false, error: 'Sign-up is set to require email confirmation. Ask the admin to turn that off.' };
        invalidate();
        var u = await loadUser(true);
        return u ? { ok: true, user: u } : { ok: false, error: 'Your account was created but could not be loaded. Please sign in.' };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },

    signIn: async function (name, password) {
      name = clean(name);
      if (!name || !password) return { ok: false, error: 'Enter your name and password.' };
      try {
        var r = await sb.auth.signInWithPassword({ email: await mkEmail(name), password: password });
        if (r.error) {
          if (/invalid login/i.test(r.error.message)) return { ok: false, error: 'Wrong name or password. Please try again.' };
          return { ok: false, error: errMsg(r.error) };
        }
        invalidate();
        var u = await loadUser(true);
        return u ? { ok: true, user: u } : { ok: false, error: 'Could not load your account. Please try again.' };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },

    signOut: async function () {
      try { await sb.auth.signOut(); } catch (e) { /* ignore */ }
      cache = { user: null, at: Date.now() };
    },

    placeOrder: async function (pointsUsed, extra) {
      extra = extra || {};
      var full = L.cartLines();
      var lines = full.map(function (l) { return { id: l.id, qty: l.qty }; });
      if (!lines.length) return { ok: false, error: 'Your cart is empty.' };
      var bad = L.orderProblem(full, await loadUser(false));
      if (bad) return { ok: false, error: bad };
      try {
        var r = await sb.rpc('place_order', { p_lines: lines, p_points: Math.max(0, Math.floor(pointsUsed || 0)), p_note: clean(extra.note).slice(0, 200) || null, p_table: clean(extra.table).slice(0, 10) || null });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        L.clearCart();
        invalidate();
        return { ok: true, order: mapOrder(r.data.order) };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },

    ordersFor: async function (userId) {
      try {
        var r = await sb.from('orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(30);
        if (r.error) throw r.error;
        return r.data.map(mapOrder);
      } catch (e) { return []; }
    },

    leaderboard: async function () {
      try {
        var r = await sb.rpc('get_leaderboard', { p_limit: 200 });
        if (r.error) throw r.error;
        var me = cache.user && cache.user.id;
        return r.data.map(function (x) {
          return { rank: Number(x.pos), id: x.is_me && me ? me : 'p' + x.pos, name: x.name, lifetime: x.lifetime, level: L.levelFor(x.lifetime).cur.name };
        });
      } catch (e) { return []; }
    },

    /* ---- admin (the server refuses these for non-admins) ---- */
    adminOrders: async function (filter) {
      var q = sb.from('orders').select('*').order('created_at', { ascending: false }).limit(100);
      if (filter === 'active') q = q.in('status', ['new', 'preparing', 'ready']);
      else if (filter === 'done') q = q.eq('status', 'done');
      var r = await q;
      if (r.error) return { ok: false, error: errMsg(r.error) };
      var b = await sb.rpc('admin_blocked');
      return { ok: true, orders: r.data.map(mapOrder), blocked: b.error || !b.data ? [] : b.data };
    },
    setBlocked: async function (userId, flag) {
      try {
        var r = await sb.rpc('set_user_blocked', { p_user: userId, p_blocked: !!flag });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        return { ok: true, blocked: !!flag };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    setOrderStatus: async function (id, status, code) {
      try {
        var r = await sb.rpc('set_order_status', { p_id: id, p_status: status, p_code: code || null });
        invalidate();
        if (r.error) return { ok: false, error: errMsg(r.error) };
        if (r.data && r.data.error) return { ok: false, error: r.data.error };
        return { ok: true, order: mapOrder(r.data) };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    newOrders: async function () {
      try {
        var r = await sb.from('orders').select('id,code,user_name,total').eq('status', 'new').order('id');
        if (r.error) return null;
        return r.data.map(function (x) { return { id: x.id, code: x.code, name: x.user_name || 'Guest', total: Number(x.total) }; });
      } catch (e) { return null; }
    },
    unconfirmOrder: async function (id) {
      try {
        var r = await sb.rpc('unconfirm_order', { p_id: id });
        invalidate();
        if (r.error) return { ok: false, error: errMsg(r.error) };
        return { ok: true, order: mapOrder(r.data) };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    adminStats: async function () {
      try {
        var r = await sb.rpc('admin_stats');
        if (r.error) return null;
        return r.data;
      } catch (e) { return null; }
    },
    saveProduct: async function (p) {
      try {
        var r = await sb.rpc('admin_save_product', { p_id: p.id == null ? null : Number(p.id), p_name: p.name, p_price: Number(p.price), p_category: p.cat, p_featured: !!p.featured, p_soldout: !!p.soldout });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        await Cloud.loadProducts(true);
        return { ok: true, product: r.data };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    deleteProduct: async function (id) {
      try {
        var r = await sb.rpc('admin_delete_product', { p_id: Number(id) });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        await Cloud.loadProducts(true);
        return { ok: true };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    /* The menu lives in the database so the admin can change prices and items. config.js is the fallback. */
    loadProducts: async function (force) {
      if (!force && prodAt && Date.now() - prodAt < 30000) return;
      try {
        var r = await sb.from('products').select('id,no,name,category,price,featured,soldout').order('no');
        if (r.error || !r.data) return;
        var list = r.data.map(function (x) { return { id: x.id, no: x.no, cat: x.category, name: x.name, price: Number(x.price), featured: !!x.featured, soldout: !!x.soldout }; });
        C.products.length = 0;
        list.forEach(function (x) { C.products.push(x); });
        prodAt = Date.now();
      } catch (e) { /* keep the menu we already have */ }
    },
    topItems: async function () {
      if (topAt && Date.now() - topAt < 60000) return topIds;
      try {
        var r = await sb.rpc('top_items');
        if (!r.error && Array.isArray(r.data)) { topIds = r.data; topAt = Date.now(); }
      } catch (e) { /* the badge is optional */ }
      return topIds;
    },
    /* Treasure Hours: boosted lucky-drop chances. Anyone can see which one is running; only the admin can start or stop one. */
    boost: async function (force) {
      if (!force && boostAt && Date.now() - boostAt < 15000) return boostVal;
      try {
        var r = await sb.rpc('active_boost');
        if (!r.error && r.data) { boostVal = parseBoost(r.data); boostAt = Date.now(); }
      } catch (e) { /* the banner is optional */ }
      return boostVal;
    },
    startBoost: async function (kind) {
      try {
        var r = await sb.rpc('admin_start_boost', { p_kind: kind });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        boostVal = parseBoost(r.data); boostAt = Date.now();
        return { ok: true, boost: boostVal };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    stopBoost: async function (id) {
      try {
        var r = await sb.rpc('admin_stop_boost', { p_id: id == null ? null : Number(id) });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        boostVal = parseBoost(r.data); boostAt = Date.now();
        return { ok: true, boost: boostVal };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    },
    changeAdminCode: async function (oldCode, newCode) {
      try {
        var r = await sb.rpc('change_admin_code', { p_old: oldCode, p_new: newCode });
        if (r.error) return { ok: false, error: errMsg(r.error) };
        if (r.data && r.data.error) return { ok: false, error: r.data.error };
        return { ok: true };
      } catch (e) { return { ok: false, error: errMsg(e) }; }
    }
  };

  window.BRStore = Object.assign({}, L, Cloud);
})();
