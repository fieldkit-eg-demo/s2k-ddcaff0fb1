/* Saeidy 2000 — static demo storefront (browser only) */
(function () {
  'use strict';
  var SEED = window.S2K_SEED || null;
  var DB_KEY = 's2k_db_v1';
  var CART_KEY = 's2k_cart_v1';
  var SESS_KEY = 's2k_admin_v1';

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function freshDb() {
    return {
      v: 1,
      products: clone(SEED.products),
      departments: clone(SEED.departments || []),
      categories: clone(SEED.categories),
      zones: clone(SEED.zones),
      settings: clone(SEED.settings),
      content: clone(SEED.content || {}),
      orders: [],
      admin: null,
      counter: 0,
      deletedProducts: []
    };
  }

  function migrate(db) {
    var s = SEED.settings || {};
    if (db.seedRev !== SEED.seedRev) {
      var keepOrders = db.orders || [], keepAdmin = db.admin || null, keepCounter = db.counter || 0;
      var keepEdits = (db.products || []).filter(function (p) { return p && (p.edited || p.updatedAt); });
      var keepDeleted = db.deletedProducts || [];
      var st = clone(SEED.settings || {});
      if (db.settings && db.settings.instapay) st.instapay = db.settings.instapay;
      if (db.settings && db.settings.instapayName) st.instapayName = db.settings.instapayName;
      if (db.settings && db.settings.sitePass) {
        st.sitePassHash = gateHash(db.settings.sitePass);
        delete st.sitePass;
      } else if (db.settings && db.settings.sitePassHash) {
        st.sitePassHash = db.settings.sitePassHash;
      }
      db.products = clone(SEED.products || []);
      if (keepEdits.length) {
        var editMap = {};
        db.products.forEach(function (p) { editMap[p.id] = p; });
        keepEdits.forEach(function (p) { editMap[p.id] = p; });
        db.products = Object.keys(editMap).map(function (k) { return editMap[k]; });
      }
      if (keepDeleted.length) {
        db.products = db.products.filter(function (p) { return keepDeleted.indexOf(p.id) < 0; });
      }
      db.deletedProducts = keepDeleted;
      db.departments = clone(SEED.departments || []);
      db.categories = clone(SEED.categories || []);
      db.zones = clone(SEED.zones || []);
      db.settings = st;
      var keepContent = db.content || {};
      db.content = clone(SEED.content || {});
      Object.keys(keepContent || {}).forEach(function (k) { db.content[k] = keepContent[k]; });
      db.orders = keepOrders;
      db.admin = keepAdmin;
      db.counter = keepCounter;
      db.seedRev = SEED.seedRev;
      db.imgRev = 2;
      db.govNamesEn = clone(SEED.govNamesEn || {});
      db.v = SEED.version;
    }
    if (!db.deletedProducts) db.deletedProducts = [];
    if (!db.departments || !db.departments.length) {
      db.departments = clone(SEED.departments || []);
      db.categories = clone(SEED.categories || []);
    }
    var cmap = {};
    (db.categories || []).forEach(function (c) { cmap[c.id] = c; });
    (db.products || []).forEach(function (p) {
      if (!p.deptId && cmap[p.categoryId]) p.deptId = cmap[p.categoryId].deptId;
    });
    if (!db.settings) db.settings = {};
    (db.categories || []).forEach(function (c) {
      if (!c.image) {
        var sc = (SEED.categories || []).filter(function (x) { return x.id === c.id; })[0];
        if (sc && sc.image) c.image = sc.image;
      }
    });
    return db;
  }

  function loadDb() {
    try {
      var raw = localStorage.getItem(DB_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        var before = parsed.seedRev;
        var out = migrate(parsed);
        if (out.seedRev !== before) { try { localStorage.setItem(DB_KEY, JSON.stringify(out)); } catch (e) {} }
        return out;
      }
    } catch (e) {}
    var db = freshDb();
    try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
    return db;
  }

  var DB = null;

  function saveDb() {
    try {
      localStorage.setItem(DB_KEY, JSON.stringify(DB));
      return true;
    } catch (e) {
      alert('مفيش مساحة في المتصفح لحفظ التعديل. جرّب صورة أصغر.');
      return false;
    }
  }

  function loadCart() {
    try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { return []; }
  }
  function saveCart(c) { try { localStorage.setItem(CART_KEY, JSON.stringify(c)); } catch (e) {} }

  // ---------- wishlist (device only, no account) ----------
  var WISH_KEY = 's2k_wish_v1';
  function loadWish() {
    try {
      var a = JSON.parse(localStorage.getItem(WISH_KEY) || '[]');
      return Object.prototype.toString.call(a) === '[object Array]' ? a.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function saveWish(a) { try { localStorage.setItem(WISH_KEY, JSON.stringify(a)); } catch (e) {} }
  function wishHas(id) { return loadWish().indexOf(id) !== -1; }
  function wishToggle(id) {
    var a = loadWish(), i = a.indexOf(id);
    if (i === -1) a.push(id); else a.splice(i, 1);
    saveWish(a);
    return a.indexOf(id) !== -1;
  }
  function wishCount() { return loadWish().length; }
  function paintWishCount() {
    var link = document.querySelector('.hdr-side .ico[href$="/wish"]');
    if (!link) return;
    var n = wishCount(), d = link.querySelector('.dot');
    if (!n) { if (d) d.parentNode.removeChild(d); return; }
    if (!d) { d = document.createElement('span'); d.className = 'dot'; link.appendChild(d); }
    d.textContent = n;
  }

  // ---------- recent searches (device only) ----------
  var RECENT_KEY = 's2k_recent_v1';
  function loadRecent() {
    try {
      var a = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Object.prototype.toString.call(a) === '[object Array]' ? a.filter(function (x) { return typeof x === 'string' && x; }).slice(0, 6) : [];
    } catch (e) { return []; }
  }
  function pushRecent(term) {
    term = String(term || '').trim();
    if (!term) return;
    var a = loadRecent().filter(function (x) { return x.toLowerCase() !== term.toLowerCase(); });
    a.unshift(term);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(a.slice(0, 6))); } catch (e) {}
  }
  function clearRecent() { try { localStorage.removeItem(RECENT_KEY); } catch (e) {} }

  var cart = null;

  function session() {
    try { return JSON.parse(localStorage.getItem(SESS_KEY) || 'null'); } catch (e) { return null; }
  }
  function setSession(v) {
    if (v) localStorage.setItem(SESS_KEY, JSON.stringify(v));
    else localStorage.removeItem(SESS_KEY);
  }

  // ---------- language & text ----------
  var S = {};
  function t(lang, key) {
    var ov = DB.content && DB.content[key];
    if (ov && ov[lang]) return ov[lang];
    if (S[lang] && S[lang][key] != null) return S[lang][key];
    if (S.ar && S.ar[key] != null) return S.ar[key];
    if (S.en && S.en[key] != null) return S.en[key];
    return String(key).replace(/_/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); });
  }
  function money(lang, n) {
    var v = Number(n) || 0;
    return v.toLocaleString('en-US') + (lang === 'ar' ? ' ج.م' : ' EGP');
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function fill(s, map) {
    return String(s == null ? '' : s).replace(/\{(\w+)\}/g, function (m, k) {
      return map && map[k] != null ? String(map[k]) : m;
    });
  }
  var COUNT_DEFAULT = {
    ar: { products_count: '{n} منتج', products_count_one: 'منتج واحد', products_count_two: 'منتجين', products_count_few: '{n} منتجات', products_count_none: 'مفيش منتجات' },
    en: { products_count: '{n} products', products_count_one: '1 product', products_count_two: '2 products', products_count_few: '{n} products', products_count_none: 'No products' }
  };
  function countLabel(lang, n) {
    var key = n === 0 ? 'products_count_none' : n === 1 ? 'products_count_one' : n === 2 ? 'products_count_two' : (n >= 3 && n <= 10 ? 'products_count_few' : 'products_count');
    var s = t(lang, key);
    if (!s || s === key) s = (COUNT_DEFAULT[lang] || COUNT_DEFAULT.ar)[key];
    return fill(s, { n: n });
  }
  function hashQuery() {
    var h = location.hash || '';
    var i = h.indexOf('?');
    var q = {};
    if (i === -1) return q;
    h.slice(i + 1).split('&').forEach(function (kv) {
      if (!kv) return;
      var a = kv.split('=');
      q[decodeURIComponent(a[0])] = decodeURIComponent((a[1] || '').replace(/\+/g, ' '));
    });
    return q;
  }
  function qstr(q) {
    var out = [];
    Object.keys(q).forEach(function (k) {
      var v = q[k];
      if (v === '' || v == null) return;
      out.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
    });
    return out.length ? '?' + out.join('&') : '';
  }

  // ---- phone helpers: keep the number readable in RTL ----
  function digitsOf(v) { return String(v || '').replace(/[^0-9]/g, ''); }
  function phoneText(v) {
    var d = digitsOf(v);
    if (!d) return '';
    if (d.indexOf('20') === 0 && d.length === 12) return '+20 ' + d.slice(2, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8);
    if (d.charAt(0) === '0' && d.length === 11) return '+20 ' + d.slice(1, 4) + ' ' + d.slice(4, 7) + ' ' + d.slice(7);
    return '+' + d;
  }
  function telHref(v) { return 'tel:+' + digitsOf(v); }
  // Egyptian mobile: strip spaces, dashes and a +20 or 0020 prefix, then 010/011/012/015 + 8 digits
  function egMobile(v) {
    var d = String(v || '').replace(/[\s\-()\u2013\u2014.]/g, '');
    if (d.indexOf('+20') === 0) d = '0' + d.slice(3);
    else if (d.indexOf('0020') === 0) d = '0' + d.slice(4);
    return /^01[0125][0-9]{8}$/.test(d) ? d : '';
  }
  function waHref(v, text) { return 'https://wa.me/' + digitsOf(v) + (text ? '?text=' + encodeURIComponent(text) : ''); }
  function waOrderHref(lang) {
    var L = [];
    L.push(lang === 'en' ? 'New order - Saeidy 2000' : 'طلب جديد - صعيدي 2000');
    cart.forEach(function (l) {
      var p = prodById(l.id);
      if (!p) return;
      L.push('- ' + pName(lang, p) + (l.size ? ' | ' + (lang === 'en' ? 'Size ' : 'مقاس ') + szLabel(lang, l.size) : '') +
        (l.color ? ' | ' + l.color : '') + ' | x' + l.qty + ' | ' + money(lang, Number(p.price) * l.qty));
    });
    var tt = cartTotals();
    L.push((lang === 'en' ? 'Subtotal: ' : 'الإجمالي الفرعي: ') + money(lang, tt.subtotal));
    L.push((lang === 'en' ? 'Shipping: ' : 'الشحن: ') + money(lang, tt.shipping));
    L.push((lang === 'en' ? 'Total: ' : 'الإجمالي: ') + money(lang, tt.total));
    L.push('');
    L.push((lang === 'en' ? 'Name: ' : 'الاسم: '));
    L.push((lang === 'en' ? 'Phone: ' : 'الموبايل: '));
    L.push((lang === 'en' ? 'Address: ' : 'العنوان: '));
    return waHref(DB.settings.whatsapp, L.join('\n'));
  }
  function phoneLink(v, cls) {
    return '<a dir="ltr" href="' + telHref(v) + '"' + (cls ? ' class="' + cls + '"' : '') + ' style="unicode-bidi:isolate;display:inline-block">' + esc(phoneText(v)) + '</a>';
  }

  // CDN images: ask the server for the width we actually render
  function imgW(u, w) {
    if (typeof u !== 'string' || !u) return u;
    if (u.indexOf('cdn.shopify.com') === -1) return u;
    var out = u.replace(/([?&])width=\d+/, '$1width=' + w);
    if (out.indexOf('width=') === -1) out += (out.indexOf('?') === -1 ? '?' : '&') + 'width=' + w;
    return out;
  }
  var HOVER_OK = (function () {
    try { return window.matchMedia('(hover: hover) and (min-width: 700px)').matches; } catch (e) { return false; }
  })();

  var COLOR_CANON = [
    ['أسود', '#141414'], ['أبيض', '#f5f5f2'], ['أوف وايت', '#efece2'], ['بيج', '#d9cbb3'], ['كاكي', '#a89b74'],
    ['رمادي', '#8b8b8b'], ['كحلي', '#1f2a44'], ['أزرق', '#3a5f9a'], ['بني', '#6b4a33'], ['زيتي', '#5c6042'],
    ['نبيتي', '#5e1f2d'], ['أحمر', '#a8232a'], ['أخضر', '#3f6b4a'], ['موستيك', '#6b6f7a'], ['بترولي', '#2b5560'],
    ['سماوي', '#9dc3e6'], ['فضي', '#c9c9c9'], ['برتقالي', '#c96a2b'], ['ليموني', '#e2d25a']
  ];
  function colorLabel(lang, ar) {
    if (!ar) return '';
    var found = null;
    for (var i = 0; i < DB.products.length && !found; i++) {
      var cs = DB.products[i].colors || [];
      for (var k = 0; k < cs.length; k++) {
        if (cs[k].ar === ar) { found = cs[k]; break; }
      }
    }
    if (lang === 'en') return (found && found.en) || ar;
    return colorKey(ar) || ar;
  }
  function govLabel(lang, g) {
    if (lang !== 'en') return g;
    var m = DB.govNamesEn || {};
    return m[g] || g;
  }
  function colorKey(ar) {
    var s = String(ar || '');
    if (!s) return '';
    if (/[A-Za-z]/.test(s)) {
      var L = s.toLowerCase();
      if (/black/.test(L)) return 'أسود';
      if (/off ?white|ecru|cream/.test(L)) return 'أوف وايت';
      if (/white/.test(L)) return 'أبيض';
      if (/beige|sand/.test(L)) return 'بيج';
      if (/grey|gray/.test(L)) return 'رمادي';
      if (/navy/.test(L)) return 'كحلي';
      if (/blue/.test(L)) return 'أزرق';
      if (/brown/.test(L)) return 'بني';
      if (/olive|khaki/.test(L)) return 'زيتي';
      if (/red|burgundy|maroon/.test(L)) return 'أحمر';
      if (/green/.test(L)) return 'أخضر';
      return '';
    }
    if (/سويت|تيشيرت|جينز|بنطلون|قميص|بلوفر|جاكيت|حذاء/.test(s)) return '';
    if (/أسود|اسود/.test(s)) return 'أسود';
    if (/أبيض|ابيض/.test(s)) return 'أبيض';
    if (/أوف وايت|اوف وايت|إيكرو|ايكرو|سكر/.test(s)) return 'أوف وايت';
    if (/بيج/.test(s)) return 'بيج';
    if (/كاكي|كاميل/.test(s)) return 'كاكي';
    if (/رمادي/.test(s)) return 'رمادي';
    if (/كحلي|إنديجو|انديجو/.test(s)) return 'كحلي';
    if (/سماوي|آيسي|ايسي/.test(s)) return 'سماوي';
    if (/أزرق|ازرق/.test(s)) return 'أزرق';
    if (/بني/.test(s)) return 'بني';
    if (/زيتي/.test(s)) return 'زيتي';
    if (/نبيتي/.test(s)) return 'نبيتي';
    if (/أحمر|احمر/.test(s)) return 'أحمر';
    if (/أخضر|اخضر|منت/.test(s)) return 'أخضر';
    if (/موستيك|مستيك/.test(s)) return 'موستيك';
    if (/بترولي/.test(s)) return 'بترولي';
    if (/فضي/.test(s)) return 'فضي';
    if (/برتقالي/.test(s)) return 'برتقالي';
    if (/ليموني/.test(s)) return 'ليموني';
    return '';
  }
  function colourSwatches() {
    var hex = {};
    DB.products.forEach(function (p) {
      if (p.active === false) return;
      (p.colors || []).forEach(function (c) { var k = colorKey(c.ar); if (k && !hex[k]) hex[k] = c.hex || ''; });
    });
    return COLOR_CANON.filter(function (x) { return hex[x[0]]; }).map(function (x) { return { ar: x[0], hex: hex[x[0]] || x[1] }; });
  }
  var SIZE_ORDER = ['S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'];
  function sizeGroups() {
    var g = { men: [], kids: [], shoes: [], one: [] }, seen = {};
    DB.products.forEach(function (p) {
      if (p.active === false) return;
      (p.sizes || []).forEach(function (s) {
        var l = String(s.label || '');
        if (!l || seen[l]) return;
        seen[l] = 1;
        if (/^\d+$/.test(l)) { (Number(l) <= 16 ? g.kids : g.shoes).push(l); }
        else if (/^one size$|^ns$/i.test(l)) g.one.push(l);
        else g.men.push(l);
      });
    });
    var byNum = function (a, b) { return Number(a) - Number(b); };
    g.men.sort(function (a, b) { return SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b); });
    g.kids.sort(byNum); g.shoes.sort(byNum);
    return g;
  }
  function priceBrackets() {
    var ps = DB.products.filter(function (p) { return p.active !== false; }).map(function (p) { return Number(p.price) || 0; }).sort(function (a, b) { return a - b; });
    if (!ps.length) return [];
    var q = function (t) { return Math.round(ps[Math.min(ps.length - 1, Math.floor(t * ps.length))] / 10) * 10; };
    var cuts = [];
    [0.25, 0.5, 0.75].forEach(function (x) { var v = q(x); if (cuts.indexOf(v) === -1) cuts.push(v); });
    var out = [], prev = null;
    cuts.forEach(function (c) { out.push([prev, c]); prev = c; });
    out.push([prev, null]);
    return out;
  }
  // size labels come from data in Arabic (e.g. "100 مل", "One Size"); show them in the page language
  function szLabel(lang, label) {
    var v = String(label == null ? '' : label).trim();
    if (!v) return '';
    if (/^one\s*size$/i.test(v) || /^ns$/i.test(v)) return lang === 'en' ? 'One Size' : 'مقاس واحد';
    if (lang === 'en') return v.replace(/\s*مل\s*$/, ' ml').replace(/سم/g, ' cm');
    return v.replace(/\s*ml\s*$/i, ' مل').replace(/\bcm\b/g, ' سم');
  }
  function sizeRange(lang, p) {
    var labels = (p.sizes || []).map(function (s) { return String(s.label); }).filter(Boolean);
    if (!labels.length) return '';
    if (labels.every(function (l) { return /^one\s*size$/i.test(l) || /^ns$/i.test(l); })) return lang === 'en' ? 'One size' : 'مقاس واحد';
    var numeric = labels.every(function (l) { return /^\d+$/.test(l); });
    var lo, hi;
    if (numeric) { var n = labels.map(Number).sort(function (a, b) { return a - b; }); lo = n[0]; hi = n[n.length - 1]; }
    else {
      var srt = labels.slice().sort(function (a, b) { return SIZE_ORDER.indexOf(a) - SIZE_ORDER.indexOf(b); });
      lo = srt[0]; hi = srt[srt.length - 1];
      if (SIZE_ORDER.indexOf(lo) === -1 || SIZE_ORDER.indexOf(hi) === -1) return (lang === 'en' ? 'Sizes ' : 'متوفر ') + labels.slice(0, 3).map(function (l) { return szLabel(lang, l); }).join(' · ');
    }
    if (String(lo) === String(hi)) return (lang === 'en' ? 'Size ' : 'متوفر ') + szLabel(lang, lo);
    return (lang === 'en' ? 'Sizes ' : 'متوفر ') + szLabel(lang, lo) + '–' + szLabel(lang, hi);
  }

  function catImage(c) {
    if (c && c.image) return c.image;
    var p = DB.products.filter(function (x) { return x.categoryId === c.id && x.active !== false && (x.images || []).length; })[0];
    return p ? p.images[0] : '';
  }
  function sizesOf(p) { return (p.sizes || []).map(function (s) { return s.label; }); }
  function coloursOf(p) { return (p.colors || []).map(function (c) { return c.ar; }); }
  function allSizes() {
    var freq = {}, order = [];
    DB.products.forEach(function (p) {
      sizesOf(p).forEach(function (x) {
        if (!freq[x]) { freq[x] = 0; order.push(x); }
        freq[x]++;
      });
    });
    order.sort(function (a, b) { return freq[b] - freq[a] || order.indexOf(a) - order.indexOf(b); });
    return order.slice(0, 12);
  }
  function allColours() {
    var out = [];
    DB.products.forEach(function (p) { (p.colors || []).forEach(function (c) { if (!out.some(function (o) { return o.ar === c.ar; })) out.push(c); }); });
    return out;
  }
  function salePct(p) {
    var a = Number(p.comparePrice), b = Number(p.price);
    if (!a || a <= b) return 0;
    return Math.round((1 - b / a) * 100);
  }
  var MARK = {
    txt: function (cls, light) {
      return '<span class="wm-txt ' + (cls || '') + '"' + (light ? ' style="color:#fff"' : '') + '>صعيدي</span>';
    },
    lockup: function (cls, light) {
      return '<span class="wm-lock ' + (cls || '') + '"' + (light ? ' style="color:#fff"' : '') + '>' +
        '<span class="wm-txt">صعيدي</span>' +
        '<span class="wm-sub"' + (light ? ' style="color:rgba(255,255,255,.72)"' : '') + '>2000</span></span>';
    },
    primary: function (cls, light) { return this.lockup(cls, light); },
    word: function (cls, light) { return this.txt(cls, light); },
    seal: function (cls, light) {
      var c = light ? 'rgba(255,255,255,.85)' : 'currentColor';
      return '<svg class="wm ' + (cls || '') + '" viewBox="0 0 64 64" role="img" aria-label="الصعيدي 2000">' +
        '<circle cx="32" cy="32" r="30" fill="none" stroke="' + c + '" stroke-width="1.2"/>' +
        '<circle cx="32" cy="32" r="26" fill="none" stroke="' + c + '" stroke-width=".5" stroke-dasharray="2 3"/>' +
        '<text x="32" y="30" text-anchor="middle" font-family="Cairo, sans-serif" font-size="13" font-weight="900" fill="' + c + '">الصعيدي</text>' +
        '<text x="32" y="42" text-anchor="middle" font-family="Cairo, sans-serif" font-size="7" font-weight="700" letter-spacing="1" fill="' + c + '">2000</text></svg>';
    },
    watermark: function (cls) {
      return '<svg class="wm wm-mark ' + (cls || '') + '" viewBox="0 0 300 90" aria-hidden="true">' +
        '<text x="150" y="64" text-anchor="middle" font-family="Cairo, sans-serif" font-size="56" font-weight="900" fill="currentColor">الصعيدي</text></svg>';
    }
  };
  var ICON = {
    truck: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h11v9H3zM14 11h4l3 3v2h-7z"/><circle cx="7" cy="18" r="1.6"/><circle cx="17.5" cy="18" r="1.6"/></svg>',
    box: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/></svg>',
    return: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10a8 8 0 1 1 2 6"/><path d="M4 4v6h6"/></svg>',
    cash: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="7" width="18" height="10" rx="2"/><circle cx="12" cy="12" r="2.4"/></svg>',
    wa: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.4-4A8 8 0 1 1 12 20a8 8 0 0 1-4-1z"/><path d="M9 9c0 3 2.5 5.5 5.5 5.5"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>',
    bag: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3s-7.2-4.5-7.2-9.3A4.1 4.1 0 0 1 12 8.2a4.1 4.1 0 0 1 7.2 2.8c0 4.8-7.2 9.3-7.2 9.3z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    grid: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>',
    filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
    zoom: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5M11 8v6M8 11h6"/></svg>',
    user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/></svg>'
  };
  function cat(id) { return DB.categories.filter(function (c) { return c.id === id; })[0] || null; }
  function prod(slug) { return DB.products.filter(function (p) { return p.slug === slug; })[0] || null; }
  function prodById(id) { return DB.products.filter(function (p) { return p.id === id; })[0] || null; }
  function catName(lang, c) { return c ? (lang === 'en' ? c.en : c.ar) : ''; }
  function hasLive(match) {
    return DB.products.some(function (p) { return p.active !== false && match(p); });
  }
  function departments() {
    return (DB.departments || []).filter(function (d) { return !d.hidden; })
      .slice().sort(function (x, y) { return (x.sort || 0) - (y.sort || 0); });
  }
  function deptName(lang, d) { return d ? (lang === 'en' ? (d.en || d.ar) : (d.ar || d.en)) : ''; }
  function catsOf(deptId) {
    return DB.categories.filter(function (c) {
      return c.deptId === deptId && (c.ar || c.en);
    }).sort(function (x, y) { return (x.sort || 0) - (y.sort || 0); });
  }
  function deptBySlug(slug) { return departments().filter(function (d) { return d.slug === slug; })[0] || null; }
  function catBySlug(slug) { return DB.categories.filter(function (c) { return c.slug === slug; })[0] || null; }
  function catById(id) { return DB.categories.filter(function (c) { return c.id === id; })[0] || null; }
  function deptOfCat(c) { return c ? departments().filter(function (d) { return d.id === c.deptId; })[0] || null : null; }
  function pName(lang, p) { return lang === 'en' ? (p.nameEn || p.nameAr) : (p.nameAr || p.nameEn); }
  function pDesc(lang, p) { return lang === 'en' ? (p.descEn || '') : (p.descAr || ''); }
  function totalStock(p) {
    if (p.sizes && p.sizes.length) return p.sizes.reduce(function (n, s) { return n + (Number(s.stock) || 0); }, 0);
    return Number(p.stock) || 0;
  }
  function shipFee() { return Number((DB.zones[0] || {}).fee) || 50; }
  function zoneFor(gov) {
    var z = DB.zones.filter(function (x) { return (x.govs || []).indexOf(gov) !== -1; })[0];
    return z || DB.zones[0] || null;
  }
  function shipFor(gov, subtotal) {
    var z = zoneFor(gov);
    if (!z) return { fee: 0, zone: null };
    return { fee: Number(z.fee) || 50, zone: z };
  }
  function govList() {
    var all = [];
    DB.zones.forEach(function (z) { (z.govs || []).forEach(function (g) { if (all.indexOf(g) === -1) all.push(g); }); });
    return all;
  }
  function cartTotals() {
    var sub = 0;
    cart.forEach(function (l) {
      var p = prodById(l.id);
      if (p) sub += Number(p.price) * l.qty;
    });
    var fee = cart.length ? shipFee() : 0;
    return { subtotal: sub, shipping: fee, total: sub + fee, count: cart.reduce(function (n, l) { return n + l.qty; }, 0) };
  }

  // ---------- router ----------
  function parseHash() {
    var h = location.hash.replace(/^#\/?/, '');
    h = h.split('?')[0];
    if (!h) h = 'ar';
    var parts = h.split('/').filter(Boolean);
    return parts;
  }
  // ---------- scroll control (panels keep the page still; pages start at the top) ----------
  var lockY = 0, lastPath = null;
  function currentY() {
    if (document.body.classList.contains('lock')) return lockY;
    return window.scrollY || document.documentElement.scrollTop || 0;
  }
  function lockScroll() {
    if (document.body.classList.contains('lock')) return;
    lockY = window.scrollY || document.documentElement.scrollTop || 0;
    document.body.style.top = (-lockY) + 'px';
    document.body.classList.add('lock');
  }
  function unlockScroll(restore) {
    if (!document.body.classList.contains('lock')) return;
    document.body.classList.remove('lock');
    document.body.style.top = '';
    if (restore !== false) window.scrollTo(0, lockY);
  }
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (e) {}

  function go(path) { location.hash = '#/' + String(path).replace(/^\/+/, ''); }

  function layout(lang, title, body, opts) {
    opts = opts || {};
    var dir = lang === 'en' ? 'ltr' : 'rtl';
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    var s = DB.settings;
    var count = cartTotals().count;
    var other = lang === 'en' ? 'ar' : 'en';
    var name = lang === 'en' ? s.storeNameEn : s.storeNameAr;
    var tagline = lang === 'en' ? s.taglineEn : s.taglineAr;
    var cats = DB.categories;
    var curQ = hashQuery();
    var curPath = (location.hash || '').replace(/^#\//, '').split('?')[0] || (lang + '/shop');
    var curSort = curQ.sort || 'new';
    var sortHref = function (v) {
      var q = {};
      Object.keys(curQ).forEach(function (k) { q[k] = curQ[k]; });
      q.sort = v;
      return '#/' + curPath + qstr(q);
    };
    var drawerLinks = [
      ['/' + lang + '/shop', lang === 'en' ? 'New arrivals' : 'وصل حديثاً', 'new'],
      ['/' + lang + '/shop?sort=best', lang === 'en' ? 'Best sellers' : 'الأكثر مبيعاً', ''],
      ['/' + lang + '/wish', t(lang, 'wish_link'), '']
    ];
    var head = opts.plain ? '' : (
      '<div class="strip"><div class="wrap">' +
        '<span>' + esc(lang === 'en' ? s.addressEn : s.addressAr) + '</span>' +
        '<span class="strip-mid">' + esc(t(lang, 'announce')) + '</span>' +
        '<span>' + phoneLink(s.phone) + ' &middot; <a href="' + waHref(s.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a></span>' +
      '</div></div>' +
      '<header class="hdr"><div class="wrap">' +
        '<div class="hdr-side">' +
          '<button class="ico" id="menu-open" aria-label="' + esc(t(lang, 'nav_menu')) + '">' + ICON.menu + '</button>' +
        '</div>' +
        '<a class="brand lockup" href="#/' + lang + '" aria-label="' + esc(name) + '">' +
          '<span class="lk-row">' +
            '<img class="hdr-logo" src="' + esc(s.logo || '') + '" alt="" onerror="this.style.display=\'none\'">' +
            '<span class="hdr-word">' + MARK.primary('hdr-mark') + '</span>' +
          '</span>' +
          '<span class="hdr-slogan">' + esc(t(lang, 'brand_slogan')) + '</span>' +
        '</a>' +
        '<div class="hdr-side end">' +
          '<a class="ico" href="#/' + lang + '/wish" aria-label="' + esc(t(lang, 'wish_title')) + '">' + ICON.heart +
            (wishCount() ? '<span class="dot">' + wishCount() + '</span>' : '') + '</a>' +
          '<a class="ico" href="#/' + lang + '/cart" aria-label="' + esc(t(lang, 'nav_cart')) + '">' + ICON.bag +
            (count ? '<span class="dot">' + count + '</span>' : '') + '</a>' +
          '<a class="ico" href="#/' + lang + '/search" aria-label="' + esc(t(lang, 'search_go')) + '">' + ICON.search + '</a>' +
          '<a class="ico hdr-lang" style="font-size:.72rem;font-weight:800;width:auto;padding:0 8px" href="#/' + other + (location.hash || '').slice(4) + '">' +
            (lang === 'en' ? 'AR' : 'EN') + '</a>' +
        '</div>' +
      '</div></header>' +
      '<nav class="deptbar" aria-label="' + esc(lang === 'en' ? 'Departments' : 'الأقسام') + '"><div class="wrap">' +
        departments().map(function (d) {
          return '<div class="dept-item">' +
            '<a class="dept-link" href="#/' + lang + '/d/' + esc(d.slug) + '">' + esc(deptName(lang, d)) + '</a>' +
            '<div class="dept-panel"><div class="dept-panel-in">' +
              catsOf(d.id).map(function (c) {
                return '<a href="#/' + lang + '/d/' + esc(d.slug) + '?type=' + esc(c.slug) + '">' + esc(catName(lang, c)) + '</a>';
              }).join('') +
            '</div></div></div>';
        }).join('') +
        '<a class="dept-link sale" href="#/' + lang + '/shop?view=list">' + esc(lang === 'en' ? 'Sale' : 'أوفر') + '</a>' +
      '</div></nav>' +
      '<div class="drawer-bg" id="drawer-bg"></div>' +
      '<aside class="drawer" id="drawer">' +
        '<div class="drawer-top">' +
          '<a class="brand" href="#/' + lang + '"><img src="' + esc(s.logo || 'logo.png') + '" alt="">' + MARK.word('drawer-mark') + '</a>' +
          '<button class="ico" id="menu-close" aria-label="' + esc(t(lang, 'nav_close')) + '">' + ICON.close + '</button>' +
        '</div>' +
        '<div class="drawer-tools">' +
          '<form class="drawer-search" id="drawer-search"><input name="q" placeholder="' + esc(lang === 'en' ? 'Search products' : 'ابحث عن منتج') + '" aria-label="' + esc(t(lang, 'search_placeholder')) + '">' + ICON.search + '</form>' +
        '</div>' +
        '<nav class="drawer-nav">' +
          drawerLinks.map(function (it) {
            return '<a href="#' + it[0] + '">' + esc(it[1]) +
              (it[2] === 'new' ? '<span class="tag-new">NEW</span>' : '') + '</a>';
          }).join('') +
          departments().map(function (d) {
            return '<details class="acc"><summary>' + esc(deptName(lang, d)) + ICON.chev + '</summary>' +
              '<div class="acc-body">' +
                '<a class="acc-all" href="#/' + lang + '/d/' + esc(d.slug) + '">' + esc(lang === 'en' ? 'View all' : 'كل ') + esc(deptName(lang, d)) + '</a>' +
                catsOf(d.id).map(function (c) {
                  return '<a href="#/' + lang + '/d/' + esc(d.slug) + '?type=' + esc(c.slug) + '">' + esc(catName(lang, c)) + '</a>';
                }).join('') +
              '</div></details>';
          }).join('') +
          '<a href="#/' + lang + '/shop?view=list" class="tag-sale">' + (lang === 'en' ? 'Sale' : 'أوفر') + '</a>' +
        '</nav>' +
        '<div class="drawer-foot">' +
          '<a href="#/admin" style="display:flex;align-items:center;gap:8px;font-weight:800">' + ICON.user + esc(lang === 'en' ? 'Sign in' : 'تسجيل الدخول') + '</a>' +
          phoneLink(s.phone, 'muted small') +
        '</div>' +
      '</aside>'
    );
    var foot = opts.plain ? '' : (
      '<footer class="footer"><div class="wrap">' +
        '<div class="cols">' +
          '<div class="brandbox"><img src="' + esc(s.logo || '') + '" alt="' + esc(name) + '">' +
            '<div>' + MARK.primary('ft-mark', true) + '<div class="tg">' + esc(tagline) + '</div></div></div>' +
          '<div><h4>' + esc(t(lang, 'footer_cats')) + '</h4>' +
            departments().map(function (d) { return '<div><a href="#/' + lang + '/d/' + esc(d.slug) + '">' + esc(deptName(lang, d)) + '</a></div>'; }).join('') + '</div>' +
          '<div><h4>' + esc(lang === 'en' ? 'Help' : 'خدمة العملاء') + '</h4>' +
            '<div><a href="#/' + lang + '/shipping">' + esc(t(lang, 'nav_shipping')) + '</a></div>' +
            '<div><a href="#/' + lang + '/about">' + esc(t(lang, 'nav_about')) + '</a></div>' +
            '<div><a href="#/' + lang + '/contact">' + esc(t(lang, 'nav_contact')) + '</a></div>' +
            '<div><a href="#/' + lang + '/cart">' + esc(t(lang, 'nav_cart')) + '</a></div></div>' +
          '<div><h4>' + esc(t(lang, 'footer_contact')) + '</h4>' +
            '<div>' + phoneLink(s.phone) + '</div>' +
            (s.phone2 ? '<div>' + phoneLink(s.phone2) + '</div>' : '') +
            '<div><a href="' + waHref(s.whatsapp) + '" target="_blank" rel="noopener">WhatsApp</a></div>' +
            '<div><a href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a></div>' +
            '<div class="small" style="color:#a99f8e;margin-top:6px">' + esc(lang === 'en' ? s.addressEn : s.addressAr) + '</div></div>' +
        '</div>' +
        '<div class="pay"><span>' + esc(t(lang, 'pay_cod')) + '</span><span>InstaPay</span><span>' + esc(lang === 'en' ? 'Delivery to all governorates' : 'توصيل لكل المحافظات') + '</span></div>' +
        '<div class="base"><span>&copy; ' + new Date().getFullYear() + ' ' + esc(name) + '</span>' +
          '<span><a href="#/admin">' + esc(t(lang, 'admin_link')) + '</a></span></div>' +
        '<div class="dev-credit">' + esc(lang === 'en' ? s.devNameEn : s.devNameAr) + ' &middot; <a href="tel:+' + esc(s.devPhone) + '">' + esc(s.devPhone) + '</a></div>' +
      '</div></footer>'
    );
    document.title = title ? title + ' — ' + name : name;
    return head + '<main>' + body + '</main>' + foot;
  }

  function mount(html) {
    var path = (location.hash || '').replace(/^#\/?/, '').split('?')[0];
    var samePath = (path === lastPath);
    var keepY = currentY();
    unlockScroll(false);
    document.getElementById('app').innerHTML = html;
    lastPath = path;
    window.scrollTo(0, samePath ? keepY : 0);
    var boot = document.getElementById('boot');
    if (boot && !boot.classList.contains('done')) {
      boot.classList.add('done');
      setTimeout(function () { if (boot.parentNode) boot.parentNode.removeChild(boot); }, 420);
    }
    bindShell();
  }

  function bindShell() {
    var d = document.getElementById('drawer');
    var bg = document.getElementById('drawer-bg');
    if (!d) return;
    var open = function () { lockScroll(); d.classList.add('on'); bg.classList.add('on'); };
    var close = function () { d.classList.remove('on'); bg.classList.remove('on'); unlockScroll(); };
    var o = document.getElementById('menu-open');
    if (o) o.onclick = open;
    var c = document.getElementById('menu-close');
    if (c) c.onclick = close;
    if (bg) bg.onclick = close;
    var f = document.getElementById('drawer-search');
    if (f) f.onsubmit = function (e) {
      e.preventDefault();
      var v = f.querySelector('input').value.trim();
      close();
      go(document.documentElement.lang + '/search' + qstr({ q: v }));
    };
  }

  // ---------- storefront views ----------
  function swatchRow(lang, p) {
    var sw = (p.colors || []).filter(function (c) { return colorKey(c.ar); });
    if (!sw.length) return '';
    var shown = sw.slice(0, 5);
    return '<div class="sw-row">' + shown.map(function (c) {
      return '<i class="sw" style="background:' + esc(c.hex || '#ccc') + '" title="' + esc(lang === 'en' ? (c.en || c.ar) : c.ar) + '"></i>';
    }).join('') + (sw.length > 5 ? '<span class="sw-more">+' + (sw.length - 5) + '</span>' : '') + '</div>';
  }
  function sizeLine(lang, p) {
    var s = sizeRange(lang, p);
    return s ? '<div class="sz-line">' + esc(s) + '</div>' : '';
  }

  function productCard(lang, p) {
    var out = totalStock(p) <= 0;
    var pct = salePct(p);
    var imgs = p.images || [];
    return '<a class="prod" href="#/' + lang + '/p/' + esc(p.slug) + '">' +
      '<div class="media">' +
        '<img loading="lazy" decoding="async" width="400" height="533" src="' + esc(imgW(imgs[0] || '', 400)) + '" alt="' + esc(pName(lang, p)) + '">' +
        (HOVER_OK && imgs[1] ? '<img class="alt" loading="lazy" decoding="async" width="400" height="533" src="' + esc(imgW(imgs[1], 400)) + '" alt="">' : '') +
        (out ? '<span class="tag soft">' + esc(t(lang, 'sold_out')) + '</span>' : (pct ? '<span class="tag">' + esc(lang === 'en' ? 'Save ' + pct + '%' : 'وفّر ' + pct + '%') + '</span>' : '')) +
        '<span class="card-seal">' + MARK.seal() + '</span>' +
        '<button class="heart" type="button" data-wish="' + esc(p.id) + '" aria-pressed="' + (wishHas(p.id) ? 'true' : 'false') + '" aria-label="' + esc(t(lang, wishHas(p.id) ? 'wish_remove' : 'wish_add')) + '">' + ICON.heart + '</button>' +
        '<button class="plus" type="button" data-quick="' + esc(p.id) + '" aria-label="' + esc(t(lang, 'add_to_cart')) + '">+</button>' +
        '<div class="qa" hidden></div>' +
      '</div>' +
      '<div class="info"><div class="name">' + esc(pName(lang, p)) + '</div>' +
        '<div class="prices"><span class="now' + (pct ? ' sale' : '') + '">' + esc(money(lang, p.price)) + '</span>' +
        (pct ? '<span class="was">' + esc(money(lang, p.comparePrice)) + '</span>' : '') + '</div>' +
        '<div class="card-meta">' + swatchRow(lang, p) + sizeLine(lang, p) + '</div>' +
      '</div></a>';
  }

  /* ---------- quick add: picker opens over the card, never navigates ---------- */
  function qaHTML(lang, p) {
    var sizes = p.sizes || [], colors = p.colors || [];
    var free = sizes.filter(function (z) { return Number(z.stock) > 0; });
    return '<div class="qa-head"><span>' + esc(pName(lang, p)) + '</span>' +
        '<button type="button" class="qa-x" data-qa-close aria-label="' + esc(lang === 'en' ? 'Close' : 'إغلاق') + '">&times;</button></div>' +
      (colors.length ? '<div class="qa-lbl">' + esc(t(lang, 'color')) + '</div><div class="qa-row">' + colors.map(function (co, i) {
        return '<button type="button" class="qa-chip' + (i === 0 ? ' on' : '') + '" data-qa-color="' + esc(co.ar) + '">' +
          '<i class="swatch" style="background:' + esc(co.hex || '#ccc') + '"></i>' + esc(lang === 'en' ? co.en : co.ar) + '</button>';
      }).join('') + '</div>' : '') +
      (sizes.length ? '<div class="qa-lbl">' + esc(t(lang, 'size')) + '</div><div class="qa-row">' + sizes.map(function (sz) {
        var off = Number(sz.stock) <= 0;
        var on = !off && free.length === 1;
        return '<button type="button" class="qa-chip' + (off ? ' off' : '') + (on ? ' on' : '') + '" data-qa-size="' + esc(sz.label) + '"' + (off ? ' disabled' : '') + '>' + esc(szLabel(lang, sz.label)) + '</button>';
      }).join('') + '</div>' : '') +
      '<div class="qa-hint" data-qa-hint></div>' +
      '<button type="button" class="qa-add" data-qa-add>' + esc(totalStock(p) > 0 ? t(lang, 'add_to_cart') : t(lang, 'out_of_stock')) + '</button>';
  }

  function bumpBadge() {
    var n = cart.reduce(function (a, l) { return a + (Number(l.qty) || 0); }, 0);
    var ico = document.querySelector('.hdr-side .ico[href$="/cart"]');
    if (!ico) return;
    var d = ico.querySelector('.dot');
    if (!n) { if (d) d.parentNode.removeChild(d); return; }
    if (!d) { d = document.createElement('span'); d.className = 'dot'; ico.appendChild(d); }
    d.textContent = n;
  }

  function qaBind(panel, p) {
    var lang = document.documentElement.lang;
    panel.addEventListener('click', function (e) {
      var hit = function (sel) { return e.target.closest ? e.target.closest(sel) : null; };
      if (hit('[data-qa-close]')) { e.preventDefault(); e.stopPropagation(); panel.hidden = true; return; }
      var c = hit('[data-qa-color]');
      if (c) {
        e.preventDefault(); e.stopPropagation();
        Array.prototype.forEach.call(panel.querySelectorAll('[data-qa-color]'), function (x) { x.classList.remove('on'); });
        c.classList.add('on'); return;
      }
      var z = hit('[data-qa-size]');
      if (z) {
        e.preventDefault(); e.stopPropagation();
        Array.prototype.forEach.call(panel.querySelectorAll('[data-qa-size]'), function (x) { x.classList.remove('on'); });
        z.classList.add('on');
        var h0 = panel.querySelector('[data-qa-hint]'); if (h0) h0.textContent = '';
        return;
      }
      if (hit('[data-qa-add]')) {
        e.preventDefault(); e.stopPropagation();
        var colorEl = panel.querySelector('[data-qa-color].on');
        var sizeEl = panel.querySelector('[data-qa-size].on');
        var hint = panel.querySelector('[data-qa-hint]');
        if ((p.sizes || []).length && !sizeEl) {
          if (hint) hint.textContent = t(lang, 'pick_size');
          return;
        }
        var line = { id: p.id, size: sizeEl ? sizeEl.getAttribute('data-qa-size') : '', color: colorEl ? colorEl.getAttribute('data-qa-color') : '', qty: 1 };
        var ex = cart.filter(function (l) { return l.id === line.id && l.size === line.size && l.color === line.color; })[0];
        if (ex) ex.qty += 1; else cart.push(line);
        saveCart(cart);
        bumpBadge();
        panel.hidden = true;
      }
    }, true);
  }

  function qaOpen(btn) {
    var card = btn.closest ? btn.closest('.prod') : null;
    if (!card) return;
    var panel = card.querySelector('.qa');
    if (!panel) return;
    var id = btn.getAttribute('data-quick');
    var p = DB.products.filter(function (x) { return x.id === id; })[0];
    if (!p) return;
    Array.prototype.forEach.call(document.querySelectorAll('.qa'), function (x) { x.hidden = true; });
    panel.innerHTML = qaHTML(document.documentElement.lang, p);
    qaBind(panel, p);
    panel.hidden = false;
  }

  document.addEventListener('click', function (e) {
    var hb = e.target.closest ? e.target.closest('[data-wish]') : null;
    if (hb) {
      e.preventDefault(); e.stopPropagation();
      var wid = hb.getAttribute('data-wish');
      var won = wishToggle(wid);
      Array.prototype.forEach.call(document.querySelectorAll('[data-wish]'), function (b) {
        if (b.getAttribute('data-wish') === wid) {
          b.classList.toggle('on', won);
          b.setAttribute('aria-pressed', won ? 'true' : 'false');
          b.setAttribute('aria-label', t(document.documentElement.lang, won ? 'wish_remove' : 'wish_add'));
        }
      });
      paintWishCount();
      if ((location.hash || '').indexOf('/wish') !== -1) render();
      return;
    }
    var b = e.target.closest ? e.target.closest('[data-quick]') : null;
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    qaOpen(b);
  }, true);

  function rowProduct(lang, p) {
    var out = totalStock(p) <= 0;
    var pct = salePct(p);
    var sz = (p.sizes || []).slice(0, 6);
    return '<a class="row-prod" href="#/' + lang + '/p/' + esc(p.slug) + '">' +
      '<div class="media"><img loading="lazy" src="' + esc((p.images || [])[0] || '') + '" alt="' + esc(pName(lang, p)) + '">' +
        '<button class="heart" type="button" data-wish="' + esc(p.id) + '" aria-pressed="' + (wishHas(p.id) ? 'true' : 'false') + '" aria-label="' + esc(t(lang, wishHas(p.id) ? 'wish_remove' : 'wish_add')) + '">' + ICON.heart + '</button></div>' +
      '<div class="body">' +
        '<div class="name">' + esc(pName(lang, p)) + '</div>' +
        '<div class="meta">' + esc(catName(lang, cat(p.categoryId))) + (pct ? ' &middot; ' + esc(lang === 'en' ? 'Save ' + pct + '%' : 'وفّر ' + pct + '%') : '') + '</div>' +
        '<div class="sizes">' + (sz.length ? sz.map(function (x) {
          return '<span class="' + (Number(x.stock) <= 0 ? 'out' : '') + '">' + esc(szLabel(lang, x.label)) + '</span>';
        }).join('') : '<span>' + esc(lang === 'en' ? 'One size' : 'مقاس واحد') + '</span>') + '</div>' +
        '<div class="foot">' +
          '<div class="prices"><span class="now' + (pct ? ' sale' : '') + '">' + esc(money(lang, p.price)) + '</span>' +
          (pct ? '<span class="was">' + esc(money(lang, p.comparePrice)) + '</span>' : '') + '</div>' +
          '<span class="stock' + (out ? ' out' : '') + '">' + esc(out ? t(lang, 'sold_out') : (totalStock(p) + ' ' + (lang === 'en' ? 'in stock' : 'متوفر'))) + '</span>' +
        '</div>' +
      '</div></a>';
  }

  function homePicks(active, n) {
    var out = [], used = {}, catDone = {}, guard = 0;
    var cats = (DB.categories || []).slice();
    while (out.length < n && guard < 60) {
      guard++;
      var added = false;
      for (var i = 0; i < cats.length && out.length < n; i++) {
        var c = cats[i];
        if (catDone[c.id]) continue;
        var pick = null;
        for (var k = 0; k < active.length; k++) {
          if (active[k].categoryId === c.id && !used[active[k].id]) { pick = active[k]; break; }
        }
        if (pick) { out.push(pick); used[pick.id] = 1; catDone[c.id] = 1; added = true; }
      }
      if (!added) break;
    }
    for (var j = 0; j < active.length && out.length < n; j++) {
      if (!used[active[j].id]) { out.push(active[j]); used[active[j].id] = 1; }
    }
    return out;
  }

  function viewHome(lang) {
    var s = DB.settings;
    var active = DB.products.filter(function (p) { return p.active !== false; });
    var best = active.filter(function (p) { return p.featured; }).slice(0, 4);
    if (best.length < 4) best = active.slice(0, 4);
    var topPct = 0;
    active.forEach(function (p) { topPct = Math.max(topPct, salePct(p)); });
    var catTiles = departments();
    var bands = [500, 1000, 1500, 2000];
    var ed = active.filter(function (p) { return (p.images || []).length; }).slice(2, 4);
    var top = homePicks(active, 6);
    var body =
      '<section class="hero"><div class="wrap"><div class="hero-in">' +
        '<img class="hero-logo" src="' + esc(s.logo || '') + '" alt="' + esc(lang === 'en' ? s.storeNameEn : s.storeNameAr) + '" onerror="this.style.display=\'none\'">' +
        '<h1 class="hero-name">' + esc(lang === 'en' ? (s.storeNameEn || s.storeNameAr) : (s.storeNameAr || s.storeNameEn)) + '</h1>' +
        '<div class="hero-tag">' + esc(lang === 'en' ? s.taglineEn : s.taglineAr) + '</div>' +
        '<a class="btn btn-gold hero-cta" href="#/' + lang + '/shop">' + esc(t(lang, 'hero_cta')) + '</a>' +
      '</div></div></section>' +
      (topPct > 0 ? '<section class="promo-strip"><div class="ps-in">' +
        '<span class="ps-kick">' + esc(lang === 'en' ? 'SAVINGS' : 'أوفر') + '</span>' +
        '<span class="ps-main">' + esc(lang === 'en' ? 'UP TO ' + topPct + '% OFF' : 'خصم لحد ' + topPct + '%') + '</span>' +
        '<a class="ps-link" href="#/' + lang + '/shop?sort=most_off">' + esc(lang === 'en' ? 'Shop the offers' : 'شوف العروض') + '</a>' +
      '</div></section>' : '') +
      '<section class="dept-row"><div class="wrap"><div class="dr-scroll">' + catTiles.map(function (d) {
        var img = d.image || catImage(catsOf(d.id)[0] || {});
        return '<a class="dr-item" href="#/' + lang + '/d/' + esc(d.slug) + '">' +
          '<span class="dr-ph' + (img ? '' : ' ph-empty') + '">' + (img ? '<img loading="lazy" decoding="async" src="' + esc(imgW(img, 200)) + '" alt="">' : MARK.seal()) + '</span>' +
          '<span class="dr-lbl">' + esc(deptName(lang, d)) + '</span></a>';
      }).join('') + '</div></div></section>' +
      '<section class="sec sec-first"><div class="wrap">' +
        '<div class="sec-head"><h2>' + esc(lang === 'en' ? 'Shop our pieces' : 'منتجات من المتجر') + '</h2>' +
          '<a class="link" href="#/' + lang + '/shop">' + esc(lang === 'en' ? 'View all' : 'عرض الكل') + '</a></div>' +
        '<div class="prod-grid">' + top.map(function (p) { return productCard(lang, p); }).join('') + '</div>' +
      '</div></section>' +
            '<section class="sec"><div class="wrap">' +
        '<div class="sec-head"><h2>' + esc(lang === 'en' ? 'Shop by price' : 'تسوق حسب السعر') + '</h2></div>' +
        '<div class="price-grid">' + bands.map(function (b, i) {
          var p = active[i + 3] || active[i] || {};
          var img = (p.images || [])[0];
          return '<a class="price-tile" href="#/' + lang + '/shop?max=' + b + '">' +
            '<div class="txt"><div class="lbl">' + esc(lang === 'en' ? 'Under' : 'أقل من') + '</div>' +
            '<div class="amt">' + b.toLocaleString('en-US') + '</div><div class="cur">' + esc(lang === 'en' ? 'EGP' : 'جنيه') + '</div></div>' +
            (img ? '<img loading="lazy" decoding="async" src="' + esc(imgW(img, 400)) + '" alt="">' : '') + '</a>';
        }).join('') + '</div>' +
      '</div></section>' +
      (ed.length ? '<section class="sec"><div class="wrap">' +
        '<div class="sec-head"><h2>' + esc(lang === 'en' ? 'Pick your look' : 'اختار القصة المناسبة') + '</h2></div>' +
        '<div class="ed-grid">' + ed.map(function (p) {
          return '<a class="ed-tile" href="#/' + lang + '/p/' + esc(p.slug) + '"><img loading="lazy" decoding="async" src="' + esc(imgW(p.images[0], 400)) + '" alt="">' +
            '<span class="cap">' + esc(pName(lang, p)) + '</span></a>';
        }).join('') + '</div></div></section>' : '') +
      '<section class="sec"><div class="wrap">' +
        '<div class="sec-head"><h2>' + esc(lang === 'en' ? 'Best sellers' : 'الأكثر مبيعاً') + '</h2>' +
          '<a class="link" href="#/' + lang + '/shop">' + esc(lang === 'en' ? 'View all' : 'عرض الكل') + '</a></div>' +
        '<div class="prod-grid">' + best.map(function (p) { return productCard(lang, p); }).join('') + '</div>' +
      '</div></section>' +
      '<section class="sec tight"><div class="wrap"><div class="usp">' +
        ['usp_cod', 'usp_delivery', 'usp_exchange', 'usp_quality'].map(function (k) {
          return '<div>' + esc(t(lang, k)) + '</div>';
        }).join('') + '</div></div></section>';
    setTimeout(bindHome, 0);
    return layout(lang, '', body);
  }

  function bindHome() {
    var cd = document.getElementById('countdown');
    if (!cd) return;
    var tick = function () {
      var now = new Date();
      var end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 0);
      var d = Math.max(0, Math.floor((end - now) / 1000));
      var vals = [Math.floor(d / 86400), Math.floor(d % 86400 / 3600), Math.floor(d % 3600 / 60), d % 60];
      vals.forEach(function (v, i) {
        var el = cd.querySelector('[data-cd="' + i + '"]');
        if (el) el.textContent = String(v).padStart(2, '0');
      });
    };
    tick();
    setInterval(tick, 1000);
  }

  function filterState() {
    var q = hashQuery();
    return {
      size: (q.size || '').split(',').filter(Boolean),
      color: (q.color || '').split(',').filter(Boolean),
      min: q.min ? Number(q.min) : null,
      max: q.max ? Number(q.max) : null,
      sort: q.sort || 'new',
      view: q.view === 'list' ? 'list' : 'grid'
    };
  }

  function applyFilters(list, f) {
    return list.filter(function (p) {
      if (f.size.length && !sizesOf(p).some(function (x) { return f.size.indexOf(x) !== -1; })) return false;
      if (f.color.length && !coloursOf(p).some(function (x) { return f.color.indexOf(colorKey(x)) !== -1; })) return false;
      if (f.min != null && Number(p.price) < f.min) return false;
      if (f.max != null && Number(p.price) > f.max) return false;
      return true;
    });
  }

  function sortOptions(lang) {
    return [
      ['new', t(lang, 'sort_new')],
      ['most_off', t(lang, 'sort_most_off')],
      ['price_asc', t(lang, 'sort_price_asc')],
      ['price_desc', t(lang, 'sort_price_desc')],
      ['best', t(lang, 'sort_best')]
    ];
  }
  function unitsSold(id) {
    var n = 0;
    (DB.orders || []).forEach(function (o) {
      (o.items || []).forEach(function (it) { if (it.productId === id) n += Number(it.qty) || 0; });
    });
    return n;
  }
  function sortList(list, sort) {
    var out = list.slice();
    if (sort === 'most_off') out.sort(function (a, b) { return (salePct(b) - salePct(a)) || (Number(b.comparePrice || 0) - Number(a.comparePrice || 0)); });
    else if (sort === 'price_asc') out.sort(function (a, b) { return Number(a.price) - Number(b.price); });
    else if (sort === 'price_desc') out.sort(function (a, b) { return Number(b.price) - Number(a.price); });
    else if (sort === 'best') out.sort(function (a, b) { return (unitsSold(b.id) - unitsSold(a.id)) || ((b.featured ? 1 : 0) - (a.featured ? 1 : 0)) || (Number(b.price) - Number(a.price)); });
    else out.sort(function (a, b) { return (b.featured ? 1 : 0) - (a.featured ? 1 : 0); });
    return out;
  }

  function filterSheet(lang, f, slug, activeCount) {
    var opt = function (group, val, on, label, hex) {
      return '<button type="button" class="f-opt' + (on ? ' on' : '') + '" data-f="' + group + '" data-v="' + esc(val) + '">' +
        (hex ? '<i class="sw" style="background:' + esc(hex) + '"></i>' : '') + esc(label) + '</button>';
    };
    var sizeOpt = function (x) { return opt('size', x, f.size.indexOf(x) !== -1, szLabel(lang, x)); };
    var sg = sizeGroups();
    var sw = colourSwatches();
    var brackets = priceBrackets();
    var fmt = function (n) { return Number(n).toLocaleString('en-US'); };
    var catGroups = departments().map(function (d) {
      var cs = catsOf(d.id);
      if (!cs.length) return '';
      return '<div class="f-sub">' + esc(deptName(lang, d)) + '</div><div class="f-opts">' +
        cs.map(function (c) { return opt('cat', c.slug, slug === c.slug, catName(lang, c)); }).join('') + '</div>';
    }).join('');
    var sizeBlock = function (title, arr) {
      return arr.length ? '<div class="f-sub">' + esc(title) + '</div><div class="f-opts">' + arr.map(sizeOpt).join('') + '</div>' : '';
    };
    return '<div class="sheet-bg" id="sheet-bg"></div>' +
      '<div class="sheet" id="sheet">' +
        '<div class="sheet-grip"></div>' +
        '<div class="sheet-head"><h3>' + esc((lang === 'en' ? 'Filters' : 'الفلاتر') + (activeCount ? ' (' + activeCount + ')' : '')) + '</h3>' +
          '<button class="ico" id="sheet-close" aria-label="' + esc(t(lang, 'nav_close')) + '">' + ICON.close + '</button></div>' +
        '<div class="sheet-body">' +
          '<div class="f-group"><h4>' + esc(lang === 'en' ? 'Category' : 'القسم') + '</h4>' +
            '<div class="f-opts">' + opt('cat', '', !slug, lang === 'en' ? 'All' : 'الكل') + '</div>' + catGroups + '</div>' +
          '<div class="f-group"><h4>' + esc(lang === 'en' ? 'Size' : 'المقاس') + '</h4>' +
            sizeBlock(lang === 'en' ? 'Men' : 'رجالي', sg.men) +
            sizeBlock(lang === 'en' ? 'Kids' : 'أطفالي', sg.kids) +
            sizeBlock(lang === 'en' ? 'Shoes' : 'أحذية', sg.shoes) +
            sizeBlock(lang === 'en' ? 'One size' : 'مقاس واحد', sg.one) + '</div>' +
          '<div class="f-group"><h4>' + esc(lang === 'en' ? 'Colour' : 'اللون') + '</h4><div class="f-swatches">' +
            sw.map(function (c) {
              var on = f.color.indexOf(c.ar) !== -1;
              return '<button type="button" class="f-swatch' + (on ? ' on' : '') + '" data-f="color" data-v="' + esc(c.ar) + '">' +
                '<i style="background:' + esc(c.hex) + '"></i><span>' + esc(colorLabel(lang, c.ar)) + '</span></button>';
            }).join('') + '</div></div>' +
          '<div class="f-group"><h4>' + esc(lang === 'en' ? 'Price (EGP)' : 'السعر (جنيه)') + '</h4><div class="f-opts">' +
            brackets.map(function (b) {
              var lo = b[0], hi = b[1];
              var val = (lo == null ? '' : lo) + '|' + (hi == null ? '' : hi);
              var on = String(f.min == null ? '' : f.min) === String(lo == null ? '' : lo) && String(f.max == null ? '' : f.max) === String(hi == null ? '' : hi);
              var label = lo == null ? (lang === 'en' ? 'Under ' + fmt(hi) : 'أقل من ' + fmt(hi))
                : (hi == null ? (lang === 'en' ? 'Over ' + fmt(lo) : 'أكثر من ' + fmt(lo))
                  : fmt(lo) + ' – ' + fmt(hi));
              return '<button type="button" class="f-opt' + (on ? ' on' : '') + '" data-f="price" data-v="' + esc(val) + '">' + esc(label) + '</button>';
            }).join('') + '</div></div>' +
        '</div>' +
        '<div class="sheet-foot"><button class="btn btn-ghost" id="sheet-clear">' + esc(lang === 'en' ? 'Clear all' : 'مسح الكل') + '</button>' +
          '<button class="btn btn-gold" id="sheet-apply">' + esc(lang === 'en' ? 'Show results' : 'اعرض النتائج') + '</button></div>' +
      '</div>';
  }

  function viewShop(lang, slug, deptSlug) {
    var all = DB.products.filter(function (p) { return p.active !== false; });
    var title = t(lang, 'nav_shop');
    var c = null, dep = null, typeCat = null;
    if (slug) {
      c = catBySlug(slug);
      if (c) title = catName(lang, c);
    }
    if (deptSlug) {
      dep = deptBySlug(deptSlug);
      if (dep) title = deptName(lang, dep);
    }
    if (deptSlug && !dep) { go(lang + '/shop'); return ''; }
    if (slug && !c) { go(lang + '/shop'); return ''; }
    var qs = hashQuery();
    if (dep && qs.type) {
      typeCat = catBySlug(qs.type);
      if (typeCat && typeCat.deptId !== dep.id) typeCat = null;
      if (typeCat) title = catName(lang, typeCat);
    }
    var f = filterState();
    var base = c ? all.filter(function (p) { return p.categoryId === c.id; }) : all;
    if (dep) base = all.filter(function (p) { return p.deptId === dep.id || (catById(p.categoryId) || {}).deptId === dep.id; });
    if (typeCat) base = base.filter(function (p) { return p.categoryId === typeCat.id; });
    var selfPath = lang + (dep ? '/d/' + dep.slug : (c ? '/c/' + c.slug : '/shop'));
    var keepType = typeCat ? typeCat.slug : '';
    var list = sortList(applyFilters(base, f), f.sort);
    var activeCount = f.size.length + f.color.length + (f.min != null ? 1 : 0) + (f.max != null ? 1 : 0);
    var chips = [];
    if (c) chips.push(['cat', c.slug, catName(lang, c)]);
    f.size.forEach(function (x) { chips.push(['size', x, x]); });
    f.color.forEach(function (x) { chips.push(['color', x, x]); });
    if (f.min != null) chips.push(['min', f.min, (lang === 'en' ? 'from ' : 'من ') + f.min]);
    if (f.max != null) chips.push(['max', f.max, (lang === 'en' ? 'to ' : 'إلى ') + f.max]);
    var q = hashQuery();
    var keep = { sort: q.sort || '', view: q.view || '' };
    var body = '<div class="wrap">' +
      '<div class="listing-top"><div><h1>' + esc(title) + '</h1>' +
        '<div class="cnt">' + esc(countLabel(lang, list.length)) + '</div></div></div>' +
      (function () {
        var d2 = dep || deptOfCat(c);
        if (!d2) return '';
        var cur = typeCat ? typeCat.slug : (c ? c.slug : '');
        return '<div class="type-chips">' +
          '<a class="tchip' + (cur ? '' : ' on') + '" href="#/' + lang + '/d/' + esc(d2.slug) + '">' + esc(t(lang, 'all_types')) + '</a>' +
          catsOf(d2.id).map(function (x) {
            return '<a class="tchip' + (x.slug === cur ? ' on' : '') + '" href="#/' + lang + '/d/' + esc(d2.slug) + '?type=' + esc(x.slug) + '">' + esc(catName(lang, x)) + '</a>';
          }).join('') + '</div>';
      })() +
      '<div class="toolbar">' +
        '<button class="tool-btn" id="filters-open">' + ICON.filter + esc(lang === 'en' ? 'Filters' : 'الفلاتر') +
          (activeCount ? '<span class="badge-n">' + activeCount + '</span>' : '') + '</button>' +
        '<div class="sort-wrap"><select id="sort-sel" aria-label="' + esc(lang === 'en' ? 'Sort' : 'ترتيب') + '">' +
          sortOptions(lang)
            .map(function (o) { return '<option value="' + o[0] + '"' + (f.sort === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') +
        '</select></div>' +
        '<div class="view-switch">' +
          '<button id="view-grid" class="' + (f.view === 'grid' ? 'on' : '') + '" aria-label="' + esc(lang === 'en' ? 'Grid' : 'شبكة') + '">' + ICON.grid + '</button>' +
          '<button id="view-list" class="' + (f.view === 'list' ? 'on' : '') + '" aria-label="' + esc(lang === 'en' ? 'List' : 'قائمة') + '">' + ICON.list + '</button>' +
        '</div>' +
      '</div>' +
      (chips.length ? '<div class="active-chips">' + chips.map(function (ch) {
        return '<button class="chip-x" data-rm="' + ch[0] + '" data-v="' + esc(ch[1]) + '"><b>' + esc(ch[2]) + '</b><span>&times;</span></button>';
      }).join('') + '<button class="clear-all" id="clear-all">' + esc(lang === 'en' ? 'Clear all' : 'مسح الكل') + '</button></div>' : '') +
      (list.length ?
        (f.view === 'list' ? '<div class="prod-list">' + list.map(function (p) { return rowProduct(lang, p); }).join('') + '</div>'
          : '<div class="prod-grid listing-grid">' + list.map(function (p) { return productCard(lang, p); }).join('') + '</div>')
        : (activeCount
          ? '<div class="empty"><img src="' + esc(DB.settings.logo || 'logo.png') + '" alt="">' +
            '<h3>' + esc(lang === 'en' ? 'Nothing matches these filters' : 'مفيش نتائج بالفلاتر دي') + '</h3>' +
            '<p>' + esc(lang === 'en' ? 'Try fewer filters, or browse everything.' : 'جرّب فلاتر أقل، أو شوف كل المنتجات.') + '</p>' +
            '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(lang === 'en' ? 'Show all products' : 'كل المنتجات') + '</a></div>'
          : '<div class="empty empty-cat"><img src="' + esc(DB.settings.logo || 'logo.png') + '" alt="">' +
            '<h3>' + esc(t(lang, 'empty_cat')) + '</h3>' +
            '<p>' + esc(lang === 'en' ? 'New pieces land here soon.' : 'بنضيف قطع جديدة هنا قريب.') + '</p>' +
            '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(lang === 'en' ? 'Browse everything' : 'شوف كل المنتجات') + '</a></div>')) +
      '</div>' + filterSheet(lang, f, slug, activeCount);
    setTimeout(function () { bindShop(lang, c, keep, selfPath, keepType); }, 0);
    return layout(lang, title, body);
  }

  function bindShop(lang, c, keep, selfPath, keepType) {
    var bg = document.getElementById('sheet-bg');
    var sheet = document.getElementById('sheet');
    var open = function () { lockScroll(); bg.classList.add('on'); sheet.classList.add('on'); };
    var close = function () { bg.classList.remove('on'); sheet.classList.remove('on'); unlockScroll(); };
    var openBtn = document.getElementById('filters-open');
    if (openBtn) openBtn.onclick = open;
    if (bg) bg.onclick = close;
    var sc = document.getElementById('sheet-close');
    if (sc) sc.onclick = close;

    var f = filterState();
    var draft = { size: f.size.slice(), color: f.color.slice(), cat: c ? c.slug : '', price: [f.min, f.max] };
    sheet.querySelectorAll('[data-f]').forEach(function (b) {
      b.onclick = function () {
        var g = b.getAttribute('data-f');
        var v = b.getAttribute('data-v');
        if (g === 'cat') { draft.cat = v; sheet.querySelectorAll('[data-f="cat"]').forEach(function (x) { x.classList.toggle('on', x === b); }); return; }
        if (g === 'price') {
          var wasOn = b.classList.contains('on');
          sheet.querySelectorAll('[data-f="price"]').forEach(function (x) { x.classList.remove('on'); });
          if (wasOn) { draft.price = [null, null]; return; }
          var parts = String(v).split('|');
          draft.price = [parts[0] === '' ? null : Number(parts[0]), parts[1] === '' ? null : Number(parts[1])];
          b.classList.add('on');
          return;
        }
        var arr = draft[g];
        var i = arr.indexOf(v);
        if (i === -1) arr.push(v); else arr.splice(i, 1);
        b.classList.toggle('on');
      };
    });
    var go2 = function (over) {
      var q = hashQuery();
      var nq = { sort: q.sort || '', view: q.view || '' };
      var size = over && over.size ? over.size : draft.size;
      var color = over && over.color ? over.color : draft.color;
      var min = draft.price[0] != null ? draft.price[0] : '';
      var max = draft.price[1] != null ? draft.price[1] : '';
      if (over && over.keepPrice) { min = f.min != null ? f.min : ''; max = f.max != null ? f.max : ''; }
      if (size.length) nq.size = size.join(',');
      if (color.length) nq.color = color.join(',');
      if (min) nq.min = min;
      if (max) nq.max = max;
      if (keepType) nq.type = keepType;
      var catSlug = over && over.cat != null ? over.cat : draft.cat;
      go((catSlug && !selfPath.match(/\/d\//) ? lang + '/c/' + catSlug : selfPath) + qstr(nq));
    };
    var apply = document.getElementById('sheet-apply');
    if (apply) apply.onclick = function () { go2(); };
    var clear = document.getElementById('sheet-clear');
    if (clear) clear.onclick = function () {
      draft.size = []; draft.color = []; draft.cat = ''; draft.price = [null, null];
      sheet.querySelectorAll('[data-f]').forEach(function (x) { x.classList.toggle('on', x.getAttribute('data-f') === 'cat' && x.getAttribute('data-v') === ''); });
    };
    var sortSel = document.getElementById('sort-sel');
    if (sortSel) sortSel.onchange = function () {
      var q = hashQuery();
      q.sort = sortSel.value;
      if (keepType) q.type = keepType;
      go(selfPath + qstr(q));
    };
    var vg = document.getElementById('view-grid');
    var vl = document.getElementById('view-list');
    var setView = function (v) {
      var q = hashQuery();
      q.view = v;
      if (keepType) q.type = keepType;
      go(selfPath + qstr(q));
    };
    if (vg) vg.onclick = function () { setView('grid'); };
    if (vl) vl.onclick = function () { setView('list'); };
    document.querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () {
        var g = b.getAttribute('data-rm');
        var v = b.getAttribute('data-v');
        var q = hashQuery();
        if (g === 'cat') { delete q.cat; go(lang + '/shop' + qstr(q)); return; }
        if (g === 'min' || g === 'max') { delete q[g]; }
        else {
          var arr = (q[g] || '').split(',').filter(function (x) { return x && x !== v; });
          if (arr.length) q[g] = arr.join(','); else delete q[g];
        }
        go(selfPath + qstr(q));
      };
    });
    var ca = document.getElementById('clear-all');
    if (ca) ca.onclick = function () { go(lang + '/shop'); };
  }

  function viewSearch(lang) {
    var q = hashQuery();
    var term = (q.q || '').trim();
    var all = DB.products.filter(function (p) { return p.active !== false; });
    var list = term ? all.filter(function (p) {
      var hay = (pName(lang, p) + ' ' + pName('en', p) + ' ' + catName(lang, cat(p.categoryId)) + ' ' + (pDesc(lang, p) || '')).toLowerCase();
      return hay.indexOf(term.toLowerCase()) !== -1;
    }) : [];
    var body = '<div class="wrap">' +
      '<div class="listing-top"><div><h1>' + esc(lang === 'en' ? 'Search' : 'بحث') + '</h1>' +
        '<div class="cnt">' + (term ? esc(countLabel(lang, list.length)) : '') + '</div></div></div>' +
      '<form class="drawer-search s-search" id="search-form" autocomplete="off" style="margin-bottom:8px"><input name="q" value="' + esc(term) + '" placeholder="' +
        esc(t(lang, 'search_placeholder')) + '" aria-label="' + esc(t(lang, 'search_placeholder')) + '">' + ICON.search + '</form>' +
      '<div class="sugg" id="sugg" hidden></div>' +
      (term ? (list.length ? '<div class="prod-grid">' + list.map(function (p) { return productCard(lang, p); }).join('') + '</div>'
        : '<div class="empty"><img src="' + esc(DB.settings.logo || 'logo.png') + '" alt="">' +
          '<h3>' + esc(lang === 'en' ? 'No results for' : 'مفيش نتائج لـ') + ' «' + esc(term) + '»</h3>' +
          '<p>' + esc(lang === 'en' ? 'Try a shorter word, or browse the shop.' : 'جرّب كلمة أقصر، أو اتفرج على المتجر.') + '</p>' +
          '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(lang === 'en' ? 'Browse all' : 'كل المنتجات') + '</a></div>')
        : '<div class="note">' + esc(lang === 'en' ? 'Type a product name to search.' : 'اكتب اسم منتج للبحث.') + '</div>') +
      '</div>';
    setTimeout(function () { bindSearch(lang); }, 0);
    return layout(lang, t(lang, 'search_go'), body);
  }

  function relatedFor(p, n) {
    var all = DB.products.filter(function (x) { return x.active !== false && x.id !== p.id; });
    var pick = [], used = {};
    var push = function (arr) {
      arr.forEach(function (x) { if (pick.length < n && !used[x.id]) { pick.push(x); used[x.id] = 1; } });
    };
    push(all.filter(function (x) { return x.categoryId === p.categoryId; }));
    push(all.filter(function (x) { return x.deptId === p.deptId; }));
    if (!pick.length) push(all);
    return pick;
  }
  function relatedSection(lang, p) {
    var items = relatedFor(p, 4);
    if (!items.length) return '';
    return '<section class="section related-sec"><div class="wrap">' +
      '<h3 class="sec-h">' + esc(t(lang, 'related_title')) + '</h3>' +
      '<div class="hscroll">' + items.map(function (x) { return productCard(lang, x); }).join('') + '</div>' +
      '</div></section>';
  }

  function suggestProducts(lang, term, n) {
    var q = String(term || '').trim().toLowerCase();
    if (!q) return [];
    var out = [];
    DB.products.forEach(function (p) {
      if (p.active === false) return;
      var names = (pName(lang, p) + ' ' + (p.nameEn || '') + ' ' + (p.nameAr || '')).toLowerCase();
      var cols = (p.colors || []).map(function (c) { return ((c.ar || '') + ' ' + (c.en || '')); }).join(' ').toLowerCase();
      var inName = names.indexOf(q) !== -1;
      var inCol = cols.indexOf(q) !== -1;
      if (!inName && !inCol) return;
      out.push({ p: p, rank: inName ? (names.indexOf(q) === 0 ? 0 : 1) : 2, at: names.indexOf(q) });
    });
    out.sort(function (a, b) { return a.rank - b.rank || a.at - b.at; });
    return out.slice(0, n).map(function (x) { return x.p; });
  }

  function bindSearch(lang) {
    var f = document.getElementById('search-form');
    var box = document.getElementById('sugg');
    if (!f || !box) return;
    var input = f.querySelector('input');
    var renderBox = function () {
      var term = input.value.trim();
      var html = '';
      if (!term) {
        var rec = loadRecent();
        if (!rec.length) { box.hidden = true; box.innerHTML = ''; return; }
        html = '<div class="sugg-head"><span>' + esc(t(lang, 'search_recent')) + '</span>' +
          '<button type="button" class="sugg-clear" id="sugg-clear">' + esc(t(lang, 'search_clear')) + '</button></div>' +
          '<div class="rec-chips">' + rec.map(function (x) {
            return '<button type="button" class="rec-chip" data-rec="' + esc(x) + '">' + esc(x) + '</button>';
          }).join('') + '</div>';
      } else {
        var hits = suggestProducts(lang, term, 6);
        if (!hits.length) { box.hidden = true; box.innerHTML = ''; return; }
        html = '<div class="sugg-head"><span>' + esc(t(lang, 'search_suggest')) + '</span></div>' +
          hits.map(function (p) {
            return '<a class="sugg-item" href="#/' + lang + '/p/' + esc(p.slug) + '">' +
              '<img src="' + esc(imgW((p.images || [])[0] || '', 120)) + '" alt="">' +
              '<span class="si-name">' + esc(pName(lang, p)) + '</span>' +
              '<span class="si-price">' + esc(money(lang, p.price)) + '</span></a>';
          }).join('');
      }
      box.innerHTML = html;
      box.hidden = false;
      var cl = document.getElementById('sugg-clear');
      if (cl) cl.onclick = function () { clearRecent(); renderBox(); input.focus(); };
      Array.prototype.forEach.call(box.querySelectorAll('[data-rec]'), function (b) {
        b.onclick = function () { input.value = b.getAttribute('data-rec'); renderBox(); input.focus(); };
      });
    };
    input.addEventListener('input', renderBox);
    input.addEventListener('focus', renderBox);
    box.addEventListener('click', function (e) {
      var a = e.target.closest ? e.target.closest('.sugg-item') : null;
      if (a) pushRecent(input.value.trim());
    });
    f.onsubmit = function (e) {
      e.preventDefault();
      var v = input.value.trim();
      pushRecent(v);
      go(lang + '/search' + qstr({ q: v }));
    };
    renderBox();
  }

  function viewWish(lang) {
    var items = loadWish().map(function (id) { return prodById(id); }).filter(function (p) { return p && p.active !== false; });
    var body = '<div class="wrap">' +
      '<div class="listing-top"><div><h1>' + esc(t(lang, 'wish_title')) + '</h1>' +
        '<div class="cnt">' + esc(countLabel(lang, items.length)) + '</div></div></div>' +
      (items.length
        ? '<div class="note" style="margin-bottom:14px">' + esc(t(lang, 'wish_note')) + '</div>' +
          '<div class="prod-grid">' + items.map(function (p) { return productCard(lang, p); }).join('') + '</div>'
        : '<div class="empty"><img src="' + esc(DB.settings.logo || 'logo.png') + '" alt="">' +
          '<h3>' + esc(t(lang, 'wish_empty')) + '</h3>' +
          '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(t(lang, 'wish_empty_cta')) + '</a></div>') +
      '</div>';
    return layout(lang, t(lang, 'wish_title'), body);
  }

  function viewProduct(lang, slug) {
    var p = prod(slug);
    if (!p) return layout(lang, '404', '<section class="section"><div class="wrap"><h1>404</h1><p>' + esc(t(lang, 'empty_cat')) + '</p></div></section>');
    var imgs = (p.images || []).slice();
    var noImg = !imgs.length;
    var sizes = p.sizes || [];
    var colors = p.colors || [];
    var c = cat(p.categoryId);
    var sg = (p.sizeGuide && p.sizeGuide.rows && p.sizeGuide.rows.length) ? p.sizeGuide
      : (c && c.sizeGuide && c.sizeGuide.rows && c.sizeGuide.rows.length ? c.sizeGuide : null);
    var pct = salePct(p);
    var body = '<div class="wrap pdp">' +
      '<div>' +
        '<div class="pdp-gallery" id="gal">' +
          '<div class="gal-track" id="gal-track">' +
            (noImg ? '<div class="gal-slide gal-ph">' + MARK.seal() + '</div>' :
            imgs.map(function (src, i) {
              return '<img class="gal-slide" src="' + esc(imgW(src, i ? 600 : 900)) + '" decoding="async" alt="' + esc(pName(lang, p) + ' ' + (i + 1)) + '"' + (i ? ' loading="lazy"' : '') + '>';
            }).join('')) +
          '</div>' +
          (imgs.length > 1 ? '<span class="gal-count" id="gal-count" dir="ltr">1/' + imgs.length + '</span>' : '') +
          (imgs.length > 1 ? '<button class="gal-nav prev" type="button" data-gal="prev" aria-label="' + esc(lang === 'en' ? 'Previous photo' : 'الصورة السابقة') + '">' + ICON.chev + '</button>' +
            '<button class="gal-nav next" type="button" data-gal="next" aria-label="' + esc(lang === 'en' ? 'Next photo' : 'الصورة التالية') + '">' + ICON.chev + '</button>' : '') +
          '<button class="zoom" type="button" aria-label="' + esc(lang === 'en' ? 'Zoom' : 'تكبير') + '">' + ICON.zoom + '</button>' +
        '</div>' +
        (imgs.length > 1 ? '<div class="dots" id="gal-dots">' + imgs.map(function (_, i) { return '<i class="' + (i === 0 ? 'on' : '') + '"></i>'; }).join('') + '</div>' : '') +
        (imgs.length > 1 ? '<div class="thumbs">' + imgs.map(function (src, i) {
          return '<button type="button" data-thumb="' + i + '" class="' + (i === 0 ? 'on' : '') + '"><img src="' + esc(src) + '" alt=""></button>';
        }).join('') + '</div>' : '') +
      '</div>' +
      '<div class="pdp-info">' +
        '<div class="pdp-top">' +
          '<div class="pdp-head">' +
            '<span class="brandline">' + esc(lang === 'en' ? 'SAEIDY 2000' : 'صعيدي 2000') + '</span>' +
            (pct ? '<span class="sale-tag">' + esc(lang === 'en' ? 'Save ' + pct + '%' : 'وفّر ' + pct + '%') + '</span>' : '') +
            '<button class="heart pdp-heart" type="button" data-wish="' + esc(p.id) + '" aria-pressed="' + (wishHas(p.id) ? 'true' : 'false') + '" aria-label="' + esc(t(lang, wishHas(p.id) ? 'wish_remove' : 'wish_add')) + '">' + ICON.heart + '</button>' +
          '</div>' +
          '<h1>' + esc(pName(lang, p)) + '</h1>' +
          '<div class="code">' + esc(catName(lang, c)) + '</div>' +
        '</div>' +
        '<div class="prices"><span class="now' + (pct ? ' sale' : '') + '">' + esc(money(lang, p.price)) + '</span>' +
          (pct ? '<span class="was">' + esc(money(lang, p.comparePrice)) + '</span>' : '') + '</div>' +
        '<form id="add-form">' +
          (sizes.length ? '<span class="opt-label">' + esc(t(lang, 'size')) + '</span><div class="chips">' + sizes.map(function (sz) {
            return '<label class="chip' + (Number(sz.stock) <= 0 ? ' out' : '') + '"><input type="radio" name="size" value="' + esc(sz.label) + '"' + (Number(sz.stock) <= 0 ? ' disabled' : '') + '><span>' + esc(szLabel(lang, sz.label)) + '<i class="stk">' + (Number(sz.stock) > 0 ? esc(String(sz.stock)) : '0') + '</i></span></label>';
          }).join('') + '</div>' : '') +
          (colors.length ? '<span class="opt-label">' + esc(t(lang, 'color')) + '</span><div class="chips">' + colors.map(function (co) {
            return '<label class="chip"><input type="radio" name="color" value="' + esc(co.ar) + '"><span><i class="swatch" style="background:' + esc(co.hex || '#ccc') + '"></i>' + esc(lang === 'en' ? (co.en || co.ar) : (colorKey(co.ar) || co.ar)) + '</span></label>';
          }).join('') + '</div>' : '') +
          '<span class="opt-label">' + esc(t(lang, 'qty')) + '</span>' +
          '<div class="qty-row"><button type="button" id="q-minus">−</button><input id="q-val" value="1" inputmode="numeric"><button type="button" id="q-plus">+</button></div>' +
          '<p class="form-error hide" id="add-err"></p>' +
          '<button class="btn btn-gold btn-block" style="margin-top:14px" type="submit">' + esc(totalStock(p) > 0 ? t(lang, 'add_to_cart') : t(lang, 'out_of_stock')) + '</button>' +
        '</form>' +
        '<div class="trust">' +
          '<div class="tr-row">' + ICON.truck + '<span>' + esc(t(lang, 'delivery_time')) + '</span></div>' +
          '<div class="tr-row">' + ICON.box + '<span>' + esc(t(lang, 'trust_ship')) + '</span></div>' +
          '<div class="tr-row">' + ICON.return + '<span>' + esc(t(lang, 'trust_return')) + '</span></div>' +
          '<div class="tr-row">' + ICON.cash + '<span>' + esc(t(lang, 'trust_cod')) + '</span></div>' +
        '</div>' +
        (sg ?
          '<div style="margin-top:20px"><h3>' + esc(t(lang, 'size_guide')) + '</h3>' +
          '<table class="guide" style="margin-top:10px"><thead><tr>' + sg.columns.map(function (col) { return '<th>' + esc(lang === 'en' ? col.en : col.ar) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          sg.rows.map(function (r) { return '<tr>' + r.map(function (cell) { return '<td>' + esc(cell) + '</td>'; }).join('') + '</tr>'; }).join('') +
          '</tbody></table></div>' : '') +
        '<div style="margin-top:20px"><h3>' + esc(t(lang, 'details')) + '</h3><p style="white-space:pre-line;margin-top:8px" class="muted">' + esc(pDesc(lang, p)) + '</p></div>' +
      '</div>' +
      '<div class="pdp-buy"><div class="p"><span class="' + (pct ? 'sale' : '') + '">' + esc(money(lang, p.price)) + '</span><small>' + esc(t(lang, 'pay_cod')) + '</small></div>' +
        '<button class="btn btn-gold" id="pdp-buy-btn" type="button">' + esc(totalStock(p) > 0 ? t(lang, 'add_to_cart') : t(lang, 'out_of_stock')) + '</button></div>' +
      '</div>' +
      '<div class="sticky-bag" id="sticky-bag" hidden>' +
        '<div class="sb-txt"><b>' + esc(money(lang, p.price)) + '</b><span id="sb-size"></span></div>' +
        '<button class="btn btn-gold" id="sb-add" type="button">' + esc(totalStock(p) > 0 ? t(lang, 'add_to_cart') : t(lang, 'out_of_stock')) + '</button>' +
      '</div>' +
      relatedSection(lang, p);

    var html = layout(lang, pName(lang, p), body);
    setTimeout(function () { bindProduct(p); }, 0);
    return html;
  }

  var galKeys = null;
  var pdpWatch = null;
  function bindProduct(p) {
    // ---- swipe gallery: native scroll-snap track, counter, dots and thumbs kept in sync ----
    var track = document.getElementById('gal-track');
    var counter = document.getElementById('gal-count');
    var slides = track ? Array.prototype.slice.call(track.querySelectorAll('.gal-slide')) : [];
    var dots = Array.prototype.slice.call(document.querySelectorAll('#gal-dots i'));
    var thumbs = Array.prototype.slice.call(document.querySelectorAll('[data-thumb]'));
    var cur = 0;
    var isRtl = function () { return (document.documentElement.dir || 'rtl') === 'rtl'; };
    var paint = function (i) {
      cur = Math.max(0, Math.min(slides.length - 1, i));
      if (counter) counter.textContent = (cur + 1) + '/' + slides.length;
      dots.forEach(function (d, k) { d.classList.toggle('on', k === cur); });
      thumbs.forEach(function (t, k) { t.classList.toggle('on', k === cur); });
    };
    var goTo = function (i) {
      paint(i);
      if (!track || !slides[cur]) return;
      var w = slides[cur].getBoundingClientRect().width || track.clientWidth || 1;
      var left = (isRtl() ? -1 : 1) * cur * w;
      try { track.scrollTo({ left: left, behavior: 'smooth' }); }
      catch (e) { track.scrollLeft = left; }
    };
    if (track && slides.length) {
      var raf = 0;
      track.addEventListener('scroll', function () {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = 0;
          var w = track.clientWidth || 1;
          paint(Math.round(Math.abs(track.scrollLeft) / w));
        });
      }, { passive: true });
      Array.prototype.forEach.call(document.querySelectorAll('[data-gal]'), function (b) {
        b.addEventListener('click', function () { goTo(cur + (b.getAttribute('data-gal') === 'next' ? 1 : -1)); });
      });
      thumbs.forEach(function (t) {
        t.addEventListener('click', function () { goTo(Number(t.getAttribute('data-thumb'))); });
      });
      dots.forEach(function (d, k) { d.addEventListener('click', function () { goTo(k); }); });
      var zoom = document.querySelector('.pdp-gallery .zoom');
      if (zoom) zoom.addEventListener('click', function () { if (slides[cur]) window.open(slides[cur].src, '_blank', 'noopener'); });
      if (galKeys) document.removeEventListener('keydown', galKeys);
      galKeys = function (e) {
        if (e.key === 'ArrowRight') { goTo(cur + 1); }
        else if (e.key === 'ArrowLeft') { goTo(cur - 1); }
      };
      document.addEventListener('keydown', galKeys);
      paint(0);
    }
    var q = document.getElementById('q-val');
    var minus = document.getElementById('q-minus');
    var plus = document.getElementById('q-plus');
    if (minus) minus.onclick = function () { q.value = Math.max(1, (Number(q.value) || 1) - 1); };
    if (plus) plus.onclick = function () { q.value = Math.min(99, (Number(q.value) || 1) + 1); };
    var buy = document.getElementById('pdp-buy-btn');
    if (buy) buy.onclick = function () {
      var fm = document.getElementById('add-form');
      if (fm) fm.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    };
    // ---- sticky add-to-bag bar: shows once the main button leaves the screen ----
    var bar = document.getElementById('sticky-bag');
    var sbAdd = document.getElementById('sb-add');
    var sbSize = document.getElementById('sb-size');
    var mainBtn = document.querySelector('#add-form button[type="submit"]');
    var hasSizes = (p.sizes || []).length > 0;
    var barSeen = false;
    var barRefresh = function () {
      if (!bar) return;
      var lang2 = document.documentElement.lang;
      var el = document.querySelector('#add-form input[name="size"]:checked');
      var sz = el ? el.value : '';
      if (sbSize) sbSize.textContent = hasSizes ? (sz || t(lang2, 'pick_size')) : t(lang2, 'one_size');
      var can = hasSizes ? !!sz : totalStock(p) > 0;
      var show = barSeen && can;
      bar.hidden = !show;
      document.body.classList.toggle('has-sticky', show);
    };
    if (bar && mainBtn) {
      var barWatch = function () {
        // the bar appears once the shopper has scrolled past the main add button
        var r = mainBtn.getBoundingClientRect();
        barSeen = r.bottom <= 0;
        barRefresh();
      };
      if (pdpWatch) {
        window.removeEventListener('scroll', pdpWatch);
        window.removeEventListener('resize', pdpWatch);
      }
      pdpWatch = barWatch;
      window.addEventListener('scroll', pdpWatch, { passive: true });
      window.addEventListener('resize', pdpWatch);
      document.addEventListener('change', function (ev) {
        if (ev.target && ev.target.name === 'size') barRefresh();
      });
      if (sbAdd) sbAdd.onclick = function () {
        var fm2 = document.getElementById('add-form');
        if (fm2) fm2.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
      };
      barWatch();
    }
    var form = document.getElementById('add-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('add-err');
      var sizeEl = form.querySelector('input[name="size"]:checked');
      var colorEl = form.querySelector('input[name="color"]:checked');
      if ((p.sizes || []).length && !sizeEl) {
        err.textContent = t(document.documentElement.lang, 'pick_size');
        err.classList.remove('hide');
        return;
      }
      var qty = Math.max(1, Number(q.value) || 1);
      var line = { id: p.id, size: sizeEl ? sizeEl.value : '', color: colorEl ? colorEl.value : '', qty: qty };
      var existing = cart.filter(function (l) { return l.id === line.id && l.size === line.size && l.color === line.color; })[0];
      if (existing) existing.qty += qty; else cart.push(line);
      saveCart(cart);
      go(document.documentElement.lang + '/cart');
    });
  }

  function viewCart(lang) {
    if (!cart.length) {
      return layout(lang, t(lang, 'cart_title'),
        '<section class="section"><div class="wrap center"><h1>' + esc(t(lang, 'cart_title')) + '</h1><p class="muted">' + esc(t(lang, 'cart_empty')) + '</p>' +
        '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(t(lang, 'cart_empty_cta')) + '</a></div></section>');
    }
    var tt = cartTotals();
    var body = '<section class="section"><div class="wrap"><h1 style="font-size:1.4rem">' + esc(t(lang, 'cart_title')) + '</h1>' +
      '<div class="cart-checkout"><div class="cart-items">' + cart.map(function (l, i) {
        var p = prodById(l.id);
        if (!p) return '';
        return '<div class="cart-line"><img class="thumb" loading="lazy" decoding="async" src="' + esc(imgW((p.images || [])[0] || '', 200)) + '" alt="">' +
          '<div class="cline-main"><div class="nm">' + esc(pName(lang, p)) + '</div>' +
          '<div class="meta">' + [l.size ? esc(t(lang, 'size')) + ': ' + esc(szLabel(lang, l.size)) : '', l.color ? esc(colorLabel(lang, l.color)) : ''].filter(Boolean).join(' · ') + '</div>' +
          '<div class="qty-row"><button type="button" data-cart="minus" data-i="' + i + '">−</button>' +
          '<input value="' + l.qty + '" data-cart="set" data-i="' + i + '" inputmode="numeric">' +
          '<button type="button" data-cart="plus" data-i="' + i + '">+</button></div></div>' +
          '<div class="cline-side"><div class="price">' + esc(money(lang, Number(p.price) * l.qty)) + '</div>' +
          '<button class="btn btn-sm btn-ghost" data-cart="remove" data-i="' + i + '">' + esc(t(lang, 'remove')) + '</button></div></div>';
      }).join('') + '</div>' +
      '<div class="cart-side"><div class="totals"><div><span>' + esc(t(lang, 'subtotal')) + '</span><span>' + esc(money(lang, tt.subtotal)) + '</span></div>' +
      '<div><span>' + esc(t(lang, 'shipping')) + '</span><span>' + esc(money(lang, tt.shipping)) + '</span></div>' +
      '<div class="grand"><span>' + esc(t(lang, 'total')) + '</span><span>' + esc(money(lang, tt.total)) + '</span></div></div>' +
      '<div class="cod-line">' + ICON.cash + '<span>' + esc(t(lang, 'trust_cod')) + '</span></div>' +
      '<a class="btn btn-gold btn-block" style="margin-top:.8rem" href="#/' + lang + '/checkout">' + esc(t(lang, 'checkout')) + '</a>' +
      '<a class="btn btn-ghost btn-block" style="margin-top:.5rem" href="#/' + lang + '/shop">' + esc(t(lang, 'continue_shopping')) + '</a></div></div>' +
      '</div></section>';
    var html = layout(lang, t(lang, 'cart_title'), body);
    setTimeout(function () { bindCart(lang); }, 0);
    return html;
  }

  function bindCart(lang) {
    document.querySelectorAll('[data-cart]').forEach(function (el) {
      el.addEventListener(el.tagName === 'INPUT' ? 'change' : 'click', function () {
        var i = Number(el.getAttribute('data-i'));
        var act = el.getAttribute('data-cart');
        if (!cart[i]) return;
        if (act === 'plus') cart[i].qty += 1;
        if (act === 'minus') cart[i].qty = Math.max(1, cart[i].qty - 1);
        if (act === 'set') cart[i].qty = Math.max(1, Math.min(99, Number(el.value) || 1));
        if (act === 'remove') cart.splice(i, 1);
        saveCart(cart);
        render();
      });
    });
  }

  function viewCheckout(lang) {
    if (!cart.length) { go(lang + '/cart'); return ''; }
    var tt = cartTotals();
    var govs = govList();
    var s = DB.settings;
    var body = '<section class="section"><div class="wrap"><h1 style="font-size:1.4rem">' + esc(t(lang, 'checkout_title')) + '</h1>' +
      '<p class="muted small">' + esc(t(lang, 'checkout_sub')) + '</p>' +
      '<div class="cart-checkout"><form id="co-form" novalidate>' +
        '<div class="panel"><div class="field"><label for="f-name">' + esc(t(lang, 'f_name')) + '</label><input id="f-name" required></div>' +
        '<div class="field-row"><div class="field"><label for="f-phone">' + esc(t(lang, 'f_phone')) + '</label><input id="f-phone" type="tel" inputmode="tel" placeholder="01xxxxxxxxx" required><p class="field-err hide" id="f-phone-err"></p></div>' +
        '<div class="field"><label for="f-phone2">' + esc(t(lang, 'f_phone2')) + '</label><input id="f-phone2" type="tel" inputmode="tel"></div></div>' +
        '<div class="field"><label for="f-gov">' + esc(t(lang, 'f_gov')) + '</label><select id="f-gov" required><option value="">—</option>' +
          govs.map(function (g) { return '<option value="' + esc(g) + '">' + esc(govLabel(lang, g)) + '</option>'; }).join('') + '</select></div>' +
        '<div class="field"><label for="f-address">' + esc(t(lang, 'f_address')) + '</label><textarea id="f-address" required></textarea></div>' +
        '<div class="field"><label for="f-notes">' + esc(t(lang, 'f_notes')) + '</label><textarea id="f-notes"></textarea></div>' +
        '<span class="opt-label">' + esc(t(lang, 'payment_method')) + '</span>' +
        '<label class="pay-opt"><input type="radio" name="pay" value="cod" checked> ' + esc(t(lang, 'pay_cod')) + '</label>' +
        (s.instapay ? '<label class="pay-opt"><input type="radio" name="pay" value="instapay"> ' + esc(t(lang, 'pay_instapay')) + '</label>' +
          '<div class="instapay-box hide" id="ip-box">' +
            '<p class="small">' + esc(t(lang, 'instapay_send_to')) + ' <strong dir="ltr">' + esc(s.instapay) + '</strong>' + (s.instapayName ? ' (' + esc(s.instapayName) + ')' : '') + '</p>' +
            '<p class="small">' + esc(t(lang, 'instapay_amount')) + ' <strong id="ip-amt">' + esc(money(lang, tt.subtotal)) + '</strong></p>' +
            '<div class="field"><label for="f-ref">' + esc(t(lang, 'instapay_ref')) + '</label><input id="f-ref" dir="ltr"></div>' +
            '<div class="field"><label for="f-shot">' + esc(t(lang, 'instapay_shot')) + '</label><input id="f-shot" type="file" accept="image/*"></div>' +
            '<p class="small muted">' + esc(t(lang, 'instapay_note')) + '</p>' +
          '</div>' : '') +
        '<p class="form-error hide" id="co-err"></p>' +
        '<button class="btn btn-gold btn-block" type="submit" style="margin-top:.8rem">' + esc(t(lang, 'place_order')) + '</button></div>' +
      '</form>' +
      '<div class="totals" id="co-summary"></div></div></div></section>';
    var html = layout(lang, t(lang, 'checkout'), body);
    setTimeout(function () { bindCheckout(lang); }, 0);
    return html;
  }

  function bindCheckout(lang) {
    var form = document.getElementById('co-form');
    if (!form) return;
    var gov = document.getElementById('f-gov');
    var summary = document.getElementById('co-summary');
    function paint() {
      var tt = cartTotals();
      var ship = shipFor(gov.value);
      var amt = document.getElementById('ip-amt');
      if (amt) amt.textContent = money(lang, tt.subtotal + ship.fee);
      summary.innerHTML = '<div><span>' + esc(t(lang, 'subtotal')) + '</span><span>' + esc(money(lang, tt.subtotal)) + '</span></div>' +
        '<div><span>' + esc(t(lang, 'shipping')) + '</span><span>' + (ship.fee ? esc(money(lang, ship.fee)) : esc(t(lang, 'shipping_free'))) + '</span></div>' +
        '<div class="grand"><span>' + esc(t(lang, 'total')) + '</span><span>' + esc(money(lang, tt.subtotal + ship.fee)) + '</span></div>' +
        '<div class="small muted">' + cart.map(function (l) { var p = prodById(l.id); return p ? esc(pName(lang, p)) + ' ×' + l.qty : ''; }).join('<br>') + '</div>';
    }
    var phoneField = document.getElementById('f-phone');
    if (phoneField) phoneField.addEventListener('input', function () {
      var pe = document.getElementById('f-phone-err');
      if (pe && !pe.classList.contains('hide')) { pe.classList.add('hide'); phoneField.classList.remove('bad'); }
    });
    gov.addEventListener('change', paint);
    paint();
    form.querySelectorAll('input[name="pay"]').forEach(function (r) {
      r.addEventListener('change', function () {
        var box = document.getElementById('ip-box');
        if (box) box.classList.toggle('hide', form.querySelector('input[name="pay"]:checked').value !== 'instapay');
      });
    });
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var err = document.getElementById('co-err');
      var name = document.getElementById('f-name').value.trim();
      var phone = document.getElementById('f-phone').value.trim();
      var addr = document.getElementById('f-address').value.trim();
      var perr = document.getElementById('f-phone-err');
      var phoneEl = document.getElementById('f-phone');
      var okPhone = !!egMobile(phone);
      if (perr) { perr.textContent = okPhone ? '' : t(lang, 'phone_invalid'); perr.classList.toggle('hide', okPhone); }
      if (phoneEl) phoneEl.classList.toggle('bad', !okPhone);
      if (!okPhone) {
        err.classList.add('hide');
        if (phoneEl) phoneEl.focus();
        return;
      }
      if (name.length < 3 || !gov.value || addr.length < 8) {
        err.textContent = t(lang, 'required');
        err.classList.remove('hide');
        return;
      }
      var method = form.querySelector('input[name="pay"]:checked').value;
      var tt = cartTotals();
      var ship = shipFor(gov.value);
      var shotInput = document.getElementById('f-shot');
      var finish = function (shot) {
        var n = Number(DB.counter || 0) + 1;
        DB.counter = n;
        var d = new Date();
        var stamp = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
        var order = {
          id: 'ord-' + Math.random().toString(36).slice(2, 10),
          number: 'S2K-' + stamp + '-' + String(n).padStart(4, '0'),
          createdAt: new Date().toISOString(),
          status: 'new',
          lang: lang,
          customer: {
            name: name,
            phone: phone,
            phone2: document.getElementById('f-phone2').value.trim(),
            governorate: gov.value,
            address: addr,
            notes: document.getElementById('f-notes').value.trim()
          },
          items: cart.map(function (l) {
            var p = prodById(l.id);
            return { nameAr: p.nameAr, nameEn: p.nameEn, size: l.size, color: l.color, qty: l.qty, price: Number(p.price) };
          }),
          zone: ship.zone ? ship.zone.ar : '',
          payment: {
            method: method,
            state: method === 'instapay' ? 'awaiting' : 'cod',
            reference: (document.getElementById('f-ref') || {}).value ? document.getElementById('f-ref').value.trim() : '',
            screenshot: shot || ''
          },
          subtotal: tt.subtotal,
          shipping: ship.fee,
          total: tt.subtotal + ship.fee
        };
        cart.forEach(function (l) {
          var p = prodById(l.id);
          if (!p) return;
          if (p.sizes && p.sizes.length) {
            var row = p.sizes.filter(function (sz) { return sz.label === l.size; })[0];
            if (row) row.stock = Math.max(0, Number(row.stock) - l.qty);
          } else {
            p.stock = Math.max(0, Number(p.stock || 0) - l.qty);
          }
        });
        DB.orders.unshift(order);
        if (!saveDb()) return;
        cart = [];
        saveCart(cart);
        go(lang + '/order/' + order.number);
      };
      if (method === 'instapay' && shotInput && shotInput.files && shotInput.files[0]) {
        readImage(shotInput.files[0], 900, function (dataUrl) { finish(dataUrl); });
      } else {
        finish('');
      }
    });
  }

  function readImage(file, maxW, cb) {
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxW / img.width);
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        cb(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { cb(reader.result); };
      img.src = reader.result;
    };
    reader.onerror = function () { cb(''); };
    reader.readAsDataURL(file);
  }

  function waOrderMsg(lang, o) {
    var L = [];
    L.push((lang === 'en' ? 'New order - Saeidy 2000' : 'طلب جديد - صعيدي 2000') + ' ' + o.number);
    o.items.forEach(function (i) {
      L.push('- ' + (lang === 'en' ? i.nameEn : i.nameAr) + (i.size ? ' | ' + (lang === 'en' ? 'Size ' : 'مقاس ') + szLabel(lang, i.size) : '') + (i.color ? ' | ' + i.color : '') + ' | x' + i.qty + ' | ' + money(lang, Number(i.price) * i.qty));
    });
    L.push((lang === 'en' ? 'Total: ' : 'الإجمالي: ') + money(lang, o.total));
    L.push((lang === 'en' ? 'Name: ' : 'الاسم: ') + (o.customer.name || ''));
    L.push((lang === 'en' ? 'Phone: ' : 'الموبايل: ') + (o.customer.phone || ''));
    L.push((lang === 'en' ? 'Address: ' : 'العنوان: ') + (o.customer.address || '') + ' - ' + (o.customer.governorate || ''));
    return L.join('\n');
  }

  function viewOrder(lang, number) {
    var o = DB.orders.filter(function (x) { return x.number === number; })[0];
    if (!o) return layout(lang, '404', '<section class="section"><div class="wrap"><h1>404</h1></div></section>');
    var payLine = o.payment.method === 'instapay'
      ? (o.payment.state === 'paid' ? t(lang, 'instapay_paid_note') : t(lang, 'instapay_pending_note'))
      : t(lang, 'cod_note');
    var body = '<section class="section"><div class="wrap center">' +
      '<div class="ord-seal">' + MARK.seal() + '</div>' +
      '<h1>' + esc(t(lang, 'order_thanks')) + '</h1>' +
      '<p>' + esc(t(lang, 'order_number')) + ': <strong>' + esc(o.number) + '</strong></p>' +
      '<p class="muted">' + esc(t(lang, 'order_thanks_sub')) + '</p>' +
      (o.payment.method === 'instapay' ? '<div class="instapay-box" style="max-width:520px;margin:1rem auto;text-align:start">' +
        '<p class="small">' + esc(t(lang, 'instapay_send_to')) + ' <strong dir="ltr">' + esc(DB.settings.instapay || '') + '</strong></p>' +
        '<p class="small">' + esc(t(lang, 'instapay_amount')) + ' <strong>' + esc(money(lang, o.total)) + '</strong></p>' +
        (o.payment.reference ? '<p class="small">' + esc(t(lang, 'instapay_ref')) + ': <strong dir="ltr">' + esc(o.payment.reference) + '</strong></p>' : '') +
        '<p class="small muted">' + esc(payLine) + '</p></div>' : '<p class="note" style="max-width:520px;margin:1rem auto">' + esc(payLine) + '</p>') +
      '<table class="guide" style="max-width:520px;margin:0 auto"><tbody>' +
        o.items.map(function (i) {
          return '<tr><td style="text-align:start">' + esc(lang === 'en' ? i.nameEn : i.nameAr) + (i.size ? ' — ' + esc(szLabel(lang, i.size)) : '') + (i.color ? ' — ' + esc(i.color) : '') + '</td><td>' + i.qty + '</td><td>' + esc(money(lang, i.price * i.qty)) + '</td></tr>';
        }).join('') + '</tbody></table>' +
      '<div class="totals" style="max-width:520px;margin:1rem auto">' +
        '<div><span>' + esc(t(lang, 'subtotal')) + '</span><span>' + esc(money(lang, o.subtotal)) + '</span></div>' +
        '<div><span>' + esc(t(lang, 'shipping')) + '</span><span>' + (o.shipping ? esc(money(lang, o.shipping)) : esc(t(lang, 'shipping_free'))) + '</span></div>' +
        '<div class="grand"><span>' + esc(t(lang, 'order_total')) + '</span><span>' + esc(money(lang, o.total)) + '</span></div></div>' +
      '<div class="row-actions" style="justify-content:center"><a class="btn btn-gold" target="_blank" rel="noopener" href="' + esc(waHref(DB.settings.whatsapp, waOrderMsg(lang, o))) + '">' + esc(t(lang, 'contact_whatsapp')) + '</a>' +
      '<a class="btn btn-ghost" href="#/' + lang + '/shop">' + esc(t(lang, 'continue_shopping')) + '</a>' +
      '<a class="btn btn-ghost" href="#/' + lang + '/contact">' + esc(t(lang, 'nav_contact')) + '</a></div>' +
      '</div></section>';
    return layout(lang, o.number, body);
  }

  function viewPage(lang, key) {
    var s = DB.settings;
    var body = '';
    if (key === 'about') {
      body = '<section class="section"><div class="wrap" style="max-width:760px">' +
        '<h1>' + esc(t(lang, 'about_title')) + '</h1>' +
        '<p style="white-space:pre-line">' + esc(t(lang, 'about_p1')) + '</p>' +
        '<p style="white-space:pre-line">' + esc(t(lang, 'about_p2')) + '</p>' +
        '<p style="white-space:pre-line">' + esc(t(lang, 'about_p3')) + '</p>' +
        '<a class="btn btn-gold" href="#/' + lang + '/shop">' + esc(t(lang, 'hero_cta')) + '</a></div></section>';
    } else if (key === 'contact') {
      body = '<section class="section"><div class="wrap" style="max-width:760px"><h1>' + esc(t(lang, 'contact_title')) + '</h1>' +
        '<p class="muted">' + esc(t(lang, 'contact_sub')) + '</p>' +
        '<div class="panel"><dl class="kv">' +
        '<dt>' + esc(t(lang, 'contact_phone')) + '</dt><dd>' + phoneLink(s.phone) + (s.phone2 ? '<br>' + phoneLink(s.phone2) : '') + '</dd>' +
        '<dt>' + esc(t(lang, 'contact_whatsapp')) + '</dt><dd><a dir="ltr" href="' + waHref(s.whatsapp) + '" target="_blank" rel="noopener" style="unicode-bidi:isolate;display:inline-block">' + esc(phoneText(s.whatsapp)) + '</a></dd>' +
        '<dt>' + esc(t(lang, 'contact_email')) + '</dt><dd dir="ltr"><a href="mailto:' + esc(s.email) + '">' + esc(s.email) + '</a></dd>' +
        '<dt>' + esc(t(lang, 'contact_address')) + '</dt><dd>' + esc(lang === 'en' ? s.addressEn : s.addressAr) + '</dd>' +
        '<dt>' + esc(t(lang, 'contact_hours')) + '</dt><dd>' + esc(lang === 'en' ? s.hoursEn : s.hoursAr) + '</dd>' +
        '<dt>' + esc(t(lang, 'contact_facebook')) + '</dt><dd dir="ltr"><a href="' + esc(s.facebook) + '" target="_blank" rel="noopener">' + esc(s.facebook) + '</a></dd>' +
        '</dl></div></div></section>';
    } else if (key === 'shipping') {
      body = '<section class="section"><div class="wrap" style="max-width:760px"><h1>' + esc(t(lang, 'shipping_title')) + '</h1>' +
        '<p style="white-space:pre-line">' + esc(lang === 'en' ? s.shipNoteEn : s.shipNoteAr) + '</p>' +
        '<p style="white-space:pre-line">' + esc(lang === 'en' ? s.returnNoteEn : s.returnNoteAr) + '</p>' +
        '<table class="guide"><thead><tr><th>' + esc(t(lang, 'f_gov')) + '</th><th>' + esc(t(lang, 'shipping')) + '</th></tr></thead><tbody>' +
        DB.zones.map(function (z) {
          return '<tr><td>' + esc(lang === 'en' ? z.en : z.ar) + '</td><td>' + esc(money(lang, z.fee)) + (z.freeOver ? ' — ' + esc(t(lang, 'shipping_free')) + ' ' + esc(money(lang, z.freeOver)) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div></section>';
    }
    return layout(lang, t(lang, key === 'about' ? 'about_title' : key === 'contact' ? 'contact_title' : 'shipping_title'), body);
  }

  // ---------- router ----------
  // ---------- site lock: nothing renders before the password is entered ----------
  var GATE_KEY = 's2k_gate_v1';
  var SEED_DEV_KEY = 's2k_seed_dev_v2';
  var SEED_DEV_MIN = 15;
  var LOCAL_H = '';
  var LOCAL_EXP = 0;
  var RELOCK_TIMER = 0;
  function devExpired() { return LOCAL_EXP > 0 && Date.now() >= LOCAL_EXP; }
  function relockNow() {
    clearDevSeed();
    var app = document.getElementById('app');
    if (app) app.textContent = '';
    location.reload();
  }
  function armRelock() {
    clearTimeout(RELOCK_TIMER);
    if (!LOCAL_EXP) return;
    RELOCK_TIMER = setTimeout(relockNow, Math.max(0, LOCAL_EXP - Date.now()));
  }
  function saveDevSeed(seed, pass) {
    try {
      LOCAL_EXP = Date.now() + SEED_DEV_MIN * 60000;
      localStorage.setItem(SEED_DEV_KEY, JSON.stringify({ h: gateHash(pass), exp: LOCAL_EXP, iv: window.S2K_ENC.iv, seed: seed }));
    } catch (e) {}
  }
  function readDevSeed() {
    try {
      var raw = localStorage.getItem(SEED_DEV_KEY);
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !o.seed || o.iv !== window.S2K_ENC.iv || !Number.isFinite(o.exp) || o.exp <= Date.now() || o.exp > Date.now() + SEED_DEV_MIN * 60000) { localStorage.removeItem(SEED_DEV_KEY); return null; }
      LOCAL_H = String(o.h || '');
      LOCAL_EXP = Number(o.exp) || 0;
      return o.seed;
    } catch (e) { return null; }
  }
  function clearDevSeed() {
    LOCAL_H = '';
    LOCAL_EXP = 0;
    clearTimeout(RELOCK_TIMER);
    try { localStorage.removeItem(SEED_DEV_KEY); } catch (e) {}
    try { localStorage.removeItem(GATE_KEY); } catch (e) {}
    try { sessionStorage.removeItem('s2k_seed_v1'); } catch (e) {}
  }
  function gateHash(v) {
    var h = 5381;
    v = String(v || '');
    for (var i = 0; i < v.length; i++) h = ((h << 5) + h + v.charCodeAt(i)) | 0;
    return 'g' + (h >>> 0);
  }
  function gateTarget() {
    var st = DB.settings || {};
    if (st.sitePassHash) return String(st.sitePassHash);
    if (st.sitePass) return gateHash(st.sitePass);
    return '';
  }
  function gatePass() { return gateTarget(); }
  function gateOpen() { try { return localStorage.getItem(GATE_KEY) === gateTarget(); } catch (e) { return false; } }
  function gateSetTarget(t) { try { localStorage.setItem(GATE_KEY, String(t)); } catch (e) {} }
  function gateSet(pass) { gateSetTarget(gateHash(pass)); }
  function lockScreen(lang) {
    return '<div class="gate"><div class="gate-card">' +
      '<img class="gate-logo" src="' + esc(DB.settings.logo || '') + '" alt="" onerror="this.style.display=\'none\'">' +
      '<h1>' + esc(t(lang, 'lock_title')) + '</h1>' +
      '<p class="gate-sub">' + esc(t(lang, 'lock_sub')) + '</p>' +
      '<form id="gate-form" autocomplete="off">' +
        '<input id="gate-pass" type="password" autocomplete="current-password" inputmode="text" placeholder="' + esc(t(lang, 'lock_pass')) + '" aria-label="' + esc(t(lang, 'lock_pass')) + '">' +
        '<p class="form-error hide" id="gate-err"></p>' +
        '<button class="btn btn-gold btn-block" type="submit">' + esc(t(lang, 'lock_enter')) + '</button>' +
      '</form>' +
      '<p class="gate-note">' + esc(t(lang, 'lock_hint')) + '</p>' +
      '<div class="gate-lang"><a href="#/' + (lang === 'en' ? 'ar' : 'en') + '">' + (lang === 'en' ? 'العربية' : 'English') + '</a></div>' +
      '</div></div>';
  }
  function bindLock(lang) {
    var f = document.getElementById('gate-form');
    if (!f) return;
    var go = function (e) {
      if (e) e.preventDefault();
      var v = (document.getElementById('gate-pass') || {}).value || '';
      if (gateHash(v) === gateTarget()) {
        gateSetTarget(gateTarget());
        try { if (SEED) saveDevSeed(SEED, v); } catch (e) {}
        render();
      }
      else {
        var er = document.getElementById('gate-err');
        if (er) { er.textContent = t(lang, 'lock_wrong'); er.classList.remove('hide'); }
        var inp = document.getElementById('gate-pass');
        if (inp) { inp.value = ''; inp.focus(); }
      }
    };
    f.onsubmit = go;
    var inp = document.getElementById('gate-pass');
    if (inp) { inp.focus(); }
  }

  function render() {
    if (window.S2K_ENC && devExpired()) { relockNow(); return; }
    var parts = parseHash();
    var glang = parts[0] === 'en' ? 'en' : 'ar';
    if (!gateOpen()) {
      document.documentElement.lang = glang;
      document.documentElement.dir = glang === 'en' ? 'ltr' : 'rtl';
      document.title = t(glang, 'lock_title');
      mount(lockScreen(glang));
      bindLock(glang);
      return;
    }
    if (parts[0] === 'admin') {
      if (window.S2KAdmin) window.S2KAdmin.render(parts, mount, DB, saveDb, t, esc, money, go, readImage);
      return;
    }
    var lang = parts[0] === 'en' ? 'en' : 'ar';
    var a = parts[1] || '';
    var html = '';
    if (!a) html = viewHome(lang);
    else if (a === 'shop') html = viewShop(lang, null);
    else if (a === 'c') html = viewShop(lang, parts[2]);
    else if (a === 'd') html = viewShop(lang, null, parts[2]);
    else if (a === 'p') html = viewProduct(lang, parts[2]);
    else if (a === 'search') html = viewSearch(lang);
    else if (a === 'wish') html = viewWish(lang);
    else if (a === 'cart') html = viewCart(lang);
    else if (a === 'checkout') html = viewCheckout(lang);
    else if (a === 'order') html = viewOrder(lang, parts[2]);
    else if (a === 'about' || a === 'contact' || a === 'shipping') html = viewPage(lang, a);
    else html = layout(lang, '404', '<section class="section"><div class="wrap center"><h1>404</h1><p class="muted">' + esc(t(lang, 'empty_cat')) + '</p><a class="btn btn-gold" href="#/' + lang + '">' + esc(t(lang, 'nav_home')) + '</a></div></section>');
    if (html) mount(html);
  }

  // ---------- encrypted data: the seed is decrypted in the browser after the password ----------
  var LOCK_TXT = {
    ar: { title: 'الموقع مقفول', sub: 'الموقع ده لسه تحت التجربة، ومحدش يفتحه غير بإذن المحل. اكتب كلمة السر عشان تدخل.', pass: 'كلمة السر', enter: 'دخول', wrong: 'كلمة السر غلط. جرب تاني.', hint: 'كلمة السر من المحل.' },
    en: { title: 'This site is locked', sub: 'The site is still being prepared and is not open to the public. Enter the password to continue.', pass: 'Password', enter: 'Open site', wrong: 'Wrong password. Try again.', hint: 'Ask the shop for the password.' }
  };
  function b64u8(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function b64e(u8) { var s = ''; for (var i = 0; i < u8.length; i++) s += String.fromCharCode(u8[i]); return btoa(s); }
  function seedFromDb() {
    return {
      version: SEED.version, strings: SEED.strings || {}, categories: DB.categories, zones: DB.zones,
      settings: DB.settings, content: DB.content || {}, products: DB.products, departments: DB.departments || [],
      seedRev: SEED.seedRev, govNamesEn: DB.govNamesEn || SEED.govNamesEn || {}, build: (window.S2K_ENC && window.S2K_ENC.build) || SEED.build
    };
  }
  function encryptSeedJs(pass) {
    var p = window.S2K_ENC || { iter: 200000 }, enc = new TextEncoder(), iter = p.iter || 200000;
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('no-webcrypto'));
    var obj = seedFromDb();
    var salt = crypto.getRandomValues(new Uint8Array(16));
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) { return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt']); })
      .then(function (key) {
        var raw = enc.encode(JSON.stringify(obj));
        if (typeof CompressionStream === 'undefined') return { key: key, bytes: raw, z: 0 };
        return new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()
          .then(function (ab) { return { key: key, bytes: new Uint8Array(ab), z: 1 }; });
      })
      .then(function (pack) {
        return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, pack.key, pack.bytes).then(function (buf) {
          var payload = { v: 1, iter: iter, salt: b64e(salt), iv: b64e(iv), ct: b64e(new Uint8Array(buf)), build: obj.build || '' };
          if (pack.z) payload.z = 1;
          return 'window.S2K_ENC = ' + JSON.stringify(payload) + ';\n';
        });
      });
  }
  function decryptSeed(pass) {
    var p = window.S2K_ENC, enc = new TextEncoder();
    if (!window.crypto || !crypto.subtle) return Promise.reject(new Error('no-webcrypto'));
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64u8(p.salt), iterations: p.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      })
      .then(function (key) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64u8(p.iv) }, key, b64u8(p.ct)); })
      .then(function (buf) {
        if (!p.z) return JSON.parse(new TextDecoder().decode(buf));
        if (typeof DecompressionStream === 'undefined') throw new Error('no-gunzip');
        return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text()
          .then(function (txt) { return JSON.parse(txt); });
      });
  }
  function encLockHtml(lang) {
    var L = LOCK_TXT[lang] || LOCK_TXT.ar;
    return '<div class="gate"><div class="gate-card">' +
      '<svg viewBox="0 0 210 56" style="width:156px;height:auto;margin:0 auto 12px;display:block" aria-label="Saeidy 2000"><text x="105" y="34" text-anchor="middle" font-family="Cairo, sans-serif" font-size="30" font-weight="900" fill="#0f0d0b">صعيدي</text><text x="105" y="51" text-anchor="middle" font-family="Cairo, sans-serif" font-size="12" font-weight="700" letter-spacing="4" fill="#c9a227">2000</text></svg>' +
      '<h1>' + esc(L.title) + '</h1><p class="gate-sub">' + esc(L.sub) + '</p>' +
      '<form id="gate-form" autocomplete="off">' +
      '<input id="gate-pass" type="password" autocomplete="current-password" placeholder="' + esc(L.pass) + '" aria-label="' + esc(L.pass) + '">' +
      '<p class="form-error hide" id="gate-err"></p>' +
      '<button class="btn btn-gold btn-block" type="submit">' + esc(L.enter) + '</button></form>' +
      '<p class="gate-note">' + esc(L.hint) + '</p>' +
      '<div class="gate-lang"><a href="#/' + (lang === 'en' ? 'ar' : 'en') + '">' + (lang === 'en' ? 'العربية' : 'English') + '</a></div>' +
      '</div></div>';
  }
  function boot() {
    S = SEED.strings || {};
    DB = loadDb();
    cart = loadCart();
    if (window.S2K_ENC) {
      try {
        armRelock();
        if (LOCAL_H && LOCAL_H !== gateTarget()) {
          clearDevSeed();
          if (!sessionStorage.getItem('s2k_relock')) { sessionStorage.setItem('s2k_relock', '1'); location.reload(); return; }
        }
        gateSetTarget(gateTarget());
      } catch (e) {}
    }
    window.addEventListener('hashchange', render);
    if (window.S2K_ENC) {
      window.addEventListener('pageshow', function () { if (devExpired()) relockNow(); });
      window.addEventListener('storage', function (e) {
        if (e.key === SEED_DEV_KEY && !e.newValue && LOCAL_EXP) relockNow();
      });
    }
    render();
  }
  function startEncrypted() {
    try { sessionStorage.removeItem('s2k_seed_v1'); } catch (e) {}
    try { localStorage.removeItem('s2k_seed_dev_v1'); } catch (e) {}
    var devSeed = readDevSeed();
    if (devSeed) { SEED = devSeed; boot(); return; }
    function lockLang() { return (location.hash || '').indexOf('#/en') === 0 ? 'en' : 'ar'; }
    function paintLock() {
      var lang = lockLang();
      document.documentElement.lang = lang;
      document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
      document.title = (LOCK_TXT[lang] || LOCK_TXT.ar).title;
      mount(encLockHtml(lang));
      var f = document.getElementById('gate-form');
      if (!f) return;
      f.onsubmit = function (e) {
        e.preventDefault();
        var v = (document.getElementById('gate-pass') || {}).value || '';
        var btn = f.querySelector('button');
        if (btn) { btn.disabled = true; btn.textContent = '...'; }
        decryptSeed(v).then(function (seed) {
          SEED = seed;
          saveDevSeed(seed, v);
          try { sessionStorage.removeItem('s2k_relock'); } catch (err) {}
          boot();
        }).catch(function () {
          var L = LOCK_TXT[lang] || LOCK_TXT.ar;
          var er = document.getElementById('gate-err');
          if (er) { er.textContent = L.wrong; er.classList.remove('hide'); }
          var inp = document.getElementById('gate-pass');
          if (inp) { inp.value = ''; inp.focus(); }
          if (btn) { btn.disabled = false; btn.textContent = L.enter; }
        });
      };
      var inp = document.getElementById('gate-pass');
      if (inp) inp.focus();
    }
    paintLock();
    window.addEventListener('hashchange', function () { if (!DB) paintLock(); });
  }

  window.S2K = {
    get DB() { return DB; },
    saveDb: saveDb,
    t: t, esc: esc, money: money, go: go, render: render,
    cart: function () { return cart; },
    saveCart: function (c) { cart = c; saveCart(cart); },
    readImage: readImage,
    session: session, setSession: setSession,
    layout: layout, mount: mount,
    catName: catName, pName: pName, totalStock: totalStock, prodById: prodById, cat: cat, mark: MARK,
    gateSet: gateSet, gatePass: gatePass, gateHash: gateHash, gateTarget: gateTarget, gateSetTarget: gateSetTarget,
    phoneText: phoneText, phoneLink: phoneLink, digitsOf: digitsOf, szLabel: szLabel,
    strings: function () { return S; },
    encrypted: !!window.S2K_ENC, reencryptSeed: encryptSeedJs,
    lockDevice: function () { clearDevSeed(); location.hash = '#/ar'; location.reload(); }
  };

  if (SEED) boot();
  else if (window.S2K_ENC) startEncrypted();
})();
