/* ═══════════════════════════════════════════════════════════════════════
   MAHJOOZ — MULTI-CURRENCY WALLET & EXCHANGE ENGINE (CurrencyEngine)
   النظام المركزي الموحد للعملات، المحافظ الفرعية متعددة العملات،
   والمصارفة الفورية داخل المحفظة مع تحكم كامل من الإدارة.
   ───────────────────────────────────────────────────────────────────────
   المعايير:
   • العملة الأساسية المرجعية: YER_NEW (ريال يمني جديد) — جميع الأرصدة
     القديمة تُرحّل تلقائياً ومنطقياً إليها مع توافق عكسي تام.
   • كل عملة جديدة تضيفها الإدارة (مثل AED، OMR، EUR، ...) تحصل فوراً
     وتلقائياً على جميع ميزات المنصة دون تعديل سطر كود واحد.
   • مزامنة خريطة ratesMap مسطّحة داخل app_settings/global لتمكين
     قواعد Firestore Security Rules من التحقق الرياضي الذري في O(1).
   • تنفيذ المصارفة عبر Firestore runTransaction ذري بالكامل مع قيد
     إيراد فرق الصرف/العمولة في ledger_entries وسجل currency_exchanges.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const BASE_CODE = 'YER_NEW';
  const SETTINGS_COL = 'app_settings';
  const SETTINGS_DOC = 'global';

  const DEFAULT_CURRENCIES = [
    {
      code: 'YER_NEW',
      name: 'ريال يمني جديد',
      nameEn: 'Yemeni Rial (New)',
      symbol: 'ر.ي جديد',
      flag: '🇾🇪',
      rateToBase: 1,
      decimals: 0,
      base: true,
      active: true,
      hidden: false,
      minRecharge: 100,
      minWithdraw: 500,
      sortOrder: 1,
    },
    {
      code: 'YER_OLD',
      name: 'ريال يمني قديم',
      nameEn: 'Yemeni Rial (Old)',
      symbol: 'ر.ي قديم',
      flag: '🇾🇪',
      rateToBase: 3,
      decimals: 0,
      base: false,
      active: true,
      hidden: false,
      minRecharge: 100,
      minWithdraw: 500,
      sortOrder: 2,
    },
    {
      code: 'SAR',
      name: 'ريال سعودي',
      nameEn: 'Saudi Riyal',
      symbol: 'ر.س',
      flag: '🇸🇦',
      rateToBase: 425,
      decimals: 2,
      base: false,
      active: true,
      hidden: false,
      minRecharge: 10,
      minWithdraw: 50,
      sortOrder: 3,
    },
    {
      code: 'USD',
      name: 'دولار أمريكي',
      nameEn: 'US Dollar',
      symbol: '$',
      flag: '🇺🇸',
      rateToBase: 1600,
      decimals: 2,
      base: false,
      active: true,
      hidden: false,
      minRecharge: 5,
      minWithdraw: 10,
      sortOrder: 4,
    },
  ];

  const DEFAULT_EXCHANGE_CONFIG = {
    exchangeEnabled: true,
    exchangeHidden: false,
    exchangeSpreadPercent: 0.5,   // هامش فرق الصرف لصالح المنصة (%)
    exchangeFeePercent: 0,        // عمولة إضافية ثابتة نسبةً (%)
    exchangeMinAmountBase: 100,   // الحد الأدنى للمصارفة معادلاً بالعملة الأساسية
    exchangeDailyLimitBase: 0,    // 0 = غير محدود
  };

  /* ── أدوات مساعدة آمنة ─────────────────────────────────── */
  function _esc(s) {
    if (typeof window.escHtml === 'function') return window.escHtml(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function _escAttr(s) {
    if (typeof window.escAttr === 'function') return window.escAttr(s);
    return _esc(s).replace(/'/g, '&#39;');
  }
  function _toast(msg, type) {
    if (typeof window.toast === 'function') window.toast(msg, type);
  }
  function _round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }
  function _round4(n) {
    return Math.round((Number(n) || 0) * 10000) / 10000;
  }

  function _normalizeCode(code) {
    const raw = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '');
    if (!raw || raw === 'YER') return BASE_CODE;
    return raw;
  }

  function _normalizeCurrencyItem(raw, fallbackIdx = 0) {
    if (!raw || typeof raw !== 'object') return null;
    let code = _normalizeCode(raw.code);
    // إصلاح تلقائي للخطأ التاريخي في البيانات القديمة: ريال سعودي كان مسجلاً برمز YER
    const nameStr = String(raw.name || '');
    const nameEnStr = String(raw.nameEn || '').toLowerCase();
    if (code === BASE_CODE && !raw.base && (nameStr.includes('سعودي') || nameEnStr.includes('saudi'))) {
      code = 'SAR';
    }
    if (code === BASE_CODE && !raw.base && (nameStr.includes('قديم') || nameEnStr.includes('old'))) {
      code = 'YER_OLD';
    }

    const rate = Number(raw.rateToBase ?? raw.rate ?? (code === BASE_CODE ? 1 : 0));
    const safeRate = (Number.isFinite(rate) && rate > 0) ? rate : 1;
    const isBase = code === BASE_CODE || raw.base === true;
    const decimals = raw.decimals != null
      ? Math.max(0, Math.min(4, Number(raw.decimals) || 0))
      : ((code === 'YER_NEW' || code === 'YER_OLD') ? 0 : 2);

    return {
      code,
      name: String(raw.name || code).trim(),
      nameEn: String(raw.nameEn || code).trim(),
      symbol: String(raw.symbol || code).trim(),
      flag: String(raw.flag || _guessFlag(code)).trim(),
      rateToBase: isBase ? 1 : safeRate,
      decimals,
      base: isBase,
      active: isBase ? true : raw.active !== false,
      hidden: isBase ? false : !!raw.hidden,
      minRecharge: Number(raw.minRecharge ?? (isBase ? 100 : 10)) || 0,
      minWithdraw: Number(raw.minWithdraw ?? (isBase ? 500 : 10)) || 0,
      sortOrder: Number(raw.sortOrder ?? (fallbackIdx + 1)) || (fallbackIdx + 1),
    };
  }

  function _guessFlag(code) {
    const map = {
      YER_NEW: '🇾🇪', YER_OLD: '🇾🇪', YER: '🇾🇪',
      SAR: '🇸🇦', USD: '🇺🇸', AED: '🇦🇪', EUR: '🇪🇺',
      GBP: '🇬🇧', KWD: '🇰🇼', QAR: '🇶🇦', OMR: '🇴🇲',
      BHD: '🇧🇭', JOD: '🇯🇴', EGP: '🇪🇬', TRY: '🇹🇷',
    };
    return map[code] || '🪙';
  }

  function _buildRatesMap(list) {
    const map = {};
    (list || []).forEach(c => {
      if (c && c.code && Number(c.rateToBase) > 0) {
        map[c.code] = Number(c.rateToBase);
      }
    });
    map[BASE_CODE] = 1;
    return map;
  }

  /* ── قراءة الإعدادات والعملات الموحدة ──────────────────── */
  function _rawSettings() {
    return (window.AppData && window.AppData.appSettings) || {};
  }

  function getAllCurrenciesNormalized() {
    const s = _rawSettings();
    const rawList = Array.isArray(s.currencies) && s.currencies.length ? s.currencies : DEFAULT_CURRENCIES;
    const seen = new Set();
    const normalized = [];

    // ضمان وجود العملات الأساسية الأربع إذا كانت البيانات قديمة ناقصة (مع الحفاظ على تعديلات المدير)
    rawList.forEach((item, idx) => {
      const c = _normalizeCurrencyItem(item, idx);
      if (!c || seen.has(c.code)) return;
      seen.add(c.code);
      normalized.push(c);
    });

    // إذا كان هناك ملف قديم لا يحتوي على YER_OLD أو YER_NEW أو SAR نضمن وجودها
    DEFAULT_CURRENCIES.forEach(def => {
      if (!seen.has(def.code)) {
        seen.add(def.code);
        normalized.push({ ...def });
      }
    });

    // ضمان وجود عملة أساس واحدة هي YER_NEW
    let hasBase = false;
    normalized.forEach(c => {
      if (c.code === BASE_CODE) { c.base = true; c.rateToBase = 1; c.active = true; c.hidden = false; hasBase = true; }
      else { c.base = false; }
    });
    if (!hasBase) normalized.unshift({ ...DEFAULT_CURRENCIES[0] });

    normalized.sort((a, b) => (a.sortOrder - b.sortOrder) || (a.base ? -1 : b.base ? 1 : 0));
    return normalized;
  }

  function getCurrencies(opts = {}) {
    const { includeInactive = false, includeHidden = false, forAdmin = false } = opts;
    let list = getAllCurrenciesNormalized();
    if (!forAdmin) {
      if (!includeInactive) list = list.filter(c => c.active !== false);
      if (!includeHidden) list = list.filter(c => !c.hidden);
    }
    return list;
  }

  function getBaseCurrency() {
    return getAllCurrenciesNormalized().find(c => c.code === BASE_CODE) || DEFAULT_CURRENCIES[0];
  }

  function getCurrency(code) {
    const norm = _normalizeCode(code);
    const list = getAllCurrenciesNormalized();
    return list.find(c => c.code === norm) || getBaseCurrency();
  }

  function getExchangeConfig() {
    const s = _rawSettings();
    return {
      exchangeEnabled: s.exchangeEnabled !== undefined ? !!s.exchangeEnabled : DEFAULT_EXCHANGE_CONFIG.exchangeEnabled,
      exchangeHidden: s.exchangeHidden !== undefined ? !!s.exchangeHidden : DEFAULT_EXCHANGE_CONFIG.exchangeHidden,
      exchangeSpreadPercent: s.exchangeSpreadPercent != null ? Math.max(0, Number(s.exchangeSpreadPercent) || 0) : DEFAULT_EXCHANGE_CONFIG.exchangeSpreadPercent,
      exchangeFeePercent: s.exchangeFeePercent != null ? Math.max(0, Number(s.exchangeFeePercent) || 0) : DEFAULT_EXCHANGE_CONFIG.exchangeFeePercent,
      exchangeMinAmountBase: s.exchangeMinAmountBase != null ? Math.max(0, Number(s.exchangeMinAmountBase) || 0) : DEFAULT_EXCHANGE_CONFIG.exchangeMinAmountBase,
      exchangeDailyLimitBase: s.exchangeDailyLimitBase != null ? Math.max(0, Number(s.exchangeDailyLimitBase) || 0) : DEFAULT_EXCHANGE_CONFIG.exchangeDailyLimitBase,
    };
  }

  function _isAdminUser() {
    const role = window.State?.currentUser?.role || '';
    return role === 'admin' || role === 'super_admin';
  }

  function isExchangeVisible() {
    if (_isAdminUser()) return true;
    const cfg = getExchangeConfig();
    if (cfg.exchangeHidden) return false;
    if (window.SV && typeof window.SV.isVisible === 'function') {
      if (!window.SV.isVisible('currency_exchange')) return false;
    }
    return true;
  }

  function isExchangeEnabled() {
    const cfg = getExchangeConfig();
    if (!cfg.exchangeEnabled) return false;
    if (window.SV && typeof window.SV.isAccessible === 'function' && !_isAdminUser()) {
      if (!window.SV.isAccessible('currency_exchange')) return false;
    }
    return getCurrencies().length >= 2;
  }

  function getExchangeMaintenanceMsg() {
    if (window.SV && typeof window.SV.isMaintenance === 'function' && window.SV.isMaintenance('currency_exchange')) {
      return window.SV.maintenanceMsg('currency_exchange');
    }
    return 'خدمة مصارفة العملات متوقفة مؤقتاً من قِبل الإدارة';
  }

  /* ── التنسيق والتحويل المرجعي ───────────────────────────── */
  function roundAmount(amount, code) {
    const n = Number(amount) || 0;
    const c = getCurrency(code);
    const factor = Math.pow(10, c.decimals === 0 ? 0 : 2);
    // داخلياً نحتفظ بدقة منزلتين عشريتين لتجنب أخطاء التقريب المحاسبي
    return Math.round(n * (c.decimals === 0 ? 100 : factor)) / (c.decimals === 0 ? 100 : factor);
  }

  function formatAmount(amount, code, opts = {}) {
    const n = Number(amount);
    if (!Number.isFinite(n)) return '—';
    const c = getCurrency(code);
    const maxDec = opts.decimals != null ? opts.decimals : c.decimals;
    const minDec = opts.fixed && maxDec > 0 ? maxDec : 0;
    const rounded = maxDec === 0 ? Math.round(n) : Math.round(n * Math.pow(10, maxDec)) / Math.pow(10, maxDec);
    const numStr = rounded.toLocaleString('en-US', {
      minimumFractionDigits: minDec,
      maximumFractionDigits: maxDec,
    });
    if (opts.noSymbol) return numStr;
    const sym = opts.shortSymbol ? c.code : c.symbol;
    return c.code === 'USD' ? `$${numStr}` : `${numStr} ${sym}`;
  }

  function badgeHtml(code) {
    const c = getCurrency(code);
    return `<span class="cur-code-badge" title="${_escAttr(c.name)}">${_esc(c.flag)} ${_esc(c.symbol)}</span>`;
  }

  /** تحويل مرجعي نقي بدون عمولة/هامش (للعرض الاسترشادي ومقارنة حدود التنبيه) */
  function convert(amount, fromCode, toCode) {
    const amt = Number(amount) || 0;
    const from = getCurrency(fromCode);
    const to = getCurrency(toCode);
    if (!from || !to || !from.rateToBase || !to.rateToBase) return 0;
    if (from.code === to.code) return _round2(amt);
    const baseVal = amt * from.rateToBase;
    return baseVal / to.rateToBase;
  }

  /** تحويل حد تنبيه (مثلاً 500 ر.ي جديد) إلى ما يعادله بأي عملة لحماية العمليات الكبيرة */
  function getThresholdInCurrency(baseThreshold, code) {
    const c = getCurrency(code);
    if (c.code === BASE_CODE) return Number(baseThreshold) || 0;
    const converted = convert(baseThreshold, BASE_CODE, c.code);
    return c.decimals === 0 ? Math.max(1, Math.round(converted)) : Math.max(0.01, _round2(converted));
  }

  /** حساب عرض سعر مصارفة تجاري كامل (مع هامش الربح والعمولة وإيراد المنصة) */
  function quoteExchange(amount, fromCode, toCode) {
    const amt = _round2(Number(amount) || 0);
    const from = getCurrency(fromCode);
    const to = getCurrency(toCode);
    const cfg = getExchangeConfig();

    if (!from || !to || from.code === to.code) {
      return { ok: false, error: 'اختر عملتين مختلفتين للمصارفة' };
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      return { ok: false, error: 'أدخل مبلغاً صحيحاً أكبر من الصفر' };
    }

    const baseGross = amt * from.rateToBase;
    const midRate = from.rateToBase / to.rateToBase;
    const rawOutput = baseGross / to.rateToBase;

    const totalMarkupPct = Math.max(0, Math.min(50, cfg.exchangeSpreadPercent + cfg.exchangeFeePercent));
    const spreadPct = cfg.exchangeSpreadPercent;
    const feePct = cfg.exchangeFeePercent;

    // حساب دقيق: نقتطع الهامش والعمولة من القيمة الأساسية ثم نحوّل للعملة المستهدفة
    const spreadInBase = _round2(baseGross * (spreadPct / 100));
    const feeInBase = _round2(baseGross * (feePct / 100));
    const totalFeeInBase = _round2(spreadInBase + feeInBase);
    const netBase = Math.max(0, baseGross - totalFeeInBase);
    // تقريب للأسفل لأقرب 0.01 (أو وحدة صحيحة للريال اليمني إذا decimals=0) لمنع أي زيادة حسابية عن السعر الرياضي
    const rawNetOut = netBase / to.rateToBase;
    const netOutput = to.decimals === 0
      ? Math.floor(rawNetOut)
      : Math.floor(rawNetOut * 100) / 100;
    const effectiveRate = amt > 0 ? _round4(netOutput / amt) : 0;

    return {
      ok: true,
      from,
      to,
      inputAmount: amt,
      baseGross: _round2(baseGross),
      midRate: _round4(midRate),
      rawOutput: _round2(rawOutput),
      spreadPercent: spreadPct,
      feePercent: feePct,
      totalMarkupPercent: _round2(totalMarkupPct),
      spreadInBase,
      feeInBase,
      totalFeeInBase,
      outputAmount: netOutput,
      effectiveRate,
      minAmountBase: cfg.exchangeMinAmountBase,
      meetsMin: baseGross >= cfg.exchangeMinAmountBase,
      minInFromCurrency: cfg.exchangeMinAmountBase > 0
        ? (from.decimals === 0
            ? Math.ceil(cfg.exchangeMinAmountBase / from.rateToBase)
            : Math.ceil((cfg.exchangeMinAmountBase / from.rateToBase) * 100) / 100)
        : 0,
      ratesSnapshot: { [from.code]: from.rateToBase, [to.code]: to.rateToBase },
    };
  }

  /* ── الوصول الموحد لأرصدة المحفظة (مع توافق كامل مع balance القديم) ── */
  function _resolveWalletDoc(walletOrUid) {
    if (!walletOrUid) return null;
    if (typeof walletOrUid === 'string') {
      return (window.AppData?.wallets && window.AppData.wallets[walletOrUid]) || null;
    }
    return walletOrUid;
  }

  function getWalletBalance(walletOrUid, code = BASE_CODE) {
    const w = _resolveWalletDoc(walletOrUid);
    if (!w) return 0;
    const norm = _normalizeCode(code);
    if (w.balances && typeof w.balances === 'object' && w.balances[norm] !== undefined) {
      const v = Number(w.balances[norm]);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    // الترحيل المنطقي التلقائي: أي رصيد قديم (balance) يُعامل كريال يمني جديد (YER_NEW)
    if (norm === BASE_CODE) {
      const v = Number(w.balance || 0);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    return 0;
  }

  function getWalletHeld(walletOrUid, code = BASE_CODE) {
    const w = _resolveWalletDoc(walletOrUid);
    if (!w) return 0;
    const norm = _normalizeCode(code);
    if (w.heldBalances && typeof w.heldBalances === 'object' && w.heldBalances[norm] !== undefined) {
      const v = Number(w.heldBalances[norm]);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    if (norm === BASE_CODE) {
      const v = Number(w.heldBalance || 0);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    return 0;
  }

  function getWalletCodOwed(walletOrUid, code = BASE_CODE) {
    const w = _resolveWalletDoc(walletOrUid);
    if (!w) return 0;
    const norm = _normalizeCode(code);
    if (w.codOwedByCurrency && typeof w.codOwedByCurrency === 'object' && w.codOwedByCurrency[norm] !== undefined) {
      const v = Number(w.codOwedByCurrency[norm]);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    if (norm === BASE_CODE) {
      const v = Number(w.codOwed || 0);
      return Number.isFinite(v) ? _round2(v) : 0;
    }
    return 0;
  }

  function getWalletAllBalances(walletOrUid, opts = {}) {
    const w = _resolveWalletDoc(walletOrUid);
    const list = getAllCurrenciesNormalized();
    const result = {};
    list.forEach(c => {
      result[c.code] = getWalletBalance(w, c.code);
    });
    // أي عملة إضافية مخزّنة في المحفظة ولم تعد في القائمة
    if (opts.includeOrphans && w?.balances && typeof w.balances === 'object') {
      Object.keys(w.balances).forEach(k => {
        if (result[k] === undefined) {
          const v = Number(w.balances[k]);
          if (Number.isFinite(v) && v > 0) result[k] = _round2(v);
        }
      });
    }
    return result;
  }

  function getTotalInBase(walletOrUid) {
    const bals = getWalletAllBalances(walletOrUid, { includeOrphans: true });
    let total = 0;
    Object.entries(bals).forEach(([code, amt]) => {
      if (amt > 0) total += convert(amt, code, BASE_CODE);
    });
    return _round2(total);
  }

  /** قائمة العملات التي يجب عرضها للمستخدم في محفظته (الظاهرة + أي عملة مخفية فيها رصيد > 0 حتى لا تختفي أمواله أبداً!) */
  function getUserVisibleCurrencies(walletOrUid) {
    const w = _resolveWalletDoc(walletOrUid);
    const all = getAllCurrenciesNormalized();
    return all.filter(c => {
      const bal = getWalletBalance(w, c.code);
      const held = getWalletHeld(w, c.code);
      if (bal > 0 || held > 0) return true;
      return !c.hidden && c.active !== false;
    });
  }

  /** تحديث الكاش المحلي للمحفظة بعد أي عملية */
  function syncLocalWallet(uid, code, nextBalance, extra = {}) {
    if (!uid) return;
    const norm = _normalizeCode(code);
    if (window.AppData?.wallets) {
      if (!window.AppData.wallets[uid]) {
        window.AppData.wallets[uid] = { uid, balance: 0, balances: { [BASE_CODE]: 0 } };
      }
      const w = window.AppData.wallets[uid];
      if (!w.balances || typeof w.balances !== 'object') {
        w.balances = { [BASE_CODE]: Number(w.balance || 0) };
      }
      w.balances[norm] = _round2(nextBalance);
      if (norm === BASE_CODE) w.balance = _round2(nextBalance);
      if (extra.heldBalance != null) {
        if (!w.heldBalances || typeof w.heldBalances !== 'object') w.heldBalances = { [BASE_CODE]: Number(w.heldBalance || 0) };
        w.heldBalances[norm] = _round2(extra.heldBalance);
        if (norm === BASE_CODE) w.heldBalance = _round2(extra.heldBalance);
      }
      if (extra.codOwed != null) {
        if (!w.codOwedByCurrency || typeof w.codOwedByCurrency !== 'object') w.codOwedByCurrency = { [BASE_CODE]: Number(w.codOwed || 0) };
        w.codOwedByCurrency[norm] = _round2(extra.codOwed);
        if (norm === BASE_CODE) w.codOwed = _round2(extra.codOwed);
      }
    }
    if (window.State?.currentUser?.uid === uid && norm === BASE_CODE) {
      window.State.walletBalance = _round2(nextBalance);
    }
  }

  /* ── ترحيل المحافظ القديمة إلى النظام متعدد العملات (YER_NEW) ── */
  async function migrateWalletIfNeeded(uid) {
    if (!uid || !window.db) return false;
    const ref = window.db.collection('wallets').doc(uid);
    const snap = await ref.get();
    if (!snap.exists) return false;
    const data = snap.data() || {};
    if (data.balances && typeof data.balances === 'object' && data.balances[BASE_CODE] !== undefined && data.migratedToMultiCurrency) {
      return false;
    }
    const legacyBal = _round2(Number(data.balance || 0));
    const legacyHeld = _round2(Number(data.heldBalance || 0));
    const legacyCod = _round2(Number(data.codOwed || 0));
    const nextBalances = { ...(data.balances || {}) };
    if (nextBalances[BASE_CODE] === undefined) nextBalances[BASE_CODE] = legacyBal;
    const nextHeld = { ...(data.heldBalances || {}) };
    if (nextHeld[BASE_CODE] === undefined && legacyHeld > 0) nextHeld[BASE_CODE] = legacyHeld;
    const nextCod = { ...(data.codOwedByCurrency || {}) };
    if (nextCod[BASE_CODE] === undefined && legacyCod > 0) nextCod[BASE_CODE] = legacyCod;

    await ref.set({
      balances: nextBalances,
      heldBalances: nextHeld,
      codOwedByCurrency: nextCod,
      balance: nextBalances[BASE_CODE],
      migratedToMultiCurrency: true,
      migratedAt: new Date().toISOString(),
    }, { merge: true });
    return true;
  }

  async function migrateAllWalletsToMultiCurrency() {
    if (!_isAdminUser()) { _toast('هذه العملية مخصصة للمدير العام فقط', 'error'); return 0; }
    if (!window.db) return 0;
    if (!confirm('سيتم ترحيل جميع المحافظ القديمة (حقل balance) إلى العملة الأساسية: ريال يمني جديد (YER_NEW) دون المساس بأي رصيد.\nهل تريد المتابعة؟')) return 0;

    if (typeof window.showLoader === 'function') window.showLoader('جاري ترحيل المحافظ إلى نظام العملات المتعددة...');
    try {
      const snap = await window.db.collection('wallets').get();
      let migrated = 0;
      const nowIso = new Date().toISOString();
      const batchSize = 400;
      let batch = window.db.batch();
      let ops = 0;

      for (const doc of snap.docs) {
        const d = doc.data() || {};
        if (d.migratedToMultiCurrency && d.balances && d.balances[BASE_CODE] !== undefined) continue;
        const legacyBal = _round2(Number(d.balance || 0));
        const legacyHeld = _round2(Number(d.heldBalance || 0));
        const legacyCod = _round2(Number(d.codOwed || 0));
        const balances = { ...(d.balances || {}) };
        if (balances[BASE_CODE] === undefined) balances[BASE_CODE] = legacyBal;
        const heldBalances = { ...(d.heldBalances || {}) };
        if (heldBalances[BASE_CODE] === undefined && legacyHeld > 0) heldBalances[BASE_CODE] = legacyHeld;
        const codOwedByCurrency = { ...(d.codOwedByCurrency || {}) };
        if (codOwedByCurrency[BASE_CODE] === undefined && legacyCod > 0) codOwedByCurrency[BASE_CODE] = legacyCod;

        batch.set(doc.ref, {
          balances,
          heldBalances,
          codOwedByCurrency,
          balance: balances[BASE_CODE],
          migratedToMultiCurrency: true,
          migratedAt: nowIso,
        }, { merge: true });
        migrated++;
        ops++;
        if (ops >= batchSize) {
          await batch.commit();
          batch = window.db.batch();
          ops = 0;
        }
      }
      if (ops > 0) await batch.commit();

      if (typeof window.loadAllData === 'function') await window.loadAllData();
      _toast(migrated > 0 ? `✅ تم ترحيل ${migrated} محفظة إلى YER_NEW بنجاح` : '✅ كافة المحافظ مرحّلة مسبقاً', 'success');
      if (typeof window.render === 'function') await window.render();
      return migrated;
    } catch (e) {
      console.error('[CurrencyEngine.migrateAll]', e);
      _toast('تعذر إكمال الترحيل: ' + (e?.message || ''), 'error');
      return 0;
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  /* ── حفظ إعدادات العملات والمصارفة (+ ratesMap لقواعد الأمان) ── */
  async function saveCurrencySettings(patch) {
    if (!window.db) { _toast('تعذر الاتصال بقاعدة البيانات', 'error'); return false; }
    const cur = _rawSettings();
    const mergedCurrencies = Array.isArray(patch.currencies)
      ? patch.currencies.map((c, i) => _normalizeCurrencyItem(c, i)).filter(Boolean)
      : getAllCurrenciesNormalized();
    const ratesMap = _buildRatesMap(mergedCurrencies);
    const next = {
      ...cur,
      ...patch,
      currencies: mergedCurrencies,
      ratesMap,
      currenciesUpdatedAt: new Date().toISOString(),
    };
    if (!window.AppData) window.AppData = {};
    window.AppData.appSettings = next;
    await window.db.collection(SETTINGS_COL).doc(SETTINGS_DOC).set(next, { merge: true });

    // مزامنة حالة إظهار/تعطيل المصارفة مع SV إن وُجد
    if (window.SV && typeof window.SV.set === 'function') {
      if (patch.exchangeHidden !== undefined) {
        // إذا أخفاه المدير نضبط SV أيضاً
        await window.SV.set('currency_exchange', !patch.exchangeHidden && (patch.exchangeEnabled !== undefined ? patch.exchangeEnabled : getExchangeConfig().exchangeEnabled)).catch(() => {});
      } else if (patch.exchangeEnabled !== undefined) {
        await window.SV.set('currency_exchange', patch.exchangeEnabled && !getExchangeConfig().exchangeHidden).catch(() => {});
      }
    }
    return true;
  }

  /* ── تنفيذ المصارفة داخل المحفظة (Atomic Firestore Transaction) ── */
  async function executeExchange({ amount, fromCode, toCode }) {
    const u = window.State?.currentUser;
    if (!u || !u.uid) { _toast('يرجى تسجيل الدخول أولاً', 'error'); return false; }
    if (!isExchangeEnabled()) {
      _toast(getExchangeMaintenanceMsg(), 'warning');
      return false;
    }

    const q = quoteExchange(amount, fromCode, toCode);
    if (!q.ok) { _toast(q.error, 'error'); return false; }
    if (!q.from.active || q.from.hidden) { _toast(`عملة ${q.from.name} غير متاحة للمصارفة حالياً`, 'error'); return false; }
    if (!q.to.active || q.to.hidden) { _toast(`عملة ${q.to.name} غير متاحة للمصارفة حالياً`, 'error'); return false; }
    if (!q.meetsMin) {
      _toast(`الحد الأدنى للمصارفة هو ${formatAmount(q.minInFromCurrency, q.from.code)}`, 'error');
      return false;
    }
    if (q.outputAmount <= 0) {
      _toast('المبلغ صغير جداً بعد احتساب سعر الصرف والهامش', 'error');
      return false;
    }

    const cfg = getExchangeConfig();
    // التحقق من الحد اليومي للمصارفة (إن كان مفعّلاً من الإدارة)
    if (cfg.exchangeDailyLimitBase > 0 && window.db) {
      try {
        const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
        const snap = await window.db.collection('currency_exchanges')
          .where('uid', '==', u.uid)
          .get();
        let todayBase = 0;
        snap.docs.forEach(d => {
          const x = d.data();
          const ts = x.createdAt?.toDate ? x.createdAt.toDate() : new Date(x.createdAt || 0);
          if (ts >= dayStart) todayBase += Number(x.baseGross || 0);
        });
        if (todayBase + q.baseGross > cfg.exchangeDailyLimitBase) {
          const remBase = Math.max(0, cfg.exchangeDailyLimitBase - todayBase);
          _toast(`تجاوزت الحد اليومي للمصارفة. المتبقي لك اليوم: ${formatAmount(remBase, BASE_CODE)}`, 'error');
          return false;
        }
      } catch (_) {}
    }

    const btn = document.getElementById('ce-submit-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري تنفيذ المصارفة...'; }

    const nowIso = new Date().toISOString();
    const exchangeId = 'EX-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

    try {
      let nextFromBal = 0, nextToBal = 0;
      let prevFromBal = 0, prevToBal = 0;

      await window.db.runTransaction(async tx => {
        const wRef = window.db.collection('wallets').doc(u.uid);
        const sRef = window.db.collection(SETTINGS_COL).doc(SETTINGS_DOC);
        const [wSnap, sSnap] = await Promise.all([tx.get(wRef), tx.get(sRef)]);

        // التحقق من أحدث سعر صرف وإعدادات من السيرفر قبل التنفيذ
        const liveSettings = sSnap.exists ? sSnap.data() : {};
        if (liveSettings.exchangeEnabled === false) {
          throw new Error('EXCHANGE_DISABLED');
        }
        const liveRates = liveSettings.ratesMap || _buildRatesMap(getAllCurrenciesNormalized());
        const liveFromRate = Number(liveRates[q.from.code] ?? q.from.rateToBase);
        const liveToRate = Number(liveRates[q.to.code] ?? q.to.rateToBase);
        if (Math.abs(liveFromRate - q.from.rateToBase) > 0.0001 || Math.abs(liveToRate - q.to.rateToBase) > 0.0001) {
          throw new Error('RATE_CHANGED');
        }

        const wData = wSnap.exists ? wSnap.data() : { balance: 0, balances: { [BASE_CODE]: 0 } };
        const balances = { ...(wData.balances || {}) };
        if (balances[BASE_CODE] === undefined) balances[BASE_CODE] = _round2(Number(wData.balance || 0));

        prevFromBal = _round2(Number(balances[q.from.code] || 0));
        prevToBal = _round2(Number(balances[q.to.code] || 0));

        if (prevFromBal < q.inputAmount) {
          throw new Error(`INSUFFICIENT:${prevFromBal}`);
        }

        nextFromBal = _round2(prevFromBal - q.inputAmount);
        nextToBal = _round2(prevToBal + q.outputAmount);
        balances[q.from.code] = nextFromBal;
        balances[q.to.code] = nextToBal;

        const wUpdate = {
          uid: u.uid,
          balances,
          balance: _round2(Number(balances[BASE_CODE] || 0)),
          updatedAt: nowIso,
          lastOp: {
            type: 'exchange',
            fromCode: q.from.code,
            toCode: q.to.code,
            fromAmount: q.inputAmount,
            toAmount: q.outputAmount,
            exchangeId,
            at: nowIso,
          },
        };
        tx.set(wRef, wUpdate, { merge: true });

        // قيد خصم العملة المصدر
        const txOutRef = window.db.collection('transactions').doc();
        tx.set(txOutRef, {
          uid: u.uid,
          type: 'debit',
          subType: 'exchange_out',
          currency: q.from.code,
          amount: q.inputAmount,
          balanceBefore: prevFromBal,
          balanceAfter: nextFromBal,
          note: `مصارفة #${exchangeId}: تحويل إلى ${q.to.name} (${formatAmount(q.outputAmount, q.to.code)})`,
          exchangeId,
          orderId: exchangeId,
          createdAt: nowIso,
        });

        // قيد إضافة العملة المستهدفة
        const txInRef = window.db.collection('transactions').doc();
        tx.set(txInRef, {
          uid: u.uid,
          type: 'credit',
          subType: 'exchange_in',
          currency: q.to.code,
          amount: q.outputAmount,
          balanceBefore: prevToBal,
          balanceAfter: nextToBal,
          note: `مصارفة #${exchangeId}: استلام من ${q.from.name} (${formatAmount(q.inputAmount, q.from.code)})`,
          exchangeId,
          orderId: exchangeId,
          createdAt: nowIso,
        });

        // سجل المصارفة الدائم (غير قابل للتعديل أو الحذف)
        const exRef = window.db.collection('currency_exchanges').doc(exchangeId);
        tx.set(exRef, {
          exchangeId,
          uid: u.uid,
          userName: u.name || u.displayName || u.email || 'مستخدم',
          fromCode: q.from.code,
          toCode: q.to.code,
          fromAmount: q.inputAmount,
          toAmount: q.outputAmount,
          midRate: q.midRate,
          effectiveRate: q.effectiveRate,
          spreadPercent: q.spreadPercent,
          feePercent: q.feePercent,
          spreadInBase: q.spreadInBase,
          feeInBase: q.feeInBase,
          totalFeeInBase: q.totalFeeInBase,
          baseGross: q.baseGross,
          ratesSnapshot: q.ratesSnapshot,
          status: 'completed',
          createdAt: nowIso,
        });
      });

      // قيد إيراد فرق الصرف/العمولة في دفتر القيود (إن وُجد هامش ربح)
      if (q.totalFeeInBase > 0 && window.db) {
        try {
          await window.db.collection('ledger_entries').doc('fx_' + exchangeId).set({
            entryType: 'fx_exchange_revenue',
            status: 'settled',
            exchangeId,
            uid: u.uid,
            currency: BASE_CODE,
            fromCode: q.from.code,
            toCode: q.to.code,
            fromAmount: q.inputAmount,
            toAmount: q.outputAmount,
            gross: q.baseGross,
            amount: q.totalFeeInBase,
            platformNetOperating: q.totalFeeInBase,
            createdAt: nowIso,
          });
        } catch (_) {}
      }

      syncLocalWallet(u.uid, q.from.code, nextFromBal);
      syncLocalWallet(u.uid, q.to.code, nextToBal);
      window._forceDataReload = true;

      if (typeof window.closeModal === 'function') window.closeModal();
      _toast(`✅ تمت المصارفة بنجاح: ${formatAmount(q.inputAmount, q.from.code)} ← ${formatAmount(q.outputAmount, q.to.code)}`, 'success');
      if (typeof window.refreshWalletBalanceUI === 'function') window.refreshWalletBalanceUI();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      const msg = String(e?.message || '');
      if (msg === 'EXCHANGE_DISABLED') {
        _toast('تم إيقاف خدمة المصارفة من قِبل الإدارة للتو', 'warning');
      } else if (msg === 'RATE_CHANGED') {
        _toast('⚠️ تم تحديث أسعار الصرف للتو — يرجى إعادة مراجعة المبلغ والتأكيد', 'warning');
        if (typeof window.loadAllData === 'function') await window.loadAllData();
        openExchangeModal(q.from.code, q.to.code);
      } else if (msg.startsWith('INSUFFICIENT:')) {
        const av = Number(msg.split(':')[1] || 0);
        _toast(`رصيدك غير كافٍ في ${q.from.name}. المتاح: ${formatAmount(av, q.from.code)}`, 'error');
      } else {
        console.error('[CurrencyEngine.executeExchange]', e);
        _toast('تعذر إتمام المصارفة: ' + msg, 'error');
      }
      if (btn) { btn.disabled = false; btn.textContent = '💱 تأكيد وتنفيذ المصارفة'; }
      return false;
    }
  }

  /* ── واجهة مصارفة العملات للعميل والشريك ────────────────── */
  function openExchangeModal(preFrom = BASE_CODE, preTo = 'SAR') {
    const u = window.State?.currentUser;
    if (!u || !u.uid) { _toast('يرجى تسجيل الدخول أولاً', 'error'); return; }
    if (!isExchangeVisible() || !isExchangeEnabled()) {
      _toast(getExchangeMaintenanceMsg(), 'warning');
      return;
    }

    const currencies = getCurrencies({ includeInactive: false, includeHidden: false });
    if (currencies.length < 2) {
      _toast('يلزم وجود عملتين فعّالتين على الأقل لإجراء المصارفة', 'warning');
      return;
    }

    const w = window.AppData?.wallets?.[u.uid] || {};
    let from = currencies.find(c => c.code === _normalizeCode(preFrom)) || currencies[0];
    let to = currencies.find(c => c.code === _normalizeCode(preTo) && c.code !== from.code)
      || currencies.find(c => c.code !== from.code);

    const cfg = getExchangeConfig();
    const optsHtml = (selectedCode) => currencies.map(c => {
      const bal = getWalletBalance(w, c.code);
      return `<option value="${_escAttr(c.code)}" ${c.code === selectedCode ? 'selected' : ''}>
        ${_esc(c.flag)} ${_esc(c.name)} (${formatAmount(bal, c.code)})
      </option>`;
    }).join('');

    window.openModal(`
      <div class="modal-header">
        <h2 class="modal-title">💱 مصارفة العملات داخل المحفظة</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div style="font-family:'Cairo',sans-serif">
        <div style="background:rgba(6,182,212,0.08);border:1px solid rgba(6,182,212,0.28);border-radius:12px;padding:12px 14px;margin-bottom:14px;font-size:12.5px;color:var(--text-secondary)">
          حوّل رصيدك فورياً بين محافظك الفرعية بسعر الصرف المعتمد من الإدارة.
          ${(cfg.exchangeSpreadPercent + cfg.exchangeFeePercent) > 0
            ? `<span style="display:block;margin-top:4px;color:var(--text)">هامش/رسوم المصارفة: <strong>${_round2(cfg.exchangeSpreadPercent + cfg.exchangeFeePercent)}%</strong> (تُحتسب بشفافية ضمن المعاينة أدناه)</span>`
            : `<span style="display:block;margin-top:4px;color:#10b981;font-weight:700">🎉 بدون رسوم مصارفة حالياً</span>`}
        </div>

        <div class="form-group" style="margin-bottom:10px">
          <label class="form-label">من عملة (الخصم)</label>
          <select class="form-control" id="ce-from" onchange="CurrencyEngine._updateExchangePreview()">
            ${optsHtml(from.code)}
          </select>
          <div style="display:flex;justify-content:space-between;font-size:11.5px;color:var(--text-muted);margin-top:4px">
            <span id="ce-from-avail">المتاح: ${formatAmount(getWalletBalance(w, from.code), from.code)}</span>
            <button type="button" onclick="CurrencyEngine._fillMaxExchange()" style="background:none;border:none;color:var(--primary);cursor:pointer;font-weight:800;font-family:'Cairo',sans-serif;font-size:11.5px;padding:0">استخدام كامل الرصيد</button>
          </div>
        </div>

        <div style="text-align:center;margin:6px 0">
          <button type="button" class="btn btn-sm btn-secondary" onclick="CurrencyEngine._swapExchangeCurrencies()" style="border-radius:99px;padding:6px 16px">⇅ عكس العملتين</button>
        </div>

        <div class="form-group" style="margin-bottom:12px">
          <label class="form-label">إلى عملة (الاستلام)</label>
          <select class="form-control" id="ce-to" onchange="CurrencyEngine._updateExchangePreview()">
            ${optsHtml(to.code)}
          </select>
        </div>

        <div class="form-group" style="margin-bottom:14px">
          <label class="form-label">المبلغ المراد تحويله</label>
          <input class="form-control" id="ce-amount" type="number" min="0" step="any" placeholder="0" oninput="CurrencyEngine._updateExchangePreview()" style="font-size:18px;font-weight:800;text-align:center">
        </div>

        <div id="ce-quote-box" style="background:var(--surface2,rgba(255,255,255,0.03));border:1.5px solid var(--border);border-radius:12px;padding:14px;margin-bottom:16px;font-size:13px">
          <div style="text-align:center;color:var(--text-muted)">أدخل المبلغ لمعاينة سعر الصرف وصافي الاستلام</div>
        </div>

        <button class="btn btn-primary btn-block btn-lg" id="ce-submit-btn" onclick="CurrencyEngine._submitExchangeModal()" disabled>
          💱 تأكيد وتنفيذ المصارفة
        </button>
      </div>
    `);

    setTimeout(() => _updateExchangePreview(), 30);
  }

  function _swapExchangeCurrencies() {
    const f = document.getElementById('ce-from');
    const t = document.getElementById('ce-to');
    if (!f || !t) return;
    const tmp = f.value;
    f.value = t.value;
    t.value = tmp;
    _updateExchangePreview();
  }

  function _fillMaxExchange() {
    const u = window.State?.currentUser;
    const f = document.getElementById('ce-from');
    const a = document.getElementById('ce-amount');
    if (!u || !f || !a) return;
    const bal = getWalletBalance(u.uid, f.value);
    a.value = bal > 0 ? bal : '';
    _updateExchangePreview();
  }

  function _updateExchangePreview() {
    const u = window.State?.currentUser;
    const fEl = document.getElementById('ce-from');
    const tEl = document.getElementById('ce-to');
    const aEl = document.getElementById('ce-amount');
    const availEl = document.getElementById('ce-from-avail');
    const box = document.getElementById('ce-quote-box');
    const btn = document.getElementById('ce-submit-btn');
    if (!fEl || !tEl || !box) return;

    const fromCode = fEl.value;
    const toCode = tEl.value;
    const avail = getWalletBalance(u?.uid, fromCode);
    if (availEl) availEl.textContent = `المتاح: ${formatAmount(avail, fromCode)}`;

    const amt = parseFloat(aEl?.value || '0');
    if (fromCode === toCode) {
      box.innerHTML = `<div style="color:#f59e0b;text-align:center;font-weight:700">⚠️ اختر عملتين مختلفتين لإجراء المصارفة</div>`;
      if (btn) btn.disabled = true;
      return;
    }
    if (!amt || amt <= 0) {
      const fCur = getCurrency(fromCode);
      const tCur = getCurrency(toCode);
      const oneRate = _round4(convert(1, fromCode, toCode));
      box.innerHTML = `<div style="text-align:center;color:var(--text-muted)">
        السعر المرجعي: <strong>1 ${_esc(fCur.symbol)} ≈ ${oneRate} ${_esc(tCur.symbol)}</strong>
      </div>`;
      if (btn) btn.disabled = true;
      return;
    }

    const q = quoteExchange(amt, fromCode, toCode);
    if (!q.ok) {
      box.innerHTML = `<div style="color:#ef4444;text-align:center;font-weight:700">${_esc(q.error)}</div>`;
      if (btn) btn.disabled = true;
      return;
    }

    const insufficient = amt > avail;
    const belowMin = !q.meetsMin;
    const zeroOut = q.outputAmount <= 0;

    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:6px">
        <span style="color:var(--text-muted)">المبلغ المحوّل:</span>
        <strong>${formatAmount(q.inputAmount, q.from.code)}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;margin-bottom:6px">
        <span style="color:var(--text-muted)">السعر المرجعي:</span>
        <span>1 ${_esc(q.from.symbol)} = ${q.midRate} ${_esc(q.to.symbol)}</span>
      </div>
      ${q.totalMarkupPercent > 0 ? `
        <div style="display:flex;justify-content:space-between;margin-bottom:6px">
          <span style="color:var(--text-muted)">هامش ورسوم الصرف (${q.totalMarkupPercent}%):</span>
          <span style="color:#f59e0b">≈ ${formatAmount(q.totalFeeInBase, BASE_CODE)}</span>
        </div>
      ` : ''}
      <div style="border-top:1px dashed var(--border);margin:8px 0"></div>
      <div style="display:flex;justify-content:space-between;align-items:center">
        <span style="font-weight:700">ستستلم في محفظتك (${_esc(q.to.name)}):</span>
        <strong style="font-size:20px;color:#10b981">${formatAmount(q.outputAmount, q.to.code)}</strong>
      </div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:6px;text-align:center">
        السعر الصافي الفعلي: 1 ${_esc(q.from.symbol)} = ${q.effectiveRate} ${_esc(q.to.symbol)}
      </div>
      ${insufficient ? `<div style="margin-top:8px;color:#ef4444;font-size:12px;font-weight:700;text-align:center">❌ رصيدك غير كافٍ (المتاح: ${formatAmount(avail, q.from.code)})</div>` : ''}
      ${!insufficient && belowMin ? `<div style="margin-top:8px;color:#f59e0b;font-size:12px;font-weight:700;text-align:center">⚠️ الحد الأدنى للمصارفة: ${formatAmount(q.minInFromCurrency, q.from.code)}</div>` : ''}
      ${!insufficient && !belowMin && zeroOut ? `<div style="margin-top:8px;color:#ef4444;font-size:12px;font-weight:700;text-align:center">❌ المبلغ أصغر من وحدة الاستلام</div>` : ''}
    `;
    if (btn) btn.disabled = insufficient || belowMin || zeroOut;
  }

  async function _submitExchangeModal() {
    const fromCode = document.getElementById('ce-from')?.value;
    const toCode = document.getElementById('ce-to')?.value;
    const amount = parseFloat(document.getElementById('ce-amount')?.value || '0');
    await executeExchange({ amount, fromCode, toCode });
  }

  /* ── واجهة إدارة العملات والمصارفة في لوحة المدير ──────── */
  function renderAdminCurrencySettings() {
    const cs = getAllCurrenciesNormalized();
    const cfg = getExchangeConfig();

    return `
      <div class="settings-card" id="admin-currency-settings-card" style="max-width:960px;margin-bottom:20px;border:1.5px solid rgba(6,182,212,0.35);background:rgba(6,182,212,0.03)">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:14px">
          <div style="display:flex;align-items:center;gap:12px">
            <div style="width:42px;height:42px;border-radius:12px;background:rgba(6,182,212,0.16);display:flex;align-items:center;justify-content:center;font-size:22px">💱</div>
            <div>
              <h3 style="margin:0 0 2px;font-size:16px">إدارة العملات والمحافظ متعددة العملات</h3>
              <p style="margin:0;color:var(--text-secondary);font-size:12.5px">العملة الأساسية المرجعية: <strong>ريال يمني جديد (YER_NEW)</strong>. كل عملة تضيفها تحصل تلقائياً على جميع ميزات المحفظة والإيداع والسحب والمصارفة.</p>
            </div>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" onclick="CurrencyEngine.migrateAllWalletsToMultiCurrency()">
            🔄 ترحيل المحافظ القديمة إلى YER_NEW
          </button>
        </div>

        <div class="table-wrap" style="margin-bottom:14px">
          <table class="admin-table" id="ce-admin-cur-table">
            <thead>
              <tr>
                <th>الرمز / العلم</th>
                <th>الاسم بالعربي</th>
                <th>الرمز الظاهر</th>
                <th>سعر الصرف (مقابل 1 وحدة = ? ر.ي جديد)</th>
                <th>منازل</th>
                <th>حد الشحن / السحب</th>
                <th>الحالة / الإخفاء</th>
                <th>حذف</th>
              </tr>
            </thead>
            <tbody>
              ${cs.map((c, i) => `
                <tr data-cur-idx="${i}" data-cur-code="${_escAttr(c.code)}">
                  <td style="white-space:nowrap">
                    <input class="form-control" data-f="flag" value="${_escAttr(c.flag)}" style="width:46px;text-align:center;display:inline-block;padding:4px">
                    <b style="font-family:monospace;margin-right:4px">${_esc(c.code)}</b>
                    ${c.base ? `<span class="badge badge-gold" style="display:block;margin-top:4px;font-size:10px">الأساس</span>` : ''}
                  </td>
                  <td><input class="form-control" data-f="name" value="${_escAttr(c.name)}" style="min-width:130px"></td>
                  <td><input class="form-control" data-f="symbol" value="${_escAttr(c.symbol)}" style="width:90px"></td>
                  <td>
                    <input class="form-control" data-f="rateToBase" type="number" step="0.0001" min="0.0001"
                      value="${c.rateToBase}" ${c.base ? 'disabled' : ''} style="width:120px;font-weight:700">
                  </td>
                  <td>
                    <input class="form-control" data-f="decimals" type="number" min="0" max="4"
                      value="${c.decimals}" style="width:60px;text-align:center">
                  </td>
                  <td>
                    <div style="display:flex;gap:4px">
                      <input class="form-control" data-f="minRecharge" type="number" min="0" value="${c.minRecharge}" title="الحد الأدنى للشحن" style="width:68px">
                      <input class="form-control" data-f="minWithdraw" type="number" min="0" value="${c.minWithdraw}" title="الحد الأدنى للسحب" style="width:68px">
                    </div>
                  </td>
                  <td style="white-space:nowrap;font-size:12px">
                    ${c.base ? '<span class="badge badge-teal">✅ دائماً مفعّلة</span>' : `
                      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;margin-bottom:4px">
                        <input type="checkbox" data-f="active" ${c.active !== false ? 'checked' : ''}> مفعّلة
                      </label>
                      <label style="display:flex;align-items:center;gap:4px;cursor:pointer;color:var(--text-muted)">
                        <input type="checkbox" data-f="hidden" ${c.hidden ? 'checked' : ''}> مخفية
                      </label>
                    `}
                  </td>
                  <td>
                    ${c.base ? '—' : `<button type="button" class="btn btn-sm btn-danger" onclick="CurrencyEngine._adminRemoveCurrency('${_escAttr(c.code)}')">🗑️</button>`}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>

        <button type="button" class="btn btn-primary" onclick="CurrencyEngine._adminSaveCurrencies()">💾 حفظ تعديلات العملات وأسعار الصرف</button>

        <!-- إضافة عملة جديدة -->
        <div style="margin-top:18px;padding-top:14px;border-top:1px dashed var(--border)">
          <h4 style="margin:0 0 10px;font-size:14px">➕ إضافة عملة جديدة (مثل: درهم إماراتي AED، ريال عماني OMR، يورو EUR)</h4>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;align-items:end">
            <div>
              <label class="form-label" style="font-size:11px">الرمز الدولي *</label>
              <input class="form-control" id="ce-new-code" placeholder="AED" maxlength="8" style="text-transform:uppercase;font-family:monospace">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">اسم العملة *</label>
              <input class="form-control" id="ce-new-name" placeholder="درهم إماراتي">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">رمز العرض</label>
              <input class="form-control" id="ce-new-symbol" placeholder="د.إ">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">العلم (إيموجي)</label>
              <input class="form-control" id="ce-new-flag" placeholder="🇦🇪" value="">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">السعر مقابل ر.ي جديد *</label>
              <input class="form-control" id="ce-new-rate" type="number" step="0.0001" min="0.0001" placeholder="435">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">منازل عشرية</label>
              <input class="form-control" id="ce-new-dec" type="number" min="0" max="4" value="2">
            </div>
            <button type="button" class="btn btn-success" onclick="CurrencyEngine._adminAddCurrency()">➕ إضافة العملة</button>
          </div>
          <p style="font-size:11.5px;color:var(--text-muted);margin:8px 0 0">
            💡 بمجرد الإضافة، تظهر العملة تلقائياً في: محافظ المستخدمين، الحسابات البنكية، شحن المحفظة، طلبات السحب، المصارفة، سجل المعاملات، ولوحة تدقيق المحافظ.
          </p>
        </div>

        <!-- التحكم في نظام المصارفة -->
        <div style="margin-top:20px;padding:16px;border-radius:14px;background:var(--surface2,rgba(255,255,255,0.03));border:1.5px solid rgba(124,58,237,0.3)">
          <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:12px">
            <div>
              <h4 style="margin:0 0 2px;font-size:15px">🔁 التحكم في نظام مصارفة العملات داخل المحفظة</h4>
              <p style="margin:0;font-size:12px;color:var(--text-muted)">يمكنك إيقاف النظام مؤقتاً أو إخفاؤه كلياً عن العملاء، وضبط هامش الربح والحدود.</p>
            </div>
            <div style="display:flex;gap:14px;flex-wrap:wrap">
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:700;font-size:13px">
                <input type="checkbox" id="ce-ex-enabled" ${cfg.exchangeEnabled ? 'checked' : ''}> ✅ تفعيل المصارفة
              </label>
              <label style="display:flex;align-items:center;gap:6px;cursor:pointer;font-weight:700;font-size:13px;color:var(--text-muted)">
                <input type="checkbox" id="ce-ex-hidden" ${cfg.exchangeHidden ? 'checked' : ''}> 🙈 إخفاء من الواجهة
              </label>
            </div>
          </div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-bottom:12px">
            <div>
              <label class="form-label" style="font-size:11.5px">هامش فرق الصرف (%)</label>
              <input class="form-control" id="ce-ex-spread" type="number" step="0.1" min="0" max="30" value="${cfg.exchangeSpreadPercent}">
            </div>
            <div>
              <label class="form-label" style="font-size:11.5px">عمولة إضافية (%)</label>
              <input class="form-control" id="ce-ex-fee" type="number" step="0.1" min="0" max="20" value="${cfg.exchangeFeePercent}">
            </div>
            <div>
              <label class="form-label" style="font-size:11.5px">الحد الأدنى (ر.ي جديد)</label>
              <input class="form-control" id="ce-ex-min" type="number" min="0" value="${cfg.exchangeMinAmountBase}">
            </div>
            <div>
              <label class="form-label" style="font-size:11.5px">الحد اليومي للمستخدم (0 = بلا حد)</label>
              <input class="form-control" id="ce-ex-daily" type="number" min="0" value="${cfg.exchangeDailyLimitBase}">
            </div>
          </div>

          <button type="button" class="btn btn-primary" style="background:linear-gradient(135deg,#7c3aed,#5b21b6);border:none" onclick="CurrencyEngine._adminSaveExchangeConfig()">
            💾 حفظ إعدادات نظام المصارفة
          </button>
        </div>
      </div>
    `;
  }

  async function _adminSaveCurrencies() {
    const table = document.getElementById('ce-admin-cur-table');
    if (!table) return;
    const cs = getAllCurrenciesNormalized();
    const updated = cs.map(c => ({ ...c }));

    table.querySelectorAll('tbody tr').forEach(tr => {
      const idx = Number(tr.getAttribute('data-cur-idx'));
      if (!updated[idx]) return;
      const target = updated[idx];
      tr.querySelectorAll('input').forEach(inp => {
        const f = inp.getAttribute('data-f');
        if (!f) return;
        if (inp.type === 'checkbox') {
          if (!target.base) target[f] = inp.checked;
        } else if (f === 'rateToBase') {
          const v = parseFloat(inp.value);
          if (!target.base && Number.isFinite(v) && v > 0) target.rateToBase = v;
        } else if (f === 'decimals' || f === 'minRecharge' || f === 'minWithdraw') {
          const v = parseFloat(inp.value);
          if (Number.isFinite(v) && v >= 0) target[f] = v;
        } else {
          target[f] = inp.value.trim() || target[f];
        }
      });
    });

    try {
      await saveCurrencySettings({ currencies: updated });
      _toast('✅ تم حفظ العملات وأسعار الصرف ومزامنة خريطة الأمان بنجاح', 'success');
      if (typeof window.render === 'function') await window.render();
    } catch (e) {
      _toast('خطأ أثناء الحفظ: ' + (e?.message || ''), 'error');
    }
  }

  async function _adminAddCurrency() {
    const code = _normalizeCode(document.getElementById('ce-new-code')?.value);
    const name = (document.getElementById('ce-new-name')?.value || '').trim();
    const symbol = (document.getElementById('ce-new-symbol')?.value || '').trim() || code;
    const flag = (document.getElementById('ce-new-flag')?.value || '').trim() || _guessFlag(code);
    const rate = parseFloat(document.getElementById('ce-new-rate')?.value || '0');
    const decimals = Math.max(0, Math.min(4, parseInt(document.getElementById('ce-new-dec')?.value ?? '2', 10) || 0));

    if (!code || code.length < 2) { _toast('أدخل رمز عملة صحيح (مثال: AED)', 'error'); return; }
    if (!name) { _toast('أدخل اسم العملة بالعربي', 'error'); return; }
    if (!Number.isFinite(rate) || rate <= 0) { _toast('أدخل سعر صرف صحيح أكبر من الصفر مقابل الريال اليمني الجديد', 'error'); return; }

    const cs = getAllCurrenciesNormalized();
    if (cs.some(c => c.code === code)) {
      _toast(`العملة ${code} موجودة مسبقاً!`, 'warning');
      return;
    }

    cs.push({
      code,
      name,
      nameEn: code,
      symbol,
      flag,
      rateToBase: rate,
      decimals,
      base: false,
      active: true,
      hidden: false,
      minRecharge: decimals === 0 ? 100 : 10,
      minWithdraw: decimals === 0 ? 500 : 10,
      sortOrder: cs.length + 1,
    });

    try {
      await saveCurrencySettings({ currencies: cs });
      _toast(`✅ تمت إضافة "${name} (${code})" وحصلت تلقائياً على جميع ميزات المنصة!`, 'success');
      if (typeof window.render === 'function') await window.render();
    } catch (e) {
      _toast('خطأ أثناء الإضافة: ' + (e?.message || ''), 'error');
    }
  }

  async function _adminRemoveCurrency(code) {
    const norm = _normalizeCode(code);
    if (norm === BASE_CODE) { _toast('لا يمكن حذف العملة الأساسية', 'error'); return; }

    // فحص وقائي: هل توجد أرصدة للمستخدمين بهذه العملة؟
    let holders = 0;
    const wallets = window.AppData?.wallets || {};
    Object.values(wallets).forEach(w => {
      if (getWalletBalance(w, norm) > 0 || getWalletHeld(w, norm) > 0) holders++;
    });
    if (holders > 0) {
      _toast(`⚠️ لا يمكن حذف ${norm}: توجد ${holders} محافظ بها رصيد فعلي! استخدم خيار "إيقاف/إخفاء" بدلاً من الحذف لحفظ حقوق المستخدمين.`, 'error');
      return;
    }
    if (!confirm(`هل أنت متأكد من حذف العملة ${norm}؟`)) return;

    const cs = getAllCurrenciesNormalized().filter(c => c.code !== norm);
    await saveCurrencySettings({ currencies: cs });
    _toast(`🗑️ تم حذف العملة ${norm}`, 'info');
    if (typeof window.render === 'function') await window.render();
  }

  async function _adminSaveExchangeConfig() {
    const exchangeEnabled = !!document.getElementById('ce-ex-enabled')?.checked;
    const exchangeHidden = !!document.getElementById('ce-ex-hidden')?.checked;
    const exchangeSpreadPercent = Math.max(0, Math.min(30, parseFloat(document.getElementById('ce-ex-spread')?.value || '0') || 0));
    const exchangeFeePercent = Math.max(0, Math.min(20, parseFloat(document.getElementById('ce-ex-fee')?.value || '0') || 0));
    const exchangeMinAmountBase = Math.max(0, parseFloat(document.getElementById('ce-ex-min')?.value || '0') || 0);
    const exchangeDailyLimitBase = Math.max(0, parseFloat(document.getElementById('ce-ex-daily')?.value || '0') || 0);

    try {
      await saveCurrencySettings({
        exchangeEnabled,
        exchangeHidden,
        exchangeSpreadPercent,
        exchangeFeePercent,
        exchangeMinAmountBase,
        exchangeDailyLimitBase,
      });
      _toast('✅ تم حفظ إعدادات نظام المصارفة بنجاح', 'success');
      if (typeof window.render === 'function') await window.render();
    } catch (e) {
      _toast('خطأ أثناء الحفظ: ' + (e?.message || ''), 'error');
    }
  }

  /* ── خيار توليد <option> موحد لأي شاشة ─────────────────── */
  function renderCurrencyOptions(selectedCode = BASE_CODE, opts = {}) {
    const list = opts.forAdmin
      ? getAllCurrenciesNormalized()
      : getCurrencies({ includeInactive: !!opts.includeInactive, includeHidden: !!opts.includeHidden });
    const normSel = _normalizeCode(selectedCode);
    return list.map(c =>
      `<option value="${_escAttr(c.code)}" ${c.code === normSel ? 'selected' : ''}>${_esc(c.flag)} ${_esc(c.name)} (${_esc(c.symbol)})</option>`
    ).join('');
  }

  /* ── إتاحة الواجهة البرمجية عالمياً ─────────────────────── */
  window.CurrencyEngine = {
    BASE_CODE,
    DEFAULT_CURRENCIES,
    DEFAULT_EXCHANGE_CONFIG,
    normalizeCurrencyCode: _normalizeCode,
    getAllCurrenciesNormalized,
    getCurrencies,
    getBaseCurrency,
    getCurrency,
    getExchangeConfig,
    isExchangeVisible,
    isExchangeEnabled,
    getExchangeMaintenanceMsg,
    roundAmount,
    formatAmount,
    badgeHtml,
    convert,
    getThresholdInCurrency,
    quoteExchange,
    getWalletBalance,
    getWalletHeld,
    getWalletCodOwed,
    getWalletAllBalances,
    getTotalInBase,
    getUserVisibleCurrencies,
    syncLocalWallet,
    migrateWalletIfNeeded,
    migrateAllWalletsToMultiCurrency,
    saveCurrencySettings,
    executeExchange,
    openExchangeModal,
    renderAdminCurrencySettings,
    renderCurrencyOptions,
    // داخلي لـ onclick
    _swapExchangeCurrencies,
    _fillMaxExchange,
    _updateExchangePreview,
    _submitExchangeModal,
    _adminSaveCurrencies,
    _adminAddCurrency,
    _adminRemoveCurrency,
    _adminSaveExchangeConfig,
  };
})();
