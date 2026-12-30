// ══════════════════════════════════════════════════════════════════
//  محجوز — نظام أسعار التوصيل الذكي
//  delivery-pricing.js
//  الترتيب: أنواع المركبات → المناطق → العناوين الفرعية → المسارات
// ══════════════════════════════════════════════════════════════════

// ─── Cache للبيانات ───────────────────────────────────────────────
window.AppData.deliveryVehicleTypes = window.AppData.deliveryVehicleTypes || [];
window.AppData.deliveryGovernorates = window.AppData.deliveryGovernorates || [];
window.AppData.deliveryZones        = window.AppData.deliveryZones        || [];
window.AppData.deliverySubzones     = window.AppData.deliverySubzones     || [];
window.AppData.deliveryRoutes       = window.AppData.deliveryRoutes       || [];

// ══════════════════════════════════════════════════════════════════
//  أنواع المركبات — CRUD
// ══════════════════════════════════════════════════════════════════
window.dp_loadVehicleTypes = async function() {
  try {
    const snap = await Promise.race([
      db.collection('delivery_vehicle_types').get(),
      new Promise(r => setTimeout(() => r({ docs: [] }), 5000)),
    ]);
    AppData.deliveryVehicleTypes = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.order || 99) - (b.order || 99));
    return AppData.deliveryVehicleTypes;
  } catch(e) {
    console.warn('[DeliveryPricing] فشل تحميل أنواع المركبات:', e);
    return [];
  }
};

window.dp_saveVehicleType = async function(data, id = null) {
  try {
    const count = (AppData.deliveryVehicleTypes || []).length;
    const payload = {
      name:   data.name?.trim(),
      icon:   data.icon?.trim()  || '🚗',
      color:  data.color         || '#3b82f6',
      active: data.active !== false,
      order:  Number(data.order) || (count + 1),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (id) {
      await db.collection('delivery_vehicle_types').doc(id).update(payload);
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('delivery_vehicle_types').add(payload);
    }
    await dp_loadVehicleTypes();
    return true;
  } catch(e) {
    console.error('[DeliveryPricing] فشل حفظ نوع المركبة:', e);
    return false;
  }
};

window.dp_deleteVehicleType = async function(id) {
  try {
    const routeSnap = await db.collection('delivery_routes').where('vehicleTypeId','==',id).get();
    await Promise.all(routeSnap.docs.map(d => d.ref.delete()));
    await db.collection('delivery_vehicle_types').doc(id).delete();
    await dp_loadVehicleTypes();
    return true;
  } catch(e) { return false; }
};

// ══════════════════════════════════════════════════════════════════
//  المحافظات — CRUD
// ══════════════════════════════════════════════════════════════════
window.dp_loadGovernorates = async function() {
  try {
    const snap = await Promise.race([
      db.collection('delivery_governorates').get(),
      new Promise(r => setTimeout(() => r({ docs: [] }), 5000)),
    ]);
    AppData.deliveryGovernorates = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
    return AppData.deliveryGovernorates;
  } catch(e) {
    console.warn('[DeliveryPricing] فشل تحميل المحافظات:', e);
    return [];
  }
};

window.dp_saveGovernorate = async function(data, id = null) {
  try {
    const payload = {
      name:   data.name?.trim(),
      active: data.active !== false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    let resultId = id;
    if (id) {
      await db.collection('delivery_governorates').doc(id).update(payload);
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      const docRef = await db.collection('delivery_governorates').add(payload);
      resultId = docRef.id;
    }
    await dp_loadGovernorates();
    return resultId || true;
  } catch(e) {
    console.error('[DeliveryPricing] فشل حفظ المحافظة:', e);
    return false;
  }
};

window.dp_deleteGovernorate = async function(id) {
  try {
    const zonesSnap = await db.collection('delivery_zones').where('govId','==',id).get();
    await Promise.all(zonesSnap.docs.map(d => d.ref.update({ govId: null })));
    await db.collection('delivery_governorates').doc(id).delete();
    await dp_loadAll();
    return true;
  } catch(e) { return false; }
};

// ══════════════════════════════════════════════════════════════════
//  المناطق الرئيسية — CRUD
// ══════════════════════════════════════════════════════════════════
window.dp_loadZones = async function() {
  try {
    const snap = await Promise.race([
      db.collection('delivery_zones').get(),
      new Promise(r => setTimeout(() => r({ docs: [] }), 5000)),
    ]);
    AppData.deliveryZones = snap.docs
      .map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
    return AppData.deliveryZones;
  } catch(e) {
    console.warn('[DeliveryPricing] فشل تحميل المناطق:', e);
    return [];
  }
};

window.dp_saveZone = async function(data, id = null) {
  try {
    const payload = {
      name:   data.name?.trim(),
      govId:  data.govId || null,
      active: data.active !== false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (id) {
      await db.collection('delivery_zones').doc(id).update(payload);
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('delivery_zones').add(payload);
    }
    await dp_loadZones();
    return true;
  } catch(e) {
    console.error('[DeliveryPricing] فشل حفظ المنطقة:', e);
    return false;
  }
};

window.dp_deleteZone = async function(id) {
  try {
    const [routeSnap, subSnap] = await Promise.all([
      db.collection('delivery_routes').where('zoneId','==',id).get(),
      db.collection('delivery_subzones').where('zoneId','==',id).get(),
    ]);
    await Promise.all([
      ...routeSnap.docs.map(d => d.ref.delete()),
      ...subSnap.docs.map(d => d.ref.delete()),
    ]);
    await db.collection('delivery_zones').doc(id).delete();
    await dp_loadAll();
    return true;
  } catch(e) { return false; }
};

// ══════════════════════════════════════════════════════════════════
//  العناوين الفرعية — CRUD (قاعدة بيانات العناوين المشتركة)
// ══════════════════════════════════════════════════════════════════
window.dp_loadSubzones = async function(zoneId = null) {
  try {
    let query = db.collection('delivery_subzones');
    if (zoneId) query = query.where('zoneId','==',zoneId);
    const snap = await Promise.race([
      query.get(),
      new Promise(r => setTimeout(() => r({ docs: [] }), 5000)),
    ]);
    const subzones = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!zoneId) AppData.deliverySubzones = subzones;
    return subzones;
  } catch(e) {
    console.warn('[DeliveryPricing] فشل تحميل العناوين الفرعية:', e);
    return [];
  }
};

window.dp_saveSubzone = async function(data, id = null) {
  try {
    const payload = {
      zoneId: data.zoneId,
      name:   data.name?.trim(),
      active: data.active !== false,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (id) {
      await db.collection('delivery_subzones').doc(id).update(payload);
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('delivery_subzones').add(payload);
    }
    await dp_loadSubzones();
    return true;
  } catch(e) {
    console.error('[DeliveryPricing] فشل حفظ العنوان الفرعي:', e);
    return false;
  }
};

window.dp_deleteSubzone = async function(id) {
  try {
    await db.collection('delivery_subzones').doc(id).delete();
    await dp_loadSubzones();
    return true;
  } catch(e) { return false; }
};

// ══════════════════════════════════════════════════════════════════
//  المسارات والأسعار — CRUD
// ══════════════════════════════════════════════════════════════════
window.dp_loadRoutes = async function(zoneId = null) {
  try {
    let query = db.collection('delivery_routes').where('active','==',true);
    if (zoneId) query = query.where('zoneId','==',zoneId);
    const snap = await Promise.race([
      query.get(),
      new Promise(r => setTimeout(() => r({ docs: [] }), 5000)),
    ]);
    const routes = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    if (!zoneId) AppData.deliveryRoutes = routes;
    return routes;
  } catch(e) {
    console.warn('[DeliveryPricing] فشل تحميل المسارات:', e);
    return [];
  }
};

window.dp_saveRoute = async function(data, id = null) {
  try {
    const payload = {
      vehicleTypeId: data.vehicleTypeId,
      zoneId:        data.zoneId,
      fromArea:      data.fromArea?.trim(),
      toArea:        data.toArea?.trim(),
      price:         Number(data.price) || 0,
      active:        data.active !== false,
      updatedAt:     firebase.firestore.FieldValue.serverTimestamp(),
    };
    if (id) {
      await db.collection('delivery_routes').doc(id).update(payload);
    } else {
      payload.createdAt = firebase.firestore.FieldValue.serverTimestamp();
      await db.collection('delivery_routes').add(payload);
    }
    await dp_loadRoutes();
    return true;
  } catch(e) {
    console.error('[DeliveryPricing] فشل حفظ المسار:', e);
    return false;
  }
};

window.dp_deleteRoute = async function(id) {
  try {
    await db.collection('delivery_routes').doc(id).delete();
    await dp_loadRoutes();
    return true;
  } catch(e) { return false; }
};

// ══════════════════════════════════════════════════════════════════
//  تحميل الكل دفعة واحدة
// ══════════════════════════════════════════════════════════════════
window.dp_loadAll = async function() {
  await Promise.all([
    dp_loadVehicleTypes(),
    dp_loadGovernorates(),
    dp_loadZones(),
    dp_loadSubzones(),
    dp_loadRoutes(),
  ]);
};

// ══════════════════════════════════════════════════════════════════
//  محرك التسعير التلقائي والهجين بالمسافة والشرائح المتدرجة (#73)
//  يدعم: يدوي فقط | تلقائي بالمسافة | هجين ذكي (GPS أولاً ← يدوي)
// ══════════════════════════════════════════════════════════════════
window.DP_AUTO_DEFAULTS = {
  mode: 'hybrid',                  // 'manual' | 'auto' | 'hybrid'
  pricingStyle: 'tiered',          // 'simple' | 'tiered'
  baseFee: 500,                    // رسوم فتح العداد (ر.ي جديد)
  baseIncludedMeters: 1000,        // المسافة المشمولة برسوم الفتح (متر)
  minFee: 500,                     // الحد الأدنى لسعر التوصيل
  maxFee: 0,                       // السقف الأعلى (0 = بدون سقف)
  roadFactor: 1.25,                // معامل الطرق لتعويض التفافات الشوارع عن المسافة المستقيمة
  roundingStep: 50,                // تقريب السعر لأقرب (1 / 50 / 100 / 250) ريال
  // الوضع المبسّط: X ريال لكل Y متر
  simpleUnitMeters: 1,
  simplePricePerUnit: 1,
  // وضع الشرائح المتدرجة (الأمثل للمناطق الكبيرة مثل فوة ← فوة و فوة ← روكب)
  brackets: [
    { fromKm: 1,  toKm: 5,    unitMeters: 1000, pricePerUnit: 150 },
    { fromKm: 5,  toKm: 15,   unitMeters: 1000, pricePerUnit: 100 },
    { fromKm: 15, toKm: null, unitMeters: 1000, pricePerUnit: 70  },
  ],
};

window.dp_getAutoConfig = function() {
  const raw = (window.AppData?.appSettings?.deliveryPricingConfig) || {};
  const d = window.DP_AUTO_DEFAULTS;
  const mode = ['manual', 'auto', 'hybrid'].includes(raw.mode) ? raw.mode : d.mode;
  const pricingStyle = ['simple', 'tiered'].includes(raw.pricingStyle) ? raw.pricingStyle : d.pricingStyle;
  const brackets = Array.isArray(raw.brackets) && raw.brackets.length
    ? raw.brackets.map(b => ({
        fromKm: Math.max(0, Number(b.fromKm) || 0),
        toKm: (b.toKm === null || b.toKm === '' || b.toKm === undefined || Number(b.toKm) <= 0) ? null : Number(b.toKm),
        unitMeters: Math.max(1, Number(b.unitMeters) || 1000),
        pricePerUnit: Math.max(0, Number(b.pricePerUnit) || 0),
      }))
    : d.brackets.map(b => ({ ...b }));
  brackets.sort((a, b) => a.fromKm - b.fromKm);

  return {
    mode,
    pricingStyle,
    baseFee: Math.max(0, Number(raw.baseFee ?? d.baseFee) || 0),
    baseIncludedMeters: Math.max(0, Number(raw.baseIncludedMeters ?? d.baseIncludedMeters) || 0),
    minFee: Math.max(0, Number(raw.minFee ?? d.minFee) || 0),
    maxFee: Math.max(0, Number(raw.maxFee ?? d.maxFee) || 0),
    roadFactor: Math.max(1, Math.min(3, Number(raw.roadFactor ?? d.roadFactor) || 1.25)),
    roundingStep: Math.max(1, Number(raw.roundingStep ?? d.roundingStep) || 50),
    simpleUnitMeters: Math.max(1, Number(raw.simpleUnitMeters ?? d.simpleUnitMeters) || 1),
    simplePricePerUnit: Math.max(0, Number(raw.simplePricePerUnit ?? d.simplePricePerUnit) || 0),
    brackets,
  };
};

window.dp_isAutoEnabledBySV = function() {
  if (window.SV && typeof window.SV.isAccessible === 'function' && window.State?.currentUser?.role !== 'admin') {
    return window.SV.isAccessible('auto_distance_pricing');
  }
  return true;
};

window.dp_haversineMeters = function(lat1, lng1, lat2, lng2) {
  const a1 = Number(lat1), o1 = Number(lng1), a2 = Number(lat2), o2 = Number(lng2);
  if (![a1, o1, a2, o2].every(Number.isFinite)) return null;
  if ((a1 === 0 && o1 === 0) || (a2 === 0 && o2 === 0)) return null;
  const R = 6371000;
  const toRad = x => x * Math.PI / 180;
  const dLat = toRad(a2 - a1);
  const dLng = toRad(o2 - o1);
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a1)) * Math.cos(toRad(a2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(Math.min(1, s))));
};

window.dp_calculateDistanceFee = function(rawMeters, overrideCfg = null) {
  const cfg = overrideCfg || dp_getAutoConfig();
  const straightM = Math.max(0, Number(rawMeters) || 0);
  const roadM = Math.round(straightM * cfg.roadFactor);
  const steps = [];
  let total = 0;

  if (cfg.pricingStyle === 'simple') {
    const billableM = Math.max(0, roadM - cfg.baseIncludedMeters);
    const units = billableM / cfg.simpleUnitMeters;
    const distCharge = units * cfg.simplePricePerUnit;
    total = cfg.baseFee + distCharge;
    if (cfg.baseFee > 0) steps.push({ label: `رسوم فتح أساسية (تشمل ${cfg.baseIncludedMeters.toLocaleString('en-US')} م)`, amount: Math.round(cfg.baseFee) });
    steps.push({ label: `${billableM.toLocaleString('en-US')} م × (${cfg.simplePricePerUnit} ر / ${cfg.simpleUnitMeters} م)`, amount: Math.round(distCharge) });
  } else {
    // شرائح متدرّجة احترافية (Progressive Tiered Brackets)
    total = cfg.baseFee;
    if (cfg.baseFee > 0) {
      steps.push({ label: `رسوم فتح أساسية (تشمل أول ${cfg.baseIncludedMeters.toLocaleString('en-US')} م)`, amount: Math.round(cfg.baseFee) });
    }
    const startFloorM = cfg.baseIncludedMeters;
    if (roadM > startFloorM) {
      for (const b of cfg.brackets) {
        const bStartM = Math.max(startFloorM, b.fromKm * 1000);
        const bEndM = b.toKm != null ? b.toKm * 1000 : Infinity;
        if (roadM <= bStartM) continue;
        const coveredM = Math.min(roadM, bEndM) - bStartM;
        if (coveredM <= 0) continue;
        const charge = (coveredM / b.unitMeters) * b.pricePerUnit;
        total += charge;
        const rangeTxt = b.toKm != null ? `${b.fromKm}–${b.toKm} كم` : `فوق ${b.fromKm} كم`;
        steps.push({
          label: `شريحة ${rangeTxt}: ${(coveredM / 1000).toFixed(2)} كم (${b.pricePerUnit} ر / ${b.unitMeters} م)`,
          amount: Math.round(charge),
        });
      }
    }
  }

  let finalFee = total;
  if (cfg.minFee > 0 && finalFee < cfg.minFee) {
    finalFee = cfg.minFee;
    steps.push({ label: `تطبيق الحد الأدنى للسعر`, amount: Math.round(cfg.minFee) });
  }
  if (cfg.maxFee > 0 && finalFee > cfg.maxFee) {
    finalFee = cfg.maxFee;
    steps.push({ label: `تطبيق السقف الأعلى للسعر`, amount: Math.round(cfg.maxFee) });
  }
  if (cfg.roundingStep > 1) {
    finalFee = Math.ceil(finalFee / cfg.roundingStep) * cfg.roundingStep;
  } else {
    finalFee = Math.round(finalFee);
  }

  return {
    fee: finalFee,
    straightMeters: straightM,
    roadMeters: roadM,
    roadKm: Math.round((roadM / 1000) * 100) / 100,
    steps,
    mode: 'auto_distance',
    pricingStyle: cfg.pricingStyle,
  };
};

// ══════════════════════════════════════════════════════════════════
//  حساب سعر التوصيل الموحّد (يدوي / تلقائي / هجين GPS-First Waterfall)
// ══════════════════════════════════════════════════════════════════
window.dp_calculateFee = function(fromArea, toArea, vehicleTypeId = null, opts = null) {
  const cfg = dp_getAutoConfig();
  const autoAllowed = dp_isAutoEnabledBySV();
  const effMode = autoAllowed ? cfg.mode : 'manual';

  // 1) حساب المسافة عبر GPS إن توفرت الإحداثيات
  const hasCoords = opts && opts.fromCoords && opts.toCoords;
  const straightM = hasCoords
    ? dp_haversineMeters(opts.fromCoords.lat, opts.fromCoords.lng, opts.toCoords.lat, opts.toCoords.lng)
    : null;

  // في الوضع «هجين» أو «تلقائي»: إذا وُجدت إحداثيات GPS دقيقة → يُحسب بالمتر والشرائح (يحل فوة ← فوة جذرياً!)
  if ((effMode === 'auto' || effMode === 'hybrid') && straightM != null) {
    const distRes = dp_calculateDistanceFee(straightM, cfg);
    return {
      fee: distRes.fee,
      found: true,
      routeId: 'auto_gps',
      source: 'gps_distance',
      distanceMeters: distRes.roadMeters,
      distanceKm: distRes.roadKm,
      breakdown: distRes.steps,
      zoneName: '',
    };
  }

  // في الوضع «تلقائي» بدون إحداثيات: لا نرجع لمسار يدوي إلا إذا لم تتوفر مسافة صريحة
  if (effMode === 'auto' && opts && Number.isFinite(Number(opts.distanceMeters))) {
    const distRes = dp_calculateDistanceFee(Number(opts.distanceMeters), cfg);
    return {
      fee: distRes.fee,
      found: true,
      routeId: 'auto_meters',
      source: 'explicit_distance',
      distanceMeters: distRes.roadMeters,
      distanceKm: distRes.roadKm,
      breakdown: distRes.steps,
      zoneName: '',
    };
  }

  // 2) المسار اليدوي (delivery_routes) — للوضع اليدوي أو كاحتياطي في الهجين عند غياب GPS
  if (effMode !== 'auto' && fromArea && toArea) {
    const normalize = s => (s || '').trim().toLowerCase().replace(/\s+/g,' ');
    const from = normalize(fromArea);
    const to   = normalize(toArea);
    const routes = AppData.deliveryRoutes || [];
    const route = routes.find(r => {
      if (vehicleTypeId && r.vehicleTypeId !== vehicleTypeId) return false;
      const rFrom = normalize(r.fromArea);
      const rTo   = normalize(r.toArea);
      return (rFrom === from && rTo === to) || (rFrom === to && rTo === from);
    });
    if (route) {
      return {
        fee: Number(route.price) || 0,
        found: true,
        routeId: route.id,
        source: 'manual_route',
        zoneName: (AppData.deliveryZones || []).find(z => z.id === route.zoneId)?.name || '',
      };
    }
  }

  if (fromArea && toArea) dp_notifyMissingRoute(fromArea, toArea);
  return { fee: 0, found: false, routeId: null, source: 'missing' };
};

// ══════════════════════════════════════════════════════════════════
//  واجهة الإدارة الجذابة: إعدادات التسعير التلقائي والهجين + المحاكي الحي
// ══════════════════════════════════════════════════════════════════
window.dp_renderAutoPricingPanel = function() {
  const cfg = dp_getAutoConfig();
  const isSimple = cfg.pricingStyle === 'simple';

  return `
    <div id="dp-auto-pricing-panel" style="background:linear-gradient(135deg,rgba(124,58,237,0.08),rgba(6,182,212,0.05));border:1.5px solid rgba(124,58,237,0.3);border-radius:20px;padding:20px;margin-bottom:26px;font-family:'Cairo',sans-serif">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:16px">
        <div style="display:flex;align-items:center;gap:12px">
          <div style="width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#7c3aed,#06b6d4);display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff;box-shadow:0 6px 18px rgba(124,58,237,0.35)">📏</div>
          <div>
            <h3 style="margin:0;font-size:17px;font-weight:800">محرك تسعير التوصيل الذكي (يدوي / تلقائي بالمسافة / هجين)</h3>
            <p style="margin:2px 0 0;font-size:12px;color:var(--text-secondary)">يحل تسعير المناطق الكبيرة مثل «فوة ← فوة» بحساب المسافة الدقيقة بالمتر (GPS) مع شرائح متدرجة عادلة للعميل ومربحة للمندوب.</p>
          </div>
        </div>
        <span class="badge badge-teal" style="padding:5px 12px;font-size:11.5px">العملة المرجعية: YER_NEW</span>
      </div>

      <!-- 1. اختيار الوضع العام (3 أوضاع) -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin-bottom:16px">
        ${[
          ['manual', '🗺️ يدوي فقط', 'يعتمد على جدول المسارات بالأسفل فقط'],
          ['auto', '📐 تلقائي بالمسافة', 'يحسب السعر بالمتر/كم من الإحداثيات (GPS)'],
          ['hybrid', '⚡ هجين ذكي (موصى به)', 'GPS أولاً ← ثم المسار اليدوي عند غياب الإحداثيات'],
        ].map(([k, title, sub]) => `
          <label style="cursor:pointer;display:flex;align-items:flex-start;gap:10px;padding:12px;border-radius:14px;border:2px solid ${cfg.mode === k ? '#7c3aed' : 'var(--border)'};background:${cfg.mode === k ? 'rgba(124,58,237,0.12)' : 'var(--bg-card,rgba(255,255,255,0.03))'};transition:all 0.2s">
            <input type="radio" name="dp-auto-mode" value="${k}" ${cfg.mode === k ? 'checked' : ''} style="margin-top:4px;accent-color:#7c3aed">
            <div>
              <div style="font-weight:800;font-size:13px">${title}</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px">${sub}</div>
            </div>
          </label>
        `).join('')}
      </div>

      <!-- 2. الضوابط الأساسية (مربعات سهلة التعديل) -->
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin-bottom:14px">
        <div>
          <label class="form-label" style="font-size:11px">رسوم الفتح (ر.ي جديد)</label>
          <input class="form-control" id="dp-cfg-base" type="number" min="0" value="${cfg.baseFee}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11px">مشمول بالفتح (متر)</label>
          <input class="form-control" id="dp-cfg-incm" type="number" min="0" value="${cfg.baseIncludedMeters}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11px">الحد الأدنى (ر.ي)</label>
          <input class="form-control" id="dp-cfg-min" type="number" min="0" value="${cfg.minFee}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11px">السقف الأعلى (0=بلا سقف)</label>
          <input class="form-control" id="dp-cfg-max" type="number" min="0" value="${cfg.maxFee}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11px">معامل الطرق (×)</label>
          <input class="form-control" id="dp-cfg-factor" type="number" min="1" max="3" step="0.05" value="${cfg.roadFactor}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11px">التقريب لأقرب (ر.ي)</label>
          <select class="form-control" id="dp-cfg-round" onchange="dp_updateSimulator()">
            ${[1, 50, 100, 250].map(v => `<option value="${v}" ${cfg.roundingStep === v ? 'selected' : ''}>${v === 1 ? 'بدون تقريب' : `أقرب ${v} ر.ي`}</option>`).join('')}
          </select>
        </div>
      </div>

      <!-- 3. نمط الاحتساب: مبسّط (سعر لكل X متر) مقابل شرائح متدرّجة -->
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;align-items:center">
        <span style="font-size:12px;font-weight:700;color:var(--text-secondary)">نمط المعادلة:</span>
        <button type="button" class="btn btn-sm ${isSimple ? 'btn-primary' : 'btn-secondary'}" onclick="dp_switchPricingStyle('simple')">🎯 مبسّط (X ريال لكل Y متر)</button>
        <button type="button" class="btn btn-sm ${!isSimple ? 'btn-primary' : 'btn-secondary'}" onclick="dp_switchPricingStyle('tiered')">📊 شرائح متدرّجة (موصى به)</button>
        <input type="hidden" id="dp-cfg-style" value="${cfg.pricingStyle}">
      </div>

      <div id="dp-style-simple-wrap" style="display:${isSimple ? 'grid' : 'none'};grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;background:var(--bg-card,rgba(255,255,255,0.03));border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:14px">
        <div>
          <label class="form-label" style="font-size:11.5px">عدد الأمتار (الوحدة)</label>
          <input class="form-control" id="dp-cfg-s-meters" type="number" min="1" value="${cfg.simpleUnitMeters}" oninput="dp_updateSimulator()">
        </div>
        <div>
          <label class="form-label" style="font-size:11.5px">السعر بالريال لهذه الوحدة</label>
          <input class="form-control" id="dp-cfg-s-price" type="number" min="0" step="0.1" value="${cfg.simplePricePerUnit}" oninput="dp_updateSimulator()">
        </div>
      </div>

      <div id="dp-style-tiered-wrap" style="display:${!isSimple ? 'block' : 'none'};background:var(--bg-card,rgba(255,255,255,0.03));border:1px solid var(--border);border-radius:12px;padding:12px;margin-bottom:14px">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;flex-wrap:wrap;gap:6px">
          <strong style="font-size:12.5px">📊 شرائح المسافة المتدرجة (تقل التكلفة لكل كم كلما زادت المسافة)</strong>
          <button type="button" class="btn btn-sm btn-secondary" onclick="dp_addBracketRow()">➕ إضافة شريحة</button>
        </div>
        <div id="dp-brackets-list" style="display:flex;flex-direction:column;gap:8px">
          ${cfg.brackets.map((b, i) => dp_renderBracketRowHtml(b, i)).join('')}
        </div>
      </div>

      <!-- 4. حاسبة المحاكاة الحيّة قبل الحفظ -->
      <div style="background:linear-gradient(135deg,rgba(16,185,129,0.1),rgba(6,182,212,0.06));border:1.5px solid rgba(16,185,129,0.35);border-radius:14px;padding:14px;margin-bottom:14px">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;margin-bottom:10px">
          <strong style="font-size:13px;color:#10b981">🧮 حاسبة المحاكاة الحيّة (اختبر السعر قبل الحفظ)</strong>
          <div style="display:flex;gap:5px;flex-wrap:wrap">
            ${[[600, '600 م (نفس الحي)'], [4000, '4 كم (داخل فوة)'], [12000, '12 كم (طرف فوة)'], [35000, '35 كم (فوة ← روكب)']].map(([m, lbl]) => `
              <button type="button" class="btn btn-sm btn-secondary" style="font-size:11px;padding:3px 8px" onclick="document.getElementById('dp-sim-meters').value=${m};dp_updateSimulator()">${lbl}</button>
            `).join('')}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
          <div style="min-width:170px">
            <label class="form-label" style="font-size:11px">المسافة المستقيمة (متر)</label>
            <input class="form-control" id="dp-sim-meters" type="number" min="0" step="100" value="4000" oninput="dp_updateSimulator()" style="font-weight:800">
          </div>
          <div id="dp-sim-output" style="flex:1;min-width:220px;font-size:12.5px"></div>
        </div>
      </div>

      <button type="button" class="btn btn-primary btn-block" style="background:linear-gradient(135deg,#7c3aed,#06b6d4);border:none;font-size:14.5px;font-weight:800" onclick="dp_saveAutoConfigFromUI()">
        💾 حفظ إعدادات تسعير التوصيل الذكي
      </button>
    </div>
  `;
};

window.dp_renderBracketRowHtml = function(b, idx) {
  return `
    <div class="dp-bracket-row" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr)) auto;gap:8px;align-items:end;padding:8px;border-radius:10px;background:var(--bg-secondary,rgba(255,255,255,0.03))">
      <div><label class="form-label" style="font-size:10.5px">من (كم)</label><input class="form-control dp-br-from" type="number" min="0" step="0.5" value="${b.fromKm}" oninput="dp_updateSimulator()"></div>
      <div><label class="form-label" style="font-size:10.5px">إلى (كم · فارغ=مفتوح)</label><input class="form-control dp-br-to" type="number" min="0" step="0.5" value="${b.toKm != null ? b.toKm : ''}" placeholder="∞" oninput="dp_updateSimulator()"></div>
      <div><label class="form-label" style="font-size:10.5px">لكل (متر)</label><input class="form-control dp-br-unit" type="number" min="1" value="${b.unitMeters}" oninput="dp_updateSimulator()"></div>
      <div><label class="form-label" style="font-size:10.5px">السعر (ر.ي)</label><input class="form-control dp-br-price" type="number" min="0" step="0.1" value="${b.pricePerUnit}" oninput="dp_updateSimulator()"></div>
      <button type="button" class="btn btn-sm btn-danger" onclick="this.closest('.dp-bracket-row').remove();dp_updateSimulator()" title="حذف الشريحة">🗑️</button>
    </div>
  `;
};

window.dp_addBracketRow = function() {
  const list = document.getElementById('dp-brackets-list');
  if (!list) return;
  const rows = list.querySelectorAll('.dp-bracket-row');
  const lastTo = rows.length ? parseFloat(rows[rows.length - 1].querySelector('.dp-br-to')?.value || '15') : 1;
  const div = document.createElement('div');
  div.innerHTML = dp_renderBracketRowHtml({ fromKm: Number.isFinite(lastTo) ? lastTo : 1, toKm: null, unitMeters: 1000, pricePerUnit: 80 }, rows.length);
  list.appendChild(div.firstElementChild);
  dp_updateSimulator();
};

window.dp_switchPricingStyle = function(style) {
  const inp = document.getElementById('dp-cfg-style');
  if (inp) inp.value = style;
  const sw = document.getElementById('dp-style-simple-wrap');
  const tw = document.getElementById('dp-style-tiered-wrap');
  if (sw) sw.style.display = style === 'simple' ? 'grid' : 'none';
  if (tw) tw.style.display = style === 'tiered' ? 'block' : 'none';
  document.querySelectorAll('#dp-auto-pricing-panel button[onclick*="dp_switchPricingStyle"]').forEach(btn => {
    const isMatch = btn.getAttribute('onclick')?.includes(`'${style}'`);
    btn.className = `btn btn-sm ${isMatch ? 'btn-primary' : 'btn-secondary'}`;
  });
  dp_updateSimulator();
};

window.dp_readAutoConfigFromUI = function() {
  const mode = document.querySelector('input[name="dp-auto-mode"]:checked')?.value || 'hybrid';
  const pricingStyle = document.getElementById('dp-cfg-style')?.value || 'tiered';
  const brackets = Array.from(document.querySelectorAll('#dp-brackets-list .dp-bracket-row')).map(row => ({
    fromKm: Math.max(0, parseFloat(row.querySelector('.dp-br-from')?.value || '0') || 0),
    toKm: (() => {
      const v = row.querySelector('.dp-br-to')?.value;
      return (v === '' || v == null) ? null : Math.max(0.1, parseFloat(v) || 0);
    })(),
    unitMeters: Math.max(1, parseFloat(row.querySelector('.dp-br-unit')?.value || '1000') || 1000),
    pricePerUnit: Math.max(0, parseFloat(row.querySelector('.dp-br-price')?.value || '0') || 0),
  })).sort((a, b) => a.fromKm - b.fromKm);

  return {
    mode,
    pricingStyle,
    baseFee: Math.max(0, parseFloat(document.getElementById('dp-cfg-base')?.value || '0') || 0),
    baseIncludedMeters: Math.max(0, parseFloat(document.getElementById('dp-cfg-incm')?.value || '0') || 0),
    minFee: Math.max(0, parseFloat(document.getElementById('dp-cfg-min')?.value || '0') || 0),
    maxFee: Math.max(0, parseFloat(document.getElementById('dp-cfg-max')?.value || '0') || 0),
    roadFactor: Math.max(1, Math.min(3, parseFloat(document.getElementById('dp-cfg-factor')?.value || '1.25') || 1.25)),
    roundingStep: Math.max(1, parseInt(document.getElementById('dp-cfg-round')?.value || '50', 10) || 50),
    simpleUnitMeters: Math.max(1, parseFloat(document.getElementById('dp-cfg-s-meters')?.value || '1') || 1),
    simplePricePerUnit: Math.max(0, parseFloat(document.getElementById('dp-cfg-s-price')?.value || '0') || 0),
    brackets: brackets.length ? brackets : window.DP_AUTO_DEFAULTS.brackets,
  };
};

window.dp_updateSimulator = function() {
  const out = document.getElementById('dp-sim-output');
  if (!out) return;
  const meters = Math.max(0, parseFloat(document.getElementById('dp-sim-meters')?.value || '0') || 0);
  const cfg = dp_readAutoConfigFromUI();
  const res = dp_calculateDistanceFee(meters, cfg);
  out.innerHTML = `
    <div style="display:flex;align-items:baseline;justify-content:space-between;flex-wrap:wrap;gap:8px">
      <div>المسافة التقديرية بالطريق: <strong>${res.roadKm} كم</strong> <span style="font-size:11px;color:var(--text-muted)">(${res.straightMeters.toLocaleString('en-US')} م × ${cfg.roadFactor})</span></div>
      <div style="font-size:22px;font-weight:900;color:#10b981">${res.fee.toLocaleString('en-US')} <span style="font-size:12px">ر.ي جديد</span></div>
    </div>
    <div style="font-size:11px;color:var(--text-secondary);margin-top:4px">${res.steps.map(s => `${s.label}: <strong>${s.amount.toLocaleString('en-US')} ر</strong>`).join(' · ')}</div>
  `;
};

window.dp_saveAutoConfigFromUI = async function() {
  const deliveryPricingConfig = dp_readAutoConfigFromUI();
  try {
    if (!window.AppData) window.AppData = {};
    if (!window.AppData.appSettings) window.AppData.appSettings = {};
    window.AppData.appSettings.deliveryPricingConfig = deliveryPricingConfig;
    await db.collection('app_settings').doc('global').set({ deliveryPricingConfig }, { merge: true });
    if (typeof window.toast === 'function') window.toast('✅ تم حفظ إعدادات تسعير التوصيل الذكي بنجاح', 'success');
  } catch (e) {
    if (typeof window.toast === 'function') window.toast('خطأ في الحفظ: ' + (e?.message || ''), 'error');
  }
};

// ─── إشعار المدير بمسار مفقود ────────────────────────────────────
let _missingRouteCache = new Set();
window.dp_notifyMissingRoute = async function(fromArea, toArea) {
  const key = `${fromArea}→${toArea}`;
  if (_missingRouteCache.has(key)) return;
  _missingRouteCache.add(key);
  try {
    await db.collection('delivery_missing_routes').add({
      fromArea, toArea,
      reportedAt: firebase.firestore.FieldValue.serverTimestamp(),
      resolved: false,
    });
  } catch(e) {}
};

window.dp_loadMissingRoutes = async function() {
  try {
    const snap = await db.collection('delivery_missing_routes')
      .where('resolved','==',false)
      .orderBy('reportedAt','desc')
      .limit(20)
      .get();
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  } catch(e) { return []; }
};

window.dp_resolveMissingRoute = async function(missingId) {
  try {
    await db.collection('delivery_missing_routes').doc(missingId).update({ resolved: true });
  } catch(e) {}
};

// ─── تحميل تلقائي عند بدء التطبيق ───────────────────────────────
document.addEventListener('DOMContentLoaded', () => { dp_loadAll().catch(() => {}); });
if (typeof window.AppData !== 'undefined') { dp_loadAll().catch(() => {}); }
