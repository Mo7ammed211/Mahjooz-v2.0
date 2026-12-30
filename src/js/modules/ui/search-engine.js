/* ═══════════════════════════════════════════════════════════════════════
   MAHJOOZ — UNIFIED SMART ARABIC SEARCH ENGINE
   - Full Arabic normalization (alif, taa marbuta, alif maqsura, tashkeel, digits)
   - Searches ALL platform sections: Products, Stores, Services, Categories,
     Digital Products, Rentals, and Offers
   - Region Scope (#72) & Platform Privacy aware (never leaks hidden vendor names)
   - Multi-Currency (#65) aware price formatting (no hardcoded symbols)
   - Safe HTML/Attribute escaping + index-based click dispatch (zero XSS)
   - Recent searches, tabs with live counts, keyboard nav, debounce, highlights
   - Clean monochrome SVG icons (no emoji clutter)
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const RECENT_KEY = 'mahjooz_recent_searches';
  const ZERO_KEY = 'mahjooz_zero_searches';
  const REQ_KEY = 'mahjooz_product_requests';
  const MAX_RECENT = 6;
  const MAX_ZERO = 100;
  const MAX_REQ = 200;
  const DEBOUNCE_MS = 110;
  const ZERO_DEBOUNCE_MS = 850;

  const TAB_DEFS = [
    { id: 'all',        label: 'الكل' },
    { id: 'products',   label: 'المنتجات' },
    { id: 'stores',     label: 'المتاجر' },
    { id: 'services',   label: 'الخدمات' },
    { id: 'categories', label: 'التصنيفات' },
    { id: 'digital',    label: 'الرقمي' },
    { id: 'rental',     label: 'التأجير' },
    { id: 'offers',     label: 'العروض' }
  ];

  const ICONS = {
    search: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7.5"></circle><line x1="20.5" y1="20.5" x2="16.35" y2="16.35"></line></svg>`,
    close: `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>`,
    clock: `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15 15"></polyline></svg>`,
    arrowLeft: `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>`,
    products: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline><line x1="12" y1="22.08" x2="12" y2="12"></line></svg>`,
    stores: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9l1.5-5h15L21 9"></path><path d="M4 9v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"></path><path d="M9 21v-7h6v7"></path></svg>`,
    services: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>`,
    categories: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"></rect><rect x="14" y="3" width="7" height="7" rx="1.5"></rect><rect x="3" y="14" width="7" height="7" rx="1.5"></rect><rect x="14" y="14" width="7" height="7" rx="1.5"></rect></svg>`,
    digital: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"></polygon></svg>`,
    rental: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>`,
    offers: `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`
  };

  let _debounceTimer = null;
  let _zeroTimer = null;
  let _activeTab = 'all';
  let _activeIndex = -1;
  let _lastFlatResults = [];
  let _currentRawQuery = '';
  const _loggedZeroSession = new Set();

  function _esc(str) {
    if (typeof window.escHtml === 'function') return window.escHtml(String(str ?? ''));
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function _escAttr(str) {
    return _esc(str).replace(/`/g, '&#96;');
  }

  /* ── Arabic & Digit Normalization ────────────────────────────────────── */
  const _CHAR_MAP = {
    'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا',
    'ة': 'ه',
    'ى': 'ي',
    'ؤ': 'و', 'ئ': 'ي',
    '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
    '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
    '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
    '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
  };
  const _DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;

  function normalizeArabic(input) {
    if (input === null || input === undefined) return '';
    const s = String(input).toLowerCase().replace(_DIACRITICS_RE, '');
    let out = '';
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      out += _CHAR_MAP[ch] || ch;
    }
    return out.replace(/[^\p{L}\p{N}\s]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  function tokenize(normalizedQuery) {
    if (!normalizedQuery) return [];
    const seen = new Set();
    const tokens = [];
    for (const part of normalizedQuery.split(' ')) {
      if (part && !seen.has(part)) {
        seen.add(part);
        tokens.push(part);
      }
    }
    return tokens;
  }

  /* Maps normalized character positions back to original string indices so
     highlighting works accurately across Arabic spelling variations (أ/ا، ة/ه). */
  function highlightText(original, normalizedQuery) {
    const text = String(original ?? '');
    if (!text || !normalizedQuery) return _esc(text);
    const tokens = tokenize(normalizedQuery).filter(t => t.length >= 1);
    if (!tokens.length) return _esc(text);

    const origChars = Array.from(text);
    let norm = '';
    const map = [];
    for (let i = 0; i < origChars.length; i++) {
      const ch = origChars[i].toLowerCase();
      if (_DIACRITICS_RE.test(ch)) {
        _DIACRITICS_RE.lastIndex = 0;
        continue;
      }
      _DIACRITICS_RE.lastIndex = 0;
      const mapped = _CHAR_MAP[ch] || ch;
      if (/[\p{L}\p{N}]/u.test(mapped)) {
        norm += mapped;
        map.push(i);
      } else {
        norm += ' ';
        map.push(i);
      }
    }

    const hit = new Uint8Array(origChars.length);
    for (const tok of tokens) {
      let from = 0;
      while (from < norm.length) {
        const idx = norm.indexOf(tok, from);
        if (idx === -1) break;
        const startOrig = map[idx];
        const endOrig = map[Math.min(idx + tok.length - 1, map.length - 1)];
        for (let k = startOrig; k <= endOrig; k++) hit[k] = 1;
        from = idx + tok.length;
      }
    }

    let html = '';
    let inMark = false;
    for (let i = 0; i < origChars.length; i++) {
      if (hit[i] && !inMark) { html += '<mark class="use-mark">'; inMark = true; }
      else if (!hit[i] && inMark) { html += '</mark>'; inMark = false; }
      html += _esc(origChars[i]);
    }
    if (inMark) html += '</mark>';
    return html;
  }

  /* ── Currency Helper (#65) ────────────────────────────────────────────── */
  function formatPrice(amount, currencyCode) {
    const n = Number(amount);
    if (!isFinite(n) || n <= 0) return '';
    try {
      if (window.CurrencyEngine && typeof window.CurrencyEngine.formatAmount === 'function') {
        const code = currencyCode || (window.CurrencyEngine.BASE_CODE || 'YER_NEW');
        return window.CurrencyEngine.formatAmount(n, code);
      }
    } catch (e) {}
    return n.toLocaleString('en-US');
  }

  /* ── Region Scope Helper (#72) — Exact contract & Privacy-safe ────────── */
  function _mapRegionEval(ev) {
    if (!ev || ev.noFilter) return { isLocal: false, label: '', outOfZone: false };
    const zoneName = ev.sourceZone || '';
    if (ev.status === 'local') {
      return { isLocal: true, label: zoneName || 'في منطقتك', outOfZone: false };
    }
    if (ev.status === 'cross_zone_priced') {
      return { isLocal: false, label: zoneName ? `من ${zoneName}` : 'منطقة أخرى', outOfZone: true };
    }
    if (ev.status === 'uncovered') {
      return { isLocal: false, label: zoneName ? `خارج النطاق · ${zoneName}` : 'خارج نطاق التوصيل', outOfZone: true };
    }
    return { isLocal: false, label: '', outOfZone: false };
  }

  function getZoneMeta(store, product = null) {
    if (!store) return { isLocal: false, label: '', outOfZone: false };
    try {
      const rse = window.RegionScopeEngine;
      if (!rse) return { isLocal: false, label: '', outOfZone: false };
      if (product && typeof rse.evaluateProductForCustomer === 'function') {
        return _mapRegionEval(rse.evaluateProductForCustomer(product, store));
      }
      if (typeof rse.evaluateStoreForCustomer === 'function') {
        return _mapRegionEval(rse.evaluateStoreForCustomer(store));
      }
    } catch (e) {}
    return { isLocal: false, label: '', outOfZone: false };
  }

  /* ── Scoring Engine ───────────────────────────────────────────────────── */
  function scoreFields(tokens, normQuery, titleNorm, subNorm, descNorm, isLocalBonus) {
    const haystack = `${titleNorm} ${subNorm} ${descNorm}`;
    for (const tok of tokens) {
      if (!haystack.includes(tok)) return 0;
    }
    let score = 0;
    if (titleNorm === normQuery) score += 140;
    else if (titleNorm.startsWith(normQuery)) score += 100;
    else if (titleNorm.includes(normQuery)) score += 75;

    for (const tok of tokens) {
      if (titleNorm.startsWith(tok)) score += 35;
      else if (` ${titleNorm} `.includes(` ${tok} `)) score += 28;
      else if (titleNorm.includes(tok)) score += 20;
      else if (subNorm.includes(tok)) score += 12;
      else if (descNorm.includes(tok)) score += 6;
    }
    if (isLocalBonus) score += 8;
    return score;
  }

  /* ── Data Collector (All Active Platform Sections) ────────────────────── */
  function buildCatalog() {
    const ad = (typeof window.AppData !== 'undefined' && window.AppData) ? window.AppData : {};
    const storesById = {};
    const stores = (ad.stores || []).filter(s => s && s.active !== false);
    stores.forEach(s => { storesById[s.id] = s; });

    const catsById = {};
    const cats = (ad.cats || []).filter(c => c && c.active !== false);
    cats.forEach(c => { catsById[c.id] = c; });

    const storeCatsById = {};
    (ad.storeCats || []).forEach(c => { if (c) storeCatsById[c.id] = c; });

    const digitalStoresById = {};
    (ad.digitalStores || []).forEach(s => { if (s) digitalStoresById[s.id] = s; });

    const rentalStoresById = {};
    (ad.rentalStores || []).forEach(s => { if (s) rentalStoresById[s.id] = s; });

    const entries = [];

    // 1. Store Products (with Currency-Safe Multi-Vendor Price Aggregation)
    const _baseCode = (window.CurrencyEngine && window.CurrencyEngine.BASE_CODE) || 'YER_NEW';
    const _hasConvert = Boolean(window.CurrencyEngine && typeof window.CurrencyEngine.convert === 'function');
    const _toBasePrice = (amount, cur) => {
      const pr = Number(amount);
      if (!isFinite(pr) || pr <= 0) return Infinity;
      const code = cur || _baseCode;
      if (code === _baseCode) return pr;
      if (_hasConvert) {
        const cv = Number(window.CurrencyEngine.convert(pr, code, _baseCode));
        if (isFinite(cv) && cv > 0) return cv;
      }
      return Infinity;
    };
    const prodPriceGroups = {};
    (ad.storeProducts || []).forEach(p => {
      if (!p || p.active === false || !storesById[p.storeId]) return;
      const rawKey = normalizeArabic(p.name);
      if (!rawKey) return;
      const cur = p.currency || _baseCode;
      const grpKey = _hasConvert ? rawKey : `${rawKey}__${cur}`;
      const pr = Number(p.price);
      const basePr = _hasConvert ? _toBasePrice(pr, cur) : (isFinite(pr) && pr > 0 ? pr : Infinity);
      if (!prodPriceGroups[grpKey]) {
        prodPriceGroups[grpKey] = { count: 0, minBase: Infinity, minRaw: Infinity, currency: cur };
      }
      prodPriceGroups[grpKey].count += 1;
      if (basePr < prodPriceGroups[grpKey].minBase) {
        prodPriceGroups[grpKey].minBase = basePr;
        prodPriceGroups[grpKey].minRaw = pr;
        prodPriceGroups[grpKey].currency = cur;
      }
    });

    (ad.storeProducts || []).forEach(p => {
      if (!p || p.active === false) return;
      const store = storesById[p.storeId];
      if (!store) return; // hide products from inactive stores
      const catName = (storeCatsById[p.catId] && storeCatsById[p.catId].name) || '';
      const zone = getZoneMeta(store, p);
      const isPlatform = !store.ownerType || store.ownerType === 'platform';
      const normName = normalizeArabic(p.name);
      const pCur = p.currency || _baseCode;
      const grpKey = _hasConvert ? normName : `${normName}__${pCur}`;
      const grp = prodPriceGroups[grpKey];
      const hasMulti = grp && grp.count >= 2 && isFinite(grp.minRaw);
      const priceStr = hasMulti
        ? `يبدأ من ${formatPrice(grp.minRaw, grp.currency)}`
        : formatPrice(p.price, p.currency);
      const displaySub = isPlatform ? (catName || 'متجر محجوز') : [store.name, catName].filter(Boolean).join(' · ');
      const searchableSub = isPlatform ? catName : `${store.name || ''} ${catName}`;
      entries.push({
        type: 'products',
        id: p.id,
        title: p.name || '',
        subtitle: hasMulti ? `${displaySub} · ${grp.count} خيارات` : displaySub,
        desc: p.desc || '',
        price: priceStr,
        isStartingFrom: Boolean(hasMulti),
        zoneLabel: zone.label,
        outOfZone: zone.outOfZone,
        isLocal: zone.isLocal,
        image: p.imageBase64 || p.img || '',
        normTitle: normName,
        normSub: normalizeArabic(searchableSub),
        normDesc: normalizeArabic(p.desc),
        action: { kind: 'storeProduct', storeId: store.id, catId: p.catId || '', productId: p.id }
      });
    });

    // 2. Stores
    stores.forEach(s => {
      const zone = getZoneMeta(s);
      const prodCount = (ad.storeProducts || []).filter(p => p && p.storeId === s.id && p.active !== false).length;
      const subtitle = prodCount > 0 ? `${prodCount} منتج متاح` : (s.deliveryTime ? `توصيل: ${s.deliveryTime}` : 'متجر');
      entries.push({
        type: 'stores',
        id: s.id,
        title: s.name || '',
        subtitle,
        desc: s.desc || '',
        price: '',
        zoneLabel: zone.label,
        outOfZone: zone.outOfZone,
        isLocal: zone.isLocal,
        image: s.logoBase64 || '',
        normTitle: normalizeArabic(s.name),
        normSub: normalizeArabic(zone.label),
        normDesc: normalizeArabic(s.desc),
        action: { kind: 'store', storeId: s.id }
      });
    });

    // 3. Services (privacy-safe: never exposes raw vendor name when masked)
    (ad.services || []).forEach(s => {
      if (!s || s.active === false) return;
      const cat = catsById[s.catId];
      const catName = cat ? (cat.name || '') : '';
      entries.push({
        type: 'services',
        id: s.id,
        title: s.name || '',
        subtitle: catName || 'خدمة',
        desc: s.desc || '',
        price: formatPrice(s.price, s.currency),
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: s.imageBase64 || '',
        normTitle: normalizeArabic(s.name),
        normSub: normalizeArabic(catName),
        normDesc: normalizeArabic(s.desc),
        action: { kind: 'service', serviceId: s.id }
      });
    });

    // 4. Categories (General + Store Categories)
    cats.forEach(c => {
      entries.push({
        type: 'categories',
        id: c.id,
        title: c.name || '',
        subtitle: c.section ? `قسم ${c.section}` : 'تصنيف',
        desc: c.desc || '',
        price: '',
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: c.imageBase64 || '',
        normTitle: normalizeArabic(c.name),
        normSub: normalizeArabic(c.section),
        normDesc: normalizeArabic(c.desc),
        action: { kind: 'cat', catId: c.id }
      });
    });
    (ad.storeCats || []).forEach(c => {
      if (!c || c.active === false) return;
      const store = storesById[c.storeId];
      if (!store) return;
      entries.push({
        type: 'categories',
        id: c.id,
        title: c.name || '',
        subtitle: store.name ? `تصنيف في ${store.name}` : 'تصنيف متجر',
        desc: '',
        price: '',
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: c.imageBase64 || '',
        normTitle: normalizeArabic(c.name),
        normSub: normalizeArabic(store.name),
        normDesc: '',
        action: { kind: 'storeCat', storeId: store.id, catId: c.id }
      });
    });

    // 5. Digital Products & Categories
    (ad.digitalProducts || []).forEach(d => {
      if (!d || d.active === false) return;
      const ds = digitalStoresById[d.storeId];
      entries.push({
        type: 'digital',
        id: d.id,
        title: d.name || '',
        subtitle: ds ? ds.name : 'منتج رقمي',
        desc: d.desc || '',
        price: formatPrice(d.price, d.currency),
        zoneLabel: 'تسليم فوري',
        outOfZone: false,
        isLocal: true,
        image: d.imageBase64 || '',
        normTitle: normalizeArabic(d.name),
        normSub: normalizeArabic(ds ? ds.name : 'رقمي'),
        normDesc: normalizeArabic(d.desc),
        action: { kind: 'digital', storeId: d.storeId || '' }
      });
    });
    (ad.digitalStoreCats || []).forEach(dc => {
      if (!dc || dc.active === false) return;
      entries.push({
        type: 'digital',
        id: dc.id,
        title: dc.name || '',
        subtitle: 'قسم رقمي',
        desc: dc.desc || '',
        price: '',
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: '',
        normTitle: normalizeArabic(dc.name),
        normSub: 'رقمي',
        normDesc: normalizeArabic(dc.desc),
        action: { kind: 'digitalCat' }
      });
    });

    // 6. Rentals
    (ad.rentalProducts || []).forEach(r => {
      if (!r || r.active === false) return;
      const rs = rentalStoresById[r.storeId];
      entries.push({
        type: 'rental',
        id: r.id,
        title: r.name || '',
        subtitle: rs ? rs.name : 'تأجير',
        desc: r.desc || '',
        price: formatPrice(r.pricePerDay || r.price, r.currency),
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: r.imageBase64 || '',
        normTitle: normalizeArabic(r.name),
        normSub: normalizeArabic(rs ? rs.name : 'تأجير'),
        normDesc: normalizeArabic(r.desc),
        action: { kind: 'rental', storeId: r.storeId || '' }
      });
    });

    // 7. Offers
    (ad.offers || []).forEach(o => {
      if (!o || o.active === false) return;
      const title = o.title || o.name || '';
      if (!title) return;
      entries.push({
        type: 'offers',
        id: o.id,
        title,
        subtitle: o.badge || 'عرض خاص',
        desc: o.desc || '',
        price: formatPrice(o.newPrice || o.price, o.currency),
        zoneLabel: '',
        outOfZone: false,
        isLocal: false,
        image: o.imageBase64 || '',
        normTitle: normalizeArabic(title),
        normSub: normalizeArabic(o.badge || 'عرض'),
        normDesc: normalizeArabic(o.desc),
        action: { kind: 'offers' }
      });
    });

    return entries;
  }

  /* ── Search API (pure, testable) ──────────────────────────────────────── */
  function search(rawQuery, opts = {}) {
    const normQuery = normalizeArabic(rawQuery);
    const tokens = tokenize(normQuery);
    const tab = opts.tab || 'all';
    const counts = { all: 0, products: 0, stores: 0, services: 0, categories: 0, digital: 0, rental: 0, offers: 0 };
    if (!tokens.length || normQuery.length < 1) {
      return { query: rawQuery, normQuery, counts, items: [], grouped: {} };
    }

    const catalog = opts.catalog || buildCatalog();
    const matched = [];
    for (const item of catalog) {
      const score = scoreFields(tokens, normQuery, item.normTitle, item.normSub, item.normDesc, item.isLocal);
      if (score > 0) {
        counts.all += 1;
        counts[item.type] = (counts[item.type] || 0) + 1;
        if (tab === 'all' || tab === item.type) {
          matched.push({ ...item, score });
        }
      }
    }

    matched.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'ar'));
    const limit = tab === 'all' ? 30 : 40;
    const limited = matched.slice(0, limit);
    return { query: rawQuery, normQuery, counts, items: limited };
  }

  /* ── Store Page Filter Helper (used by ph43_filterStores) ─────────────── */
  function matchesStoreQuery(store, rawQuery) {
    const normQuery = normalizeArabic(rawQuery);
    if (!normQuery) return true;
    const tokens = tokenize(normQuery);
    const ad = (typeof window.AppData !== 'undefined' && window.AppData) ? window.AppData : {};
    const prodNames = (ad.storeProducts || [])
      .filter(p => p && p.storeId === store.id && p.active !== false)
      .map(p => p.name || '')
      .join(' ');
    const haystack = normalizeArabic(`${store.name || ''} ${store.desc || ''} ${prodNames}`);
    return tokens.every(t => haystack.includes(t));
  }

  /* ── Recent Searches Storage ──────────────────────────────────────────── */
  function getRecent() {
    try {
      const arr = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      return Array.isArray(arr) ? arr.filter(x => typeof x === 'string' && x.trim()).slice(0, MAX_RECENT) : [];
    } catch (e) { return []; }
  }
  function saveRecent(q) {
    const clean = String(q || '').trim();
    if (clean.length < 2) return;
    const norm = normalizeArabic(clean);
    const next = [clean, ...getRecent().filter(x => normalizeArabic(x) !== norm)].slice(0, MAX_RECENT);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch (e) {}
  }
  function removeRecent(q) {
    const norm = normalizeArabic(q);
    const next = getRecent().filter(x => normalizeArabic(x) !== norm);
    try { localStorage.setItem(RECENT_KEY, JSON.stringify(next)); } catch (e) {}
  }
  function clearRecent() {
    try { localStorage.removeItem(RECENT_KEY); } catch (e) {}
  }

  /* ── Zero-Result Analytics & Product Requests (Phase 2) ──────────────── */
  function _safeDocId(normStr) {
    let h = 2166136261;
    for (let i = 0; i < normStr.length; i++) {
      h ^= normStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'zq_' + (h >>> 0).toString(36) + '_' + normStr.length;
  }

  function _getCurrentRegionMeta() {
    const u = (typeof window.State !== 'undefined' && window.State && window.State.currentUser) ? window.State.currentUser : null;
    const regionId = u && u.regionId ? String(u.regionId) : '';
    const ad = (typeof window.AppData !== 'undefined' && window.AppData) ? window.AppData : {};
    const reg = (ad.regions || ad.cities || []).find(r => r && r.id === regionId);
    return { regionId, regionName: reg ? (reg.name || '') : '' };
  }

  function getZeroResultsLocal() {
    try {
      const arr = JSON.parse(localStorage.getItem(ZERO_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function _saveZeroResultsLocal(list) {
    try {
      const sorted = list.slice().sort((a, b) => (b.count || 0) - (a.count || 0) || (b.lastAt || 0) - (a.lastAt || 0)).slice(0, MAX_ZERO);
      localStorage.setItem(ZERO_KEY, JSON.stringify(sorted));
    } catch (e) {}
  }

  function recordZeroResult(rawQuery, normQuery) {
    const cleanRaw = String(rawQuery || '').trim();
    const norm = normQuery || normalizeArabic(cleanRaw);
    if (!norm || norm.length < 2) return false;
    if (_loggedZeroSession.has(norm)) return false;
    _loggedZeroSession.add(norm);

    const now = Date.now();
    const reg = _getCurrentRegionMeta();
    const docId = _safeDocId(norm);

    const list = getZeroResultsLocal();
    const existing = list.find(x => x.key === docId || x.norm === norm);
    if (existing) {
      existing.count = (Number(existing.count) || 0) + 1;
      existing.query = cleanRaw;
      existing.lastAt = now;
      if (reg.regionName) existing.regionName = reg.regionName;
    } else {
      list.push({
        key: docId,
        norm,
        query: cleanRaw,
        count: 1,
        lastAt: now,
        regionId: reg.regionId,
        regionName: reg.regionName
      });
    }
    _saveZeroResultsLocal(list);

    // Best-effort Firestore aggregate (only when authenticated, zero PII stored)
    try {
      const u = (typeof window.State !== 'undefined' && window.State && window.State.currentUser) ? window.State.currentUser : null;
      const isSignedIn = Boolean(u && (u.uid || u.id));
      if (isSignedIn && typeof window.db !== 'undefined' && window.db && typeof window.firebase !== 'undefined' && window.firebase.firestore) {
        const inc = window.firebase.firestore.FieldValue.increment(1);
        window.db.collection('search_analytics').doc(docId).set({
          norm,
          query: cleanRaw.slice(0, 80),
          count: inc,
          lastAt: now,
          regionName: reg.regionName || ''
        }, { merge: true }).catch(() => {});
      }
    } catch (e) {}
    return true;
  }

  function getProductRequestsLocal() {
    try {
      const arr = JSON.parse(localStorage.getItem(REQ_KEY) || '[]');
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  function _saveProductRequestsLocal(list) {
    try {
      const sorted = list.slice().sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)).slice(0, MAX_REQ);
      localStorage.setItem(REQ_KEY, JSON.stringify(sorted));
    } catch (e) {}
  }

  async function submitProductRequest({ name, note, phone }) {
    const cleanName = String(name || '').trim();
    if (cleanName.length < 2) return { ok: false, error: 'اكتب اسم المنتج المطلوب (حرفان على الأقل)' };
    const u = (typeof window.State !== 'undefined' && window.State && window.State.currentUser) ? window.State.currentUser : null;
    const reg = _getCurrentRegionMeta();
    const id = 'pr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
    const rec = {
      id,
      productName: cleanName.slice(0, 120),
      norm: normalizeArabic(cleanName),
      note: String(note || '').trim().slice(0, 300),
      phone: String(phone || (u && u.phone) || '').trim().slice(0, 30),
      userId: (u && (u.uid || u.id)) || '',
      userName: (u && u.name) || 'عميل',
      regionId: reg.regionId,
      regionName: reg.regionName,
      status: 'new',
      createdAt: Date.now()
    };

    const list = getProductRequestsLocal();
    list.unshift(rec);
    _saveProductRequestsLocal(list);

    let synced = false;
    try {
      if (typeof window.db !== 'undefined' && window.db && rec.userId) {
        await window.db.collection('product_requests').doc(id).set(rec);
        synced = true;
      }
    } catch (e) {
      synced = false;
    }

    return { ok: true, request: rec, synced };
  }

  async function updateRequestStatus(id, nextStatus) {
    if (!['new', 'reviewing', 'fulfilled'].includes(nextStatus)) return;
    const list = getProductRequestsLocal();
    const row = list.find(r => r.id === id);
    if (row) {
      row.status = nextStatus;
      row.updatedAt = Date.now();
      _saveProductRequestsLocal(list);
    }
    try {
      if (typeof window.db !== 'undefined' && window.db) {
        await window.db.collection('product_requests').doc(id).set({ status: nextStatus, updatedAt: Date.now() }, { merge: true });
      }
    } catch (e) {}
  }

  async function clearZeroResultItem(key) {
    const list = getZeroResultsLocal().filter(x => x.key !== key);
    _saveZeroResultsLocal(list);
    try {
      if (typeof window.db !== 'undefined' && window.db) {
        await window.db.collection('search_analytics').doc(key).delete();
      }
    } catch (e) {}
  }

  /* ── Quick Suggestions ────────────────────────────────────────────────── */
  function getSuggestions() {
    const ad = (typeof window.AppData !== 'undefined' && window.AppData) ? window.AppData : {};
    const names = [];
    const seen = new Set();
    const push = (val) => {
      const t = String(val || '').trim();
      const n = normalizeArabic(t);
      if (t && n && !seen.has(n) && names.length < 6) {
        seen.add(n);
        names.push(t);
      }
    };
    (ad.cats || []).filter(c => c && c.active !== false).slice(0, 4).forEach(c => push(c.name));
    (ad.stores || []).filter(s => s && s.active !== false).slice(0, 3).forEach(s => push(s.name));
    if (names.length < 4) {
      ['عروض', 'توصيل', 'خدمات', 'رقمي'].forEach(push);
    }
    return names;
  }

  /* ── Safe Navigation Dispatch ─────────────────────────────────────────── */
  function executeAction(action) {
    if (!action) return;
    closeSearch();
    const nav = typeof window.navigate === 'function' ? window.navigate : null;
    try {
      switch (action.kind) {
        case 'store':
          if (nav) nav('store', { storeId: action.storeId });
          break;
        case 'storeProduct':
          if (window.State && action.catId) window.State.storeActiveCat = action.catId;
          if (nav) nav('store', { storeId: action.storeId });
          if (typeof window.ph43_showProductDetails === 'function' && action.productId) {
            setTimeout(() => {
              try { window.ph43_showProductDetails(action.productId, action.storeId); } catch (e) {}
            }, 90);
          }
          break;
        case 'storeCat':
          if (window.State && action.catId) window.State.storeActiveCat = action.catId;
          if (nav) nav('store', { storeId: action.storeId });
          break;
        case 'service':
          if (typeof window.bookService === 'function') window.bookService(action.serviceId);
          break;
        case 'cat':
          if (nav) nav('listing', { catId: action.catId });
          break;
        case 'digital':
        case 'digitalCat':
          if (nav) nav('stores', { digital: 'cats' });
          break;
        case 'rental':
          if (nav) nav('rental');
          break;
        case 'offers':
          if (nav) nav('offers');
          break;
      }
    } catch (e) {
      console.error('[UnifiedSearchEngine] Action failed:', e);
    }
  }

  /* ── Overlay UI ───────────────────────────────────────────────────────── */
  function renderTabs(counts) {
    return TAB_DEFS.filter(t => t.id === 'all' || (counts[t.id] || 0) > 0).map(t => {
      const active = _activeTab === t.id;
      const cnt = counts[t.id] || 0;
      return `<button type="button" class="use-tab${active ? ' active' : ''}" data-use-tab="${t.id}" role="tab" aria-selected="${active}">
        <span>${t.label}</span>
        ${cnt > 0 ? `<span class="use-tab-count">${cnt}</span>` : ''}
      </button>`;
    }).join('');
  }

  function renderIdleState() {
    const recent = getRecent();
    const suggestions = getSuggestions();
    const parts = [];
    if (recent.length) {
      parts.push(`
        <div class="use-section">
          <div class="use-section-head">
            <span>عمليات البحث الأخيرة</span>
            <button type="button" class="use-clear-btn" data-use-clear="1">مسح الكل</button>
          </div>
          <div class="use-chips">
            ${recent.map((q, i) => `
              <div class="use-chip-wrap">
                <button type="button" class="use-chip" data-use-query="${_escAttr(q)}">
                  ${ICONS.clock}<span>${_esc(q)}</span>
                </button>
                <button type="button" class="use-chip-del" data-use-del="${i}" aria-label="حذف">×</button>
              </div>`).join('')}
          </div>
        </div>`);
    }
    if (suggestions.length) {
      parts.push(`
        <div class="use-section">
          <div class="use-section-head"><span>مقترحات سريعة</span></div>
          <div class="use-chips">
            ${suggestions.map(q => `<button type="button" class="use-chip use-chip-suggest" data-use-query="${_escAttr(q)}">${_esc(q)}</button>`).join('')}
          </div>
        </div>`);
    }
    parts.push(`<div class="use-hint">ابحث في المنتجات، المتاجر، الخدمات، التصنيفات، المنتجات الرقمية، التأجير والعروض</div>`);
    return parts.join('');
  }

  function renderResultsHtml(res) {
    _lastFlatResults = res.items;
    _activeIndex = -1;

    const tabsEl = document.getElementById('use-tabs');
    if (tabsEl) {
      const hasAny = res.counts.all > 0;
      tabsEl.style.display = hasAny ? 'flex' : 'none';
      if (hasAny) tabsEl.innerHTML = renderTabs(res.counts);
    }

    if (!res.items.length) {
      const canResetTab = _activeTab !== 'all' && res.counts.all > 0;
      if (res.counts.all === 0 && res.normQuery.length >= 2) {
        clearTimeout(_zeroTimer);
        _zeroTimer = setTimeout(() => recordZeroResult(res.query, res.normQuery), ZERO_DEBOUNCE_MS);
      }
      return `
        <div class="use-empty">
          <div class="use-empty-icon">${ICONS.search}</div>
          <div class="use-empty-title">لا توجد نتائج مطابقة لـ «${_esc(res.query.trim())}»</div>
          <div class="use-empty-sub">جرّب كلمة أخرى، أو أرسل لنا طلب توفير هذا المنتج وسنبلغك عند إتاحته.</div>
          <div class="use-empty-actions">
            ${canResetTab ? `<button type="button" class="use-empty-btn secondary" data-use-tab="all">عرض كل النتائج (${res.counts.all})</button>` : ''}
            <button type="button" class="use-empty-btn" data-use-req-open="1">اطلب هذا المنتج</button>
          </div>
        </div>`;
    }

    const typeLabels = {};
    TAB_DEFS.forEach(t => { typeLabels[t.id] = t.label; });

    return res.items.map((item, idx) => {
      const thumb = item.image
        ? `<img src="${_escAttr(item.image)}" alt="" class="use-item-img" loading="lazy">`
        : `<span class="use-item-icon">${ICONS[item.type] || ICONS.search}</span>`;
      const zonePill = item.zoneLabel
        ? `<span class="use-zone-pill${item.outOfZone ? ' out' : ' local'}">${_esc(item.zoneLabel)}</span>`
        : '';
      const priceEl = item.price
        ? `<span class="use-item-price${item.isStartingFrom ? ' from' : ''}">${_esc(item.price)}</span>`
        : '';
      return `
        <div class="use-item" role="option" data-use-idx="${idx}" aria-selected="false">
          <div class="use-item-thumb">${thumb}</div>
          <div class="use-item-body">
            <div class="use-item-top">
              <span class="use-item-title">${highlightText(item.title, res.normQuery)}</span>
              ${priceEl}
            </div>
            <div class="use-item-meta">
              <span class="use-type-tag">${_esc(typeLabels[item.type] || '')}</span>
              ${item.subtitle ? `<span class="use-item-sub">${highlightText(item.subtitle, res.normQuery)}</span>` : ''}
              ${zonePill}
            </div>
          </div>
          <span class="use-item-arrow">${ICONS.arrowLeft}</span>
        </div>`;
    }).join('');
  }

  function updateActiveHighlight() {
    const items = document.querySelectorAll('#use-results .use-item');
    items.forEach((el, i) => {
      const active = i === _activeIndex;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', active ? 'true' : 'false');
      if (active) el.scrollIntoView({ block: 'nearest' });
    });
  }

  function runSearch(q) {
    _currentRawQuery = String(q ?? '');
    const box = document.getElementById('use-results');
    const clearBtn = document.getElementById('use-input-clear');
    if (clearBtn) clearBtn.style.visibility = _currentRawQuery.length ? 'visible' : 'hidden';
    if (!box) return;

    const trimmed = _currentRawQuery.trim();
    if (trimmed.length < 1) {
      const tabsEl = document.getElementById('use-tabs');
      if (tabsEl) tabsEl.style.display = 'none';
      _activeTab = 'all';
      _lastFlatResults = [];
      box.innerHTML = renderIdleState();
      return;
    }

    const res = search(trimmed, { tab: _activeTab });
    box.innerHTML = renderResultsHtml(res);
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
      return;
    }
    if (e.key === 'ArrowDown' && _lastFlatResults.length) {
      e.preventDefault();
      _activeIndex = (_activeIndex + 1) % _lastFlatResults.length;
      updateActiveHighlight();
    } else if (e.key === 'ArrowUp' && _lastFlatResults.length) {
      e.preventDefault();
      _activeIndex = (_activeIndex - 1 + _lastFlatResults.length) % _lastFlatResults.length;
      updateActiveHighlight();
    } else if (e.key === 'Enter' && _lastFlatResults.length) {
      const idx = _activeIndex >= 0 ? _activeIndex : 0;
      const picked = _lastFlatResults[idx];
      if (picked) {
        e.preventDefault();
        saveRecent(_currentRawQuery);
        executeAction(picked.action);
      }
    }
  }

  function renderRequestForm(prefillQuery) {
    const u = (typeof window.State !== 'undefined' && window.State && window.State.currentUser) ? window.State.currentUser : null;
    const phone = (u && u.phone) ? u.phone : '';
    return `
      <form class="use-req-form" id="use-req-form" autocomplete="off">
        <div class="use-req-head">
          <div class="use-req-title">طلب توفير منتج</div>
          <button type="button" class="use-req-back" data-use-req-back="1">رجوع</button>
        </div>
        <div class="use-req-sub">أخبرنا بالمنتج الذي تبحث عنه وسيتابع الفريق توفيره لك من أقرب مزوّد.</div>
        <label class="use-req-label">اسم المنتج *</label>
        <input type="text" id="use-req-name" class="use-req-input" required maxlength="120" value="${_escAttr(prefillQuery)}" placeholder="مثال: آيفون 15 برو أو كابل شاحن أصلي">
        <label class="use-req-label">ملاحظات أو كمية (اختياري)</label>
        <input type="text" id="use-req-note" class="use-req-input" maxlength="300" placeholder="اللون، المقاس، أو الكمية المطلوبة">
        <label class="use-req-label">رقم التواصل (اختياري)</label>
        <input type="tel" id="use-req-phone" class="use-req-input" maxlength="30" dir="ltr" value="${_escAttr(phone)}" placeholder="77xxxxxxx">
        <div id="use-req-err" class="use-req-err" style="display:none"></div>
        <div class="use-req-actions">
          <button type="submit" class="use-empty-btn">إرسال الطلب</button>
        </div>
      </form>`;
  }

  function _attachRequestFormHandlers() {
    const form = document.getElementById('use-req-form');
    if (!form) return;
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const nameEl = document.getElementById('use-req-name');
      const noteEl = document.getElementById('use-req-note');
      const phoneEl = document.getElementById('use-req-phone');
      const errEl = document.getElementById('use-req-err');
      const submitBtn = form.querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      const res = await submitProductRequest({
        name: nameEl ? nameEl.value : '',
        note: noteEl ? noteEl.value : '',
        phone: phoneEl ? phoneEl.value : ''
      });
      if (!res.ok) {
        if (errEl) { errEl.textContent = res.error; errEl.style.display = 'block'; }
        if (submitBtn) submitBtn.disabled = false;
        return;
      }
      const msg = res.synced
        ? 'تم إرسال طلب توفير المنتج بنجاح'
        : 'تم حفظ طلبك على هذا الجهاز — سجّل الدخول لإرساله مباشرة لفريق التوريد';
      if (typeof window.showToast === 'function') window.showToast(msg, res.synced ? 'success' : 'info');
      const box = document.getElementById('use-results');
      if (box) {
        const subText = res.synced
          ? `سُجّل طلب «${_esc(res.request.productName)}» لدى فريق التوريد، وسنعمل على إتاحته لك قريباً.`
          : `حُفظ طلب «${_esc(res.request.productName)}» محلياً على جهازك. سجّل دخولك لإيصاله مباشرةً لإدارة المنصة.`;
        box.innerHTML = `
          <div class="use-req-success">
            <div class="use-req-ok-title">${res.synced ? 'تم استلام طلبك بنجاح' : 'تم حفظ الطلب محلياً'}</div>
            <div class="use-req-ok-sub">${subText}</div>
            <button type="button" class="use-empty-btn secondary" data-use-req-back="1">العودة للبحث</button>
          </div>`;
      }
    });
  }

  function onOverlayClick(e) {
    const overlay = document.getElementById('ph18-search-overlay');
    if (!overlay) return;
    if (e.target === overlay) { closeSearch(); return; }

    if (e.target.closest('[data-use-req-open]')) {
      const box = document.getElementById('use-results');
      if (box) {
        box.innerHTML = renderRequestForm(_currentRawQuery.trim());
        _attachRequestFormHandlers();
        const nameEl = document.getElementById('use-req-name');
        if (nameEl) nameEl.focus();
      }
      return;
    }

    if (e.target.closest('[data-use-req-back]')) {
      runSearch(_currentRawQuery);
      return;
    }

    const tabBtn = e.target.closest('[data-use-tab]');
    if (tabBtn) {
      _activeTab = tabBtn.getAttribute('data-use-tab') || 'all';
      runSearch(_currentRawQuery);
      return;
    }

    const itemEl = e.target.closest('[data-use-idx]');
    if (itemEl) {
      const idx = parseInt(itemEl.getAttribute('data-use-idx'), 10);
      const picked = _lastFlatResults[idx];
      if (picked) {
        saveRecent(_currentRawQuery);
        executeAction(picked.action);
      }
      return;
    }

    const delBtn = e.target.closest('[data-use-del]');
    if (delBtn) {
      const idx = parseInt(delBtn.getAttribute('data-use-del'), 10);
      const rec = getRecent();
      if (rec[idx]) removeRecent(rec[idx]);
      runSearch('');
      return;
    }

    if (e.target.closest('[data-use-clear]')) {
      clearRecent();
      runSearch('');
      return;
    }

    const qBtn = e.target.closest('[data-use-query]');
    if (qBtn) {
      const val = qBtn.getAttribute('data-use-query') || '';
      const inp = document.getElementById('ph18-search-input');
      if (inp) {
        inp.value = val;
        inp.focus();
      }
      _activeTab = 'all';
      runSearch(val);
    }
  }

  function openSearch(initialQuery) {
    if (document.getElementById('ph18-search-overlay')) {
      const inp = document.getElementById('ph18-search-input');
      if (inp) inp.focus();
      return;
    }
    _activeTab = 'all';
    _activeIndex = -1;
    _currentRawQuery = '';

    const overlay = document.createElement('div');
    overlay.className = 'use-overlay';
    overlay.id = 'ph18-search-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'البحث الشامل في محجوز');
    overlay.innerHTML = `
      <div class="use-modal">
        <div class="use-bar">
          <span class="use-bar-icon">${ICONS.search}</span>
          <input id="ph18-search-input" class="use-input" type="search" placeholder="ابحث عن منتج، متجر، خدمة، أو تصنيف..." autocomplete="off" spellcheck="false">
          <button type="button" id="use-input-clear" class="use-input-clear" style="visibility:hidden" aria-label="مسح النص">مسح</button>
          <button type="button" class="use-close-btn" id="use-close-btn" aria-label="إغلاق">${ICONS.close}</button>
        </div>
        <div class="use-tabs" id="use-tabs" role="tablist" style="display:none"></div>
        <div class="use-results" id="use-results" role="listbox">${renderIdleState()}</div>
        <div class="use-footer">
          <span>اضغط <kbd>Esc</kbd> للإغلاق</span>
          <span>استخدم <kbd>↑</kbd> <kbd>↓</kbd> للتنقل و <kbd>Enter</kbd> للفتح</span>
        </div>
      </div>`;

    overlay.addEventListener('click', onOverlayClick);
    document.body.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    const inp = document.getElementById('ph18-search-input');
    const clearBtn = document.getElementById('use-input-clear');
    const closeBtn = document.getElementById('use-close-btn');

    if (closeBtn) closeBtn.addEventListener('click', closeSearch);
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (inp) { inp.value = ''; inp.focus(); }
        runSearch('');
      });
    }
    if (inp) {
      if (typeof initialQuery === 'string' && initialQuery.trim()) {
        inp.value = initialQuery;
        runSearch(initialQuery);
      }
      inp.focus();
      inp.addEventListener('input', () => {
        clearTimeout(_debounceTimer);
        _debounceTimer = setTimeout(() => runSearch(inp.value), DEBOUNCE_MS);
      });
    }
    document.addEventListener('keydown', onKeyDown);
  }

  function closeSearch() {
    clearTimeout(_debounceTimer);
    clearTimeout(_zeroTimer);
    const o = document.getElementById('ph18-search-overlay');
    if (o) o.remove();
    document.removeEventListener('keydown', onKeyDown);
    _lastFlatResults = [];
    _activeIndex = -1;
  }

  /* ── Admin Search Intelligence Panel (Phase 2 BI) ─────────────────────── */
  function _fmtDate(ts) {
    if (!ts) return '—';
    try { return new Date(ts).toLocaleDateString('ar-YE', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return '—'; }
  }

  async function _loadAdminCombinedData() {
    const zeroMap = {};
    getZeroResultsLocal().forEach(z => { zeroMap[z.key] = { ...z }; });
    const reqMap = {};
    getProductRequestsLocal().forEach(r => { reqMap[r.id] = { ...r }; });

    try {
      if (typeof window.db !== 'undefined' && window.db) {
        const [zSnap, rSnap] = await Promise.all([
          window.db.collection('search_analytics').orderBy('count', 'desc').limit(50).get().catch(() => null),
          window.db.collection('product_requests').orderBy('createdAt', 'desc').limit(50).get().catch(() => null)
        ]);
        if (zSnap && zSnap.docs) {
          zSnap.docs.forEach(d => {
            const data = d.data() || {};
            const key = d.id;
            const prev = zeroMap[key];
            if (!prev || (data.count || 0) >= (prev.count || 0)) {
              zeroMap[key] = { key, norm: data.norm || '', query: data.query || '', count: data.count || 1, lastAt: data.lastAt || 0, regionName: data.regionName || '' };
            }
          });
        }
        if (rSnap && rSnap.docs) {
          rSnap.docs.forEach(d => {
            const data = d.data() || {};
            reqMap[d.id] = { id: d.id, ...data };
          });
        }
      }
    } catch (e) {}

    const zeros = Object.values(zeroMap).sort((a, b) => (b.count || 0) - (a.count || 0));
    const requests = Object.values(reqMap).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    return { zeros, requests };
  }

  function _renderAdminPanelHtml(mountId, zeros, requests) {
    const totalZeroHits = zeros.reduce((s, z) => s + (Number(z.count) || 0), 0);
    const newReqCount = requests.filter(r => r.status === 'new' || !r.status).length;
    const topTerm = zeros.length ? zeros[0].query : '—';
    const statusMap = {
      new: { label: 'جديد', cls: 'warn' },
      reviewing: { label: 'قيد المراجعة', cls: 'info' },
      fulfilled: { label: 'تم التوفير', cls: 'ok' }
    };

    return `
      <div class="use-adm-panel">
        <div class="use-adm-head">
          <div>
            <h3>ذكاء البحث وفرص التوريد</h3>
            <p>تحليل الكلمات التي بحث عنها العملاء ولم يجدوا نتائج + طلبات المنتجات المباشرة.</p>
          </div>
          <button type="button" class="use-adm-refresh" data-use-adm-refresh="${_escAttr(mountId)}">تحديث</button>
        </div>

        <div class="use-adm-kpis">
          <div class="use-adm-kpi"><div class="use-adm-kpi-val">${totalZeroHits}</div><div class="use-adm-kpi-lbl">عمليات بحث بلا نتائج</div></div>
          <div class="use-adm-kpi"><div class="use-adm-kpi-val">${zeros.length}</div><div class="use-adm-kpi-lbl">كلمات فريدة مطلوبة</div></div>
          <div class="use-adm-kpi"><div class="use-adm-kpi-val">${newReqCount}</div><div class="use-adm-kpi-lbl">طلبات منتجات جديدة</div></div>
          <div class="use-adm-kpi"><div class="use-adm-kpi-val use-adm-kpi-txt">${_esc(topTerm)}</div><div class="use-adm-kpi-lbl">أكثر كلمة طلباً</div></div>
        </div>

        <div class="use-adm-grid">
          <div class="use-adm-card">
            <div class="use-adm-card-title">أكثر كلمات البحث بدون نتائج</div>
            ${zeros.length ? `
              <div class="use-adm-table-wrap">
                <table class="use-adm-table">
                  <thead><tr><th>الكلمة</th><th>المرات</th><th>المنطقة</th><th>آخر بحث</th><th></th></tr></thead>
                  <tbody>
                    ${zeros.slice(0, 20).map(z => `
                      <tr>
                        <td><strong>${_esc(z.query)}</strong></td>
                        <td><span class="use-adm-badge info">${Number(z.count) || 1}</span></td>
                        <td>${_esc(z.regionName || '—')}</td>
                        <td class="use-adm-muted">${_esc(_fmtDate(z.lastAt))}</td>
                        <td><button type="button" class="use-adm-del" data-use-adm-del-zero="${_escAttr(z.key)}" title="حذف">حذف</button></td>
                      </tr>`).join('')}
                  </tbody>
                </table>
              </div>` : `<div class="use-adm-empty">لا توجد عمليات بحث فاشلة مسجلة حتى الآن.</div>`}
          </div>

          <div class="use-adm-card">
            <div class="use-adm-card-title">طلبات المنتجات من العملاء</div>
            ${requests.length ? `
              <div class="use-adm-table-wrap">
                <table class="use-adm-table">
                  <thead><tr><th>المنتج</th><th>ملاحظات</th><th>التواصل</th><th>الحالة</th><th>إجراء</th></tr></thead>
                  <tbody>
                    ${requests.slice(0, 20).map(r => {
                      const st = statusMap[r.status] || statusMap.new;
                      return `
                        <tr>
                          <td><strong>${_esc(r.productName)}</strong><div class="use-adm-muted">${_esc(r.regionName || '')}</div></td>
                          <td>${_esc(r.note || '—')}</td>
                          <td dir="ltr">${_esc(r.phone || '—')}</td>
                          <td><span class="use-adm-badge ${st.cls}">${st.label}</span></td>
                          <td class="use-adm-acts">
                            <button type="button" data-use-req-st="reviewing" data-use-req-id="${_escAttr(r.id)}">مراجعة</button>
                            <button type="button" data-use-req-st="fulfilled" data-use-req-id="${_escAttr(r.id)}">تم التوفير</button>
                          </td>
                        </tr>`;
                    }).join('')}
                  </tbody>
                </table>
              </div>` : `<div class="use-adm-empty">لا توجد طلبات منتجات جديدة حالياً.</div>`}
          </div>
        </div>
      </div>`;
  }

  function renderAdminPanel(mountId) {
    const el = document.getElementById(mountId);
    if (!el) return;
    // Instant local render
    el.innerHTML = _renderAdminPanelHtml(mountId, getZeroResultsLocal(), getProductRequestsLocal());
    if (!el._useAdmBound) {
      el._useAdmBound = true;
      el.addEventListener('click', async (e) => {
        if (e.target.closest('[data-use-adm-refresh]')) {
          renderAdminPanel(mountId);
          return;
        }
        const delZero = e.target.closest('[data-use-adm-del-zero]');
        if (delZero) {
          await clearZeroResultItem(delZero.getAttribute('data-use-adm-del-zero'));
          renderAdminPanel(mountId);
          return;
        }
        const stBtn = e.target.closest('[data-use-req-st]');
        if (stBtn) {
          await updateRequestStatus(stBtn.getAttribute('data-use-req-id'), stBtn.getAttribute('data-use-req-st'));
          if (typeof window.showToast === 'function') window.showToast('تم تحديث حالة الطلب', 'success');
          renderAdminPanel(mountId);
        }
      });
    }
    // Async merge from Firestore
    _loadAdminCombinedData().then(({ zeros, requests }) => {
      const target = document.getElementById(mountId);
      if (target) target.innerHTML = _renderAdminPanelHtml(mountId, zeros, requests);
    }).catch(() => {});
  }

  /* Public API & Backward-Compatible Aliases */
  window.UnifiedSearchEngine = {
    normalizeArabic,
    tokenize,
    highlightText,
    search,
    matchesStoreQuery,
    open: openSearch,
    close: closeSearch,
    getRecent,
    clearRecent,
    recordZeroResult,
    getZeroResultsLocal,
    submitProductRequest,
    getProductRequestsLocal,
    updateRequestStatus,
    renderAdminPanel
  };
  window.ph18_openSearch = openSearch;
  window.ph18_closeSearch = closeSearch;
  window.ph18_runSearch = runSearch;
  window.ph8_openSearch = openSearch; // fixes mobile bottom nav bug in core.js
})();
