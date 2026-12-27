/* ============================================================
   Driver Assignment — تعيين المندوب على الطلب
   ------------------------------------------------------------
   adminAssignDriver(orderId)  — يفتح مودال اختيار المندوب
   المندوبون مرتبون حسب قربهم من موقع مزود الخدمة (لا العميل)
   حتى يستلم المندوب الأقرب الطلب من المزود ويوصله للعميل أسرع
   ============================================================ */
(function () {
  'use strict';

  function esc(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])
    );
  }

  /* ── مسافة هافرساين (كم) ───────────────────────────── */
  function _dist(lat1, lon1, lat2, lon2) {
    if (!lat1 || !lon1 || !lat2 || !lon2) return null;
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLon/2) * Math.sin(dLon/2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  }

  /* ── إيجاد موقع مزود الخدمة من الطلب ──────────────── */
  function _getProviderCoords(order) {
    if (window.VLoc && typeof window.VLoc.getPrimaryPickupCoords === 'function') {
      const vp = window.VLoc.getPrimaryPickupCoords(order);
      if (vp) return { lat: vp.lat, lng: vp.lng, name: vp.label };
    }
    const provId = order.providerUid || order.vendorId || order.providerId;
    if (!provId) return null;
    const prov = (AppData.users || []).find(u => u.id === provId || u.uid === provId);
    if (!prov) return null;
    const lat = prov.lat || prov.latitude || prov.location?.lat;
    const lng = prov.lng || prov.longitude || prov.lon || prov.location?.lng;
    if (!lat || !lng) return null;
    return { lat: Number(lat), lng: Number(lng), name: prov.name || '' };
  }

  /* ── إيجاد موقع المندوب من ملفه في users ──────────── */
  function _getDriverCoords(driverUid) {
    if (!driverUid) return null;
    const u = (AppData.users || []).find(u => u.id === driverUid || u.uid === driverUid);
    if (!u) return null;
    const lat = u.lat || u.latitude || u.location?.lat;
    const lng = u.lng || u.longitude || u.lon || u.location?.lng;
    if (!lat || !lng) return null;
    return { lat: Number(lat), lng: Number(lng) };
  }

  /* ── حالة البث الأخيرة للمندوب (آخر طلب نشط له) ── */
  function driverActiveOrder(uid) {
    return (AppData.orders || []).find(o =>
      o.driverId === uid &&
      !['completed','cancelled','rejected'].includes(o.status)
    );
  }

  /* ── regionId الطلب (منطقة العميل) ── */
  function _getOrderRegion(order) {
    return order.orderRegionId || order.regionId || null;
  }

  /* ── regionId المندوب من ddbEntries ── */
  function _getDriverRegion(driverUid) {
    const entry = (AppData.ddbEntries || []).find(e => e.linkedUserId === driverUid);
    return entry?.regionId || null;
  }

  /* ══════════════════════════════════════════════════
     showDriverAssignModal — نقطة الدخول
  ══════════════════════════════════════════════════ */
  window.adminAssignDriver = function (orderId) {
    const order   = (AppData.orders || []).find(o => o.id === orderId);
    if (!order) { toast('لم يُعثر على الطلب', 'error'); return; }

    const drivers = (AppData.ddbEntries || []).filter(d => d.linkedUserId);

    /* احسب المسافة لكل مندوب من موقع المزود */
    const provCoords = _getProviderCoords(order);
    drivers.forEach(d => {
      if (provCoords) {
        const dc = _getDriverCoords(d.linkedUserId);
        d._distToProvider = dc ? _dist(dc.lat, dc.lng, provCoords.lat, provCoords.lng) : null;
      } else {
        d._distToProvider = null;
      }
      // هل المندوب في نفس منطقة الطلب؟
      const orderRegion  = _getOrderRegion(order);
      const driverRegion = _getDriverRegion(d.linkedUserId);
      d._sameRegion = !!(orderRegion && driverRegion && orderRegion === driverRegion);
    });

    /* رتّب: نفس المنطقة أولاً ثم الأقرب للمزود */
    drivers.sort((a, b) => {
      // أولوية 1: نفس المنطقة
      if (a._sameRegion && !b._sameRegion) return -1;
      if (!a._sameRegion && b._sameRegion) return 1;
      // أولوية 2: المسافة
      if (a._distToProvider === null && b._distToProvider === null) return 0;
      if (a._distToProvider === null) return 1;
      if (b._distToProvider === null) return -1;
      return a._distToProvider - b._distToProvider;
    });

    openModal(_buildModal(order, drivers, '', provCoords), 'lg');
  };

  /* ── بناء HTML المودال ─────────────────────────── */
  function _buildModal(order, drivers, sq, provCoords) {
    const filtered = sq
      ? drivers.filter(d =>
          (d.name||'').toLowerCase().includes(sq) ||
          (d.vehicleType||'').toLowerCase().includes(sq) ||
          (d.phone||'').includes(sq)
        )
      : drivers;

    const currentUid  = order.driverId || '';
    const currentName = order.driverName || '';

    /* أول مندوب متاح (غير مشغول وله موقع) */
    const nearestAvail = filtered.find(d => {
      const busy = driverActiveOrder(d.linkedUserId);
      return !busy && d._distToProvider !== null;
    }) || filtered.find(d => !driverActiveOrder(d.linkedUserId));

    return `
    <div class="modal-header" style="border-bottom:1px solid var(--border);padding-bottom:14px;margin-bottom:0">
      <div>
        <h2 class="modal-title" style="margin-bottom:4px">🚗 تعيين مندوب</h2>
        <p style="font-size:12px;color:var(--text-muted);margin:0">
          الطلب #${esc(order.orderId||order.id.slice(-6))} · ${esc(order.customerName||'')}
        </p>
      </div>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>

    ${provCoords ? `
    <div style="background:rgba(14,165,233,0.07);border:1.5px solid rgba(14,165,233,0.25);border-radius:14px;padding:10px 16px;margin:14px 0 0;font-size:12px;color:var(--text-secondary);display:flex;align-items:center;gap:8px">
      <span style="font-size:18px">📍</span>
      <span>المندوبون مرتبون حسب قربهم من <b style="color:var(--primary)">${esc(provCoords.name||'مزود الخدمة')}</b> — سيستلم الأقرب الطلب ويوصله للعميل أسرع</span>
    </div>` : `
    <div style="background:rgba(245,158,11,0.07);border:1.5px solid rgba(245,158,11,0.2);border-radius:14px;padding:10px 16px;margin:14px 0 0;font-size:12px;color:var(--text-secondary)">
      ⚠️ موقع مزود الخدمة غير محدد — يتم عرض المندوبين بدون ترتيب المسافة
    </div>`}

    <!-- المندوب الحالي -->
    ${currentUid ? `
    <div style="background:rgba(16,185,129,0.07);border:1.5px solid rgba(16,185,129,0.25);border-radius:14px;padding:12px 16px;margin:12px 0;display:flex;align-items:center;gap:12px">
      <div style="font-size:22px">✅</div>
      <div style="flex:1">
        <div style="font-size:12px;color:var(--text-muted);margin-bottom:2px">المندوب المعيّن حالياً</div>
        <div style="font-weight:900;color:#10b981">${esc(currentName)}</div>
      </div>
      <button onclick="adminUnassignDriver('${esc(order.id)}')"
              style="background:rgba(239,68,68,0.1);color:#ef4444;border:1px solid rgba(239,68,68,0.25);border-radius:8px;padding:6px 12px;font-size:12px;font-weight:700;cursor:pointer;font-family:'Cairo',sans-serif">
        ❌ إلغاء التعيين
      </button>
    </div>` : `
    <div style="background:rgba(245,158,11,0.07);border:1.5px solid rgba(245,158,11,0.2);border-radius:14px;padding:10px 16px;margin:12px 0;font-size:12px;color:var(--text-secondary)">
      ⚠️ لم يُعيَّن مندوب على هذا الطلب بعد
    </div>`}

    <!-- زر التعيين التلقائي للأقرب -->
    ${nearestAvail && !currentUid ? `
    <button onclick="adminDoAssign('${esc(order.id)}','${esc(nearestAvail.linkedUserId)}','${esc(nearestAvail.name||'مندوب')}')"
            style="width:100%;padding:12px;background:linear-gradient(135deg,#7c3aed,#0d9488);color:#fff;border:none;border-radius:14px;font-size:14px;font-weight:900;cursor:pointer;font-family:'Cairo',sans-serif;margin-bottom:12px;display:flex;align-items:center;justify-content:center;gap:8px">
      ⚡ تعيين تلقائي للأقرب: ${esc(nearestAvail.name||'مندوب')}
      ${nearestAvail._distToProvider !== null ? `<span style="font-size:12px;opacity:0.85">(${nearestAvail._distToProvider.toFixed(1)} كم من المزود)</span>` : ''}
    </button>` : ''}

    <!-- بحث -->
    <div style="position:relative;margin-bottom:14px">
      <span style="position:absolute;right:13px;top:50%;transform:translateY(-50%);color:var(--text-muted);pointer-events:none">🔍</span>
      <input id="drv-assign-search"
             style="width:100%;padding:10px 40px 10px 12px;border:1.5px solid var(--border);border-radius:12px;background:var(--glass-bg);color:var(--text-main);font-family:'Cairo',sans-serif;font-size:14px;box-sizing:border-box"
             placeholder="ابحث بالاسم أو المركبة أو الهاتف..."
             oninput="_drvAssignSearch(this.value, '${esc(order.id)}')"
             onfocus="this.style.borderColor='var(--primary)'" onblur="this.style.borderColor='var(--border)'">
    </div>

    <!-- قائمة المندوبين -->
    <div id="drv-assign-list" style="max-height:360px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;padding-left:2px">
      ${filtered.length === 0 ? `
        <div style="text-align:center;padding:40px;color:var(--text-muted)">
          <div style="font-size:36px;margin-bottom:10px">🚗</div>
          <div>لا يوجد مندوبون مرتبطون بحسابات بعد</div>
          <div style="font-size:12px;margin-top:6px">أضف مندوبين من قاعدة المندوبين وارتبطهم بحسابات مستخدمين</div>
        </div>` :
        filtered.map((d, idx) => _driverRow(d, order, currentUid, idx)).join('')
      }
    </div>`;
  }

  /* ── صف مندوب واحد ─────────────────────────────── */
  function _driverRow(d, order, currentUid, idx) {
    const isAssigned  = d.linkedUserId === currentUid;
    const activeOrder = driverActiveOrder(d.linkedUserId);
    const busy        = activeOrder && activeOrder.id !== order.id;
    const stats       = _quickStats(d.linkedUserId);
    const isNearest   = idx === 0 && d._distToProvider !== null;

    /* شارة المسافة من المزود */
    let distBadge = '';
    if (d._distToProvider !== null) {
      const km = d._distToProvider;
      const color = km < 2 ? '#10b981' : km < 5 ? '#f59e0b' : '#6b7280';
      distBadge = `<span style="background:${color}22;color:${color};border-radius:6px;padding:1px 7px;font-size:10px;font-weight:800;border:1px solid ${color}44">
        📍 ${km < 1 ? Math.round(km*1000)+'م' : km.toFixed(1)+'كم'} من المزود
      </span>`;
    }

    /* تفاصيل الطلب الذي يشغل المندوب حالياً */
    const busyOrderRef  = activeOrder ? (activeOrder.orderId || activeOrder.id?.slice(-6) || '') : '';
    const busyOrderSvc  = activeOrder ? (activeOrder.svcName || activeOrder.serviceName || '') : '';
    const busyOrderCust = activeOrder ? (activeOrder.customerName || '') : '';

    // شارة المنطقة
    const driverRegion = _getDriverRegion(d.linkedUserId);
    const orderRegion  = _getOrderRegion(order);
    const sameRegion   = !!(orderRegion && driverRegion && orderRegion === driverRegion);
    const regionName   = sameRegion ? ((AppData.regions||[]).find(r=>r.id===driverRegion)?.name || '') : '';

    const cardBorder = isAssigned
      ? 'rgba(16,185,129,0.4)'
      : busy ? 'rgba(245,158,11,0.4)'
      : isNearest ? 'rgba(124,58,237,0.35)'
      : 'var(--border)';

    const cardBg = busy ? 'rgba(245,158,11,0.03)' : 'var(--bg-card)';

    return `
    <div style="background:${cardBg};border:1.5px solid ${cardBorder};border-radius:14px;padding:14px 16px;display:flex;align-items:center;gap:12px;transition:all 0.15s;position:relative"
         onmouseover="this.style.borderColor='${busy ? 'rgba(245,158,11,0.7)' : 'var(--primary)'}';this.style.background='${busy ? 'rgba(245,158,11,0.06)' : 'rgba(124,58,237,0.04)'}'"
         onmouseout="this.style.borderColor='${cardBorder}';this.style.background='${cardBg}'">

      ${isNearest && !busy ? `<div style="position:absolute;top:-1px;right:12px;background:linear-gradient(135deg,#7c3aed,#0d9488);color:#fff;font-size:10px;font-weight:900;padding:2px 10px;border-radius:0 0 8px 8px">⚡ الأقرب للمزود</div>` : ''}
      ${busy ? `<div style="position:absolute;top:-1px;right:12px;background:linear-gradient(135deg,#f59e0b,#d97706);color:#fff;font-size:10px;font-weight:900;padding:2px 10px;border-radius:0 0 8px 8px">🔴 مشغول بطلب نشط</div>` : ''}
      ${sameRegion && !busy ? `<div style="position:absolute;top:-1px;left:12px;background:linear-gradient(135deg,#10b981,#059669);color:#fff;font-size:10px;font-weight:900;padding:2px 10px;border-radius:0 0 8px 8px">📍 ${esc(regionName)}</div>` : ''}

      <!-- صورة/حرف -->
      <div style="position:relative;flex-shrink:0;margin-top:${busy || isNearest ? '8px' : '0'}">
        <div style="width:46px;height:46px;border-radius:50%;background:${busy ? 'linear-gradient(135deg,#f59e0b,#d97706)' : 'linear-gradient(135deg,#7c3aed,#0d9488)'};color:#fff;display:flex;align-items:center;justify-content:center;font-size:18px;font-weight:900">
          ${esc((d.name||'م').charAt(0).toUpperCase())}
        </div>
        <div style="position:absolute;bottom:-2px;right:-2px;width:12px;height:12px;border-radius:50%;border:2px solid var(--bg-card);background:${busy ? '#f59e0b' : '#10b981'}"></div>
      </div>

      <!-- بيانات -->
      <div style="flex:1;min-width:0;margin-top:${busy || isNearest ? '8px' : '0'}">
        <div style="font-weight:900;font-size:14px;color:${busy ? '#92400e' : 'var(--text-main)'};display:flex;align-items:center;gap:6px;flex-wrap:wrap">
          ${esc(d.name||'مندوب')}
          ${isAssigned ? '<span style="background:rgba(16,185,129,0.15);color:#10b981;border-radius:6px;padding:1px 7px;font-size:10px;font-weight:800">✓ معيّن</span>' : ''}
          ${busy ? '<span style="background:rgba(245,158,11,0.2);color:#d97706;border-radius:6px;padding:1px 7px;font-size:10px;font-weight:800">⏳ مشغول</span>' : '<span style="background:rgba(16,185,129,0.15);color:#10b981;border-radius:6px;padding:1px 7px;font-size:10px;font-weight:800">🟢 متاح</span>'}
          ${sameRegion ? `<span style="background:rgba(16,185,129,0.15);color:#059669;border-radius:6px;padding:1px 7px;font-size:10px;font-weight:800">📍 نفس المنطقة</span>` : ''}
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:4px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">
          ${distBadge}
          ${d.vehicleType ? `<span>🚗 ${esc(d.vehicleType)}</span>` : ''}
          ${d.phone ? `<span>📞 ${esc(d.phone)}</span>` : ''}
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:3px;display:flex;gap:12px">
          <span>📦 ${stats.total} طلب</span>
          <span>✅ ${stats.completed} مكتمل</span>
          ${stats.avgRating ? `<span>⭐ ${stats.avgRating}</span>` : ''}
        </div>
        ${busy ? `
        <div style="margin-top:8px;padding:7px 10px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.3);border-radius:8px;font-size:11px;line-height:1.6">
          <div style="font-weight:800;color:#d97706;margin-bottom:2px">📋 الطلب الحالي المشغول به:</div>
          ${busyOrderRef ? `<div>🔖 رقم الطلب: <b>#${esc(busyOrderRef)}</b></div>` : ''}
          ${busyOrderCust ? `<div>👤 العميل: <b>${esc(busyOrderCust)}</b></div>` : ''}
          ${busyOrderSvc ? `<div>🛠️ الخدمة: <b>${esc(busyOrderSvc)}</b></div>` : ''}
          <div style="margin-top:4px;color:#92400e;font-weight:700">⚠️ لا يمكن إرسال طلبات جديدة حتى إغلاق هذا الطلب</div>
        </div>` : ''}
      </div>

      <!-- زر التعيين -->
      ${busy && !isAssigned
        ? `<button
              title="المندوب مشغول بطلب نشط — لا يمكن تعيينه حتى يُغلق طلبه الحالي"
              disabled
              style="flex-shrink:0;margin-top:${busy ? '8px' : '0'};background:rgba(245,158,11,0.08);color:#d97706;border:1.5px solid rgba(245,158,11,0.3);border-radius:10px;padding:8px 14px;font-size:12px;font-weight:800;cursor:not-allowed;font-family:'Cairo',sans-serif;white-space:nowrap;opacity:0.7">
              🔒 مشغول
            </button>`
        : `<button onclick="adminDoAssign('${esc(order.id)}','${esc(d.linkedUserId)}','${esc(d.name||'مندوب')}')"
              style="flex-shrink:0;margin-top:${isNearest ? '8px' : '0'};background:${isAssigned ? 'rgba(16,185,129,0.1)' : 'rgba(124,58,237,0.1)'};color:${isAssigned ? '#10b981' : '#7c3aed'};border:1.5px solid ${isAssigned ? 'rgba(16,185,129,0.3)' : 'rgba(124,58,237,0.3)'};border-radius:10px;padding:8px 14px;font-size:12px;font-weight:800;cursor:pointer;font-family:'Cairo',sans-serif;white-space:nowrap">
              ${isAssigned ? '✓ معيّن' : '🚗 تعيين'}
            </button>`
      }
    </div>`;
  }

  /* ── إحصائيات سريعة للمندوب ─────────────────────── */
  function _quickStats(uid) {
    const myOrders = (AppData.orders || []).filter(o => o.driverId === uid);
    const completed = myOrders.filter(o => ['completed','delivered'].includes(o.status)).length;
    const ratings   = (AppData.ratings || []).filter(r => r.driverId === uid && r.driverStars);
    const avgRating = ratings.length
      ? (ratings.reduce((a,r) => a + Number(r.driverStars), 0) / ratings.length).toFixed(1)
      : null;
    return { total: myOrders.length, completed, avgRating };
  }

  /* ── بحث داخل المودال بدون إغلاقه ───────────────── */
  window._drvAssignSearch = function (sq, orderId) {
    const order   = (AppData.orders || []).find(o => o.id === orderId);
    if (!order) return;
    const drivers = (AppData.ddbEntries || []).filter(d => d.linkedUserId);

    /* أعد احتساب المسافات */
    const provCoords = _getProviderCoords(order);
    drivers.forEach(d => {
      if (provCoords) {
        const dc = _getDriverCoords(d.linkedUserId);
        d._distToProvider = dc ? _dist(dc.lat, dc.lng, provCoords.lat, provCoords.lng) : null;
      } else {
        d._distToProvider = null;
      }
      // هل المندوب في نفس منطقة الطلب؟
      const orderRegion  = _getOrderRegion(order);
      const driverRegion = _getDriverRegion(d.linkedUserId);
      d._sameRegion = !!(orderRegion && driverRegion && orderRegion === driverRegion);
    });
    drivers.sort((a, b) => {
      // أولوية 1: نفس المنطقة
      if (a._sameRegion && !b._sameRegion) return -1;
      if (!a._sameRegion && b._sameRegion) return 1;
      // أولوية 2: المسافة
      if (a._distToProvider === null && b._distToProvider === null) return 0;
      if (a._distToProvider === null) return 1;
      if (b._distToProvider === null) return -1;
      return a._distToProvider - b._distToProvider;
    });

    const currentUid = order.driverId || '';
    const q = sq.toLowerCase().trim();
    const filtered = q
      ? drivers.filter(d =>
          (d.name||'').toLowerCase().includes(q) ||
          (d.vehicleType||'').toLowerCase().includes(q) ||
          (d.phone||'').includes(q)
        )
      : drivers;

    const listEl = document.getElementById('drv-assign-list');
    if (!listEl) return;
    listEl.innerHTML = filtered.length === 0
      ? `<div style="text-align:center;padding:40px;color:var(--text-muted)">🔍 لا توجد نتائج</div>`
      : filtered.map((d, idx) => _driverRow(d, order, currentUid, idx)).join('');
  };

  /* ══════════════════════════════════════════════════
     adminDoAssign — تنفيذ التعيين
  ══════════════════════════════════════════════════ */
  window.adminDoAssign = async function (orderId, driverUid, driverName) {
    const btn = event?.target?.closest('button');

    /* ── فحص إذا كان المندوب مشغولاً بطلب آخر ─────────────── */
    const existingActive = (AppData.orders || []).find(o =>
      o.driverId === driverUid &&
      o.id !== orderId &&
      !['completed','cancelled','rejected'].includes(o.status)
    );
    if (existingActive) {
      const activeRef  = existingActive.orderId || existingActive.id?.slice(-6) || '';
      const activeCust = existingActive.customerName || '';
      const activeSvc  = existingActive.svcName || existingActive.serviceName || '';
      const confirmed = confirm(
        `⚠️ تحذير: المندوب "${driverName}" مشغول حالياً بطلب نشط!\n\n` +
        `📋 رقم الطلب: #${activeRef}\n` +
        `${activeCust ? '👤 العميل: ' + activeCust + '\n' : ''}` +
        `${activeSvc  ? '🛠️ الخدمة: ' + activeSvc  + '\n' : ''}\n` +
        `هل تريد تعيينه على هذا الطلب بالقوة؟ (لا يُنصح)`
      );
      if (!confirmed) return;
    }

    if (btn) { btn.disabled = true; btn.textContent = '⏳'; }

    try {
      await fsUpdate('orders', orderId, {
        driverId:   driverUid,
        driverName: driverName,
        assignedAt: firebase.firestore.FieldValue.serverTimestamp(),
        driverAssignMethod: 'nearest_to_provider'
      });

      const order = (AppData.orders || []).find(o => o.id === orderId);
      const orderRef = order?.orderId || orderId.slice(-6);

      const provCoords = _getProviderCoords(order);
      const dc = _getDriverCoords(driverUid);
      const distInfo = (provCoords && dc)
        ? ` — يبعد ${_dist(dc.lat, dc.lng, provCoords.lat, provCoords.lng).toFixed(1)} كم من موقع المزود`
        : '';

      await db.collection('driver_messages').add({
        toUid:     driverUid,
        fromUid:   State.currentUser?.uid || 'admin',
        message:   `📦 تم تعيينك على الطلب #${orderRef}\nالعميل: ${order?.customerName || ''}\nالخدمة: ${order?.svcName || ''}\n📍 توجه لمزود الخدمة لاستلام الطلب${distInfo}`,
        type:      'assignment',
        orderId:   orderId,
        read:      false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
      });

      toast(`✅ تم تعيين ${driverName} على الطلب`, 'success');
      closeModal();
      await render();
    } catch (err) {
      console.error('[DriverAssign] خطأ:', err);
      toast('حدث خطأ أثناء التعيين', 'error');
      if (btn) { btn.disabled = false; btn.textContent = '🚗 تعيين'; }
    }
  };

  /* ══════════════════════════════════════════════════
     adminUnassignDriver — إلغاء التعيين
  ══════════════════════════════════════════════════ */
  window.adminUnassignDriver = async function (orderId) {
    if (!confirm('إلغاء تعيين المندوب من هذا الطلب؟')) return;
    try {
      await fsUpdate('orders', orderId, {
        driverId:   null,
        driverName: null,
        assignedAt: null
      });
      toast('تم إلغاء تعيين المندوب', 'success');
      closeModal();
      await render();
    } catch (err) {
      console.error('[DriverAssign] خطأ إلغاء:', err);
      toast('حدث خطأ', 'error');
    }
  };

  /* ══════════════════════════════════════════════════
     ph43_autoAssignNearestDriver
     يُستدعى تلقائياً بعد الموافقة النهائية على الطلب
     لتعيين أقرب مندوب متاح لموقع مزود الخدمة
  ══════════════════════════════════════════════════ */
  window.ph43_autoAssignNearestDriver = async function (orderId) {
    const order = (AppData.orders || []).find(o => o.id === orderId);
    if (!order) return;

    const provCoords = _getProviderCoords(order);
    if (!provCoords) {
      console.warn('[DriverAssign] لا يوجد موقع للمزود — لا يمكن التعيين التلقائي');
      return;
    }

    const drivers = (AppData.ddbEntries || []).filter(d => d.linkedUserId);

    /* استبعد المشغولين */
    const available = drivers.filter(d => !driverActiveOrder(d.linkedUserId));
    if (!available.length) {
      toast('لا يوجد مندوبون متاحون حالياً', 'warning');
      return;
    }

    /* احسب المسافة من كل مندوب لموقع المزود */
    available.forEach(d => {
      const dc = _getDriverCoords(d.linkedUserId);
      d._distToProvider = dc ? _dist(dc.lat, dc.lng, provCoords.lat, provCoords.lng) : null;
      // تحقق من تطابق المنطقة
      const orderRegion  = _getOrderRegion(order);
      const driverRegion = _getDriverRegion(d.linkedUserId);
      d._sameRegion = !!(orderRegion && driverRegion && orderRegion === driverRegion);
    });

    /* أولوية: نفس المنطقة أولاً ثم الأقرب جغرافياً */
    available.sort((a, b) => {
      if (a._sameRegion && !b._sameRegion) return -1;
      if (!a._sameRegion && b._sameRegion) return 1;
      if (a._distToProvider === null) return 1;
      if (b._distToProvider === null) return -1;
      return a._distToProvider - b._distToProvider;
    });

    const best = available[0];
    const regionNote = best._sameRegion
      ? ` (📍 نفس منطقة الطلب)`
      : (best._distToProvider !== null ? ` — يبعد ${best._distToProvider.toFixed(1)} كم من موقع المزود` : '');
    console.log(`[DriverAssign] التعيين التلقائي: ${best.name}${regionNote}`);
    await window.adminDoAssign(orderId, best.linkedUserId, best.name || 'مندوب');
  };

  console.log('[DriverAssign] نظام تعيين المندوبين (الأقرب للمزود) جاهز 🚗');
})();
