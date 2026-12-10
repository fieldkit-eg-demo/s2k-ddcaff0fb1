/* Saeidy 2000 — static demo admin (browser only) */
(function () {
  'use strict';

  var S = null;

  function hash(s) {
    var h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
    return 'h' + h.toString(16);
  }

  function adminLayout(parts, title, body) {
    var s = S.DB.settings;
    var nav = [
      ['', 'لوحة التحكم'],
      ['products', 'المنتجات'],
      ['categories', 'الأقسام'],
      ['zones', 'مناطق الشحن'],
      ['texts', 'نصوص الموقع'],
      ['orders', 'الطلبات'],
      ['settings', 'الإعدادات']
    ];
    var cur = parts[1] || '';
    return '<div class="admin-top"><div class="wrap">' +
        '<img src="' + S.esc(s.logo || 'logo.png') + '" alt="">' +
        '<strong>' + S.esc(s.storeNameAr) + '</strong><span class="small" style="opacity:.7">لوحة التحكم</span>' +
        '<span class="spacer"></span>' +
        '<a class="btn btn-sm btn-ghost-light" href="#/ar">المتجر</a>' +
        '<button class="btn btn-sm btn-ghost-light" id="ad-logout">خروج</button>' +
      '</div></div>' +
      '<nav class="admin-nav"><div class="wrap">' +
        nav.map(function (n) {
          var on = (n[0] === cur) || (n[0] === 'orders' && cur === 'orders');
          return '<a class="' + (on ? 'on' : '') + '" href="#/admin' + (n[0] ? '/' + n[0] : '') + '">' + n[1] + '</a>';
        }).join('') +
      '</div></nav>' +
      '<main class="admin-main"><div class="wrap">' + body + '</div></main>';
  }

  function mountAdmin(parts, title, body) {
    var html = adminLayout(parts, title, body);
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    document.title = title + ' — لوحة تحكم صعيدي 2000';
    S.mount('<div class="admin-scope">' + html + '</div>');
    var out = document.getElementById('ad-logout');
    if (out) out.onclick = function () { S.setSession(null); S.go('admin'); };
  }

  // ---------- gate ----------
  function gate(parts) {
    var db = S.DB;
    if (!db.admin) {
      mountAdmin(parts, 'إنشاء حساب المدير',
        '<div class="panel" style="max-width:460px;margin:1rem auto">' +
        '<h2>إنشاء حساب المدير</h2><p class="small muted">أول مرة بس. البيانات محفوظة في المتصفح ده لوحده.</p>' +
        '<div class="field"><label>اسم المستخدم</label><input id="su-user" autocomplete="username"></div>' +
        '<div class="field"><label>كلمة المرور (٨ حروف على الأقل)</label><input id="su-pass" type="password" autocomplete="new-password"></div>' +
        '<div class="field"><label>تأكيد كلمة المرور</label><input id="su-pass2" type="password" autocomplete="new-password"></div>' +
        '<p class="form-error hide" id="su-err"></p>' +
        '<button class="btn btn-gold btn-block" id="su-go">إنشاء الحساب</button></div>');
      document.getElementById('su-go').onclick = function () {
        var u = document.getElementById('su-user').value.trim();
        var p = document.getElementById('su-pass').value;
        var p2 = document.getElementById('su-pass2').value;
        var err = document.getElementById('su-err');
        if (u.length < 3 || p.length < 8 || p !== p2) {
          err.textContent = 'راجع الاسم وكلمة المرور (٨ حروف على الأقل ومتطابقين).';
          err.classList.remove('hide');
          return;
        }
        db.admin = { user: u, pass: hash(p) };
        if (!S.saveDb()) return;
        S.setSession({ user: u });
        S.go('admin');
      };
      return true;
    }
    if (!S.session()) {
      mountAdmin(parts, 'دخول',
        '<div class="panel" style="max-width:420px;margin:1rem auto"><h2>دخول لوحة التحكم</h2>' +
        '<div class="field"><label>اسم المستخدم</label><input id="li-user" autocomplete="username"></div>' +
        '<div class="field"><label>كلمة المرور</label><input id="li-pass" type="password" autocomplete="current-password"></div>' +
        '<p class="form-error hide" id="li-err"></p>' +
        '<button class="btn btn-gold btn-block" id="li-go">دخول</button></div>');
      var go = function () {
        var u = document.getElementById('li-user').value.trim();
        var p = document.getElementById('li-pass').value;
        var err = document.getElementById('li-err');
        if (u === db.admin.user && hash(p) === db.admin.pass) {
          S.setSession({ user: u });
          S.go('admin');
        } else {
          err.textContent = 'الاسم أو كلمة المرور غلط.';
          err.classList.remove('hide');
        }
      };
      document.getElementById('li-go').onclick = go;
      document.getElementById('li-pass').addEventListener('keydown', function (e) { if (e.key === 'Enter') go(); });
      return true;
    }
    return false;
  }

  // ---------- dashboard ----------
  function dashboard(parts) {
    var db = S.DB;
    var low = [];
    db.products.forEach(function (p) {
      if ((p.sizes || []).length) {
        p.sizes.forEach(function (sz) { if (Number(sz.stock) <= 2) low.push(S.pName('ar', p) + ' — ' + sz.label + ': ' + sz.stock); });
      } else if (Number(p.stock) <= 2) low.push(S.pName('ar', p) + ': ' + p.stock);
    });
    var awaiting = db.orders.filter(function (o) { return o.payment && o.payment.method === 'instapay' && o.payment.state === 'awaiting'; }).length;
    mountAdmin(parts, 'لوحة التحكم',
      '<div class="panel-grid">' +
      '<div class="panel"><h2>نظرة سريعة</h2><dl class="kv">' +
        '<dt>المنتجات</dt><dd>' + db.products.length + '</dd>' +
        '<dt>الأقسام</dt><dd>' + db.categories.length + '</dd>' +
        '<dt>الطلبات</dt><dd>' + db.orders.length + '</dd>' +
        '<dt>بانتظار تأكيد إنستاباي</dt><dd>' + awaiting + '</dd>' +
        '<dt>عنوان إنستاباي</dt><dd>' + (db.settings.instapay ? S.esc(db.settings.instapay) : 'مش متسجل — اختيار إنستاباي مخفي') + '</dd>' +
      '</dl></div>' +
      '<div class="panel"><h2>مخزون قرب يخلص</h2>' + (low.length ? '<ul>' + low.slice(0, 10).map(function (x) { return '<li>' + S.esc(x) + '</li>'; }).join('') + '</ul>' : '<p class="muted">كله تمام.</p>') + '</div>' +
      '</div>' +
      '<div class="panel"><h2>روابط سريعة</h2><div class="row-actions">' +
        '<a class="btn btn-sm btn-gold" href="#/admin/products/new">+ ضيف منتج</a>' +
        '<a class="btn btn-sm" href="#/admin/orders">الطلبات</a>' +
        '<a class="btn btn-sm" href="#/admin/texts">نصوص الموقع</a>' +
        '<a class="btn btn-sm" href="#/admin/settings">الإعدادات</a>' +
      '</div><p class="small muted" style="margin-top:.6rem">النسخة دي ديمو شغالة في المتصفح: أي تعديل بيتحفظ في المتصفح ده بس، ومش بيتزامن مع تليفون تاني.</p></div>');
  }

  // ---------- products ----------
  function productsList(parts) {
    var db = S.DB;
    var rows = db.products.map(function (p) {
      var c = S.cat(p.categoryId);
      return '<tr><td data-label="صورة"><img src="' + S.esc((p.images || [])[0] || '') + '" alt=""></td>' +
        '<td data-label="المنتج">' + S.esc(S.pName('ar', p)) + '<div class="small muted">' + S.esc(p.slug) + '</div></td>' +
        '<td data-label="القسم">' + S.esc(c ? c.ar : '—') + '</td>' +
        '<td data-label="السعر">' + S.esc(S.money('ar', p.price)) + '</td>' +
        '<td data-label="المخزون">' + S.totalStock(p) + '</td>' +
        '<td data-label="الحالة">' + (p.active === false ? 'مخفي' : 'ظاهر') + '</td>' +
        '<td class="cell-actions"><div class="row-actions"><a class="btn btn-sm" href="#/admin/products/' + S.esc(p.id) + '">تعديل</a></div></td></tr>';
    }).join('');
    mountAdmin(parts, 'المنتجات',
      '<div class="panel"><div class="row-actions" style="justify-content:space-between"><h2 style="margin:0">المنتجات (' + db.products.length + ')</h2>' +
      '<a class="btn btn-sm btn-gold" href="#/admin/products/new">+ ضيف منتج</a></div>' +
      '<table class="admin-table stack" style="margin-top:.6rem"><thead><tr><th>صورة</th><th>المنتج</th><th>القسم</th><th>السعر</th><th>المخزون</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>');
  }

  function productForm(parts, id) {
    var db = S.DB;
    var isNew = !id || id === 'new';
    var p = isNew ? {
      id: 'prd-' + Math.random().toString(36).slice(2, 10), slug: '', nameAr: '', nameEn: '', descAr: '', descEn: '',
      price: 0, comparePrice: 0, categoryId: (db.categories[0] || {}).id || '', sizes: [], colors: [], images: [], active: true, featured: false
    } : db.products.filter(function (x) { return x.id === id; })[0];
    if (!p) { S.go('admin/products'); return; }
    var sizesText = (p.sizes || []).map(function (s) { return s.label + ' | ' + s.stock; }).join('\n');
    var colorsText = (p.colors || []).map(function (c) { return c.ar + ' | ' + c.en + ' | ' + c.hex; }).join('\n');
    var discNow = (Number(p.comparePrice) > Number(p.price) && Number(p.price) > 0) ? Math.min(40, Math.round((1 - Number(p.price) / Number(p.comparePrice)) * 100)) : 0;
    var guideText = (p.sizeGuide && p.sizeGuide.rows && p.sizeGuide.rows.length)
      ? [(p.sizeGuide.columns || []).map(function (col) { return col.ar || col.en || ''; }).join(' | ')].concat(p.sizeGuide.rows.map(function (r) { return r.join(' | '); })).join('\n')
      : '';
    mountAdmin(parts, isNew ? 'منتج جديد' : 'تعديل منتج',
      '<div class="panel"><form id="pf">' +
      '<div class="field-row"><div class="field"><label>الاسم بالعربي</label><input id="p-nameAr" value="' + S.esc(p.nameAr) + '"></div>' +
      '<div class="field"><label>الاسم بالإنجليزي</label><input id="p-nameEn" dir="ltr" value="' + S.esc(p.nameEn) + '"></div></div>' +
      '<div class="field"><label>الوصف بالعربي</label><textarea id="p-descAr" rows="4">' + S.esc(p.descAr) + '</textarea></div>' +
      '<div class="field"><label>الوصف بالإنجليزي</label><textarea id="p-descEn" dir="ltr" rows="4">' + S.esc(p.descEn) + '</textarea></div>' +
      '<div class="field-row"><div class="field"><label>السعر (اللي العميل بيدفعه)</label><input id="p-price" type="number" inputmode="decimal" min="0" step="1" value="' + Number(p.price) + '"></div>' +
      '<div class="field"><label>الخصم % (من 0 لـ 40)</label><input id="p-disc" type="number" inputmode="numeric" min="0" max="40" step="1" value="' + discNow + '"><p class="small muted" id="p-disc-hint" style="margin:.35rem 0 0"></p></div></div>' +
      '<div class="field"><label>القسم</label><select id="p-cat">' + db.categories.map(function (c) {
        return '<option value="' + S.esc(c.id) + '"' + (c.id === p.categoryId ? ' selected' : '') + '>' + S.esc(c.ar) + '</option>';
      }).join('') + '</select></div>' +
      '<div class="field"><label>المقاسات والمخزون (سطر لكل مقاس: المقاس | المخزون)</label><textarea id="p-sizes" rows="4" placeholder="S | 5">' + S.esc(sizesText) + '</textarea></div>' +
      '<div class="field"><label>الألوان (سطر لكل لون: عربي | English | #hex)</label><textarea id="p-colors" rows="3" placeholder="أسود | Black | #111111">' + S.esc(colorsText) + '</textarea></div>' +
      '<div class="field"><label>دليل المقاسات بتاع المنتج (اختياري — أول سطر عناوين الأعمدة، وبعده سطر لكل مقاس)</label><textarea id="p-guide" rows="3" placeholder="المقاس | الصدر | الطول&#10;S | 96 | 68">' + S.esc(guideText) + '</textarea><p class="small muted">لو سيبته فاضي، بيظهر دليل مقاسات القسم.</p></div>' +
      '<div class="field"><label>الصور</label><div class="img-grid" id="p-imgs">' + (p.images || []).map(function (src, i) {
        return '<figure><img src="' + S.esc(src) + '" alt=""><button type="button" class="btn btn-sm btn-ghost" data-imgdel="' + i + '">مسح</button></figure>';
      }).join('') + '</div>' +
      '<input id="p-file" type="file" accept="image/*" multiple style="margin-top:.5rem"><p class="small muted">أي صورة ترفعها بتتحفظ في المتصفح، فخليها صغيرة.</p></div>' +
      '<div class="field-row"><label class="pay-opt"><input type="checkbox" id="p-active"' + (p.active !== false ? ' checked' : '') + '> ظاهر في المتجر</label>' +
      '<label class="pay-opt"><input type="checkbox" id="p-featured"' + (p.featured ? ' checked' : '') + '> يظهر في المختارات</label></div>' +
      '<div class="row-actions"><button class="btn btn-gold" type="submit">' + (isNew ? 'حفظ المنتج' : 'حفظ التعديلات') + '</button>' +
      '<a class="btn btn-ghost" href="#/admin/products">رجوع</a></div>' +
      '</form></div>' +
      (isNew ? '' : '<div class="panel"><h2 style="color:#a02c2c">مسح المنتج</h2><button class="btn btn-sm" id="p-del" style="background:#a02c2c;color:#fff">امسح المنتج نهائي</button></div>'));

    function discCalc() {
      var price = Number(document.getElementById('p-price').value) || 0;
      var d = Math.max(0, Math.min(40, Number(document.getElementById('p-disc').value) || 0));
      var was = (d > 0 && price > 0) ? Math.round(price / (1 - d / 100)) : 0;
      var hint = document.getElementById('p-disc-hint');
      if (hint) hint.textContent = (d > 0 && price > 0)
        ? ('السعر قبل الخصم: ' + was + ' ج.م — العميل يشوف خصم ' + d + '%')
        : 'من غير خصم';
      return { price: price, disc: d, was: was };
    }
    document.getElementById('p-price').addEventListener('input', discCalc);
    var discEl = document.getElementById('p-disc');
    discEl.addEventListener('input', discCalc);
    discEl.addEventListener('blur', function () {
      this.value = Math.max(0, Math.min(40, Math.round(Number(this.value) || 0)));
      discCalc();
    });
    discCalc();

    var images = (p.images || []).slice();
    document.getElementById('p-file').onchange = function (e) {
      var files = Array.prototype.slice.call(e.target.files || []).slice(0, 4);
      var done = 0;
      files.forEach(function (f) {
        S.readImage(f, 800, function (url) {
          if (url) images.push(url);
          if (++done === files.length) paintImgs();
        });
      });
    };
    function paintImgs() {
      document.getElementById('p-imgs').innerHTML = images.map(function (src, i) {
        return '<figure><img src="' + S.esc(src) + '" alt=""><button type="button" class="btn btn-sm btn-ghost" data-imgdel="' + i + '">مسح</button></figure>';
      }).join('');
      bindImgDel();
    }
    function bindImgDel() {
      document.querySelectorAll('[data-imgdel]').forEach(function (b) {
        b.onclick = function () { images.splice(Number(b.getAttribute('data-imgdel')), 1); paintImgs(); };
      });
    }
    bindImgDel();

    document.getElementById('pf').onsubmit = function (e) {
      e.preventDefault();
      var nameAr = document.getElementById('p-nameAr').value.trim();
      var nameEn = document.getElementById('p-nameEn').value.trim();
      var sizes = document.getElementById('p-sizes').value.split('\n').map(function (l) {
        var bits = l.split('|');
        if (!bits[0] || !bits[0].trim()) return null;
        return { label: bits[0].trim(), stock: Math.max(0, Number((bits[1] || '0').trim()) || 0) };
      }).filter(Boolean);
      var colors = document.getElementById('p-colors').value.split('\n').map(function (l) {
        var b = l.split('|');
        if (!b[0] || !b[0].trim()) return null;
        return { ar: b[0].trim(), en: (b[1] || b[0]).trim(), hex: (b[2] || '#333333').trim() };
      }).filter(Boolean);
      if (!nameAr && !nameEn) { alert('اكتب اسم المنتج.'); return; }
      var dc = discCalc();
      var guideLines = document.getElementById('p-guide').value.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
      var sizeGuide = null;
      if (guideLines.length > 1) {
        var heads = guideLines[0].split('|').map(function (x) { return x.trim(); }).filter(Boolean);
        if (heads.length) {
          sizeGuide = { columns: heads.map(function (h) { return { ar: h, en: h }; }), rows: guideLines.slice(1).map(function (l) { return l.split('|').map(function (x) { return x.trim(); }); }) };
        }
      }
      var slug = p.slug || nameEn.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || ('p-' + Math.random().toString(36).slice(2, 7));
      var next = {
        id: p.id, slug: slug, nameAr: nameAr, nameEn: nameEn,
        descAr: document.getElementById('p-descAr').value,
        descEn: document.getElementById('p-descEn').value,
        price: dc.price,
        comparePrice: dc.was,
        discountPct: dc.disc,
        sizeGuide: sizeGuide,
        edited: true,
        categoryId: document.getElementById('p-cat').value,
        sizes: sizes, colors: colors,
        stock: sizes.reduce(function (n, s) { return n + s.stock; }, 0),
        images: images,
        active: document.getElementById('p-active').checked,
        featured: document.getElementById('p-featured').checked,
        isExample: p.isExample || false,
        updatedAt: new Date().toISOString()
      };
      if (isNew) db.products.push(next);
      else {
        var i = db.products.findIndex(function (x) { return x.id === p.id; });
        db.products[i] = next;
      }
      if (!S.saveDb()) return;
      S.go('admin/products');
    };
    var del = document.getElementById('p-del');
    if (del) del.onclick = function () {
      if (!confirm('متأكد إنك عايز تمسح المنتج ده؟')) return;
      db.products = db.products.filter(function (x) { return x.id !== p.id; });
      db.deletedProducts = (db.deletedProducts || []).concat([p.id]);
      if (!S.saveDb()) return;
      S.go('admin/products');
    };
  }

  // ---------- categories ----------
  function categoriesPage(parts) {
    var db = S.DB;
    var body = db.categories.map(function (c) {
      var guide = (c.sizeGuide && c.sizeGuide.rows || []).map(function (r) { return r.join(' | '); }).join('\n');
      var head = (c.sizeGuide && c.sizeGuide.columns || []).map(function (col) { return col.ar + ' / ' + col.en; }).join(' | ');
      return '<div class="panel"><div class="field-row"><div class="field"><label>عربي</label><input data-cat-ar="' + S.esc(c.id) + '" value="' + S.esc(c.ar) + '"></div>' +
        '<div class="field"><label>English</label><input data-cat-en="' + S.esc(c.id) + '" dir="ltr" value="' + S.esc(c.en) + '"></div></div>' +
        '<div class="field"><label>دليل المقاسات (سطر العناوين الأول، وبعده سطر لكل مقاس، الأعمدة بـ |)</label>' +
        '<textarea data-cat-guide="' + S.esc(c.id) + '" rows="4">' + S.esc((head ? head + '\n' : '') + guide) + '</textarea></div>' +
        '<div class="row-actions"><button class="btn btn-sm btn-gold" data-cat-save="' + S.esc(c.id) + '">حفظ</button>' +
        '<button class="btn btn-sm" style="background:#a02c2c;color:#fff" data-cat-del="' + S.esc(c.id) + '">مسح القسم</button></div></div>';
    }).join('');
    mountAdmin(parts, 'الأقسام',
      body +
      '<div class="panel"><h2>ضيف قسم</h2><div class="field-row"><div class="field"><label>عربي</label><input id="nc-ar"></div>' +
      '<div class="field"><label>English</label><input id="nc-en" dir="ltr"></div></div>' +
      '<button class="btn btn-gold" id="nc-add">+ ضيف قسم</button></div>');

    document.querySelectorAll('[data-cat-save]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-cat-save');
        var c = db.categories.filter(function (x) { return x.id === id; })[0];
        c.ar = document.querySelector('[data-cat-ar="' + id + '"]').value.trim();
        c.en = document.querySelector('[data-cat-en="' + id + '"]').value.trim();
        var lines = document.querySelector('[data-cat-guide="' + id + '"]').value.split('\n').filter(function (l) { return l.trim(); });
        if (lines.length) {
          var cols = lines[0].split('|').map(function (x) {
            var parts = x.split('/');
            return { ar: (parts[0] || '').trim(), en: (parts[1] || parts[0] || '').trim() };
          });
          c.sizeGuide = { columns: cols, rows: lines.slice(1).map(function (l) { return l.split('|').map(function (x) { return x.trim(); }); }) };
        } else {
          c.sizeGuide = { columns: [], rows: [] };
        }
        if (S.saveDb()) alert('اتحفظ.');
      };
    });
    document.querySelectorAll('[data-cat-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-cat-del');
        if (!confirm('مسح القسم؟ المنتجات مش هتتمسح.')) return;
        db.categories = db.categories.filter(function (x) { return x.id !== id; });
        if (S.saveDb()) S.go('admin/categories');
      };
    });
    document.getElementById('nc-add').onclick = function () {
      var ar = document.getElementById('nc-ar').value.trim();
      var en = document.getElementById('nc-en').value.trim();
      if (!ar && !en) return;
      db.categories.push({
        id: 'cat-' + Math.random().toString(36).slice(2, 8),
        slug: (en || ar).toLowerCase().replace(/[^a-z0-9\u0600-\u06FF]+/g, '-').replace(/^-|-$/g, '') || ('c-' + Math.random().toString(36).slice(2, 6)),
        dept: 'clothing', ar: ar, en: en, sort: 99,
        sizeGuide: { columns: [], rows: [] }
      });
      if (S.saveDb()) S.go('admin/categories');
    };
  }

  // ---------- zones ----------
  function zonesPage(parts) {
    var db = S.DB;
    var body = db.zones.map(function (z) {
      return '<div class="panel"><div class="field-row"><div class="field"><label>الاسم بالعربي</label><input data-z-ar="' + S.esc(z.id) + '" value="' + S.esc(z.ar) + '"></div>' +
        '<div class="field"><label>English</label><input data-z-en="' + S.esc(z.id) + '" dir="ltr" value="' + S.esc(z.en) + '"></div></div>' +
        '<div class="field-row"><div class="field"><label>سعر الشحن (ج.م)</label><input data-z-fee="' + S.esc(z.id) + '" type="number" inputmode="decimal" value="' + Number(z.fee) + '"></div>' +
        '<div class="field"><label>شحن مجاني فوق (0 = مفيش)</label><input data-z-free="' + S.esc(z.id) + '" type="number" inputmode="decimal" value="' + Number(z.freeOver || 0) + '"></div></div>' +
        '<div class="field"><label>المحافظات (سطر لكل محافظة)</label><textarea data-z-govs="' + S.esc(z.id) + '" rows="5">' + S.esc((z.govs || []).join('\n')) + '</textarea></div>' +
        '<div class="row-actions"><button class="btn btn-sm btn-gold" data-z-save="' + S.esc(z.id) + '">حفظ</button>' +
        '<button class="btn btn-sm" style="background:#a02c2c;color:#fff" data-z-del="' + S.esc(z.id) + '">مسح المنطقة</button></div></div>';
    }).join('');
    mountAdmin(parts, 'مناطق الشحن', body +
      '<div class="panel"><button class="btn btn-gold" id="z-add">+ ضيف منطقة</button><p class="small muted" style="margin-top:.5rem">الشحن بيتحدد بالمحافظة اللي العميل يختارها في صفحة الشحن.</p></div>');
    document.querySelectorAll('[data-z-save]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-z-save');
        var z = db.zones.filter(function (x) { return x.id === id; })[0];
        z.ar = document.querySelector('[data-z-ar="' + id + '"]').value.trim();
        z.en = document.querySelector('[data-z-en="' + id + '"]').value.trim();
        z.fee = Number(document.querySelector('[data-z-fee="' + id + '"]').value) || 0;
        z.freeOver = Number(document.querySelector('[data-z-free="' + id + '"]').value) || 0;
        z.govs = document.querySelector('[data-z-govs="' + id + '"]').value.split('\n').map(function (x) { return x.trim(); }).filter(Boolean);
        if (S.saveDb()) alert('اتحفظ.');
      };
    });
    document.querySelectorAll('[data-z-del]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-z-del');
        if (!confirm('مسح المنطقة؟')) return;
        db.zones = db.zones.filter(function (x) { return x.id !== id; });
        if (S.saveDb()) S.go('admin/zones');
      };
    });
    document.getElementById('z-add').onclick = function () {
      db.zones.push({ id: 'zone-' + Math.random().toString(36).slice(2, 8), ar: 'منطقة جديدة', en: 'New zone', fee: 60, freeOver: 1500, govs: [] });
      if (S.saveDb()) S.go('admin/zones');
    };
  }

  // ---------- site text ----------
  function textsPage(parts) {
    var db = S.DB;
    var STR = S.strings ? S.strings() : {};
    var keys = Object.keys((STR.ar || {})).filter(function (k) { return k !== 'dir'; });
    var body = '<div class="panel"><div class="field"><label>بحث</label><input id="tx-q" placeholder="اكتب كلمة أو مفتاح"></div>' +
      '<p class="small muted">أي خانة تسيبها فاضية ترجع للنص الأصلي. التعديل بيظهر في المتجر على طول.</p>' +
      '<div id="tx-list">' + keys.map(function (k) {
        var ov = (db.content && db.content[k]) || {};
        return '<div class="text-row" data-key="' + S.esc(k) + '"><code>' + S.esc(k) + '</code><div class="text-fields">' +
          '<input data-tx="' + S.esc(k) + '" data-lang="ar" placeholder="' + S.esc((STR.ar || {})[k]) + '" value="' + S.esc(ov.ar || '') + '">' +
          '<input data-tx="' + S.esc(k) + '" data-lang="en" dir="ltr" placeholder="' + S.esc((STR.en || {})[k] || '') + '" value="' + S.esc(ov.en || '') + '">' +
        '</div></div>';
      }).join('') + '</div>' +
      '<div class="row-actions" style="margin-top:.8rem"><button class="btn btn-gold" id="tx-save">حفظ النصوص</button></div></div>';
    mountAdmin(parts, 'نصوص الموقع', body);
    document.getElementById('tx-q').oninput = function (e) {
      var q = e.target.value.trim();
      document.querySelectorAll('.text-row').forEach(function (row) {
        row.style.display = !q || row.getAttribute('data-key').indexOf(q) !== -1 ? '' : 'none';
      });
    };
    document.getElementById('tx-save').onclick = function () {
      document.querySelectorAll('[data-tx]').forEach(function (inp) {
        var k = inp.getAttribute('data-tx');
        var lang = inp.getAttribute('data-lang');
        var v = inp.value.trim();
        db.content[k] = db.content[k] || {};
        if (v) db.content[k][lang] = v; else delete db.content[k][lang];
        if (!db.content[k].ar && !db.content[k].en) delete db.content[k];
      });
      if (S.saveDb()) alert('النصوص اتحفظت.');
    };
  }

  // ---------- settings ----------
  function lockPanel() {
    if (!S.enc || !S.reencryptSeed) {
      return '<div class="panel"><h2>قفل الموقع</h2>' +
        '<div class="field"><label>كلمة سر الموقع (سيبها فاضية لو مش عايز تغيّرها)</label><input id="st-gate" dir="ltr" value="" autocomplete="new-password"></div>' +
        '<p class="small muted">كلمة السر مش مخزّنة زي ما هي في الموقع، بيتحفظ منها بصمة بس.</p>' +
        '</div>';
    }
    return '<div class="panel"><h2>قفل الموقع</h2>' +
      '<p class="small">بيانات الموقع متشفّرة بكلمة السر، فمفيش حاجة تفتح من غيرها. عشان تغيّر كلمة السر، اكتب الجديدة هنا واضغط الزر، هينزل لك ملف اسمه <b>data.js</b> ترفعه على جيتهاب مكان القديم، وبعدها كلمة السر الجديدة هي اللي تشتغل.</p>' +
      '<div class="field"><label>كلمة السر الجديدة (8 حروف أو أكثر)</label><input id="st-newpass" dir="ltr" value="" autocomplete="new-password"></div>' +
      '<div class="field"><label>اكتبها تاني</label><input id="st-newpass2" dir="ltr" value="" autocomplete="new-password"></div>' +
      '<div class="row-actions"><button class="btn btn-gold" id="st-encdl">نزّل ملف البيانات المشفّر</button></div>' +
      '<p class="small muted">الملف ده فيه كل تعديلاتك اللي في المتصفح، ومفيش نسخة مفتوحة منه على الموقع.</p>' +
      '<hr style="border:0;border-top:1px solid #eee;margin:1rem 0">' +
      '<p class="small">الجهاز ده بيفضل مفتوح ٣٠ يوم بعد أول مرة تدخل بكلمة السر. لو عايز تقفله على الجهاز ده حالًا، اضغط الزر.</p>' +
      '<div class="row-actions"><button class="btn btn-ghost" id="st-lockdevice" type="button">اقفل الموقع على الجهاز ده</button></div>' +
      '</div>';
  }

  function bindLockDevice() {
    var b = document.getElementById('st-lockdevice');
    if (!b) return;
    b.onclick = function () {
      if (!confirm('هيطلب كلمة السر تاني على الجهاز ده. تكمل؟')) return;
      if (window.S2K && window.S2K.lockDevice) window.S2K.lockDevice();
    };
  }

  function settingsPage(parts) {
    var db = S.DB;
    var s = db.settings;
    var f = function (label, id, val, ltr) {
      return '<div class="field"><label>' + label + '</label><input id="' + id + '"' + (ltr ? ' dir="ltr"' : '') + ' value="' + S.esc(val == null ? '' : val) + '"></div>';
    };
    mountAdmin(parts, 'الإعدادات',
      '<div class="panel"><h2>بيانات المحل</h2>' +
      '<div class="field-row">' + f('الاسم بالعربي', 'st-nameAr', s.storeNameAr) + f('الاسم بالإنجليزي', 'st-nameEn', s.storeNameEn, 1) + '</div>' +
      '<div class="field-row">' + f('الوصف بالعربي', 'st-tagAr', s.taglineAr) + f('الوصف بالإنجليزي', 'st-tagEn', s.taglineEn, 1) + '</div>' +
      '<div class="field-row">' + f('التليفون', 'st-phone', s.phone, 1) + f('رقم واتساب التواصل (بدون +)', 'st-wa', s.whatsapp, 1) + '</div>' +
      '<p class="small muted">التليفون بيتعرض زي كده: <span dir="ltr" style="unicode-bidi:isolate">' + S.esc(S.phoneText(s.phone)) + '</span></p>' +
      '<div class="field-row">' + f('الإيميل', 'st-email', s.email, 1) + f('فيسبوك', 'st-fb', s.facebook, 1) + '</div>' +
      '<div class="field-row">' + f('العنوان بالعربي', 'st-addrAr', s.addressAr) + f('العنوان بالإنجليزي', 'st-addrEn', s.addressEn, 1) + '</div>' +
      '<div class="field-row">' + f('مواعيد العمل بالعربي', 'st-hoursAr', s.hoursAr) + f('مواعيد العمل بالإنجليزي', 'st-hoursEn', s.hoursEn, 1) + '</div>' +
      '</div>' +
      lockPanel() +
      '<div class="panel"><h2>الدفع</h2>' +
      '<div class="field"><label>عنوان إنستاباي (لو فاضي، اختيار إنستاباي مش هيظهر للعميل)</label><input id="st-ip" dir="ltr" value="' + S.esc(s.instapay || '') + '"></div>' +
      '<div class="field"><label>اسم صاحب حساب إنستاباي</label><input id="st-ipname" value="' + S.esc(s.instapayName || '') + '"></div>' +
      '</div>' +
      '<div class="panel"><h2>اللوجو وصورة المحل</h2>' +
      '<div class="img-grid"><figure><img src="' + S.esc(s.logo || 'logo.png') + '" alt=""><figcaption class="small">اللوجو</figcaption></figure>' +
      '<figure><img src="' + S.esc(s.cover || s.logo || '') + '" alt=""><figcaption class="small">' + (s.cover ? 'صورة المحل' : 'صورة المحل (لسه مفيش، بيعرض اللوجو)') + '</figcaption></figure></div>' +
      '<div class="field" style="margin-top:.5rem"><label>لوجو جديد</label><input id="st-logo" type="file" accept="image/*"></div>' +
      '<div class="field"><label>صورة المحل</label><input id="st-cover" type="file" accept="image/*"></div>' +
      '</div>' +
      '<div class="panel"><h2>سطر التطوير في الفوتر</h2><div class="field-row">' + f('بالعربي', 'st-devAr', s.devNameAr) + f('بالإنجليزي', 'st-devEn', s.devNameEn, 1) + '</div>' +
      f('التليفون', 'st-devPhone', s.devPhone, 1) + '</div>' +
      '<div class="row-actions"><button class="btn btn-gold" id="st-save">حفظ الإعدادات</button></div>');

    document.getElementById('st-save').onclick = function () {
      var g = function (id) { var el = document.getElementById(id); return el ? el.value.trim() : ''; };
      s.storeNameAr = g('st-nameAr'); s.storeNameEn = g('st-nameEn');
      s.taglineAr = g('st-tagAr'); s.taglineEn = g('st-tagEn');
      s.phone = g('st-phone'); s.whatsapp = g('st-wa'); s.email = g('st-email'); s.facebook = g('st-fb');
      s.addressAr = g('st-addrAr'); s.addressEn = g('st-addrEn');
      s.hoursAr = g('st-hoursAr'); s.hoursEn = g('st-hoursEn');
      s.instapay = g('st-ip'); s.instapayName = g('st-ipname');
      s.devNameAr = g('st-devAr'); s.devNameEn = g('st-devEn'); s.devPhone = g('st-devPhone');
      var gateNew = g('st-gate');
      if (gateNew && S.gateHash) {
        s.sitePassHash = S.gateHash(gateNew);
        delete s.sitePass;
        if (S.gateSetTarget) S.gateSetTarget(s.sitePassHash);
      }
      var logo = document.getElementById('st-logo');
      var cover = document.getElementById('st-cover');
      var jobs = [];
      if (logo.files && logo.files[0]) jobs.push(['logo', logo.files[0]]);
      if (cover.files && cover.files[0]) jobs.push(['cover', cover.files[0]]);
      if (!jobs.length) { if (S.saveDb()) alert('اتحفظ.'); return; }
      var done = 0;
      jobs.forEach(function (j) {
        S.readImage(j[1], 800, function (url) {
          if (url) s[j[0]] = url;
          if (++done === jobs.length) { if (S.saveDb()) { alert('اتحفظ.'); S.go('admin/settings'); } }
        });
      });
    };

    bindLockDevice();

    var dl = document.getElementById('st-encdl');
    if (dl) dl.onclick = function () {
      var p1 = (document.getElementById('st-newpass') || {}).value || '';
      var p2 = (document.getElementById('st-newpass2') || {}).value || '';
      if (p1.length < 8) { alert('كلمة السر لازم 8 حروف أو أكتر.'); return; }
      if (p1 !== p2) { alert('الكلمتين مش زي بعض.'); return; }
      dl.disabled = true; dl.textContent = 'بيتشفّر...';
      S.reencryptSeed(p1).then(function (text) {
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
        a.download = 'data.js';
        document.body.appendChild(a); a.click(); a.remove();
        dl.disabled = false; dl.textContent = 'نزّل ملف البيانات المشفّر';
        alert('نزل الملف. ارفعه على جيتهاب مكان data.js القديم واعمل Commit، وبعد دقيقة ونص كلمة السر الجديدة هي اللي تشتغل.');
      }).catch(function () {
        dl.disabled = false; dl.textContent = 'نزّل ملف البيانات المشفّر';
        alert('المتصفح مش قادر يشفّر هنا. جرّب من كروم.');
      });
    };
  }

  // ---------- orders ----------
  function fmtDate(iso) {
    var d = new Date(iso);
    var pad = function (n) { return String(n).padStart(2, '0'); };
    return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function payBadge(o) {
    var p = o.payment || { method: 'cod', state: 'cod' };
    if (p.method === 'instapay') {
      if (p.state === 'paid') return '<span class="pill pill-paid">إنستاباي — مدفوع</span>';
      if (p.state === 'awaiting') return '<span class="pill pill-await">إنستاباي — بانتظار التأكيد</span>';
      return '<span class="pill">إنستاباي</span>';
    }
    return '<span class="pill pill-cod">الدفع عند الاستلام</span>';
  }
  var STATUS = { new: 'جديد', confirmed: 'مؤكد', shipped: 'تم الشحن', delivered: 'تم التسليم', canceled: 'ملغي' };

  function ordersList(parts) {
    var db = S.DB;
    var rows = db.orders.map(function (o) {
      return '<tr><td data-label="الطلب"><strong>' + S.esc(o.number) + '</strong><div class="small muted">' + fmtDate(o.createdAt) + '</div></td>' +
        '<td data-label="العميل">' + S.esc(o.customer.name) + '<div class="small muted" dir="ltr" style="unicode-bidi:isolate">' + S.esc(S.phoneText(o.customer.phone)) + '</div></td>' +
        '<td data-label="المحافظة">' + S.esc(o.customer.governorate) + '</td>' +
        '<td data-label="الإجمالي">' + S.esc(S.money('ar', o.total)) + '</td>' +
        '<td data-label="الدفع">' + payBadge(o) + '</td>' +
        '<td data-label="الحالة"><span class="pill pill-new">' + S.esc(STATUS[o.status] || o.status) + '</span></td>' +
        '<td class="cell-actions"><div class="row-actions"><a class="btn btn-sm" href="#/admin/orders/' + S.esc(o.id) + '">تفاصيل</a>' +
        '<a class="btn btn-sm btn-gold" href="#/admin/orders/' + S.esc(o.id) + '/label/100x150">اطبع استيكر</a></div></td></tr>';
    }).join('');
    mountAdmin(parts, 'الطلبات', '<div class="panel"><h2>الطلبات (' + db.orders.length + ')</h2>' +
      (db.orders.length ? '<table class="admin-table stack"><thead><tr><th>الطلب</th><th>العميل</th><th>المحافظة</th><th>الإجمالي</th><th>الدفع</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>'
        : '<p class="muted">مفيش طلبات لسه. اعمل طلب من المتجر وهتلاقيه هنا.</p>') + '</div>');
  }

  function orderDetail(parts, id) {
    var db = S.DB;
    var o = db.orders.filter(function (x) { return x.id === id; })[0];
    if (!o) { S.go('admin/orders'); return; }
    var items = o.items.map(function (i) {
      return '<tr><td data-label="المنتج">' + S.esc(i.nameAr) + '</td><td data-label="المقاس">' + S.esc((S.szLabel ? S.szLabel('ar', i.size) : i.size) || '—') + '</td><td data-label="اللون">' + S.esc(i.color || '—') + '</td><td data-label="الكمية">' + i.qty + '</td><td data-label="السعر">' + S.esc(S.money('ar', i.price)) + '</td><td data-label="الإجمالي">' + S.esc(S.money('ar', i.price * i.qty)) + '</td></tr>';
    }).join('');
    mountAdmin(parts, 'طلب ' + o.number,
      '<div class="row-actions" style="margin-bottom:.8rem">' +
        '<a class="btn btn-sm btn-gold" href="#/admin/orders/' + S.esc(o.id) + '/label/100x150">استيكر 100×150 مم</a>' +
        '<a class="btn btn-sm" href="#/admin/orders/' + S.esc(o.id) + '/label/a4">طباعة A4</a>' +
        '<a class="btn btn-sm btn-ghost" href="#/admin/orders">رجوع</a></div>' +
      '<div class="panel-grid">' +
      '<div class="panel"><h2>الدفع</h2><p>' + payBadge(o) + '</p>' +
        (o.payment.method === 'instapay' ? '<dl class="kv"><dt>رقم العملية</dt><dd dir="ltr">' + S.esc(o.payment.reference || '—') + '</dd></dl>' +
          (o.payment.screenshot ? '<p><img src="' + S.esc(o.payment.screenshot) + '" alt="" style="max-width:200px;border-radius:10px;border:1px solid var(--line)"></p>' : '<p class="small muted">مفيش صورة تحويل.</p>') : '') +
        '<div class="row-actions" style="margin-top:.6rem"><button class="btn btn-sm btn-gold" data-pay="paid">تأكيد إن الدفع وصل</button>' +
        '<button class="btn btn-sm" data-pay="awaiting">بانتظار التحويل</button>' +
        '<button class="btn btn-sm" data-pay="cod">دفع عند الاستلام</button></div></div>' +
      '<div class="panel"><h2>العميل</h2><dl class="kv">' +
        '<dt>الاسم</dt><dd>' + S.esc(o.customer.name) + '</dd>' +
        '<dt>التليفون</dt><dd dir="ltr" style="unicode-bidi:isolate">' + S.esc(S.phoneText(o.customer.phone)) + (o.customer.phone2 ? ' — ' + S.esc(S.phoneText(o.customer.phone2)) : '') + '</dd>' +
        '<dt>المحافظة</dt><dd>' + S.esc(o.customer.governorate) + '</dd>' +
        '<dt>العنوان</dt><dd>' + S.esc(o.customer.address) + '</dd>' +
        (o.customer.notes ? '<dt>ملاحظات</dt><dd>' + S.esc(o.customer.notes) + '</dd>' : '') +
        '<dt>الدفع</dt><dd>' + (o.payment.method === 'instapay' ? (o.payment.state === 'paid' ? 'إنستاباي — اتدفع' : 'إنستاباي — بانتظار التأكيد') : 'الدفع عند الاستلام') + '</dd></dl>' +
        '<div class="row-actions" style="margin-top:.6rem"><a class="btn btn-sm" href="tel:' + S.esc(o.customer.phone) + '">اتصل</a>' +
        '<a class="btn btn-sm" href="https://wa.me/2' + S.esc(o.customer.phone.replace(/^0/, '')) + '" target="_blank" rel="noopener">واتساب العميل</a></div></div>' +
      '<div class="panel"><h2>الحالة</h2><div class="field"><select id="o-status">' +
        Object.keys(STATUS).map(function (k) { return '<option value="' + k + '"' + (o.status === k ? ' selected' : '') + '>' + STATUS[k] + '</option>'; }).join('') +
        '</select></div><button class="btn btn-sm btn-gold" id="o-save">حفظ الحالة</button>' +
        '<h2 style="margin-top:1rem">الإجمالي</h2><dl class="kv"><dt>المنتجات</dt><dd>' + S.esc(S.money('ar', o.subtotal)) + '</dd>' +
        '<dt>الشحن</dt><dd>' + (o.shipping ? S.esc(S.money('ar', o.shipping)) : 'مجاني') + '</dd>' +
        '<dt>المطلوب تحصيله</dt><dd>' + S.esc(S.money('ar', o.total)) + '</dd></dl></div>' +
      '</div>' +
      '<div class="panel"><h2>المنتجات</h2><table class="admin-table stack"><thead><tr><th>المنتج</th><th>المقاس</th><th>اللون</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead><tbody>' + items + '</tbody></table></div>');

    document.querySelectorAll('[data-pay]').forEach(function (b) {
      b.onclick = function () {
        var state = b.getAttribute('data-pay');
        o.payment.state = state;
        if (state === 'cod') o.payment.method = 'cod';
        else o.payment.method = 'instapay';
        if (S.saveDb()) S.go('admin/orders/' + o.id);
      };
    });
    document.getElementById('o-save').onclick = function () {
      o.status = document.getElementById('o-status').value;
      if (S.saveDb()) S.go('admin/orders/' + o.id);
    };
  }

  function labelPage(parts, id, fmt) {
    var db = S.DB;
    var o = db.orders.filter(function (x) { return x.id === id; })[0];
    if (!o) { S.go('admin/orders'); return; }
    var s = db.settings;
    var paid = o.payment.method === 'instapay' && o.payment.state === 'paid';
    var cap = paid ? 'مدفوع — إنستاباي' : (o.payment.method === 'instapay' ? 'إنستاباي — بانتظار التأكيد' : 'الإجمالي — الدفع عند الاستلام');
    var items = o.items.map(function (i) {
      return '<li><span class="li-name">' + S.esc(i.nameAr) + '</span><span>×' + i.qty + '</span>' + (i.size ? '<span>' + S.esc(S.szLabel ? S.szLabel('ar', i.size) : i.size) + '</span>' : '') + (i.color ? '<span>' + S.esc(i.color) + '</span>' : '') + '</li>';
    }).join('');
    var pageCss = fmt === 'a4' ? '@page { size: A4; margin: 10mm; }' : '@page { size: 100mm 150mm; margin: 0; }';
    var html = '<style>' + pageCss + '</style>' +
      '<div class="admin-scope">' +
      '<div class="sticker-bar"><button class="btn btn-sm btn-gold" onclick="window.print()">🖨 اطبع الاستيكر</button>' +
      '<a class="btn btn-sm btn-ghost-light" href="#/admin/orders/' + S.esc(o.id) + '">رجوع للطلب</a>' +
      '<a class="btn btn-sm btn-ghost-light" href="#/admin/orders/' + S.esc(o.id) + '/label/' + (fmt === 'a4' ? '100x150' : 'a4') + '">' + (fmt === 'a4' ? 'نسخة 100×150' : 'نسخة A4') + '</a>' +
      '<span class="small" style="opacity:.7">المقاس ' + (fmt === 'a4' ? 'A4' : '100×150 مم') + ' · الهامش «بدون» · المقياس 100%</span></div>' +
      '<div class="sheet">' +
        '<div><div class="head"><div class="brand"><img src="' + S.esc(s.logo || 'logo.png') + '" alt=""><div>' + (S.mark ? S.mark.word('stk-mark') : S.esc(s.storeNameAr)) + '<small dir="ltr" style="unicode-bidi:isolate;display:inline-block">' + S.esc(S.phoneText(s.phone)) + '</small></div></div>' +
        '<div class="tag">استيكر شحن</div></div>' +
        '<div class="num"><span>رقم الطلب: <strong>' + S.esc(o.number) + '</strong></span><span>' + fmtDate(o.createdAt).split(' ')[0] + '</span></div></div>' +
        '<div class="to"><div class="name">' + S.esc(o.customer.name) + '</div>' +
          '<div class="phone" dir="ltr" style="unicode-bidi:isolate">' + S.esc(S.phoneText(o.customer.phone)) + (o.customer.phone2 ? ' / ' + S.esc(S.phoneText(o.customer.phone2)) : '') + '</div>' +
          '<div class="gov">' + S.esc(o.customer.governorate) + '</div>' +
          '<div class="addr">' + S.esc(o.customer.address) + '</div></div>' +
        '<div><div class="items"><ul>' + items + '</ul></div>' +
        '<div class="total"><span>' + S.esc(cap) + '</span><span class="amt">' + S.esc(S.money('ar', o.total)) + '</span></div></div>' +
        '<div class="foot"><span>شكرًا لطلبك من ' + S.esc(s.storeNameAr) + '</span><span>' + S.esc(o.number) + '</span></div>' +
      '</div></div>';
    document.documentElement.lang = 'ar';
    document.documentElement.dir = 'rtl';
    document.title = o.number + ' — استيكر الشحن';
    S.mount(html);
  }

  // ---------- entry ----------
  function render(parts, mount, DB, saveDb, t, esc, money, go, readImage) {
    S = { DB: DB, saveDb: saveDb, t: t, esc: esc, money: money, go: go, readImage: readImage, mount: mount,
      mark: (window.S2K && window.S2K.mark) || null,
      enc: !!(window.S2K && window.S2K.encrypted),
      strings: (window.S2K && window.S2K.strings) || null,
      szLabel: (window.S2K && window.S2K.szLabel) || null,
      reencryptSeed: (window.S2K && window.S2K.reencryptSeed) || null,
      phoneText: (window.S2K && window.S2K.phoneText) || function (v) { return v; },
      cat: function (id) { return DB.categories.filter(function (c) { return c.id === id; })[0] || null; },
      pName: function (lang, p) { return lang === 'en' ? (p.nameEn || p.nameAr) : (p.nameAr || p.nameEn); },
      totalStock: function (p) { return (p.sizes || []).length ? p.sizes.reduce(function (n, s) { return n + (Number(s.stock) || 0); }, 0) : Number(p.stock) || 0; },
      prodById: function (id) { return DB.products.filter(function (p) { return p.id === id; })[0] || null; },
      session: function () { return JSON.parse(localStorage.getItem('s2k_admin_v1') || 'null'); },
      setSession: function (v) { if (v) localStorage.setItem('s2k_admin_v1', JSON.stringify(v)); else localStorage.removeItem('s2k_admin_v1'); }
    };
    if (gate(parts)) return;
    var a = parts[1] || '';
    var b = parts[2] || '';
    var c = parts[3] || '';
    if (!a) return dashboard(parts);
    if (a === 'products') return b ? productForm(parts, b) : productsList(parts);
    if (a === 'categories') return categoriesPage(parts);
    if (a === 'zones') return zonesPage(parts);
    if (a === 'texts') return textsPage(parts);
    if (a === 'settings') return settingsPage(parts);
    if (a === 'orders') {
      if (b && c === 'label') return labelPage(parts, b, parts[4] || '100x150');
      return b ? orderDetail(parts, b) : ordersList(parts);
    }
    return dashboard(parts);
  }

  window.S2KAdmin = { render: render };
  // a direct load or reload of an /admin URL must render: app.js's router runs before this file defines S2KAdmin
  if (window.S2K && /^#\/admin/.test(location.hash)) window.S2K.render();
})();
