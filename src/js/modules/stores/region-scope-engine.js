/* ═══════════════════════════════════════════════════════════════════════
   MAHJOOZ — SMART STORE REGION SCOPE, ZONE TRANSPARENCY & AVAILABILITY
   نظام نطاق المنطقة الذكي للمتاجر والمنتجات (#72)
   ───────────────────────────────────────────────────────────────────────
   المعمارية المتكاملة (3-Sided Marketplace):
   • العميل ↔ المزود (سري في متاجر المنصة) ↔ المندوب/شركة اللوجستيات
   • تسعير التوصيل حصرياً بيد الإدارة عبر جدول المسارات (delivery_routes)
   • شفافية جغرافية ذكية: عرض اسم المنطقة العامة فقط (مثل «فوة ← روكب»)
     لتبرير فرق سعر التوصيل دون كشف اسم أو هاتف أو عنوان المورد التفصيلي.
   • دعم نوعين من المتاجر:
       - platform: متجر تابع للمنصة (خصوصية الموردين + فلترة على مستوى المنتج)
       - partner:  متجر شريك مستقل (مثل ملابس السعيد — منطقته المعلنة)
   • حالة توفر مستقلة لكل (مزود × منتج) مع إعادة فحص تلقائية (Auto-Cooldown)
     وزر «توفر عندي من جديد» في لوحة المزود وإشراف كامل من الإدارة.
   • حماية مالية عند التحويل التلقائي لمنطقة أخرى (awaiting_customer_zone_approval).
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const SETTINGS_COL = 'app_settings';
  const SETTINGS_DOC = 'global';
  const FEATURE_KEY = 'store_region_scope';

  const DEFAULT_CONFIG = {
    defaultScope: 'region',                // 'region' | 'all'
    locationTransparency: 'zone',          // 'hide' | 'zone' | 'full'
    showUncoveredInAll: true,              // عرض غير المغطى في وضع «الكل» بشارة لطيفة
    unpricedRoutePolicy: 'block_delivery', // 'block_delivery' | 'fallback_fee'
    interRegionFallbackFee: 0,             // رسوم احتياطية عند اختيار fallback_fee
    vendorOutOfStockCooldownHours: 24,     // مهلة إعادة اختبار المزود بعد نفاد الكمية
    autoApproveZoneDiffMax: 0,             // 0 = دائماً اطلب موافقة العميل عند تغير رسوم التوصيل لمنطقة أخرى
    confirmAvailabilityBeforeBankDeposit: true, // تأكيد التوفر والسعر النهائي أولاً قبل التحويل البنكي
    // ضوابط الحماية من المتلاعبين / الطلبات الوهمية
    bankConfirmMaxActiveOrders: 1,         // حد الطلبات النشطة غير المدفوعة لكل عميل
    bankConfirmPaymentWindowMins: 30,      // مهلة السداد بالدقائق بعد تأكيد التوفر
    bankConfirmStrikeLimit: 3,             // عدد المخالفات قبل إلزام الدفع المسبق
    bankConfirmCooldownHours: 24,          // مدة تجميد الميزة عند المخالفة الثانية
    bankConfirmHighValueThreshold: 0,      // 0 = بدون حد؛ فوق هذا المبلغ يُلزم الدفع المسبق
  };

  const _requestedRoutesCache = new Set();

  /* ── حقن التصميم الجمالي الموحد (RTL + Dark/Light Mode) ───────── */
  function _injectStyles() {
    if (document.getElementById('rse-styles')) return;
    const style = document.createElement('style');
    style.id = 'rse-styles';
    style.textContent = `
      .rse-scope-bar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        background: linear-gradient(135deg, rgba(124,58,237,0.08), rgba(6,182,212,0.06));
        border: 1.5px solid rgba(124,58,237,0.22);
        border-radius: 16px;
        padding: 10px 12px;
        margin-bottom: 16px;
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        font-family: 'Cairo', sans-serif;
      }
      .rse-scope-pills {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        background: var(--bg-secondary, rgba(0,0,0,0.22));
        padding: 4px;
        border-radius: 99px;
        border: 1px solid var(--border, rgba(255,255,255,0.08));
        flex-wrap: wrap;
      }
      .rse-scope-pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: none;
        background: transparent;
        color: var(--text-secondary, #94a3b8);
        padding: 7px 14px;
        border-radius: 99px;
        font-family: 'Cairo', sans-serif;
        font-size: 13px;
        font-weight: 700;
        cursor: pointer;
        transition: all 0.22s cubic-bezier(0.4, 0, 0.2, 1);
        white-space: nowrap;
      }
      .rse-scope-pill:hover {
        color: var(--text, #fff);
        background: rgba(255,255,255,0.06);
      }
      .rse-scope-pill.active {
        background: linear-gradient(135deg, #7c3aed, #06b6d4);
        color: #fff;
        box-shadow: 0 4px 14px rgba(124,58,237,0.38);
      }
      .rse-pill-cnt {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 20px;
        height: 20px;
        padding: 0 6px;
        border-radius: 99px;
        font-size: 11px;
        font-weight: 800;
        background: rgba(255,255,255,0.14);
        color: inherit;
      }
      .rse-scope-pill.active .rse-pill-cnt {
        background: rgba(255,255,255,0.24);
      }
      .rse-scope-hint {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 11.5px;
        color: var(--text-secondary, #94a3b8);
        padding: 4px 8px;
      }
      .rse-loc-change-btn {
        background: rgba(124,58,237,0.12);
        color: var(--primary, #a78bfa);
        border: 1px solid rgba(124,58,237,0.3);
        border-radius: 99px;
        padding: 3px 10px;
        font-size: 11px;
        font-weight: 700;
        cursor: pointer;
        font-family: 'Cairo', sans-serif;
        transition: all 0.2s;
      }
      .rse-loc-change-btn:hover { background: rgba(124,58,237,0.22); }

      /* شارات التغطية والشفافية الجغرافية */
      .rse-badge {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        flex-wrap: wrap;
        font-size: 11px;
        font-weight: 700;
        line-height: 1.4;
        padding: 4px 10px;
        border-radius: 99px;
        margin-top: 6px;
        border: 1px solid transparent;
        font-family: 'Cairo', sans-serif;
        max-width: 100%;
      }
      .rse-badge.local {
        background: rgba(16,185,129,0.13);
        color: #10b981;
        border-color: rgba(16,185,129,0.3);
      }
      .rse-badge.cross {
        background: linear-gradient(135deg, rgba(245,158,11,0.16), rgba(234,88,12,0.08));
        color: #f59e0b;
        border-color: rgba(245,158,11,0.38);
      }
      .rse-badge.uncovered {
        background: rgba(239,68,68,0.12);
        color: #f87171;
        border-color: rgba(239,68,68,0.3);
      }
      .rse-badge-fee {
        background: rgba(255,255,255,0.14);
        padding: 1px 7px;
        border-radius: 99px;
        font-weight: 800;
        font-size: 10.5px;
        white-space: nowrap;
      }
      .rse-req-route-btn {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        background: rgba(59,130,246,0.14);
        color: #60a5fa;
        border: 1px solid rgba(59,130,246,0.35);
        border-radius: 99px;
        padding: 3px 10px;
        font-size: 10.5px;
        font-weight: 800;
        cursor: pointer;
        font-family: 'Cairo', sans-serif;
        margin-top: 5px;
        transition: all 0.2s;
      }
      .rse-req-route-btn:hover { background: rgba(59,130,246,0.25); transform: translateY(-1px); }

      /* بطاقة اقتراح «عرض الكل» الذكية عند خلو النتائج */
      .rse-smart-empty {
        background: linear-gradient(135deg, rgba(124,58,237,0.1), rgba(6,182,212,0.08));
        border: 1.5px dashed rgba(124,58,237,0.4);
        border-radius: 18px;
        padding: 28px 20px;
        text-align: center;
        margin: 16px 0;
        font-family: 'Cairo', sans-serif;
      }
      .rse-smart-empty-icon { font-size: 42px; margin-bottom: 8px; }
      .rse-smart-empty-title { font-size: 16px; font-weight: 800; color: var(--text); margin-bottom: 6px; }
      .rse-smart-empty-sub { font-size: 13px; color: var(--text-secondary); margin-bottom: 16px; line-height: 1.6; }

      /* لوحة إعادة التوفر للمزود */
      .rse-restock-card {
        background: linear-gradient(135deg, rgba(245,158,11,0.09), rgba(239,68,68,0.05));
        border: 1.5px solid rgba(245,158,11,0.35);
        border-radius: 16px;
        padding: 16px;
        margin-bottom: 18px;
        font-family: 'Cairo', sans-serif;
      }
      .rse-restock-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        flex-wrap: wrap;
        background: var(--bg-card, rgba(255,255,255,0.04));
        border: 1px solid var(--border);
        border-radius: 12px;
        padding: 10px 14px;
        margin-top: 8px;
      }

      /* شريط تنبيه موافقة العميل على التحويل لمنطقة أخرى */
      .rse-approval-banner {
        background: linear-gradient(135deg, rgba(245,158,11,0.16), rgba(234,88,12,0.08));
        border: 1.5px solid rgba(245,158,11,0.45);
        border-radius: 14px;
        padding: 12px 14px;
        margin: 10px 0;
        font-size: 13px;
        line-height: 1.6;
      }

      /* Light theme harmony */
      body.light-theme .rse-scope-pills { background: rgba(15,23,42,0.05); }
      body.light-theme .rse-badge.cross { color: #b45309; }
      body.light-theme .rse-badge.uncovered { color: #dc2626; }
      body.light-theme .rse-badge.local { color: #059669; }
      body.light-theme .rse-badge-fee { background: rgba(15,23,42,0.08); }
      body.light-theme .rse-req-route-btn { color: #2563eb; }

      @media (max-width: 600px) {
        .rse-scope-bar { padding: 8px 10px; }
        .rse-scope-pill { padding: 6px 11px; font-size: 12px; }
      }
    `;
    document.head.appendChild(style);
  }
  _injectStyles();

  /* ── أدوات مساعدة ─────────────────────────────────────────────── */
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
  function _isAdmin() {
    const r = window.State?.currentUser?.role || '';
    return r === 'admin' || r === 'super_admin';
  }
  function _fmtFee(amount) {
    if (window.CurrencyEngine && typeof window.CurrencyEngine.formatAmount === 'function') {
      return window.CurrencyEngine.formatAmount(amount, window.CurrencyEngine.BASE_CODE);
    }
    return `${Math.round(Number(amount || 0)).toLocaleString('en-US')} ر.ي`;
  }
  function _normTxt(s) {
    return String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  }

  /* ── إعدادات الميزة + التكامل مع window.SV ────────────────────── */
  function getConfig() {
    const raw = (window.AppData?.appSettings?.regionScopeConfig) || {};
    return {
      defaultScope: raw.defaultScope === 'all' ? 'all' : 'region',
      locationTransparency: ['hide', 'zone', 'full'].includes(raw.locationTransparency) ? raw.locationTransparency : DEFAULT_CONFIG.locationTransparency,
      showUncoveredInAll: raw.showUncoveredInAll !== undefined ? !!raw.showUncoveredInAll : DEFAULT_CONFIG.showUncoveredInAll,
      unpricedRoutePolicy: raw.unpricedRoutePolicy === 'fallback_fee' ? 'fallback_fee' : 'block_delivery',
      interRegionFallbackFee: Math.max(0, Number(raw.interRegionFallbackFee ?? DEFAULT_CONFIG.interRegionFallbackFee) || 0),
      vendorOutOfStockCooldownHours: Math.max(1, Number(raw.vendorOutOfStockCooldownHours ?? DEFAULT_CONFIG.vendorOutOfStockCooldownHours) || 24),
      autoApproveZoneDiffMax: Math.max(0, Number(raw.autoApproveZoneDiffMax ?? DEFAULT_CONFIG.autoApproveZoneDiffMax) || 0),
      confirmAvailabilityBeforeBankDeposit: raw.confirmAvailabilityBeforeBankDeposit !== undefined ? !!raw.confirmAvailabilityBeforeBankDeposit : DEFAULT_CONFIG.confirmAvailabilityBeforeBankDeposit,
      bankConfirmMaxActiveOrders: Math.max(1, Number(raw.bankConfirmMaxActiveOrders ?? DEFAULT_CONFIG.bankConfirmMaxActiveOrders) || 1),
      bankConfirmPaymentWindowMins: Math.max(5, Number(raw.bankConfirmPaymentWindowMins ?? DEFAULT_CONFIG.bankConfirmPaymentWindowMins) || 30),
      bankConfirmStrikeLimit: Math.max(1, Number(raw.bankConfirmStrikeLimit ?? DEFAULT_CONFIG.bankConfirmStrikeLimit) || 3),
      bankConfirmCooldownHours: Math.max(1, Number(raw.bankConfirmCooldownHours ?? DEFAULT_CONFIG.bankConfirmCooldownHours) || 24),
      bankConfirmHighValueThreshold: Math.max(0, Number(raw.bankConfirmHighValueThreshold ?? DEFAULT_CONFIG.bankConfirmHighValueThreshold) || 0),
    };
  }

  function isFeatureVisible() {
    if (_isAdmin()) return true;
    if (window.SV && typeof window.SV.isVisible === 'function') {
      return window.SV.isVisible(FEATURE_KEY);
    }
    return true;
  }

  function isFeatureAccessible() {
    if (_isAdmin()) return true;
    if (window.SV && typeof window.SV.isAccessible === 'function') {
      return window.SV.isAccessible(FEATURE_KEY);
    }
    return true;
  }

  function getActiveScope(context = 'stores') {
    if (!isFeatureAccessible()) return 'region';
    const key = context === 'store' ? 'rseStoreProductScope' : 'rseStoresScope';
    const cur = window.State?.[key];
    if (cur === 'region' || cur === 'all') return cur;
    return getConfig().defaultScope;
  }

  function setActiveScope(scope, context = 'stores') {
    if (scope !== 'region' && scope !== 'all') return;
    if (scope === 'all' && !isFeatureAccessible()) {
      const msg = window.SV?.maintenanceMsg?.(FEATURE_KEY) || 'ميزة تصفح المناطق الأخرى متوقفة مؤقتاً من قِبل الإدارة';
      _toast(msg, 'warning');
      return;
    }
    if (!window.State) window.State = {};
    if (context === 'store') window.State.rseStoreProductScope = scope;
    else window.State.rseStoresScope = scope;
    if (typeof window.render === 'function') window.render();
  }

  /* ── تحديد نوع المتجر (متجر منصة سري الموردين مقابل متجر شريك) ── */
  function getStoreOwnerType(store) {
    if (!store) return 'platform';
    if (store.ownerType === 'partner') return 'partner';
    if (store.ownerType === 'platform') return 'platform';
    // المتاجر القديمة: تُعامل افتراضياً كمتجر منصة حفاظاً على خصوصية الموردين
    return 'platform';
  }

  /* ── موقع العميل الحالي (مرن: عنوان مختار أو منطقة الحساب) ────── */
  function resolveCustomerLocation() {
    const u = window.State?.currentUser || {};
    const selSub = window.__ph41_selectedSubzone || {};
    const regionId = u.regionId || null;
    const govId = u.govId || selSub.govId || null;

    const regObj = regionId ? (window.AppData?.regions || []).find(r => r.id === regionId) : null;
    const zoneObj = regionId ? (window.AppData?.deliveryZones || []).find(z => z.id === regionId || z.name === u.zoneName) : null;
    const subzoneName = selSub.subzoneName || u.subzoneName || '';
    const zoneName = selSub.zoneName || u.zoneName || zoneObj?.name || regObj?.name || '';
    const govName = selSub.govName || u.govName || '';
    const hasLocation = !!(regionId || govId || zoneName || subzoneName);

    return {
      hasLocation,
      regionId,
      govId: govId || regObj?.govId || null,
      subzoneName,
      zoneName,
      govName,
      displayLabel: zoneName || govName || regObj?.name || 'منطقتك',
    };
  }

  /* ── استخراج موقع المزود (بدون تسريبه للعميل!) ────────────────── */
  function _getVendorLocation(vid, productVendorLocations = null) {
    const vLoc = productVendorLocations && productVendorLocations[vid];
    const user = (window.AppData?.users || []).find(u => u.id === vid || u.uid === vid);
    const entry = (window.AppData?.pdbEntries || []).find(e => e.linkedUserId === vid || e.userId === vid);
    const subzoneName = vLoc?.subzoneName || user?.subzoneName || entry?.subzoneName || '';
    const zoneName = vLoc?.zoneName || user?.zoneName || entry?.zoneName || '';
    const govName = vLoc?.govName || user?.govName || entry?.govName || '';
    const regionId = vLoc?.regionId || user?.regionId || entry?.regionId || null;
    const regObj = regionId ? (window.AppData?.regions || []).find(r => r.id === regionId) : null;
    return {
      vid,
      regionId,
      subzoneName,
      zoneName: zoneName || regObj?.name || '',
      govName,
      hasAny: !!(regionId || subzoneName || zoneName),
    };
  }

  function _matchesSameArea(locA, locB) {
    if (!locA || !locB) return false;
    if (locA.regionId && locB.regionId && locA.regionId === locB.regionId) return true;
    const zA = _normTxt(locA.zoneName), zB = _normTxt(locB.zoneName);
    if (zA && zB && zA === zB) return true;
    return false;
  }

  /* ── حساب رسوم مسار التوصيل بأمان عبر delivery_routes ────────── */
  function _lookupRouteFee(fromSubzoneOrZone, toSubzoneOrZone) {
    if (!fromSubzoneOrZone || !toSubzoneOrZone) return { found: false, fee: null };
    const routes = window.AppData?.deliveryRoutes || [];
    const fromN = _normTxt(fromSubzoneOrZone);
    const toN = _normTxt(toSubzoneOrZone);
    // مطابقة دقيقة للحي/المنطقة أولاً (مع تجنب إرسال تنبيه missing route أثناء التصفح فقط!)
    const match = routes.find(r => {
      if (r.active === false) return false;
      const rf = _normTxt(r.fromArea), rt = _normTxt(r.toArea);
      return (rf === fromN && rt === toN) || (rf === toN && rt === fromN);
    });
    if (match) {
      return { found: true, fee: Number(match.price) || 0, routeId: match.id };
    }
    return { found: false, fee: null };
  }

  /* ── حالة توفر المنتج عند كل مزود (Per-Vendor Stock + Cooldown) ─ */
  function getVendorProductStatus(product, vendorId) {
    if (!product || !vendorId) return { available: true, status: 'available' };
    const map = product.vendorAvailability || {};
    const rec = map[vendorId];
    if (!rec || rec.status === 'available' || !rec.status) {
      return { available: true, status: 'available', record: rec || null };
    }
    // إعادة الاختبار التلقائي بعد انتهاء مهلة Cooldown
    const cooldownHrs = getConfig().vendorOutOfStockCooldownHours;
    const updatedMs = rec.updatedAt?.seconds
      ? rec.updatedAt.seconds * 1000
      : new Date(rec.updatedAt || 0).getTime();
    if (updatedMs > 0 && (Date.now() - updatedMs) >= cooldownHrs * 3600 * 1000) {
      return {
        available: true,
        status: 'cooldown_expired',
        needsRecheck: true,
        record: rec,
      };
    }
    return {
      available: false,
      status: rec.status || 'out_of_stock',
      reason: rec.reason || 'out_of_stock',
      updatedAt: rec.updatedAt || null,
      record: rec,
    };
  }

  function isVendorAvailableForProduct(product, vendorId) {
    return getVendorProductStatus(product, vendorId).available;
  }

  async function markVendorProductOutOfStock(productId, vendorId, reason = 'out_of_stock') {
    if (!productId || !vendorId || !window.db) return false;
    const nowIso = new Date().toISOString();
    const cooldownHrs = getConfig().vendorOutOfStockCooldownHours;
    const recheckAt = new Date(Date.now() + cooldownHrs * 3600 * 1000).toISOString();
    try {
      const local = (window.AppData?.storeProducts || []).find(p => p.id === productId);
      const prevCount = Number(local?.vendorAvailability?.[vendorId]?.outOfStockCount || 0);
      const nextCount = reason === 'admin_pause' ? prevCount : (prevCount + 1);
      const rec = {
        status: 'out_of_stock',
        reason,
        outOfStockCount: nextCount,
        updatedAt: nowIso,
        recheckAt,
        recheckNotified: false,
      };
      const ref = window.db.collection('store_products').doc(productId);
      await ref.update({ [`vendorAvailability.${vendorId}`]: rec });
      if (local) {
        if (!local.vendorAvailability) local.vendorAvailability = {};
        local.vendorAvailability[vendorId] = rec;
      }
      // رادار الجودة الإداري: تنبيه الإدارة إذا تكرر نفاد المنتج عند نفس المزود 3 مرات أو أكثر
      if (nextCount >= 3 && typeof window.saveNotificationToFirestore === 'function') {
        const vUser = (window.AppData?.users || []).find(u => u.id === vendorId || u.uid === vendorId);
        await window.saveNotificationToFirestore('ADMIN_BROADCAST', {
          targetRole: 'admin',
          title: '⚠️ رادار نفاد المخزون المتكرر',
          body: `تكرر نفاد المنتج "${local?.name || productId}" عند المزود "${vUser?.name || vendorId}" (${nextCount} مرات). يُنصح بمراجعة التوفر معه.`,
          type: 'vendor_stock_radar',
          icon: '⚠️'
        }).catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('[RegionScopeEngine.markOutOfStock]', e);
      return false;
    }
  }

  async function markVendorProductRestocked(productId, vendorId) {
    if (!productId || !vendorId || !window.db) return false;
    const nowIso = new Date().toISOString();
    try {
      const ref = window.db.collection('store_products').doc(productId);
      const rec = {
        status: 'available',
        outOfStockCount: 0,
        restockedAt: nowIso,
        updatedAt: nowIso,
        recheckNotified: true,
      };
      await ref.update({ [`vendorAvailability.${vendorId}`]: rec });
      const local = (window.AppData?.storeProducts || []).find(p => p.id === productId);
      if (local) {
        if (!local.vendorAvailability) local.vendorAvailability = {};
        local.vendorAvailability[vendorId] = rec;
      }
      // إشعار تلقائي للعملاء المشتركين في «نبّهني عند التوفر» لهذا المنتج
      if (typeof window.saveNotificationToFirestore === 'function') {
        try {
          const snap = await window.db.collection('restock_alerts')
            .where('productId', '==', productId)
            .where('notified', '==', false)
            .get();
          for (const d of snap.docs) {
            const al = d.data();
            if (al.uid) {
              await window.saveNotificationToFirestore(al.uid, {
                title: '🔔 توفر المنتج الذي انتظرته!',
                body: `المنتج "${local?.name || al.productName || 'المنتج'}" أصبح متوفراً الآن — اطلبه قبل نفاده!`,
                type: 'restock_alert',
                icon: '🎉'
              }).catch(() => {});
            }
            await d.ref.update({ notified: true, notifiedAt: nowIso }).catch(() => {});
          }
        } catch (_) {}
      }
      _toast('✅ تم إعادة تفعيل توفر المنتج لديك بنجاح — سيستقبل الطلبات فوراً!', 'success');
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      _toast('تعذر تحديث حالة التوفر: ' + (e?.message || ''), 'error');
      return false;
    }
  }

  /** إرسال تذكير لطيف لمرة واحدة للمزود عند انتهاء مهلة إعادة فحص نفاد الكمية (Auto-Cooldown) */
  async function notifyExpiredCooldownVendors() {
    const u = window.State?.currentUser;
    if (!u || !u.uid || !window.db) return 0;
    const role = u.role || '';
    if (!['vendor', 'provider', 'admin'].includes(role)) return 0;
    const prods = window.AppData?.storeProducts || [];
    let count = 0;
    for (const p of prods) {
      const va = p.vendorAvailability || {};
      for (const [vid, rec] of Object.entries(va)) {
        if (role !== 'admin' && vid !== u.uid) continue;
        if (!rec || rec.status !== 'out_of_stock' || rec.recheckNotified) continue;
        const st = getVendorProductStatus(p, vid);
        if (!st.needsRecheck) continue;
        try {
          await window.db.collection('store_products').doc(p.id).update({
            [`vendorAvailability.${vid}.recheckNotified`]: true,
            [`vendorAvailability.${vid}.recheckNotifiedAt`]: new Date().toISOString(),
          });
          rec.recheckNotified = true;
          if (typeof window.saveNotificationToFirestore === 'function') {
            await window.saveNotificationToFirestore(vid, {
              title: '📦 تذكير بتوفر المنتج',
              body: `هل توفر المنتج "${p.name}" لديكم اليوم؟ افتح «خدماتي ومنتجاتي» واضغط «توفر عندي من جديد» لاستقبال الطلبات.`,
              type: 'vendor_restock_reminder',
              icon: '🔔'
            }).catch(() => {});
          }
          count++;
        } catch (_) {}
      }
    }
    return count;
  }

  /** اشتراك العميل في إشعار «نبّهني عند التوفر» عند نفاد المنتج في كافة المناطق */
  async function subscribeRestockAlert(productId, productName) {
    const u = window.State?.currentUser;
    if (!u || !u.uid) { _toast('يرجى تسجيل الدخول لتفعيل تنبيه التوفر', 'warning'); return false; }
    try {
      const docId = `${u.uid}_${productId}`;
      await window.db.collection('restock_alerts').doc(docId).set({
        uid: u.uid,
        userName: u.name || u.displayName || 'عميل',
        productId,
        productName: productName || '',
        notified: false,
        createdAt: new Date().toISOString(),
      }, { merge: true });
      _toast('🔔 تم تفعيل التنبيه! سنخبرك فور توفر المنتج.', 'success');
      return true;
    } catch (e) {
      _toast('تعذر تفعيل التنبيه: ' + (e?.message || ''), 'error');
      return false;
    }
  }

  /* ── تقييم منتج واحد بالنسبة للعميل (مع احترام السرية والتوصيل) ── */
  function evaluateProductForCustomer(product, store, customerLoc = null) {
    const loc = customerLoc || resolveCustomerLocation();
    if (!loc.hasLocation) {
      return { status: 'local', sourceZone: '', fee: null, routeFound: false, rank: 0, hasAnyAvailable: true, noFilter: true };
    }

    const cfg = getConfig();
    const storeOwner = getStoreOwnerType(store);
    const vendors = Array.isArray(product?.assignedVendors) && product.assignedVendors.length
      ? product.assignedVendors
      : (Array.isArray(store?.assignedVendors) ? store.assignedVendors : []);

    // حالة عدم وجود مزودين مرتبطين بالمنتج بعد → نعتمد على منطقة المتجر نفسه
    if (!vendors.length) {
      const stLoc = {
        regionId: store?.regionId || null,
        zoneName: store?.storeRegionName || ((window.AppData?.regions || []).find(r => r.id === store?.regionId)?.name || ''),
        subzoneName: store?.storeAddressName || '',
      };
      if (!stLoc.regionId && !stLoc.zoneName) {
        return { status: 'local', sourceZone: '', fee: null, routeFound: false, rank: 0, hasAnyAvailable: true };
      }
      if (_matchesSameArea(stLoc, loc)) {
        return { status: 'local', sourceZone: stLoc.zoneName || loc.displayLabel, fee: null, routeFound: true, rank: 0, hasAnyAvailable: true };
      }
      // هل تغطي المنطقة صراحةً عبر visibleRegions؟
      const explicitlyCovers = Array.isArray(store?.visibleRegions) && loc.regionId && store.visibleRegions.includes(loc.regionId);
      const rLookup = _lookupRouteFee(stLoc.subzoneName || stLoc.zoneName, loc.subzoneName || loc.zoneName);
      if (rLookup.found) {
        return { status: 'cross_zone_priced', sourceZone: stLoc.zoneName, fee: rLookup.fee, routeFound: true, rank: 1, hasAnyAvailable: true };
      }
      if (explicitlyCovers) {
        const fbFee = cfg.unpricedRoutePolicy === 'fallback_fee' ? cfg.interRegionFallbackFee : null;
        return { status: 'cross_zone_priced', sourceZone: stLoc.zoneName, fee: fbFee, routeFound: false, rank: 1, hasAnyAvailable: true };
      }
      if (cfg.unpricedRoutePolicy === 'fallback_fee' && cfg.interRegionFallbackFee > 0) {
        return { status: 'cross_zone_priced', sourceZone: stLoc.zoneName, fee: cfg.interRegionFallbackFee, routeFound: false, rank: 1, hasAnyAvailable: true };
      }
      return { status: 'uncovered', sourceZone: stLoc.zoneName, fee: null, routeFound: false, rank: 2, hasAnyAvailable: true };
    }

    // فحص كل مزود مرتبط بالمنتج وحالة توفره وموقعه
    let localAvail = null;
    let crossPricedBest = null;
    let uncoveredAny = null;
    let hasAnyAvailable = false;

    const targetArea = loc.subzoneName || loc.zoneName;
    const storeCoversExplicitly = Array.isArray(store?.visibleRegions) && loc.regionId && store.visibleRegions.includes(loc.regionId);

    vendors.forEach(vid => {
      const st = getVendorProductStatus(product, vid);
      if (!st.available) return;
      hasAnyAvailable = true;
      const vLoc = _getVendorLocation(vid, product?.vendorLocations);

      // مزود بدون منطقة محددة يُعامل كمتاح ضمن منطقة المتجر إن كانت معروفة
      if (!vLoc.hasAny) {
        if (!store?.regionId || store.regionId === loc.regionId) {
          localAvail = localAvail || { vid, sourceZone: loc.displayLabel, fee: null, routeFound: false };
        }
        return;
      }

      if (_matchesSameArea(vLoc, loc)) {
        const rl = targetArea && (vLoc.subzoneName || vLoc.zoneName)
          ? _lookupRouteFee(vLoc.subzoneName || vLoc.zoneName, targetArea)
          : { found: false, fee: null };
        if (!localAvail || (rl.found && (localAvail.fee == null || rl.fee < localAvail.fee))) {
          localAvail = { vid, sourceZone: vLoc.zoneName || loc.displayLabel, fee: rl.found ? rl.fee : null, routeFound: rl.found };
        }
        return;
      }

      // مزود من منطقة أخرى (مثلاً: فوة → روكب)
      const fromArea = vLoc.subzoneName || vLoc.zoneName;
      const rlSub = _lookupRouteFee(fromArea, targetArea);
      const rlZone = !rlSub.found && vLoc.zoneName && loc.zoneName
        ? _lookupRouteFee(vLoc.zoneName, loc.zoneName)
        : { found: false, fee: null };
      const bestRoute = rlSub.found ? rlSub : rlZone;

      if (rlSub.found || rlZone.found) {
        if (!crossPricedBest || bestRoute.fee < crossPricedBest.fee) {
          crossPricedBest = { vid, sourceZone: vLoc.zoneName || '', sourceSubzone: vLoc.subzoneName || '', fee: bestRoute.fee, routeFound: true };
        }
      } else if (storeCoversExplicitly || (cfg.unpricedRoutePolicy === 'fallback_fee' && cfg.interRegionFallbackFee > 0)) {
        const fbFee = cfg.unpricedRoutePolicy === 'fallback_fee' ? cfg.interRegionFallbackFee : null;
        if (!crossPricedBest) {
          crossPricedBest = { vid, sourceZone: vLoc.zoneName || '', sourceSubzone: vLoc.subzoneName || '', fee: fbFee, routeFound: false };
        }
      } else {
        if (!uncoveredAny) {
          uncoveredAny = { vid, sourceZone: vLoc.zoneName || '', sourceSubzone: vLoc.subzoneName || '', fee: null, routeFound: false };
        }
      }
    });

    if (!hasAnyAvailable) {
      return { status: 'all_out_of_stock', sourceZone: '', sourceSubzone: '', fee: null, routeFound: false, rank: 3, hasAnyAvailable: false, storeOwner };
    }
    if (localAvail) {
      return { status: 'local', sourceZone: localAvail.sourceZone, sourceSubzone: '', fee: localAvail.fee, routeFound: localAvail.routeFound, bestVendorId: localAvail.vid, rank: 0, hasAnyAvailable: true, storeOwner };
    }
    if (crossPricedBest) {
      return { status: 'cross_zone_priced', sourceZone: crossPricedBest.sourceZone, sourceSubzone: crossPricedBest.sourceSubzone || '', fee: crossPricedBest.fee, routeFound: crossPricedBest.routeFound, bestVendorId: crossPricedBest.vid, rank: 1, hasAnyAvailable: true, storeOwner };
    }
    return { status: 'uncovered', sourceZone: uncoveredAny?.sourceZone || '', sourceSubzone: uncoveredAny?.sourceSubzone || '', fee: null, routeFound: false, bestVendorId: uncoveredAny?.vid || null, rank: 2, hasAnyAvailable: true, storeOwner };
  }

  /* ── تقييم متجر كامل (يدعم متاجر المنصة متعددة المناطق + الشركاء) ─ */
  function evaluateStoreForCustomer(store, customerLoc = null) {
    const loc = customerLoc || resolveCustomerLocation();
    const storeOwner = getStoreOwnerType(store);
    const prods = (window.AppData?.storeProducts || []).filter(p => p.storeId === store.id && p.active !== false);

    if (!loc.hasLocation) {
      return { status: 'local', sourceZone: '', minFee: null, localCount: prods.length, crossCount: 0, uncoveredCount: 0, totalCount: prods.length, rank: 0, storeOwner, noFilter: true };
    }

    // متجر شريك مستقل له منطقة واحدة معلنة
    if (storeOwner === 'partner') {
      const stLoc = {
        regionId: store.regionId || null,
        zoneName: store.storeRegionName || ((window.AppData?.regions || []).find(r => r.id === store.regionId)?.name || ''),
        subzoneName: store.storeAddressName || '',
      };
      if (!stLoc.regionId && !stLoc.zoneName) {
        return { status: 'local', sourceZone: '', minFee: null, localCount: prods.length, crossCount: 0, uncoveredCount: 0, totalCount: prods.length, rank: 0, storeOwner };
      }
      if (_matchesSameArea(stLoc, loc)) {
        return { status: 'local', sourceZone: stLoc.zoneName, minFee: null, localCount: prods.length, crossCount: 0, uncoveredCount: 0, totalCount: prods.length, rank: 0, storeOwner };
      }
      const cfg = getConfig();
      const explicit = Array.isArray(store.visibleRegions) && loc.regionId && store.visibleRegions.includes(loc.regionId);
      const rl = _lookupRouteFee(stLoc.subzoneName || stLoc.zoneName, loc.subzoneName || loc.zoneName);
      if (rl.found || explicit || (cfg.unpricedRoutePolicy === 'fallback_fee' && cfg.interRegionFallbackFee > 0)) {
        const fee = rl.found ? rl.fee : (cfg.unpricedRoutePolicy === 'fallback_fee' ? cfg.interRegionFallbackFee : null);
        return { status: 'cross_zone_priced', sourceZone: stLoc.zoneName, minFee: fee, localCount: 0, crossCount: prods.length, uncoveredCount: 0, totalCount: prods.length, rank: 1, storeOwner };
      }
      return { status: 'uncovered', sourceZone: stLoc.zoneName, minFee: null, localCount: 0, crossCount: 0, uncoveredCount: prods.length, totalCount: prods.length, rank: 2, storeOwner };
    }

    // متجر تابع للمنصة: نقيّم منتجاته داخلياً (إذا لم تُضف منتجات بعد، نرجع لتقييم المتجر)
    if (!prods.length) {
      const explicit = Array.isArray(store.visibleRegions) && loc.regionId && store.visibleRegions.includes(loc.regionId);
      if (!store.regionId || store.regionId === loc.regionId) {
        return { status: 'local', sourceZone: '', minFee: null, localCount: 0, crossCount: 0, uncoveredCount: 0, totalCount: 0, rank: 0, storeOwner };
      }
      return { status: explicit ? 'cross_zone_priced' : 'uncovered', sourceZone: store.storeRegionName || '', minFee: null, localCount: 0, crossCount: 0, uncoveredCount: 0, totalCount: 0, rank: explicit ? 1 : 2, storeOwner };
    }

    let localCount = 0, crossCount = 0, uncoveredCount = 0;
    let minCrossFee = null;
    let firstCrossZone = '';
    let firstUncoveredZone = '';

    prods.forEach(p => {
      const ev = evaluateProductForCustomer(p, store, loc);
      if (ev.status === 'local') localCount++;
      else if (ev.status === 'cross_zone_priced') {
        crossCount++;
        if (ev.fee != null && (minCrossFee == null || ev.fee < minCrossFee)) minCrossFee = ev.fee;
        if (!firstCrossZone && ev.sourceZone) firstCrossZone = ev.sourceZone;
      } else if (ev.status === 'uncovered') {
        uncoveredCount++;
        if (!firstUncoveredZone && ev.sourceZone) firstUncoveredZone = ev.sourceZone;
      }
    });

    if (localCount > 0) {
      return { status: 'local', sourceZone: loc.displayLabel, minFee: null, localCount, crossCount, uncoveredCount, totalCount: prods.length, rank: 0, storeOwner };
    }
    if (crossCount > 0) {
      return { status: 'cross_zone_priced', sourceZone: firstCrossZone, minFee: minCrossFee, localCount: 0, crossCount, uncoveredCount, totalCount: prods.length, rank: 1, storeOwner };
    }
    return { status: 'uncovered', sourceZone: firstUncoveredZone, minFee: null, localCount: 0, crossCount: 0, uncoveredCount, totalCount: prods.length, rank: 2, storeOwner };
  }

  /* ── تصفية وترتيب قوائم المتاجر / المنتجات حسب النطاق المختار ─── */
  function filterAndSortStores(stores, scope = null) {
    const activeScope = scope || getActiveScope('stores');
    const cfg = getConfig();
    const loc = resolveCustomerLocation();

    const evaluated = (stores || []).map(s => ({ store: s, eval: evaluateStoreForCustomer(s, loc) }));

    let filtered;
    if (!loc.hasLocation) {
      filtered = evaluated;
    } else if (activeScope === 'region') {
      filtered = evaluated.filter(x => x.eval.status === 'local' || (x.eval.storeOwner === 'partner' && x.eval.status === 'cross_zone_priced' && Array.isArray(x.store.visibleRegions) && loc.regionId && x.store.visibleRegions.includes(loc.regionId)));
    } else {
      filtered = cfg.showUncoveredInAll ? evaluated : evaluated.filter(x => x.eval.status !== 'uncovered');
    }

    filtered.sort((a, b) => (a.eval.rank - b.eval.rank));
    const hiddenOtherCount = evaluated.length - filtered.length;
    const localTotal = evaluated.filter(x => x.eval.status === 'local').length;
    return {
      items: filtered.map(x => { x.store._rseEval = x.eval; return x.store; }),
      allCount: cfg.showUncoveredInAll ? evaluated.length : evaluated.filter(x => x.eval.status !== 'uncovered').length,
      localCount: localTotal,
      hiddenOtherCount: Math.max(0, hiddenOtherCount),
      scope: activeScope,
      customerLoc: loc,
    };
  }

  function filterAndSortProducts(products, store, scope = null) {
    const activeScope = scope || getActiveScope('store');
    const cfg = getConfig();
    const loc = resolveCustomerLocation();

    const evaluated = (products || []).map(p => ({ prod: p, eval: evaluateProductForCustomer(p, store, loc) }));

    let filtered;
    if (!loc.hasLocation) {
      filtered = evaluated;
    } else if (activeScope === 'region') {
      filtered = evaluated.filter(x => x.eval.status === 'local');
    } else {
      filtered = cfg.showUncoveredInAll ? evaluated : evaluated.filter(x => x.eval.status !== 'uncovered');
    }

    filtered.sort((a, b) => (a.eval.rank - b.eval.rank));
    const localCount = evaluated.filter(x => x.eval.status === 'local').length;
    const allCount = cfg.showUncoveredInAll ? evaluated.length : evaluated.filter(x => x.eval.status !== 'uncovered').length;

    return {
      items: filtered.map(x => { x.prod._rseEval = x.eval; return x.prod; }),
      localCount,
      allCount,
      hiddenOtherCount: Math.max(0, evaluated.length - filtered.length),
      scope: activeScope,
      customerLoc: loc,
    };
  }

  /* ── واجهة شريط التبديل الجذاب (حد المنطقة / الكل) ───────────── */
  function renderScopeToggleBar({ context = 'stores', localCount = 0, allCount = 0, customerLoc = null } = {}) {
    if (!isFeatureVisible()) return '';
    const loc = customerLoc || resolveCustomerLocation();
    const activeScope = getActiveScope(context);
    const accessible = isFeatureAccessible();
    const locName = loc.hasLocation ? loc.displayLabel : 'غير محددة';

    return `
      <div class="rse-scope-bar" data-feature="${FEATURE_KEY}">
        <div class="rse-scope-pills" role="tablist" aria-label="نطاق المنطقة">
          <button type="button" class="rse-scope-pill${activeScope === 'region' ? ' active' : ''}"
                  onclick="RegionScopeEngine.setActiveScope('region','${_escAttr(context)}')">
            <span>📍</span>
            <span>حد المنطقة${loc.hasLocation ? ` (${_esc(locName)})` : ''}</span>
            <span class="rse-pill-cnt">${localCount}</span>
          </button>
          ${accessible ? `
            <button type="button" class="rse-scope-pill${activeScope === 'all' ? ' active' : ''}"
                    onclick="RegionScopeEngine.setActiveScope('all','${_escAttr(context)}')">
              <span>🌍</span>
              <span>الكل (مع المناطق الأخرى)</span>
              <span class="rse-pill-cnt">${allCount}</span>
            </button>
          ` : `
            <button type="button" class="rse-scope-pill" style="opacity:0.55" disabled title="متوقف مؤقتاً من الإدارة">
              <span>🔒</span><span>المناطق الأخرى متوقفة</span>
            </button>
          `}
        </div>
        <div class="rse-scope-hint">
          ${activeScope === 'region'
            ? `<span>تعرض العناصر المتوفرة في منطقتك فقط</span>`
            : `<span>المرتبة بالأقرب والأوفر توصيلاً إليك</span>`}
          ${typeof window.ph9_showRegionPicker === 'function'
            ? `<button type="button" class="rse-loc-change-btn" onclick="ph9_showRegionPicker()">تغيير المنطقة</button>`
            : ''}
        </div>
      </div>
    `;
  }

  /* ── شارة الشفافية الجغرافية (تحمي هوية المورد تماماً!) ───────── */
  function renderScopeBadgeHtml(evalResult, item, customerLoc = null, opts = {}) {
    if (!evalResult || evalResult.noFilter) return '';
    const loc = customerLoc || resolveCustomerLocation();
    if (!loc.hasLocation) return '';
    const cfg = getConfig();
    const isPartner = evalResult.storeOwner === 'partner';
    const transp = isPartner ? (cfg.locationTransparency === 'hide' ? 'zone' : cfg.locationTransparency) : cfg.locationTransparency;

    if (evalResult.status === 'all_out_of_stock') {
      const notifyBtn = (!opts.isStoreCard && item?.id)
        ? `<button type="button" class="rse-req-route-btn" onclick="event.stopPropagation();RegionScopeEngine.subscribeRestockAlert('${_escAttr(item.id)}','${_escAttr(item.name || '')}')">🔔 نبّهني عند التوفر</button>`
        : '';
      return `<div><div class="rse-badge uncovered">🔴 نفذت الكمية مؤقتاً في كافة المناطق</div>${notifyBtn}</div>`;
    }

    if (evalResult.status === 'local') {
      const extraCross = opts.isStoreCard && evalResult.crossCount > 0
        ? ` · +${evalResult.crossCount} من مناطق أخرى`
        : '';
      return `<div class="rse-badge local">🟢 متاح في منطقتك (${_esc(loc.displayLabel)})${_esc(extraCross)}</div>`;
    }

    if (evalResult.status === 'cross_zone_priced') {
      const fullSub = (transp === 'full' && evalResult.sourceSubzone) ? ` › ${_esc(evalResult.sourceSubzone)}` : '';
      const src = (transp === 'hide' || !evalResult.sourceZone) ? 'مخزون خارجي' : `منطقة ${_esc(evalResult.sourceZone)}${fullSub}`;
      const fee = evalResult.fee != null ? evalResult.fee : evalResult.minFee;
      const feeHtml = fee != null
        ? `<span class="rse-badge-fee">🚚 ${opts.isStoreCard ? 'يبدأ من ' : ''}${_esc(_fmtFee(fee))}</span>`
        : `<span class="rse-badge-fee">🚚 يوصل إلى ${_esc(loc.displayLabel)}</span>`;
      return `<div class="rse-badge cross">🟡 قادم من: ${src} ${feeHtml}</div>`;
    }

    if (evalResult.status === 'uncovered') {
      const fullSub = (transp === 'full' && evalResult.sourceSubzone) ? ` › ${_esc(evalResult.sourceSubzone)}` : '';
      const src = (transp === 'hide' || !evalResult.sourceZone) ? 'منطقة أخرى' : `منطقة ${_esc(evalResult.sourceZone)}${fullSub}`;
      const reqBtn = opts.hideRequestBtn ? '' : `
        <button type="button" class="rse-req-route-btn"
                onclick="event.stopPropagation();RegionScopeEngine.requestMissingRoute('${_escAttr(evalResult.sourceZone || '')}','${_escAttr(loc.displayLabel)}','${_escAttr(item?.name || '')}','${_escAttr(item?.id || '')}','${_escAttr(item?.storeId || item?.id || '')}')">
          📩 اطلب توفير توصيل لمنطقتي
        </button>`;
      return `<div><div class="rse-badge uncovered">🔴 ${src} · غير مغطى بالتوصيل حالياً</div>${reqBtn}</div>`;
    }

    return '';
  }

  /* ── حالة الفراغ الذكية مع زر فوري لعرض الكل ─────────────────── */
  function renderSmartEmptyStateHtml({ context = 'stores', hiddenOtherCount = 0, customerLoc = null } = {}) {
    const loc = customerLoc || resolveCustomerLocation();
    const accessible = isFeatureAccessible();
    const itemWord = context === 'store' ? 'منتج' : 'متجر';
    if (hiddenOtherCount > 0 && accessible) {
      return `
        <div class="rse-smart-empty">
          <div class="rse-smart-empty-icon">🌍</div>
          <div class="rse-smart-empty-title">لا يوجد ${itemWord} متاح حالياً في منطقتك (${_esc(loc.displayLabel)})</div>
          <div class="rse-smart-empty-sub">
            الخبر الجيد: وجدنا <strong>${hiddenOtherCount}</strong> ${itemWord} متوفراً في مناطق أخرى مع إمكانية التوصيل إليك!
          </div>
          <button type="button" class="btn btn-primary" onclick="RegionScopeEngine.setActiveScope('all','${_escAttr(context)}')">
            🌍 عرض الكل (${hiddenOtherCount} ${itemWord} إضافي)
          </button>
        </div>
      `;
    }
    return `
      <div class="empty-state">
        <div class="empty-icon">${context === 'store' ? '📦' : '🏪'}</div>
        <div class="empty-title">لا توجد ${context === 'store' ? 'منتجات' : 'متاجر'} متاحة حالياً</div>
        <div class="empty-sub">جرّب تغيير المنطقة أو التحقق لاحقاً</div>
      </div>
    `;
  }

  /* ── تسجيل طلب توفير مسار توصيل في delivery_missing_routes ────── */
  async function requestMissingRoute(fromZone, toZone, itemName, itemId, storeId) {
    const key = `${_normTxt(fromZone)}->${_normTxt(toZone)}:${itemId}`;
    if (_requestedRoutesCache.has(key)) {
      _toast('✅ تم تسجيل طلبك مسبقاً — الإدارة تعمل على توفير مسار التوصيل قريباً', 'info');
      return false;
    }
    _requestedRoutesCache.add(key);
    try {
      if (window.db) {
        await window.db.collection('delivery_missing_routes').add({
          fromArea: fromZone || 'غير محدد',
          toArea: toZone || 'غير محدد',
          itemName: itemName || '',
          itemId: itemId || '',
          storeId: storeId || '',
          source: 'customer_region_scope_request',
          requestedBy: window.State?.currentUser?.uid || 'guest',
          resolved: false,
          createdAt: firebase.firestore?.FieldValue?.serverTimestamp ? firebase.firestore.FieldValue.serverTimestamp() : new Date().toISOString(),
        });
      }
      _toast('📩 شكراً لك! وصل طلبك للإدارة لتوفير مسار توصيل إلى منطقتك قريباً.', 'success');
      return true;
    } catch (e) {
      _requestedRoutesCache.delete(key);
      _toast('يرجى تسجيل الدخول لإرسال طلب توفير توصيل', 'warning');
      return false;
    }
  }

  /* ── تذكير ذكي أثناء البحث النصي عند عدم وجود نتائج محلية ─────── */
  function updateSearchFallbackBanner(query, context = 'stores', storeId = null) {
    const q = _normTxt(query);
    const wrapId = context === 'store' ? 'rse-prod-search-hint' : 'rse-store-search-hint';
    let el = document.getElementById(wrapId);
    const activeScope = getActiveScope(context);
    if (!q || activeScope !== 'region' || !isFeatureAccessible()) {
      if (el) el.remove();
      return;
    }

    const loc = resolveCustomerLocation();
    let otherMatches = 0;
    if (context === 'store' && storeId) {
      const store = (window.AppData?.stores || []).find(s => s.id === storeId);
      const allProds = (window.AppData?.storeProducts || []).filter(p => p.storeId === storeId && p.active !== false);
      const matching = allProds.filter(p => _normTxt(`${p.name || ''} ${p.desc || ''} ${p.sku || ''}`).includes(q));
      const localMatches = matching.filter(p => evaluateProductForCustomer(p, store, loc).status === 'local').length;
      otherMatches = Math.max(0, matching.length - localMatches);
    } else {
      const allStores = (window.AppData?.stores || []).filter(s => s.active !== false);
      const matching = allStores.filter(s => _normTxt(`${s.name || ''} ${s.desc || ''}`).includes(q));
      const localMatches = matching.filter(s => evaluateStoreForCustomer(s, loc).status === 'local').length;
      otherMatches = Math.max(0, matching.length - localMatches);
    }

    if (otherMatches <= 0) {
      if (el) el.remove();
      return;
    }

    if (!el) {
      el = document.createElement('div');
      el.id = wrapId;
      const anchor = document.getElementById(context === 'store' ? 'ph43-prod-grid' : 'stores-grid');
      if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(el, anchor);
      else return;
    }

    const itemWord = context === 'store' ? 'منتج' : 'متجر';
    el.innerHTML = `
      <div class="rse-smart-empty" style="padding:18px 16px;margin:10px 0 14px">
        <div class="rse-smart-empty-title" style="font-size:14.5px">🔎 وُجد <strong>${otherMatches}</strong> ${itemWord} مطابق لبحثك في مناطق أخرى!</div>
        <div class="rse-smart-empty-sub" style="margin-bottom:10px;font-size:12.5px">
          اضغط «عرض الكل» لمشاهدة النتائج خارج منطقتك (${_esc(loc.displayLabel)}) مع أسعار التوصيل التقديرية.
        </div>
        <button type="button" class="btn btn-primary btn-sm" onclick="RegionScopeEngine.setActiveScope('all','${_escAttr(context)}')">
          🌍 عرض الكل (${otherMatches} نتيجة إضافية)
        </button>
      </div>
    `;
  }

  /* ── تفصيل الشحنات داخل السلة المختلطة قبل تأكيد الدفع ───────── */
  function renderCartShipmentsBreakdown(cart) {
    const storeItems = (cart || []).filter(i => (i.type || 'store') === 'store');
    if (!storeItems.length) return '';
    const loc = resolveCustomerLocation();
    if (!loc.hasLocation) return '';

    const groups = {};
    storeItems.forEach(item => {
      const p = (window.AppData?.storeProducts || []).find(sp =>
        sp.id === item.baseProductId || sp.id === item.productId ||
        (String(item.productId || '').includes('__') && sp.id === String(item.productId).split('__')[0])
      );
      const st = (window.AppData?.stores || []).find(s => s.id === (p?.storeId || item.storeId));
      const ev = evaluateProductForCustomer(p || item, st || {}, loc);
      const key = ev.status === 'local'
        ? `LOCAL:${loc.displayLabel}`
        : ev.status === 'cross_zone_priced'
          ? `CROSS:${ev.sourceZone || 'منطقة أخرى'}`
          : `UNCOV:${ev.sourceZone || 'غير محدد'}`;
      if (!groups[key]) {
        groups[key] = {
          status: ev.status,
          zone: ev.status === 'local' ? loc.displayLabel : (ev.sourceZone || 'منطقة أخرى'),
          count: 0,
          estFee: ev.fee,
        };
      }
      groups[key].count += Number(item.qty || 1);
      if (ev.fee != null && (groups[key].estFee == null || ev.fee > groups[key].estFee)) {
        groups[key].estFee = ev.fee;
      }
    });

    const list = Object.values(groups);
    if (!list.length) return '';
    const hasMixed = list.length > 1;
    const estTotalFee = list.reduce((s, g) => s + (g.estFee != null ? Number(g.estFee) : 0), 0);

    return `
      <div style="background:rgba(6,182,212,0.06);border:1.5px solid rgba(6,182,212,0.28);border-radius:12px;padding:12px;margin:8px 0 10px;font-family:'Cairo',sans-serif">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap">
          <strong style="font-size:12.5px;color:var(--text)">🚚 تفصيل التوصيل حسب مصدر الشحنة</strong>
          ${hasMixed ? `<span class="badge badge-gold" style="font-size:10px">سلة من ${list.length} مناطق</span>` : ''}
        </div>
        ${list.map((g, idx) => {
          const icon = g.status === 'local' ? '🟢' : g.status === 'cross_zone_priced' ? '🟡' : '🔴';
          const lbl = g.status === 'local'
            ? `شحنة ${idx + 1}: داخل منطقتك (${_esc(g.zone)})`
            : g.status === 'cross_zone_priced'
              ? `شحنة ${idx + 1}: من ${_esc(g.zone)} ← ${_esc(loc.displayLabel)}`
              : `شحنة ${idx + 1}: ${_esc(g.zone)} (خارج التغطية حالياً)`;
          const feeTxt = g.status === 'uncovered'
            ? `<span style="color:#f87171;font-weight:700">مسار غير مسعّر</span>`
            : g.estFee != null
              ? `<span style="color:#10b981;font-weight:800">≈ ${_esc(_fmtFee(g.estFee))}</span>`
              : `<span style="color:var(--text-muted)">يُحسب عند التأكيد</span>`;
          return `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;padding:5px 0;border-top:${idx > 0 ? '1px dashed var(--border)' : 'none'}">
              <span>${icon} ${lbl} <span style="color:var(--text-muted)">(${g.count} قطعة)</span></span>
              ${feeTxt}
            </div>`;
        }).join('')}
        ${estTotalFee > 0 ? `<div style="border-top:1px solid rgba(6,182,212,0.25);margin-top:6px;padding-top:6px;display:flex;justify-content:space-between;font-size:12.5px"><span>إجمالي التوصيل التقديري:</span><strong style="color:#06b6d4">≈ ${_esc(_fmtFee(estTotalFee))}</strong></div>` : ''}
      </div>
    `;
  }

  /* ── رادار التكرار داخل نافذة الإدارة ─────────────────────────── */
  function renderVendorRestockPanel() {
    const u = window.State?.currentUser;
    if (!u || !u.uid) return '';
    const myOutProds = (window.AppData?.storeProducts || []).filter(p => {
      const assigned = Array.isArray(p.assignedVendors) && p.assignedVendors.includes(u.uid);
      if (!assigned && p.vendorId !== u.uid) return false;
      const rec = p.vendorAvailability?.[u.uid];
      return rec && rec.status === 'out_of_stock';
    });
    if (!myOutProds.length) return '';

    return `
      <div class="rse-restock-card">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <div>
            <strong style="font-size:14.5px;color:#f59e0b">⚠️ منتجات غير متوفرة حالياً لديك (${myOutProds.length})</strong>
            <div style="font-size:12px;color:var(--text-secondary)">بمجرد توفر البضاعة لديك، اضغط «توفر من جديد» لتستقبل الطلبات فوراً</div>
          </div>
        </div>
        ${myOutProds.map(p => `
          <div class="rse-restock-item">
            <div style="display:flex;align-items:center;gap:10px;min-width:0">
              ${p.imageBase64 ? `<img src="${_escAttr(p.imageBase64)}" style="width:38px;height:38px;border-radius:8px;object-fit:cover">` : `<span style="font-size:22px">📦</span>`}
              <div style="min-width:0">
                <div style="font-weight:800;font-size:13px">${_esc(p.name)}</div>
                <div style="font-size:11px;color:var(--text-muted)">آخر تحديث: ${_esc(String(p.vendorAvailability[u.uid]?.updatedAt || '').slice(0, 10) || '—')}</div>
              </div>
            </div>
            <button type="button" class="btn btn-sm btn-success" onclick="RegionScopeEngine.markVendorProductRestocked('${_escAttr(p.id)}','${_escAttr(u.uid)}')">
              ✅ توفر عندي من جديد
            </button>
          </div>
        `).join('')}
      </div>
    `;
  }

  /* ── جدار الحماية من الطلبات الوهمية (Anti-Abuse Guard) ─────────── */
  function checkBankPreConfirmEligibility(uid, orderTotal = 0) {
    const cfg = getConfig();
    if (!cfg.confirmAvailabilityBeforeBankDeposit) {
      return { allowed: false, reason: 'disabled' };
    }
    if (!uid) return { allowed: false, reason: 'guest' };
    const u = (window.State?.currentUser?.uid === uid ? window.State.currentUser : null)
      || (window.AppData?.users || []).find(x => x.uid === uid || x.id === uid)
      || {};

    // 1. حظر الحساب بعد تجاوز حد المخالفات (طلبات غير مدفوعة متكررة)
    const strikes = Number(u.bankConfirmStrikes || 0);
    if (u.bankConfirmBlocked === true || strikes >= cfg.bankConfirmStrikeLimit) {
      return {
        allowed: false,
        reason: 'blocked_strikes',
        strikes,
        message: 'تم إيقاف خيار «تأكيد التوفر قبل التحويل» مؤقتاً لحسابك بسبب تكرار عدم السداد. يرجى إتمام الدفع مسبقاً (المحفظة أو إرفاق إيصال التحويل).',
      };
    }

    // 2. مهلة تهدئة مؤقتة (Cooldown) بعد المخالفة الثانية
    if (u.bankConfirmCooldownUntil) {
      const untilMs = new Date(u.bankConfirmCooldownUntil).getTime();
      if (Number.isFinite(untilMs) && untilMs > Date.now()) {
        const hrsLeft = Math.max(1, Math.ceil((untilMs - Date.now()) / 3600000));
        return {
          allowed: false,
          reason: 'cooldown',
          message: `ميزة «التأكيد قبل التحويل» معلّقة مؤقتاً لمدة ${hrsLeft} ساعة. يمكنك الدفع الآن عبر المحفظة أو إرفاق إيصال التحويل مباشرة.`,
        };
      }
    }

    // 3. حد الطلبات النشطة غير المدفوعة (طلب واحد فقط في نفس الوقت افتراضياً)
    const activeUnpaid = (window.AppData?.orders || []).filter(o =>
      (o.customerId === uid || o.userId === uid) &&
      o.paymentMethod === 'bank_transfer' &&
      !o.depositVerified &&
      ['pending', 'pending_provider', 'pending_payment', 'awaiting_customer_zone_approval'].includes(o.status) &&
      (o.awaitingAvailabilityBeforePay === true || o.paymentStatus === 'awaiting_availability' || o.paymentStatus === 'awaiting_transfer')
    );
    if (activeUnpaid.length >= cfg.bankConfirmMaxActiveOrders) {
      return {
        allowed: false,
        reason: 'max_active',
        activeCount: activeUnpaid.length,
        message: `لديك طلب سابق بانتظار إتمام السداد (${activeUnpaid[0].orderId || ''}). يرجى إكماله أو إلغاؤه أولاً أو الدفع مباشرة.`,
      };
    }

    // 4. سقف الطلبات الكبيرة (يتطلب دفعاً مسبقاً لتأكيد الجدية)
    if (cfg.bankConfirmHighValueThreshold > 0 && Number(orderTotal) >= cfg.bankConfirmHighValueThreshold) {
      return {
        allowed: false,
        reason: 'high_value',
        message: `للطلبات بقيمة ${_fmtFee(cfg.bankConfirmHighValueThreshold)} فأكثر يُرجى إرفاق إيصال التحويل البنكي أو الدفع عبر المحفظة لتأكيد الجدية.`,
      };
    }

    return { allowed: true, reason: 'ok', strikes, activeCount: activeUnpaid.length };
  }

  async function recordBankPreConfirmStrike(uid, orderId, reason = 'payment_timeout') {
    if (!uid || !window.db) return false;
    const cfg = getConfig();
    try {
      const ref = window.db.collection('users').doc(uid);
      const snap = await ref.get();
      const d = snap.exists ? snap.data() : {};
      const lastMs = d.bankConfirmLastStrikeAt ? new Date(d.bankConfirmLastStrikeAt).getTime() : 0;
      const within7Days = lastMs > 0 && (Date.now() - lastMs) < 7 * 24 * 3600 * 1000;
      const nextStrikes = (within7Days ? Number(d.bankConfirmStrikes || 0) : 0) + 1;
      const patch = {
        bankConfirmStrikes: nextStrikes,
        bankConfirmLastStrikeAt: new Date().toISOString(),
        bankConfirmLastStrikeOrder: orderId || '',
      };
      if (nextStrikes >= cfg.bankConfirmStrikeLimit) {
        patch.bankConfirmBlocked = true;
      } else if (nextStrikes >= 2) {
        patch.bankConfirmCooldownUntil = new Date(Date.now() + cfg.bankConfirmCooldownHours * 3600 * 1000).toISOString();
      }
      await ref.update(patch);
      if (window.State?.currentUser?.uid === uid) Object.assign(window.State.currentUser, patch);
      if (typeof window.saveNotificationToFirestore === 'function') {
        const msg = patch.bankConfirmBlocked
          ? `تم إلغاء الطلب #${orderId} لانتهاء مهلة السداد، وتفعيل الدفع المسبق لحسابك نظراً لتكرار المخالفة (${nextStrikes}/${cfg.bankConfirmStrikeLimit}).`
          : (patch.bankConfirmCooldownUntil
              ? `تم إلغاء الطلب #${orderId} لانتهاء مهلة السداد، وتعليق ميزة «التأكيد قبل التحويل» لمدة ${cfg.bankConfirmCooldownHours} ساعة.`
              : `تم إلغاء الطلب #${orderId} لانتهاء مهلة السداد (${cfg.bankConfirmPaymentWindowMins} دقيقة). يرجى الالتزام بموعد السداد مستقبلاً.`);
        await window.saveNotificationToFirestore(uid, {
          title: '⏳ انتهت مهلة سداد الطلب',
          body: msg,
          type: 'payment_timeout_strike',
          icon: '⚠️'
        }).catch(() => {});
      }
      return true;
    } catch (e) {
      console.warn('[RSE.recordStrike]', e);
      return false;
    }
  }

  async function expireOverdueBankPreConfirmOrders() {
    if (!window.db) return 0;
    const nowMs = Date.now();
    const role = window.State?.currentUser?.role || '';
    const uid = window.State?.currentUser?.uid || '';
    if (!uid) return 0;
    const isPriv = role === 'admin' || role === 'staff';
    const candidates = (window.AppData?.orders || []).filter(o =>
      o.paymentMethod === 'bank_transfer' &&
      !o.depositVerified &&
      o.paymentStatus === 'awaiting_transfer' &&
      o.status === 'pending_payment' &&
      o.paymentDeadlineAt &&
      new Date(o.paymentDeadlineAt).getTime() < nowMs &&
      (isPriv || o.customerId === uid || o.userId === uid)
    );
    let cancelled = 0;
    for (const o of candidates) {
      try {
        await window.fsUpdate('orders', o.id, {
          status: 'cancelled',
          cancelReason: 'انتهاء مهلة التحويل البنكي بعد تأكيد التوفر',
          cancelledAt: new Date().toISOString(),
        });
        await recordBankPreConfirmStrike(o.customerId || o.userId, o.orderId || o.id, 'payment_timeout');
        cancelled++;
      } catch (_) {}
    }
    return cancelled;
  }

  /* ── تسعير التوريد السري لكل مزود (معزول في خزنة الإدارة فقط) ─────── */
  function getVendorCostPrice(product, vendorId) {
    if (!product || !vendorId) return null;
    const privMap = window.AppData?.productVendorCosts?.[product.id];
    const raw = (privMap && privMap[vendorId] !== undefined)
      ? privMap[vendorId]
      : product.vendorCostPrices?.[vendorId];
    const num = Number(raw);
    return (Number.isFinite(num) && num > 0) ? num : null;
  }

  async function saveVendorCostPrices(productId) {
    if (!productId || !window.db) return false;
    const inputs = document.querySelectorAll(`.rse-cost-inp[data-pid="${productId}"]`);
    const costMap = {};
    inputs.forEach(inp => {
      const vid = inp.getAttribute('data-vid');
      const val = parseFloat(inp.value);
      if (vid && Number.isFinite(val) && val > 0) {
        costMap[vid] = Math.round(val * 100) / 100;
      }
    });
    try {
      // Save secret wholesale costs in admin-only collection (never public store_products)
      await window.db.collection('product_vendor_costs').doc(productId).set({
        prices: costMap,
        updatedAt: Date.now()
      }, { merge: true });
      // Auto-purge legacy field from public store_products doc if present
      const delFn = window.firebase?.firestore?.FieldValue?.delete;
      if (typeof delFn === 'function') {
        await window.db.collection('store_products').doc(productId).update({
          vendorCostPrices: delFn()
        }).catch(() => {});
      }
      if (!window.AppData) window.AppData = {};
      if (!window.AppData.productVendorCosts) window.AppData.productVendorCosts = {};
      window.AppData.productVendorCosts[productId] = costMap;
      const local = (window.AppData.storeProducts || []).find(p => p.id === productId);
      if (local && 'vendorCostPrices' in local) delete local.vendorCostPrices;
      _toast('✅ تم حفظ أسعار التوريد السرية في الخزنة الإدارية الخاصة بنجاح!', 'success');
      openAdminVendorStockModal(productId);
      return true;
    } catch (e) {
      _toast('خطأ في حفظ أسعار التوريد: ' + (e?.message || ''), 'error');
      return false;
    }
  }

  /* ── نافذة الإدارة لفحص وتفعيل توفر المزودين + أسعار التوريد السرية ─ */
  function openAdminVendorStockModal(productId) {
    const p = (window.AppData?.storeProducts || []).find(x => x.id === productId);
    if (!p) return;
    const vendors = Array.isArray(p.assignedVendors) ? p.assignedVendors : [];
    const cooldownHrs = getConfig().vendorOutOfStockCooldownHours;
    const retailPrice = Number(p.price || 0);

    window.openModal(`
      <div class="modal-header">
        <h2 class="modal-title">📦 توفر المزودين وأسعار التوريد السرية — ${_esc(p.name)}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:12px;line-height:1.6">
        سعر البيع الموحّد للعميل: <strong style="color:#10b981">${_esc(_fmtFee(retailPrice))}</strong>
        · يُجمّد المزود النافد <strong>${cooldownHrs} ساعة</strong> تلقائياً دون إيقاف المنتج عن الباقين.
        <span style="display:block;color:#a78bfa;margin-top:2px">🔒 أسعار التوريد أدناه سرية تماماً ولا تظهر للعميل؛ عند تساوي رسوم التوصيل يختار النظام تلقائياً <strong>أعلى هامش ربح للمنصة</strong>.</span>
      </div>
      ${vendors.length ? vendors.map(vid => {
        const u = (window.AppData?.users || []).find(x => x.id === vid || x.uid === vid);
        const st = getVendorProductStatus(p, vid);
        const vLoc = _getVendorLocation(vid, p.vendorLocations);
        const oosCnt = Number(p.vendorAvailability?.[vid]?.outOfStockCount || 0);
        const costVal = getVendorCostPrice(p, vid);
        const margin = (costVal != null && retailPrice > 0) ? Math.round((retailPrice - costVal) * 100) / 100 : null;
        const marginPct = (margin != null && retailPrice > 0) ? Math.round((margin / retailPrice) * 100) : null;
        return `
          <div class="rse-restock-item" style="align-items:flex-start;flex-direction:column;gap:8px">
            <div style="display:flex;align-items:center;justify-content:space-between;width:100%;gap:8px;flex-wrap:wrap">
              <div>
                <div style="font-weight:800;font-size:13px">${_esc(u?.name || vid)} ${oosCnt >= 3 ? `<span class="badge badge-rose" style="font-size:10px">⚠️ نفد ${oosCnt} مرات</span>` : ''}</div>
                <div style="font-size:11px;color:var(--text-muted)">📍 ${_esc(vLoc.zoneName || 'غير محدد')}${vLoc.subzoneName ? ' › ' + _esc(vLoc.subzoneName) : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px">
                <span class="badge ${st.available ? 'badge-teal' : 'badge-rose'}">
                  ${st.status === 'cooldown_expired' ? '🔄 جاهز لإعادة الاختبار' : (st.available ? '✅ متوفر' : '🔴 غير متوفر')}
                </span>
                ${st.available
                  ? `<button type="button" class="btn btn-sm btn-warning" onclick="RegionScopeEngine.markVendorProductOutOfStock('${_escAttr(p.id)}','${_escAttr(vid)}','admin_pause').then(()=>RegionScopeEngine.openAdminVendorStockModal('${_escAttr(p.id)}'))">⏸️ تجميد</button>`
                  : `<button type="button" class="btn btn-sm btn-success" onclick="RegionScopeEngine.markVendorProductRestocked('${_escAttr(p.id)}','${_escAttr(vid)}').then(()=>RegionScopeEngine.openAdminVendorStockModal('${_escAttr(p.id)}'))">✅ تفعيل</button>`}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:8px;width:100%;flex-wrap:wrap;background:rgba(124,58,237,0.05);border-radius:8px;padding:7px 10px">
              <label style="font-size:11.5px;font-weight:700;color:var(--text-secondary)">🔒 سعر التوريد السري:</label>
              <input type="number" min="0" step="0.01" class="form-control rse-cost-inp" data-pid="${_escAttr(p.id)}" data-vid="${_escAttr(vid)}"
                     value="${costVal != null ? costVal : ''}" placeholder="اختياري (يُستخدم عمولة النسبة افتراضياً)"
                     style="max-width:160px;padding:5px 8px;font-size:12.5px;font-weight:700">
              ${margin != null ? `<span class="badge ${margin >= 0 ? 'badge-teal' : 'badge-rose'}" style="font-size:11px">الربح: ${_esc(_fmtFee(margin))} (${marginPct}%)</span>` : ''}
            </div>
          </div>
        `;
      }).join('') + `
        <button type="button" class="btn btn-primary btn-block" style="margin-top:14px" onclick="RegionScopeEngine.saveVendorCostPrices('${_escAttr(p.id)}')">
          💾 حفظ أسعار التوريد السرية
        </button>`
      : `<div class="empty-state"><div class="empty-title">لا يوجد مزودون مرتبطون بهذا المنتج</div></div>`}
    `);
  }

  /* ── موافقة العميل اللطيفة عند تحويل الطلب لمنطقة أخرى بفرق رسوم ─ */
  function openCustomerZoneApprovalModal(orderId) {
    const o = (window.AppData?.orders || []).find(x => x.id === orderId);
    if (!o || !o.pendingZoneSwitch) return;
    const sw = o.pendingZoneSwitch;
    const diff = Number(sw.feeDelta || 0);
    const newFee = Number(sw.newFee || 0);
    const oldFee = Number(sw.oldFee || 0);
    const newTotal = Number(sw.newTotal || 0);
    const isBankPaid = o.paymentMethod === 'bank_transfer' && o.depositVerified === true;

    window.openModal(`
      <div class="modal-header">
        <h2 class="modal-title">📍 تحديث مصدر تجهيز الطلب</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div style="font-family:'Cairo',sans-serif;line-height:1.7">
        <div class="rse-approval-banner">
          نعتذر منك، نفد المنتج مؤقتاً في منطقتك (<strong>${_esc(sw.customerZone || 'منطقتك')}</strong>)،
          لكننا وجدناه متوفراً وجاهزاً في منطقة <strong>${_esc(sw.newZone || 'أخرى')}</strong>.
        </div>
        <div style="background:var(--bg-secondary,rgba(255,255,255,0.03));border:1px solid var(--border);border-radius:12px;padding:12px 14px;margin:12px 0;font-size:13px">
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="color:var(--text-muted)">رسوم التوصيل السابقة:</span>
            <span>${_esc(_fmtFee(oldFee))}</span>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="color:var(--text-muted)">رسوم التوصيل الجديدة (${_esc(sw.newZone || '')} ← ${_esc(sw.customerZone || '')}):</span>
            <strong style="color:#f59e0b">${_esc(_fmtFee(newFee))}</strong>
          </div>
          <div style="display:flex;justify-content:space-between;margin-bottom:6px">
            <span style="color:var(--text-muted)">فرق التوصيل المطلوب:</span>
            <strong style="color:#f59e0b">+${_esc(_fmtFee(diff))}</strong>
          </div>
          <div style="border-top:1px dashed var(--border);margin:8px 0"></div>
          <div style="display:flex;justify-content:space-between;align-items:center">
            <strong>الإجمالي المحدّث:</strong>
            <strong style="font-size:18px;color:#10b981">${_esc(_fmtFee(newTotal))}</strong>
          </div>
        </div>
        ${isBankPaid && diff > 0 ? `
          <div class="form-group" style="margin:12px 0">
            <label class="form-label">🏦 لقد قمت بالتحويل البنكي مسبقاً — كيف تفضل سداد <strong>فرق التوصيل فقط (${_esc(_fmtFee(diff))})</strong>؟</label>
            <select class="form-control" id="rse-zone-delta-method">
              <option value="cod_delta" selected>💵 دفع فرق التوصيل (${_esc(_fmtFee(diff))}) نقداً للمندوب عند الاستلام</option>
              <option value="wallet_delta">💰 خصم فرق التوصيل (${_esc(_fmtFee(diff))}) من رصيد المحفظة</option>
              <option value="bank_delta">🏦 رفع إيصال تحويل بنكي إضافي للفرق لاحقاً</option>
            </select>
          </div>
        ` : ''}
        <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:14px">
          <button type="button" class="btn btn-primary" style="flex:1" onclick="RegionScopeEngine.respondZoneApproval('${_escAttr(orderId)}', true, document.getElementById('rse-zone-delta-method')?.value || '')">
            ✅ موافق — أكمل الطلب من ${_esc(sw.newZone || 'المنطقة الأخرى')}
          </button>
          <button type="button" class="btn btn-danger" style="flex:1" onclick="RegionScopeEngine.respondZoneApproval('${_escAttr(orderId)}', false)">
            ❌ إلغاء الطلب${isBankPaid ? ' واسترداد المبلغ للمحفظة' : ''}
          </button>
        </div>
      </div>
    `);
  }

  async function respondZoneApproval(orderId, accepted, deltaMethod = '') {
    const o = (window.AppData?.orders || []).find(x => x.id === orderId);
    if (!o || !o.pendingZoneSwitch) return false;
    const sw = o.pendingZoneSwitch;
    const nowIso = new Date().toISOString();
    const orderCur = o.currency || (window.CurrencyEngine?.BASE_CODE || 'YER_NEW');
    const isWalletPaid = o.paymentMethod === 'wallet' && (o.paymentStatus === 'paid' || o.depositVerified === true);
    const isBankPaid = o.paymentMethod === 'bank_transfer' && o.depositVerified === true;
    const feeDelta = Math.max(0, Number(sw.feeDelta || 0));

    if (typeof window.showLoader === 'function') window.showLoader();
    try {
      if (accepted) {
        let deltaPaidWallet = 0;
        let remainingCodDelta = Number(o.remainingCodDelta || 0);
        let extraPatch = {};

        // 1. طلب مدفوع بالمحفظة أو اختار العميل دفع فرق الإيداع البنكي من المحفظة
        if (feeDelta > 0 && ((isWalletPaid) || (isBankPaid && deltaMethod === 'wallet_delta')) && typeof window.deductWallet === 'function') {
          const curBal = typeof window.getBalance === 'function' ? await window.getBalance(o.customerId, orderCur) : 0;
          if (curBal < feeDelta) {
            if (typeof window.hideLoader === 'function') window.hideLoader();
            _toast(`رصيدك غير كافٍ لدفع فرق التوصيل (${_fmtFee(feeDelta)}). المتاح: ${_fmtFee(curBal)}. يمكنك اختيار «الدفع عند الاستلام للفرق» أو شحن المحفظة.`, 'error');
            return false;
          }
          await window.deductWallet(
            o.customerId,
            feeDelta,
            `فرق رسوم توصيل طلب #${o.orderId || orderId} (تحويل من ${sw.prevZone || 'منطقتك'} إلى ${sw.newZone || 'منطقة أخرى'})`,
            o.orderId || orderId,
            orderCur
          );
          deltaPaidWallet = feeDelta;
        } else if (isBankPaid && feeDelta > 0 && deltaMethod === 'cod_delta') {
          // 2. أصل الطلب مدفوع بإيداع بنكي، والفرق يُحصَّل كاش من المندوب عند الاستلام!
          remainingCodDelta = Math.round((remainingCodDelta + feeDelta) * 100) / 100;
          extraPatch.remainingCodDelta = remainingCodDelta;
          extraPatch.zoneDeltaMethod = 'cod_delta';
        } else if (isBankPaid && feeDelta > 0 && deltaMethod === 'bank_delta') {
          extraPatch.zoneDeltaMethod = 'bank_delta';
          extraPatch.zoneDeltaDue = feeDelta;
        }

        await window.fsUpdate('orders', orderId, {
          status: (isBankPaid && deltaMethod === 'bank_delta' && feeDelta > 0) ? 'pending_payment' : 'pending_provider',
          currentVendorIdx: sw.nextVendorIdx,
          providerUid: sw.nextVendorId,
          providerName: sw.nextVendorName || '—',
          vendorId: sw.nextVendorId,
          deliveryFee: Number(sw.newFee || 0),
          total: Number(sw.newTotal || 0),
          zoneApprovedByCustomer: true,
          zoneApprovedAt: nowIso,
          zoneDeltaPaidFromWallet: deltaPaidWallet,
          pendingZoneSwitch: null,
          ...extraPatch,
          routingLog: [...(o.routingLog || []), {
            at: nowIso,
            msg: `وافق العميل على التحويل إلى منطقة ${sw.newZone || 'أخرى'} مع رسوم توصيل ${_fmtFee(sw.newFee)}${deltaPaidWallet > 0 ? ' (خصم الفرق من المحفظة)' : (remainingCodDelta > 0 ? ` (الفرق ${_fmtFee(remainingCodDelta)} يُحصّل كاش عند الاستلام)` : '')}`
          }],
        });
        _toast(remainingCodDelta > 0
          ? `✅ تم تأكيد الطلب — سيُحصّل فرق التوصيل (${_fmtFee(remainingCodDelta)}) فقط عند الاستلام`
          : '✅ تم تأكيد التحويل وإرسال الطلب للتجهيز فوراً', 'success');
      } else {
        // استرداد تلقائي كامل للمحفظة للطلبات المدفوعة بالمحفظة أو الإيداع البنكي المؤكد!
        const paidTotal = Number(o.total || 0);
        const shouldRefund = (isWalletPaid || isBankPaid) && paidTotal > 0 && typeof window.creditWallet === 'function';
        if (shouldRefund) {
          await window.creditWallet(
            o.customerId,
            paidTotal,
            `استرداد تلقائي — إلغاء طلب #${o.orderId || orderId} لعدم الموافقة على فرق توصيل منطقة ${sw.newZone || 'أخرى'}`,
            o.orderId || orderId,
            orderCur
          );
        }
        await window.fsUpdate('orders', orderId, {
          status: 'cancelled',
          cancelReason: `رفض العميل فرق رسوم التوصيل من منطقة ${sw.newZone || 'أخرى'}`,
          refundedToWallet: shouldRefund ? paidTotal : 0,
          cancelledAt: nowIso,
          pendingZoneSwitch: null,
          routingLog: [...(o.routingLog || []), { at: nowIso, msg: `رفض العميل التحويل إلى منطقة ${sw.newZone || 'أخرى'} وتم إلغاء الطلب${shouldRefund ? ' واسترداد كامل المبلغ للمحفظة' : ''}` }],
        });
        _toast(shouldRefund
          ? `تم إلغاء الطلب وإعادة ${_fmtFee(paidTotal)} فوراً إلى محفظتك`
          : 'تم إلغاء الطلب بناءً على رغبتك', 'info');
      }
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      _toast('تعذر تحديث الطلب: ' + (e?.message || ''), 'error');
      return false;
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  /* ── بطاقة إعدادات الإدارة داخل «الإعدادات العامة للمنصة» ──────── */
  function renderAdminSettingsCard() {
    const cfg = getConfig();
    return `
      <div class="settings-card" id="rse-admin-settings-card" style="max-width:760px;margin-bottom:20px;border:1.5px solid rgba(6,182,212,0.35);background:rgba(6,182,212,0.03)">
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:14px">
          <div style="width:42px;height:42px;border-radius:12px;background:rgba(6,182,212,0.16);display:flex;align-items:center;justify-content:center;font-size:22px">🌍</div>
          <div>
            <h3 style="margin:0 0 2px;font-size:16px">نطاق المنطقة للمتاجر والشفافية الجغرافية (#72)</h3>
            <p style="margin:0;color:var(--text-secondary);font-size:12.5px">تحكم في فلتر «حد المنطقة / الكل»، مستوى إظهار موقع المنتج، وسياسة تسعير المسارات البعيدة وإعادة فحص نفاد المخزون.</p>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;margin-bottom:14px">
          <div class="form-group" style="margin:0">
            <label class="form-label">الوضع الافتراضي عند فتح المتاجر</label>
            <select class="form-control" id="rse-cfg-default">
              <option value="region" ${cfg.defaultScope === 'region' ? 'selected' : ''}>📍 حد المنطقة (منطقة العميل فقط)</option>
              <option value="all" ${cfg.defaultScope === 'all' ? 'selected' : ''}>🌍 الكل (مع المناطق الأخرى)</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">شفافية موقع المنتج لمتاجر المنصة</label>
            <select class="form-control" id="rse-cfg-transp">
              <option value="zone" ${cfg.locationTransparency === 'zone' ? 'selected' : ''}>🟡 المنطقة العامة فقط (موصى به — مثل: فوة)</option>
              <option value="hide" ${cfg.locationTransparency === 'hide' ? 'selected' : ''}>🔒 مخفي تماماً (مخزون خارجي فقط)</option>
              <option value="full" ${cfg.locationTransparency === 'full' ? 'selected' : ''}>📍 عرض كامل للموقع</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">سياسة المسار غير المسعّر بين المناطق</label>
            <select class="form-control" id="rse-cfg-policy">
              <option value="block_delivery" ${cfg.unpricedRoutePolicy === 'block_delivery' ? 'selected' : ''}>🛡️ منع التوصيل حتى تسعيره (حماية الهامش)</option>
              <option value="fallback_fee" ${cfg.unpricedRoutePolicy === 'fallback_fee' ? 'selected' : ''}>💰 تطبيق رسوم شحن احتياطية بين المناطق</option>
            </select>
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">رسوم الشحن الاحتياطية (عند تفعيلها)</label>
            <input class="form-control" id="rse-cfg-fallback" type="number" min="0" value="${cfg.interRegionFallbackFee}">
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">مهلة إعادة فحص نفاد المخزون (ساعات)</label>
            <input class="form-control" id="rse-cfg-cooldown" type="number" min="1" max="168" value="${cfg.vendorOutOfStockCooldownHours}">
          </div>

          <div class="form-group" style="margin:0">
            <label class="form-label">سقف فرق التوصيل التلقائي (0 = اسأل دائماً)</label>
            <input class="form-control" id="rse-cfg-autodiff" type="number" min="0" value="${cfg.autoApproveZoneDiffMax}">
          </div>
        </div>

        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;margin-bottom:10px">
          <input type="checkbox" id="rse-cfg-showuncov" ${cfg.showUncoveredInAll ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--primary)">
          <span>إظهار المتاجر والمنتجات <strong>غير المغطاة بالتوصيل</strong> في وضع «الكل» مع زر «اطلب توفير توصيل» (لقياس الطلب الفعلي)</span>
        </label>

        <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:13px;margin-bottom:10px">
          <input type="checkbox" id="rse-cfg-preconfirm-bank" ${cfg.confirmAvailabilityBeforeBankDeposit ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--primary)">
          <span><strong>تأكيد التوفر والسعر النهائي قبل الإيداع البنكي</strong> (موصى به — العميل يحوّل مرة واحدة فقط بمبلغ مضمون 100%)</span>
        </label>

        <div style="background:rgba(245,158,11,0.06);border:1px solid rgba(245,158,11,0.28);border-radius:12px;padding:12px;margin-bottom:14px">
          <div style="font-size:12.5px;font-weight:800;color:#f59e0b;margin-bottom:8px">🛡️ جدار الحماية من الطلبات الوهمية (مكافحة التلاعب)</div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px">
            <div>
              <label class="form-label" style="font-size:11px">أقصى طلبات غير مدفوعة متزامنة</label>
              <input class="form-control" id="rse-cfg-maxactive" type="number" min="1" max="10" value="${cfg.bankConfirmMaxActiveOrders}">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">مهلة السداد بعد التأكيد (دقيقة)</label>
              <input class="form-control" id="rse-cfg-ttl" type="number" min="5" max="1440" value="${cfg.bankConfirmPaymentWindowMins}">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">حد المخالفات قبل حجب الميزة</label>
              <input class="form-control" id="rse-cfg-strikes" type="number" min="1" max="10" value="${cfg.bankConfirmStrikeLimit}">
            </div>
            <div>
              <label class="form-label" style="font-size:11px">سقف إلزام الدفع المسبق (0 = بلا سقف)</label>
              <input class="form-control" id="rse-cfg-highval" type="number" min="0" value="${cfg.bankConfirmHighValueThreshold}">
            </div>
          </div>
        </div>

        <button type="button" class="btn btn-primary" onclick="RegionScopeEngine._saveAdminConfig()">💾 حفظ إعدادات نطاق المناطق</button>
      </div>
    `;
  }

  async function _saveAdminConfig() {
    const regionScopeConfig = {
      defaultScope: document.getElementById('rse-cfg-default')?.value === 'all' ? 'all' : 'region',
      locationTransparency: document.getElementById('rse-cfg-transp')?.value || 'zone',
      unpricedRoutePolicy: document.getElementById('rse-cfg-policy')?.value === 'fallback_fee' ? 'fallback_fee' : 'block_delivery',
      interRegionFallbackFee: Math.max(0, parseFloat(document.getElementById('rse-cfg-fallback')?.value || '0') || 0),
      vendorOutOfStockCooldownHours: Math.max(1, parseInt(document.getElementById('rse-cfg-cooldown')?.value || '24', 10) || 24),
      autoApproveZoneDiffMax: Math.max(0, parseFloat(document.getElementById('rse-cfg-autodiff')?.value || '0') || 0),
      showUncoveredInAll: !!document.getElementById('rse-cfg-showuncov')?.checked,
      confirmAvailabilityBeforeBankDeposit: !!document.getElementById('rse-cfg-preconfirm-bank')?.checked,
      bankConfirmMaxActiveOrders: Math.max(1, parseInt(document.getElementById('rse-cfg-maxactive')?.value || '1', 10) || 1),
      bankConfirmPaymentWindowMins: Math.max(5, parseInt(document.getElementById('rse-cfg-ttl')?.value || '30', 10) || 30),
      bankConfirmStrikeLimit: Math.max(1, parseInt(document.getElementById('rse-cfg-strikes')?.value || '3', 10) || 3),
      bankConfirmCooldownHours: cfg.bankConfirmCooldownHours,
      bankConfirmHighValueThreshold: Math.max(0, parseFloat(document.getElementById('rse-cfg-highval')?.value || '0') || 0),
    };
    try {
      if (!window.AppData) window.AppData = {};
      if (!window.AppData.appSettings) window.AppData.appSettings = {};
      window.AppData.appSettings.regionScopeConfig = regionScopeConfig;
      await window.db.collection(SETTINGS_COL).doc(SETTINGS_DOC).set({ regionScopeConfig }, { merge: true });
      _toast('✅ تم حفظ إعدادات نطاق المناطق والشفافية بنجاح', 'success');
      if (typeof window.render === 'function') await window.render();
    } catch (e) {
      _toast('خطأ في الحفظ: ' + (e?.message || ''), 'error');
    }
  }

  /* ── التصدير العالمي ─────────────────────────────────────────── */
  window.RegionScopeEngine = {
    FEATURE_KEY,
    DEFAULT_CONFIG,
    getConfig,
    isFeatureVisible,
    isFeatureAccessible,
    getActiveScope,
    setActiveScope,
    getStoreOwnerType,
    resolveCustomerLocation,
    getVendorProductStatus,
    isVendorAvailableForProduct,
    markVendorProductOutOfStock,
    markVendorProductRestocked,
    notifyExpiredCooldownVendors,
    subscribeRestockAlert,
    evaluateProductForCustomer,
    evaluateStoreForCustomer,
    filterAndSortStores,
    filterAndSortProducts,
    renderScopeToggleBar,
    renderScopeBadgeHtml,
    renderSmartEmptyStateHtml,
    updateSearchFallbackBanner,
    renderCartShipmentsBreakdown,
    requestMissingRoute,
    renderVendorRestockPanel,
    openAdminVendorStockModal,
    getVendorCostPrice,
    saveVendorCostPrices,
    checkBankPreConfirmEligibility,
    recordBankPreConfirmStrike,
    expireOverdueBankPreConfirmOrders,
    openCustomerZoneApprovalModal,
    respondZoneApproval,
    renderAdminSettingsCard,
    _saveAdminConfig,
  };
})();
