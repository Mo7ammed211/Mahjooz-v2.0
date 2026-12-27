// ═══════════════════════════════════════════════════════════════════
//  محجوز — نظام المعاينة الذكي (Inspection System v1.0)
//  ┌─ يتيح للعميل طلب معاينة المنتج قبل الشراء/التأجير (توصيل ذهاب × 2)
//  ├─ تسوية الفارق تلقائياً عند القبول: (السعر + توصيل اتجاه) - المدفوع مسبقاً
//  ├─ إرجاع بدون رسوم إضافية عند الرفض
//  ├─ مصادرة رسوم المعاينة عند عدم مقابلة العميل وإلغاء الإدارة
//  └─ أسباب رفض مخصصة للمعاينة للإدارة والمزود والعميل والمندوب
// ═══════════════════════════════════════════════════════════════════
(function () {
  'use strict';

  // ── 1. حالة التفعيل من لوحة التحكم ─────────────────────────────
  window.isInspectionEnabled = function () {
    if (window.SV && typeof window.SV.get === 'function') {
      return window.SV.get('inspection') !== false;
    }
    return true;
  };

  // ── 2. كتالوج أسباب الرفض المخصصة للمعاينة ─────────────────────
  window.INSPECTION_REJECT_REASONS = [
    { id: 'fragile_no_inspection',  label: 'المنتج حساس أو قابل للتلف ولا يقبل المعاينة الميدانية' },
    { id: 'unavailable_inspection', label: 'المنتج غير متاح للمعاينة في الوقت الحالي' },
    { id: 'factory_sealed',         label: 'المنتج مغلف مصنعياً ولا يسمح بفتحه قبل الشراء' },
    { id: 'out_of_stock',           label: 'نفذت الكمية من المخزون حالياً' },
    { id: 'outside_area',           label: 'نطاق العنوان خارج تغطية خدمة المعاينة' },
    { id: 'other',                  label: 'سبب آخر (كتابة السبب يدوياً)' },
  ];

  window.CUSTOMER_INSPECTION_REJECT_REASONS = [
    { id: 'material_unsuitable',  label: 'نوعية القماش أو الخامة لم تناسبني' },
    { id: 'size_mismatch',        label: 'المقاس أو الأبعاد غير مناسبة' },
    { id: 'different_from_photo', label: 'الشكل أو اللون مختلف عن العرض' },
    { id: 'quality_below',        label: 'جودة المنتج أقل من المتوقع' },
    { id: 'changed_mind',         label: 'تغيير الرأي — لا أرغب بإتمام الشراء/الاستئجار' },
    { id: 'other',                label: 'سبب آخر (كتابة السبب يدوياً)' },
  ];

  window.DRIVER_NOT_MET_REASONS = [
    { id: 'customer_sleeping', label: 'العميل نائم أو لم يفتح الباب بعد عدة محاولات' },
    { id: 'no_answer',         label: 'العميل لا يرد على الاتصالات والرسائل' },
    { id: 'closed_location',   label: 'الموقع مغلق ولا يوجد من يستلم' },
    { id: 'customer_absent',   label: 'العميل غير متواجد في العنوان المحدد' },
    { id: 'other',             label: 'سبب آخر (كتابة السبب يدوياً)' },
  ];

  // ── 3. الحسبة المالية للمعاينة ─────────────────────────────────
  window.insp_calcFinancials = function (productPrice, deliveryFeeOneWay, taxAmount = 0) {
    const price = Math.max(0, Math.round(Number(productPrice) || 0));
    const tax   = Math.max(0, Math.round(Number(taxAmount) || 0));
    const oneWay = Math.max(0, Math.round(Number(deliveryFeeOneWay) || 0));
    const initialInspectionPay = oneWay * 2;
    const targetFullTotal = price + tax + oneWay;
    const remainingOnAccept = Math.max(0, targetFullTotal - initialInspectionPay);
    return {
      productPrice: price,
      taxAmount: tax,
      deliveryFeeOneWay: oneWay,
      initialInspectionPay,
      targetFullTotal,
      remainingOnAccept,
    };
  };

  function _defaultOneWayFee() {
    const raw = window.AppData?.platformSettings?.deliveryFee;
    const parsed = Number(raw);
    return (!isNaN(parsed) && parsed > 0) ? parsed : 15;
  }

  window.insp_calcDeliveryFee = function (storeType, product, store, customerSubzone) {
    // 1. إذا وُجدت رسوم توصيل صريحة على المنتج
    if (product && Number(product.deliveryFee) > 0) {
      return { fee: Number(product.deliveryFee), routeNote: 'تسعيرة توصيل المنتج' };
    }
    const vendorIds = (storeType === 'rental' ? product?.vendors : product?.assignedVendors) || [];

    // 2. احتساب المسار بناءً على حي العميل وأقرب مزود
    if (customerSubzone && vendorIds.length && typeof window.ph47_sortVendorsByDeliveryFee === 'function') {
      const sorted = window.ph47_sortVendorsByDeliveryFee(vendorIds, customerSubzone);
      const best = sorted[0];
      if (best && best.routeFound && best.fee > 0) {
        return {
          fee: Number(best.fee),
          routeNote: `من ${best.subzone || 'موقع المزود'} إلى ${customerSubzone}`,
          bestVendorId: best.id,
        };
      }
    }

    // 3. احتساب المسار عبر منشأة المتجر إن وُجد حي
    const storeArea = store?.subzoneName || store?.area || store?.location || '';
    if (customerSubzone && storeArea && typeof window.dp_calculateFee === 'function') {
      const r = window.dp_calculateFee(storeArea, customerSubzone);
      if (r.found && r.fee > 0) {
        return { fee: Number(r.fee), routeNote: `من ${storeArea} إلى ${customerSubzone}` };
      }
    }

    // 4. السعر الافتراضي من إعدادات المنصة
    return { fee: _defaultOneWayFee(), routeNote: 'التوصيل الأساسي بالمنصة' };
  };

  // ── 4. إشعار مساعد آمن ────────────────────────────────────────
  function _inspNotifyUser(userId, title, body, orderId, type = 'order') {
    if (!userId) return;
    try {
      if (typeof saveNotificationToFirestore === 'function') {
        saveNotificationToFirestore(userId, {
          title, body, type, icon: '🔍', data: { orderId }
        });
      } else if (typeof db !== 'undefined') {
        db.collection('user_notifications').add({
          uid: userId, userId, title, body, type, icon: '🔍',
          read: false, data: { orderId }, orderId,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        }).catch(() => {});
      }
    } catch (e) {}
  }

  function _inspNotifyAdmins(title, body, orderId) {
    try {
      if (typeof notificationManager !== 'undefined' && typeof notificationManager.notifyAdmin === 'function') {
        notificationManager.notifyAdmin(title + ' — ' + body, 'order');
      }
      const admins = (AppData.users || []).filter(u => u.role === 'admin' || u.role === 'staff');
      admins.forEach(a => _inspNotifyUser(a.uid || a.id, title, body, orderId, 'inspection'));
    } catch (e) {}
  }

  // ── 5. رندرة زر "🔍 طلب معاينة" للمتاجر والتأجير ────────────────
  window.insp_renderButton = function (storeType, productId, storeId, opts = {}) {
    if (!window.isInspectionEnabled()) return '';
    const u = window.State?.currentUser;
    if (u && u.role !== 'customer' && u.role !== 'guest' && u.role !== 'admin') return '';

    const variant = opts.variant || 'card';
    const tierExpr = opts.tierExpr || 'null';
    const onClick = (!u || u.role === 'guest')
      ? `event.stopPropagation(); navigate('login')`
      : `event.stopPropagation(); insp_openRequestModal('${storeType}', '${productId}', '${storeId}', { tier: ${tierExpr} })`;

    if (variant === 'modal') {
      return `
        <button type="button"
          class="btn btn-lg inspection-request-btn insp-btn-modal"
          data-feature="inspection"
          onclick="${onClick}">
          <span>🔍</span>
          <span>طلب معاينة قبل الشراء</span>
        </button>`;
    }

    if (variant === 'rental-modal') {
      return `
        <button type="button"
          class="btn btn-block btn-lg inspection-request-btn insp-btn-rental-modal"
          data-feature="inspection"
          style="margin-top:10px"
          onclick="closeModal(); insp_openRequestModal('rental', '${productId}', '${storeId}', { tier: ${tierExpr} })">
          <span>🔍</span>
          <span>طلب معاينة المنتج قبل الاستئجار</span>
        </button>`;
    }

    return `
      <button type="button"
        class="ph43-add-cart-btn inspection-request-btn insp-btn-card"
        data-feature="inspection"
        title="اطلب معاينة المنتج قبل الشراء/التأجير (دفع التوصيل ذهاباً وإياباً)"
        onclick="${onClick}">
        <span>🔍</span>
        <span>معاينة</span>
      </button>`;
  };

  // ── 6. نافذة طلب المعاينة التفاعلية ─────────────────────────────
  window.insp_openRequestModal = async function (storeType, productId, storeId, opts = {}) {
    if (!window.isInspectionEnabled()) {
      toast('خدمة المعاينة غير مفعلة حالياً', 'warning');
      return;
    }
    const u = State.currentUser;
    if (!u || (u.role !== 'customer' && u.role !== 'admin')) {
      navigate('login');
      return;
    }
    if (u.role === 'customer' && typeof checkAccountActive === 'function' && !checkAccountActive()) return;

    const isRental = storeType === 'rental';
    const p = isRental
      ? (AppData.rentalProducts || []).find(x => x.id === productId)
      : (AppData.storeProducts || []).find(x => x.id === productId);
    const store = isRental
      ? (AppData.rentalStores || []).find(x => x.id === storeId)
      : (AppData.stores || []).find(x => x.id === storeId);

    if (!p || !store) { toast('المنتج أو المتجر غير موجود', 'error'); return; }
    if (typeof ph48_isAvailable === 'function' && !ph48_isAvailable(p)) {
      toast('هذا المنتج غير متاح للطلب حالياً', 'warning');
      return;
    }

    // تحميل عناوين العميل المحفوظة
    let savedAddresses = [];
    try {
      if (typeof ph41_loadAddresses === 'function') savedAddresses = await ph41_loadAddresses();
    } catch (e) {}
    const defaultAddr = savedAddresses.find(a => a.isDefault) || savedAddresses[0] || null;

    const hasVars = window.VariantsEngine
      ? window.VariantsEngine.hasVariants(p)
      : (Array.isArray(p.tiers) && p.tiers.length > 0);
    const vSum = (hasVars && window.VariantsEngine) ? window.VariantsEngine.getPriceSummary(p) : null;
    const preTier = opts.tier || null;
    const activeOffer = typeof ph_getActiveOffer === 'function' ? ph_getActiveOffer(p.id) : null;
    const rawUnitPrice = preTier
      ? Number(preTier.price || 0)
      : (hasVars && vSum
          ? Number(vSum.minPrice || 0)
          : (activeOffer && activeOffer.discountedPrice ? Number(activeOffer.discountedPrice) : Number(p.price || 0)));

    const taxPercent = isRental ? Number(store.taxPercent || 0) : 0;
    const taxAmount = isRental ? Math.round(rawUnitPrice * taxPercent / 100) : 0;

    const initialSubzone = defaultAddr?.subzoneName || window.__ph41_selectedSubzone?.subzoneName || '';
    const feeInfo = window.insp_calcDeliveryFee(storeType, p, store, initialSubzone);
    const fin = window.insp_calcFinancials(rawUnitPrice, feeInfo.fee, taxAmount);

    window.__insp_ctx = {
      storeType,
      productId,
      storeId,
      product: p,
      store,
      hasTiers: hasVars,
      hasVars,
      selectedVariantPayload: preTier,
      selectedTierIdx: -1,
      rawUnitPrice,
      taxPercent,
      taxAmount,
      deliveryFeeOneWay: feeInfo.fee,
      routeNote: feeInfo.routeNote,
      bestVendorId: feeInfo.bestVendorId || null,
      selectedAddress: defaultAddr?.address || u.address || '',
      selectedSubzone: initialSubzone,
      selectedZone: defaultAddr?.zoneName || '',
      selectedGov: defaultAddr?.govName || '',
      selectedGovId: defaultAddr?.govId || '',
      housePics: defaultAddr?.pics || u.housePics || [],
      paymentMethod: 'wallet',
    };

    const inspVarSelectorHtml = hasVars && window.VariantsEngine
      ? window.VariantsEngine.renderSelectorHTML('insp_' + productId, p, {
          heroImgId: 'insp-product-hero-img',
          currency: 'ريال',
          preselected: preTier,
          onChange: (matchedVar, _sels, isComplete) => {
            const ctx = window.__insp_ctx;
            if (!ctx) return;
            if (matchedVar && isComplete) {
              ctx.selectedVariantPayload = window.VariantsEngine.buildSelectionPayload(matchedVar);
              ctx.rawUnitPrice = Number(matchedVar.price || 0);
            } else {
              ctx.selectedVariantPayload = null;
              ctx.rawUnitPrice = vSum ? Number(vSum.minPrice || 0) : Number(p.price || 0);
            }
            ctx.taxAmount = isRental ? Math.round(ctx.rawUnitPrice * ctx.taxPercent / 100) : 0;
            _refreshModalFinance();
          }
        })
      : '';

    const todayStr = new Date().toISOString().split('T')[0];
    const bankAccounts = (AppData.bankAccounts || []).filter(b => b.active !== false);

    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">🔍 طلب معاينة قبل ${isRental ? 'الاستئجار' : 'الشراء'}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>

      <div class="insp-modal-wrap">
        <!-- بطاقة المنتج -->
        <div class="insp-product-strip">
          ${p.imageBase64
            ? `<img id="insp-product-hero-img" src="${preTier?.imageBase64 || p.imageBase64}" class="insp-product-thumb" alt="${escAttr(p.name)}">`
            : `<div class="insp-product-thumb insp-thumb-ph">${isRental ? '🏚️' : '📦'}</div>`}
          <div style="flex:1;min-width:0">
            <div style="font-size:16px;font-weight:800;color:var(--text-main)">${escHtml(p.name)}</div>
            <div style="font-size:12px;color:var(--text-muted);margin-top:2px">🏪 ${escHtml(store.name)}</div>
            <div style="font-size:15px;font-weight:800;color:var(--primary);margin-top:4px" id="insp-unit-price-lbl">
              سعر ${isRental ? 'التأجير' : 'المنتج'}: ${(!preTier && hasVars && vSum && !vSum.hasUniformPrice) ? 'من ' : ''}${rawUnitPrice.toLocaleString('ar-YE')} ريال
              ${taxAmount > 0 ? `<span style="font-size:11px;color:#f43f5e"> (+${taxAmount.toLocaleString('ar-YE')} ضريبة ${taxPercent}%)</span>` : ''}
            </div>
          </div>
        </div>

        <!-- اختيار الفئات والمقاسات والألوان (إلزامي إن وجد) -->
        ${inspVarSelectorHtml}

        <!-- تواريخ الإيجار لمنتجات التأجير -->
        ${isRental ? `
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px">
          <div class="form-group" style="margin:0">
            <label class="form-label">📅 تاريخ بداية الإيجار عند القبول</label>
            <input class="form-control" id="insp-rental-start" type="date" min="${todayStr}" value="${todayStr}">
          </div>
          <div class="form-group" style="margin:0">
            <label class="form-label">📅 تاريخ الإرجاع المتوقع</label>
            <input class="form-control" id="insp-rental-end" type="date" min="${todayStr}">
          </div>
        </div>` : ''}

        <!-- اختيار العنوان وحساب التوصيل -->
        <div class="form-group">
          <label class="form-label">📍 عنوان التوصيل للمعاينة <span class="req">*</span></label>
          ${savedAddresses.length ? `
          <div class="insp-addr-list">
            ${savedAddresses.map((a, idx) => {
              const isSel = defaultAddr ? a.id === defaultAddr.id : idx === 0;
              return `
              <div class="insp-addr-item ${isSel ? 'selected' : ''}"
                   onclick="insp_pickSavedAddr(this, '${escAttr(a.id)}')">
                <span style="font-size:18px">${a.type === 'work' ? '💼' : a.type === 'other' ? '📍' : '🏠'}</span>
                <div style="flex:1;min-width:0">
                  <div style="font-weight:700;font-size:13px">${escHtml(a.label || 'عنوان محفوظ')}</div>
                  ${a.subzoneName ? `<div style="font-size:11px;color:var(--primary);font-weight:700">${escHtml(a.govName || '')} ${a.govName ? '›' : ''} ${escHtml(a.subzoneName)}</div>` : ''}
                  <div style="font-size:12px;color:var(--text-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escHtml(a.address)}</div>
                </div>
                <span class="insp-addr-radio">${isSel ? '🔵' : '⚪'}</span>
              </div>`;
            }).join('')}
            <div class="insp-addr-item ${!savedAddresses.length ? 'selected' : ''}" onclick="insp_pickSavedAddr(this, '__custom__')">
              <span style="font-size:18px">✏️</span>
              <div style="flex:1;font-weight:700;font-size:13px">إدخال عنوان جديد يدوياً</div>
              <span class="insp-addr-radio">⚪</span>
            </div>
          </div>` : ''}
          <input class="form-control" id="insp-addr-input"
            placeholder="المدينة، الحي، الشارع، أقرب معلم..."
            value="${escAttr(window.__insp_ctx.selectedAddress)}"
            style="${defaultAddr ? 'display:none;margin-top:8px' : 'margin-top:6px'}">
        </div>

        <!-- بطاقة الحسبة المالية التفصيلية -->
        <div class="insp-finance-card" id="insp-finance-box">
          ${_renderFinanceBreakdownHtml(fin, feeInfo.routeNote)}
        </div>

        <!-- ملاحظات المعاينة -->
        <div class="form-group">
          <label class="form-label">💬 ملاحظات المعاينة (المقاس، اللون المطلوب إحضاره، إلخ)</label>
          <textarea class="form-control" id="insp-note" rows="2" placeholder="مثلاً: إحضار مقاس L و XL أو اللون الكحلي للمعاينة..."></textarea>
        </div>

        <!-- طريقة دفع رسوم المعاينة المبدئية -->
        <div class="form-group">
          <label class="form-label">💳 طريقة دفع رسوم المعاينة (ذهاب + إياب)</label>
          <div class="bk-payment-grid" style="grid-template-columns:1fr 1fr">
            <button type="button" class="bk-pay-btn active" id="insp-pay-wallet" onclick="insp_selectInitPay('wallet')">
              <div style="font-weight:700">💰 المحفظة</div>
              <div style="font-size:11px;color:var(--text-muted)" id="insp-wallet-bal">جاري الجلب...</div>
            </button>
            <button type="button" class="bk-pay-btn" id="insp-pay-bank" onclick="insp_selectInitPay('bank_transfer')">
              <div style="font-weight:700">🏦 تحويل بنكي</div>
              <div style="font-size:11px;color:var(--text-muted)">إرفاق الإيصال</div>
            </button>
          </div>

          <div id="insp-bank-box" style="display:none;margin-top:12px;">
            ${typeof BankDepositEngine !== 'undefined'
              ? BankDepositEngine.renderInlineBankBox('inspinit', { title: 'تحويل رسوم المعاينة (ذهاب وإياب)', amount: fin.initialInspectionPay })
              : (bankAccounts.length ? `
              <label class="form-label">الحساب البنكي المحول إليه <span class="req">*</span></label>
              <select class="form-control" id="insp-bank-select">
                ${bankAccounts.map(b => `<option value="${escAttr(b.bankName + ' - ' + b.accountNumber)}">${escHtml(b.bankName)} (${escHtml(b.accountNumber)}) — ${escHtml(b.ownerName || '')}</option>`).join('')}
              </select>
              <div class="form-group" style="margin-top:10px">
                <label class="form-label">إرفاق إيصال التحويل <span class="req">*</span></label>
                <input class="form-control" type="file" id="insp-bank-receipt" accept="image/*" onchange="insp_previewBankReceipt(this)">
                <div id="insp-bank-receipt-prev"></div>
              </div>
            ` : '<div style="color:#ef4444;font-size:12px">لا توجد حسابات بنكية مضافة حالياً</div>')}
          </div>
        </div>

        <button type="button" class="btn btn-primary btn-block btn-lg" onclick="insp_submitRequest()">
          ✅ تأكيد طلب المعاينة ودفع <span id="insp-submit-amt">${fin.initialInspectionPay.toLocaleString('ar-YE')}</span> ريال
        </button>
      </div>
    `);

    if (u.uid) {
      getBalance(u.uid).then(bal => {
        const el = document.getElementById('insp-wallet-bal');
        if (el) {
          const ok = bal >= window.__insp_ctx.deliveryFeeOneWay * 2;
          el.textContent = `${bal.toLocaleString('ar-YE')} ريال متاح`;
          el.style.color = ok ? '#10b981' : '#ef4444';
        }
      }).catch(() => {});
    }
  };

  function _renderFinanceBreakdownHtml(fin, routeNote) {
    return `
      <div class="insp-fin-title">💡 تفاصيل الحسبة المالية للمعاينة</div>
      <div class="insp-fin-row">
        <span>سعر المنتج${fin.taxAmount > 0 ? ' + الضريبة' : ''}</span>
        <strong>${(fin.productPrice + fin.taxAmount).toLocaleString('ar-YE')} ريال</strong>
      </div>
      <div class="insp-fin-row">
        <span>رسوم التوصيل (اتجاه واحد) <small style="color:var(--text-muted)">(${escHtml(routeNote || '')})</small></span>
        <strong>${fin.deliveryFeeOneWay.toLocaleString('ar-YE')} ريال</strong>
      </div>
      <div class="insp-fin-row">
        <span>الإجمالي المستهدف عند الشراء/التأجير</span>
        <strong>${fin.targetFullTotal.toLocaleString('ar-YE')} ريال</strong>
      </div>
      <div class="insp-fin-divider"></div>
      <div class="insp-fin-row insp-fin-highlight">
        <span>🚗 المطلوب دفعه الآن للمعاينة (ذهاب + إياب × 2)</span>
        <strong style="font-size:17px;color:#a78bfa">${fin.initialInspectionPay.toLocaleString('ar-YE')} ريال</strong>
      </div>
      <div class="insp-fin-row insp-fin-remain">
        <span>💳 المتبقي عليك فقط إذا قبلت المنتج</span>
        <strong style="font-size:16px;color:#10b981">${fin.remainingOnAccept.toLocaleString('ar-YE')} ريال</strong>
      </div>
      <div class="insp-fin-rules">
        <div>✅ <strong>في حال قبول المنتج:</strong> يُحتسب توصيل الذهاب الذي دفعته، فتدفع الفارق المتبقي فقط (${fin.remainingOnAccept.toLocaleString('ar-YE')} ريال).</div>
        <div>↩️ <strong>في حال رفض المنتج:</strong> ترجعه للمندوب دون دفع أي رسوم إضافية للإياب (تُغطى من الـ ${fin.initialInspectionPay.toLocaleString('ar-YE')} ريال).</div>
        <div>⚠️ <strong>تنبيه هام:</strong> إذا وصل المندوب ولم يقابلك (مثلاً عدم الرد) وألغت الإدارة الطلب، لا يُسترد مبلغ المعاينة لمحفظتك.</div>
      </div>`;
  }

  function _refreshModalFinance() {
    const ctx = window.__insp_ctx;
    if (!ctx) return;
    const fin = window.insp_calcFinancials(ctx.rawUnitPrice, ctx.deliveryFeeOneWay, ctx.taxAmount);
    const box = document.getElementById('insp-finance-box');
    if (box) box.innerHTML = _renderFinanceBreakdownHtml(fin, ctx.routeNote);
    const amtEl = document.getElementById('insp-submit-amt');
    if (amtEl) amtEl.textContent = fin.initialInspectionPay.toLocaleString('ar-YE');
    const unitEl = document.getElementById('insp-unit-price-lbl');
    if (unitEl) {
      unitEl.innerHTML = `سعر ${ctx.storeType === 'rental' ? 'التأجير' : 'المنتج'}: ${ctx.rawUnitPrice.toLocaleString('ar-YE')} ريال` +
        (ctx.taxAmount > 0 ? ` <span style="font-size:11px;color:#f43f5e">(+${ctx.taxAmount.toLocaleString('ar-YE')} ضريبة ${ctx.taxPercent}%)</span>` : '');
    }
  }

  window.insp_onTierChange = function (idxStr) {
    const ctx = window.__insp_ctx;
    if (!ctx || !ctx.product?.tiers) return;
    const idx = parseInt(idxStr, 10) || 0;
    const tier = ctx.product.tiers[idx];
    if (!tier) return;
    ctx.selectedTierIdx = idx;
    ctx.rawUnitPrice = Number(tier.price || 0);
    _refreshModalFinance();
  };

  window.insp_pickSavedAddr = function (el, addrId) {
    document.querySelectorAll('.insp-addr-item').forEach(item => {
      item.classList.remove('selected');
      const r = item.querySelector('.insp-addr-radio');
      if (r) r.textContent = '⚪';
    });
    el.classList.add('selected');
    const r = el.querySelector('.insp-addr-radio');
    if (r) r.textContent = '🔵';

    const ctx = window.__insp_ctx;
    if (!ctx) return;
    const inp = document.getElementById('insp-addr-input');

    if (addrId === '__custom__') {
      ctx.selectedAddress = '';
      ctx.selectedSubzone = '';
      ctx.selectedZone = '';
      ctx.selectedGov = '';
      ctx.selectedGovId = '';
      ctx.housePics = State.currentUser?.housePics || [];
      if (inp) { inp.value = ''; inp.style.display = 'block'; inp.focus(); }
    } else {
      const a = (window.__ph41_addresses || []).find(x => x.id === addrId);
      if (a) {
        ctx.selectedAddress = a.address || '';
        ctx.selectedSubzone = a.subzoneName || '';
        ctx.selectedZone = a.zoneName || '';
        ctx.selectedGov = a.govName || '';
        ctx.selectedGovId = a.govId || '';
        ctx.housePics = a.pics || State.currentUser?.housePics || [];
        if (inp) { inp.value = a.address || ''; inp.style.display = 'none'; }
      }
    }

    const feeInfo = window.insp_calcDeliveryFee(ctx.storeType, ctx.product, ctx.store, ctx.selectedSubzone);
    ctx.deliveryFeeOneWay = feeInfo.fee;
    ctx.routeNote = feeInfo.routeNote;
    ctx.bestVendorId = feeInfo.bestVendorId || null;
    _refreshModalFinance();
  };

  window.insp_selectInitPay = function (method) {
    if (!window.__insp_ctx) return;
    window.__insp_ctx.paymentMethod = method;
    document.querySelectorAll('#insp-pay-wallet, #insp-pay-bank').forEach(b => b.classList.remove('active'));
    const btn = document.getElementById(method === 'wallet' ? 'insp-pay-wallet' : 'insp-pay-bank');
    if (btn) btn.classList.add('active');
    const bankBox = document.getElementById('insp-bank-box');
    if (bankBox) bankBox.style.display = method === 'bank_transfer' ? 'block' : 'none';
  };

  window.insp_previewBankReceipt = function (input) {
    const file = input.files?.[0];
    const prev = document.getElementById('insp-bank-receipt-prev');
    if (!file || !prev) return;
    const reader = new FileReader();
    reader.onload = e => {
      prev.innerHTML = `<img src="${e.target.result}" style="width:100%;max-height:140px;object-fit:cover;border-radius:8px;margin-top:8px">`;
    };
    reader.readAsDataURL(file);
  };

  // ── 7. إرسال طلب المعاينة لقاعدة البيانات ───────────────────────
  window.insp_submitRequest = async function () {
    const ctx = window.__insp_ctx;
    if (!ctx) return;
    const u = State.currentUser;
    if (!u || !u.uid) { navigate('login'); return; }

    const inpEl = document.getElementById('insp-addr-input');
    const addr = (inpEl && inpEl.style.display !== 'none' ? inpEl.value : ctx.selectedAddress || inpEl?.value || '').trim();
    if (!addr) { toast('يرجى تحديد أو إدخال عنوان التوصيل للمعاينة', 'error'); return; }

    const note = (document.getElementById('insp-note')?.value || '').trim();
    const isRental = ctx.storeType === 'rental';
    const startDate = isRental ? (document.getElementById('insp-rental-start')?.value || '') : new Date().toISOString().split('T')[0];
    const endDate = isRental ? (document.getElementById('insp-rental-end')?.value || null) : null;
    if (isRental && !startDate) { toast('يرجى تحديد تاريخ بداية الإيجار', 'error'); return; }
    if (isRental && endDate && endDate < startDate) { toast('تاريخ الإرجاع يجب أن يكون بعد تاريخ البداية', 'error'); return; }

    let selectedVarPayload = ctx.selectedVariantPayload || null;
    if (ctx.hasVars && window.VariantsEngine) {
      const vCheck = window.VariantsEngine.validate('insp_' + ctx.productId);
      if (!vCheck.ok) return;
      selectedVarPayload = window.VariantsEngine.buildSelectionPayload(vCheck.variant, vCheck.resolvedImage);
      ctx.rawUnitPrice = Number(selectedVarPayload.price || 0);
      ctx.taxAmount = isRental ? Math.round(ctx.rawUnitPrice * ctx.taxPercent / 100) : 0;
    }

    const fin = window.insp_calcFinancials(ctx.rawUnitPrice, ctx.deliveryFeeOneWay, ctx.taxAmount);
    const payMethod = ctx.paymentMethod || 'wallet';

    let bankPrep = null;
    let receiptBase64 = null;
    let bankName = null;

    if (payMethod === 'wallet') {
      const bal = await getBalance(u.uid);
      if (bal < fin.initialInspectionPay) {
        toast(`رصيدك (${bal} ريال) غير كافٍ لدفع رسوم المعاينة (${fin.initialInspectionPay} ريال)`, 'error');
        return;
      }
    } else if (payMethod === 'bank_transfer') {
      if (typeof BankDepositEngine !== 'undefined') {
        bankPrep = await BankDepositEngine.collectAndValidateFromUI('inspinit', fin.initialInspectionPay);
        if (!bankPrep.ok) return;
        bankName = bankPrep.bankName;
        receiptBase64 = bankPrep.receiptBase64;
      } else {
        const file = document.getElementById('insp-bank-receipt')?.files?.[0];
        bankName = document.getElementById('insp-bank-select')?.value || '';
        if (!bankName) { toast('يرجى اختيار الحساب البنكي', 'error'); return; }
        if (!file) { toast('يرجى إرفاق إيصال التحويل البنكي', 'error'); return; }
        receiptBase64 = await new Promise(res => {
          const r = new FileReader();
          r.onload = e => res(e.target.result);
          r.readAsDataURL(file);
        });
      }
    }

    const tierObj = selectedVarPayload || ((ctx.hasTiers && ctx.selectedTierIdx >= 0 && Array.isArray(ctx.product.tiers)) ? ctx.product.tiers[ctx.selectedTierIdx] : null);
    const tierDisplayName = tierObj ? (tierObj.label || tierObj.name) : null;
    const candidateVendors = (isRental ? ctx.product.vendors : ctx.product.assignedVendors) || [];
    const primaryVendorId = tierObj?.vendorId || ctx.bestVendorId || (candidateVendors.length === 1 ? candidateVendors[0] : null);
    const primaryVendorUser = primaryVendorId ? (AppData.users || []).find(v => v.uid === primaryVendorId || v.id === primaryVendorId) : null;

    showLoader('جاري إرسال طلب المعاينة...');
    let deductedInit = false;
    let orderId = '';
    try {
      orderId = await generateOrderId();

      if (payMethod === 'wallet' && fin.initialInspectionPay > 0) {
        await deductWallet(u.uid, fin.initialInspectionPay, `رسوم معاينة (ذهاب+إياب): ${ctx.product.name}`, orderId);
        deductedInit = true;
      }

      const initialStatus = payMethod === 'bank_transfer' ? 'pending_payment' : 'pending_admin';
      const orderData = {
        orderId,
        type: 'inspection_order',
        isInspectionOrder: true,
        orderMode: 'inspection',
        inspectionStoreType: ctx.storeType,
        storeId: ctx.storeId,
        storeName: ctx.store.name || '',
        productId: !isRental ? ctx.productId : null,
        rentalProductId: isRental ? ctx.productId : null,
        productName: ctx.product.name,
        tierName: tierDisplayName,
        variantId: tierObj?.variantId || tierObj?.id || null,
        variantLabel: tierDisplayName,
        variantAttrs: tierObj?.attrs || null,
        svcName: `🔍 معاينة: ${ctx.product.name}${tierDisplayName ? ' (' + tierDisplayName + ')' : ''}`,
        svcIcon: '🔍',
        productPrice: fin.productPrice,
        taxPercent: ctx.taxPercent,
        taxAmount: fin.taxAmount,
        servicePrice: fin.productPrice,
        deliveryFeeOneWay: fin.deliveryFeeOneWay,
        deliveryFee: fin.initialInspectionPay,
        inspectionInitialPaid: fin.initialInspectionPay,
        inspectionFeePaymentMethod: payMethod,
        inspectionFeeRefunded: false,
        targetFullTotal: fin.targetFullTotal,
        remainingAmount: fin.remainingOnAccept,
        remainingPaid: false,
        remainingPaidAmount: 0,
        paidAmount: payMethod === 'wallet' ? fin.initialInspectionPay : 0,
        depositVerified: payMethod === 'wallet',
        bankRefNumber: bankPrep ? bankPrep.refNo : '',
        bankName: bankName || '',
        total: fin.initialInspectionPay,
        paymentMethod: payMethod,
        paymentStatus: payMethod === 'wallet' ? 'inspection_fee_paid' : 'verifying',
        customerId: u.uid,
        userId: u.uid,
        customerName: u.name || u.email || 'عميل',
        customerAddr: addr,
        customerSubzone: ctx.selectedSubzone || '',
        customerZone: ctx.selectedZone || '',
        customerGov: ctx.selectedGov || '',
        customerGovId: ctx.selectedGovId || '',
        housePics: ctx.housePics || [],
        candidateVendors,
        vendorLocations: window.VLoc ? VLoc.snapshotForOrder([ctx.product], candidateVendors) : {},
        vendorId: primaryVendorId || null,
        providerUid: primaryVendorId || null,
        vendorName: primaryVendorUser?.name || ctx.store.name || '—',
        providerName: primaryVendorUser?.name || ctx.store.name || '—',
        items: [{
          productId: ctx.productId,
          variantId: tierObj?.variantId || tierObj?.id || null,
          variantLabel: tierDisplayName,
          variantAttrs: tierObj?.attrs || null,
          tierName: tierDisplayName,
          sku: tierObj?.sku || ctx.product.sku || null,
          name: tierDisplayName ? `${ctx.product.name} (${tierDisplayName})` : ctx.product.name,
          qty: 1,
          price: fin.productPrice,
          storeId: ctx.storeId,
          storeName: ctx.store.name || '',
          _bestVendorId: primaryVendorId || null,
        }],
        driverId: null,
        driverName: null,
        requiresDelivery: true,
        deliveryType: 'delivery',
        date: startDate,
        startDate: isRental ? startDate : null,
        endDate: isRental ? endDate : null,
        note,
        status: initialStatus,
        orderRegionId: u.regionId || null,
        createdAt: new Date(),
      };

      const dbOrderId = await fsAdd('orders', orderData);

      if (payMethod === 'bank_transfer') {
        if (bankPrep && typeof BankDepositEngine !== 'undefined') {
          await BankDepositEngine.recordDepositSubmission({
            orderId,
            dbOrderId,
            depositType: 'inspection_order',
            depositPurpose: `رسوم معاينة (ذهاب+إياب) — ${ctx.product.name}`,
            amount: fin.initialInspectionPay,
            ...bankPrep
          });
        } else {
          await fsAdd('bank_deposits', {
            orderId, dbOrderId,
            customerId: u.uid,
            customerName: u.name || 'عميل',
            amount: fin.initialInspectionPay,
            bankName,
            customerNote: `رسوم معاينة (ذهاب+إياب) — ${ctx.product.name}`,
            depositPurpose: 'inspection_initial',
            receiptBase64,
            status: 'pending',
            createdAt: new Date(),
          });
          await fsAdd('depositDocs', {
            userId: u.uid,
            userName: u.name || 'عميل',
            userPhone: u.phone || '',
            userRole: u.role || 'customer',
            depositType: 'inspection_order',
            referenceId: dbOrderId || orderId,
            orderNum: orderId,
            amount: parseFloat(fin.initialInspectionPay),
            bankName,
            transferDate: new Date().toISOString().split('T')[0],
            receiptUrl: receiptBase64,
            status: 'pending',
            createdAt: new Date(),
          });
        }
      }

      _inspNotifyAdmins(
        '🔍 طلب معاينة جديد بانتظار الإدارة',
        `طلب #${orderId} — ${ctx.product.name} (${fin.initialInspectionPay} ريال توصيل ذهاب+إياب)`,
        orderId
      );

      window.__insp_ctx = null;
      closeModal();
      await loadAllData();
      toast(`✅ تم إرسال طلب المعاينة #${orderId} للإدارة للمراجعة`, 'success');
      await navigate('myorders');
    } catch (e) {
      if (deductedInit && fin.initialInspectionPay > 0 && typeof creditWallet === 'function') {
        await creditWallet(u.uid, fin.initialInspectionPay, `استرداد تلقائي — تعذّر إرسال معاينة #${orderId}`, orderId).catch(()=>{});
      }
      console.error('[Inspection] submit error:', e);
      toast('حدث خطأ أثناء إرسال طلب المعاينة: ' + (e.message || e), 'error');
    } finally {
      hideLoader();
    }
  };

  // ── 8. نافذة رفض طلب المعاينة (للإدارة والمزود) ────────────────
  window.insp_showRejectModal = function (orderId, actorRole = 'admin') {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const reasons = window.INSPECTION_REJECT_REASONS;
    const prepaidWallet = (o.inspectionFeePaymentMethod === 'wallet' && o.inspectionInitialPaid > 0 && !o.inspectionFeeRefunded && !o.customerNotMetAt);

    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">❌ رفض طلب المعاينة #${escHtml(o.orderId || '')}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="insp-modal-wrap">
        <div class="insp-warn-box" style="background:rgba(239,68,68,0.08);border-color:rgba(239,68,68,0.3);color:#fca5a5">
          <strong>🔍 رفض طلب معاينة (${actorRole === 'provider' ? 'مزود الخدمة' : 'الإدارة'})</strong><br>
          <span>يرجى اختيار سبب الرفض المتعلق بنظام المعاينة ليظهر للعميل.</span>
          ${prepaidWallet ? `<div style="margin-top:6px;color:#34d399;font-weight:700">💰 سيتم إرجاع مبلغ التوصيل المبدئي (${o.inspectionInitialPaid} ريال) لمحفظة العميل تلقائياً لعدم بدء التوصيل.</div>` : ''}
        </div>

        <div class="form-group">
          <label class="form-label">سبب رفض المعاينة <span class="req">*</span></label>
          <select class="form-control" id="insp-reject-reason-sel" onchange="document.getElementById('insp-reject-custom-wrap').style.display=this.value==='other'?'block':'none'">
            <option value="">-- اختر سبب الرفض --</option>
            ${reasons.map(r => `<option value="${escAttr(r.id)}">${escHtml(r.label)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group" id="insp-reject-custom-wrap" style="display:none">
          <label class="form-label">اكتب سبب الرفض <span class="req">*</span></label>
          <textarea class="form-control" id="insp-reject-custom" rows="2" placeholder="وضح سبب رفض طلب المعاينة..."></textarea>
        </div>

        <div class="form-group">
          <label class="form-label">ملاحظات إضافية (اختياري)</label>
          <input class="form-control" id="insp-reject-note" placeholder="أي توضيح إضافي للعميل أو الإدارة...">
        </div>

        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn btn-secondary" style="flex:1" onclick="closeModal()">تراجع</button>
          <button class="btn btn-danger" style="flex:2" onclick="insp_confirmReject('${orderId}','${actorRole}')">❌ تأكيد رفض المعاينة</button>
        </div>
      </div>
    `);
  };

  window.insp_confirmReject = async function (orderId, actorRole = 'admin') {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const selVal = document.getElementById('insp-reject-reason-sel')?.value || '';
    if (!selVal) { toast('يرجى اختيار سبب رفض طلب المعاينة', 'error'); return; }

    let reasonText = (window.INSPECTION_REJECT_REASONS.find(r => r.id === selVal)?.label) || selVal;
    if (selVal === 'other') {
      const custom = (document.getElementById('insp-reject-custom')?.value || '').trim();
      if (!custom) { toast('يرجى كتابة سبب الرفض', 'error'); return; }
      reasonText = custom;
    }
    const extraNote = (document.getElementById('insp-reject-note')?.value || '').trim();
    const fullReason = extraNote ? `${reasonText} (${extraNote})` : reasonText;

    showLoader('جاري رفض طلب المعاينة...');
    try {
      let refunded = false;
      if (o.inspectionFeePaymentMethod === 'wallet' && o.inspectionInitialPaid > 0 && !o.inspectionFeeRefunded && !o.customerNotMetAt && o.customerId) {
        await creditWallet(o.customerId, o.inspectionInitialPaid, `استرداد رسوم معاينة مرفوضة #${o.orderId}`, o.orderId);
        refunded = true;
      }

      const respondedAt = new Date();
      const notifiedMs = o.vendorNotifiedAt?.toMillis ? o.vendorNotifiedAt.toMillis()
        : o.vendorNotifiedAt ? new Date(o.vendorNotifiedAt).getTime() : null;
      const responseTimeSecs = notifiedMs ? Math.round((respondedAt.getTime() - notifiedMs) / 1000) : null;

      await fsUpdate('orders', orderId, {
        status: 'rejected',
        rejectedAt: respondedAt,
        rejectedBy: actorRole,
        rejectionReason: fullReason,
        inspectionRejectionReason: fullReason,
        inspectionFeeRefunded: refunded || !!o.inspectionFeeRefunded,
        responseAction: 'rejected',
        respondedAt,
        responseTimeSecs,
      });

      _inspNotifyUser(
        o.customerId,
        '❌ تم رفض طلب المعاينة',
        `الطلب #${o.orderId}: ${fullReason}${refunded ? ` (تم إرجاع ${o.inspectionInitialPaid} ريال لمحفظتك)` : ''}`,
        orderId,
        'order'
      );

      closeModal();
      toast('❌ تم رفض طلب المعاينة وتسجيل السبب', 'success');
      await loadAllData();
      await render();
    } catch (e) {
      console.error('[Inspection] reject error:', e);
      toast('حدث خطأ أثناء رفض الطلب', 'error');
    } finally {
      hideLoader();
    }
  };

  // ── 9. إلغاء الإدارة لطلب لم يقابل فيه العميل المندوب (مصادرة) ─
  window.insp_adminCancelNotMet = function (orderId) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const photos = o.arrivalPhotos || [];

    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">⚠️ إجراء الإدارة — لم يقابل العميل</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="insp-modal-wrap">
        <div class="insp-warn-box" style="background:rgba(239,68,68,0.1);border-color:rgba(239,68,68,0.4);color:#fecaca">
          <div style="font-weight:800;font-size:14px;margin-bottom:6px">🚫 مصادرة رسوم المعاينة (لا يُسترد للمحفظة)</div>
          <div style="font-size:12.5px;line-height:1.6">
            أثبت المندوب وصوله ولم يقابله العميل. عند إلغاء الطلب من الإدارة، <strong>لا يُرجع المبلغ المدفوع مسبقاً (${Number(o.inspectionInitialPaid || o.total || 0).toLocaleString('ar-YE')} ريال) لمحفظة العميل</strong> لتغطية مشوار المندوب ذهاباً وإياباً.
          </div>
        </div>

        <div style="background:var(--bg-secondary);border:1px solid var(--border);border-radius:10px;padding:12px;margin-bottom:14px;font-size:13px">
          <div><strong>رقم الطلب:</strong> #${escHtml(o.orderId || '')}</div>
          <div style="margin-top:4px"><strong>العميل:</strong> ${escHtml(o.customerName || '—')}</div>
          <div style="margin-top:4px"><strong>المندوب:</strong> ${escHtml(o.driverName || '—')}</div>
          <div style="margin-top:6px;color:#fbbf24"><strong>سبب عدم المقابلة (من المندوب):</strong> ${escHtml(o.notMetReason || 'لم يذكر سبب')}</div>
        </div>

        ${photos.length ? `
        <div style="margin-bottom:14px">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px">📸 صور إثبات وصول المندوب لمنزل العميل:</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${photos.map(src => `<img src="${src}" style="width:76px;height:76px;object-fit:cover;border-radius:8px;border:1px solid var(--border);cursor:pointer" onclick="window.open('${src}','_blank')">`).join('')}
          </div>
        </div>` : ''}

        <div style="display:flex;flex-direction:column;gap:8px">
          <button class="btn btn-danger btn-block" onclick="insp_confirmAdminCancelNotMet('${orderId}', false)">
            🚫 إلغاء طلب العميل (دون استرداد) وتوجيه المندوب لإرجاع الطلب للمزود
          </button>
          <button class="btn btn-secondary btn-block" onclick="insp_confirmAdminCancelNotMet('${orderId}', true)">
            🔒 إلغاء وإغلاق الطلب فوراً في الأرشيف (تم الإرجاع للمزود مسبقاً)
          </button>
        </div>
      </div>
    `);
  };

  window.insp_confirmAdminCancelNotMet = async function (orderId, closeImmediately = false) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    showLoader('جاري تنفيذ القرار الإداري...');
    try {
      const forfeitAmt = Number(o.inspectionInitialPaid || o.total || 0);
      const patch = {
        cancelledByAdminForNotMet: true,
        noRefundForfeited: true,
        forfeitedAmount: forfeitAmt,
        cancelledBy: 'customer',
        notMet: true,
        notMetAdminActionAt: new Date(),
        rejectionReason: o.notMetReason || 'عدم مقابلة العميل للمندوب',
        cancelReason: `إلغاء إداري لعدم المقابلة — ${o.notMetReason || ''} (لا يُسترد مبلغ المعاينة)`,
      };

      if (closeImmediately) {
        Object.assign(o, patch, { status: 'cancelled' });
        if (typeof ph53_archiveOrder === 'function') {
          await ph53_archiveOrder(o.id, 'cancelled');
        } else {
          await fsUpdate('orders', orderId, { ...patch, status: 'cancelled' });
        }
      } else {
        await fsUpdate('orders', orderId, { ...patch, status: 'returning_to_provider' });
        _inspNotifyUser(
          o.driverId,
          '↩️ تم اعتماد الإلغاء — أرجع الطلب للمزود',
          `ألغت الإدارة طلب المعاينة #${o.orderId} لعدم المقابلة. أكمل الخطوة 6 و 7 لإرجاع الطلب للمزود.`,
          orderId,
          'order'
        );
      }

      _inspNotifyUser(
        o.customerId,
        '❌ تم إلغاء طلب المعاينة لعدم المقابلة',
        `تم إلغاء الطلب #${o.orderId} (${o.notMetReason || 'لم تتم مقابلة المندوب'}). رسوم التوصيل المسبقة (${forfeitAmt} ريال) غير مستردة لتغطية مشوار المندوب.`,
        orderId,
        'order'
      );

      closeModal();
      toast('✅ تم إلغاء الطلب دون استرداد للمحفظة', 'success');
      await loadAllData();
      await render();
    } catch (e) {
      console.error('[Inspection] cancel not_met error:', e);
      toast('حدث خطأ أثناء تنفيذ القرار', 'error');
    } finally {
      hideLoader();
    }
  };

  // ── 10. شاشة إكمال الدفع المتبقي عند قبول العميل للمعاينة ───────
  window.insp_openSettlementModal = async function (orderId) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const u = State.currentUser;
    if (!u || !u.uid) { navigate('login'); return; }

    const remaining = Number(o.remainingAmount ?? Math.max(0, (o.targetFullTotal || 0) - (o.inspectionInitialPaid || 0)));
    const bal = await getBalance(u.uid);
    const bankAccounts = (AppData.bankAccounts || []).filter(b => b.active !== false);

    window.__insp_settlePayMethod = bal >= remaining ? 'wallet' : 'bank_transfer';

    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">💳 إكمال الدفع المتبقي — قبول الطلب</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="insp-modal-wrap">
        <div class="insp-finance-card">
          <div class="insp-fin-title">🧾 تسوية الفارق بعد موافقتك على المعاينة</div>
          <div class="insp-fin-row">
            <span>المنتج</span>
            <strong>${escHtml(o.productName || o.svcName || '')}</strong>
          </div>
          <div class="insp-fin-row">
            <span>سعر المنتج${o.taxAmount ? ' + الضريبة' : ''}</span>
            <strong>${(Number(o.productPrice || 0) + Number(o.taxAmount || 0)).toLocaleString('ar-YE')} ريال</strong>
          </div>
          <div class="insp-fin-row">
            <span>رسوم التوصيل (اتجاه واحد فقط)</span>
            <strong>${Number(o.deliveryFeeOneWay || 0).toLocaleString('ar-YE')} ريال</strong>
          </div>
          <div class="insp-fin-row">
            <span>الإجمالي الكلي للطلب</span>
            <strong>${Number(o.targetFullTotal || 0).toLocaleString('ar-YE')} ريال</strong>
          </div>
          <div class="insp-fin-row" style="color:#a78bfa">
            <span>➖ المدفوع مسبقاً للمعاينة (ذهاب+إياب)</span>
            <strong>- ${Number(o.inspectionInitialPaid || 0).toLocaleString('ar-YE')} ريال</strong>
          </div>
          <div class="insp-fin-divider"></div>
          <div class="insp-fin-row insp-fin-remain">
            <span>💰 المبلغ المتبقي المطلوب دفعه الآن</span>
            <strong style="font-size:20px;color:#10b981">${remaining.toLocaleString('ar-YE')} ريال</strong>
          </div>
        </div>

        <div class="form-group" style="margin-top:14px">
          <label class="form-label">اختر طريقة دفع المتبقي (${remaining.toLocaleString('ar-YE')} ريال)</label>
          <div class="bk-payment-grid">
            <button type="button" class="bk-pay-btn ${window.__insp_settlePayMethod === 'wallet' ? 'active' : ''}" id="insp-st-wallet" onclick="insp_selectSettlePay('wallet')">
              <div style="font-weight:700">💰 المحفظة</div>
              <div style="font-size:11px;color:${bal >= remaining ? '#10b981' : '#ef4444'}">${bal.toLocaleString('ar-YE')} ريال</div>
            </button>
            <button type="button" class="bk-pay-btn ${window.__insp_settlePayMethod === 'bank_transfer' ? 'active' : ''}" id="insp-st-bank" onclick="insp_selectSettlePay('bank_transfer')">
              <div style="font-weight:700">🏦 تحويل بنكي</div>
              <div style="font-size:11px;color:var(--text-muted)">إرفاق إيصال</div>
            </button>
            <button type="button" class="bk-pay-btn" id="insp-st-cash" onclick="insp_selectSettlePay('cod_handover')">
              <div style="font-weight:700">💵 نقداً للمندوب</div>
              <div style="font-size:11px;color:var(--text-muted)">يصوره المندوب</div>
            </button>
          </div>
        </div>

        <div id="insp-st-bank-box" style="display:${window.__insp_settlePayMethod === 'bank_transfer' ? 'block' : 'none'};margin-bottom:14px">
          ${typeof BankDepositEngine !== 'undefined'
            ? BankDepositEngine.renderInlineBankBox('inspst', { title: 'استكمال سداد طلب المعاينة (تحويل بنكي)', amount: remaining })
            : (bankAccounts.length ? `
            <label class="form-label">الحساب المحول إليه <span class="req">*</span></label>
            <select class="form-control" id="insp-st-bank-sel">
              ${bankAccounts.map(b => `<option value="${escAttr(b.bankName + ' - ' + b.accountNumber)}">${escHtml(b.bankName)} (${escHtml(b.accountNumber)})</option>`).join('')}
            </select>
            <div class="form-group" style="margin-top:10px">
              <label class="form-label">إرفاق إيصال التحويل <span class="req">*</span></label>
              <input class="form-control" type="file" id="insp-st-receipt" accept="image/*" onchange="insp_previewSettleReceipt(this)">
              <div id="insp-st-receipt-prev"></div>
            </div>
          ` : '<div style="color:#ef4444;font-size:12px">لا توجد حسابات بنكية مضافة</div>')}
        </div>

        <button type="button" class="btn btn-success btn-block btn-lg" onclick="insp_confirmSettlement('${orderId}')">
          ✅ تأكيد القبول وسداد ${remaining.toLocaleString('ar-YE')} ريال
        </button>
      </div>
    `);
  };

  window.insp_selectSettlePay = function (method) {
    window.__insp_settlePayMethod = method;
    document.querySelectorAll('#insp-st-wallet, #insp-st-bank, #insp-st-cash').forEach(b => b.classList.remove('active'));
    const idMap = { wallet: 'insp-st-wallet', bank_transfer: 'insp-st-bank', cod_handover: 'insp-st-cash' };
    const btn = document.getElementById(idMap[method]);
    if (btn) btn.classList.add('active');
    const box = document.getElementById('insp-st-bank-box');
    if (box) box.style.display = method === 'bank_transfer' ? 'block' : 'none';
  };

  window.insp_previewSettleReceipt = function (input) {
    const file = input.files?.[0];
    const prev = document.getElementById('insp-st-receipt-prev');
    if (!file || !prev) return;
    const reader = new FileReader();
    reader.onload = e => {
      prev.innerHTML = `<img src="${e.target.result}" style="width:100%;max-height:140px;object-fit:cover;border-radius:8px;margin-top:8px">`;
    };
    reader.readAsDataURL(file);
  };

  window.insp_confirmSettlement = async function (orderId) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const u = State.currentUser;
    const remaining = Number(o.remainingAmount ?? Math.max(0, (o.targetFullTotal || 0) - (o.inspectionInitialPaid || 0)));
    const method = window.__insp_settlePayMethod || 'wallet';

    let settlePrep = null;
    let receiptBase64 = null;
    let bankName = null;

    if (method === 'wallet' && remaining > 0) {
      const bal = await getBalance(u.uid);
      if (bal < remaining) {
        toast(`رصيدك (${bal} ريال) غير كافٍ. المطلوب: ${remaining} ريال`, 'error');
        return;
      }
    } else if (method === 'bank_transfer' && remaining > 0) {
      if (typeof BankDepositEngine !== 'undefined') {
        settlePrep = await BankDepositEngine.collectAndValidateFromUI('inspst', remaining, { currentOrderId: orderId });
        if (!settlePrep.ok) return;
        bankName = settlePrep.bankName;
        receiptBase64 = settlePrep.receiptBase64;
      } else {
        const file = document.getElementById('insp-st-receipt')?.files?.[0];
        bankName = document.getElementById('insp-st-bank-sel')?.value || '';
        if (!bankName) { toast('يرجى اختيار الحساب البنكي', 'error'); return; }
        if (!file) { toast('يرجى إرفاق إيصال التحويل البنكي', 'error'); return; }
        receiptBase64 = await new Promise(res => {
          const r = new FileReader();
          r.onload = e => res(e.target.result);
          r.readAsDataURL(file);
        });
      }
    }

    showLoader('جاري تأكيد سداد المبلغ المتبقي...');
    try {
      if (method === 'wallet' && remaining > 0) {
        await deductWallet(u.uid, remaining, `إكمال سداد طلب معاينة #${o.orderId}`, o.orderId);
      }

      if (method === 'bank_transfer' && remaining > 0) {
        if (settlePrep && typeof BankDepositEngine !== 'undefined') {
          await BankDepositEngine.recordDepositSubmission({
            orderId: o.orderId,
            dbOrderId: orderId,
            depositType: 'inspection_remaining',
            depositPurpose: `إكمال سداد طلب معاينة #${o.orderId}`,
            amount: remaining,
            ...settlePrep
          });
        } else {
          await fsAdd('bank_deposits', {
            orderId: o.orderId,
            dbOrderId: orderId,
            customerId: u.uid,
            customerName: u.name || 'عميل',
            amount: remaining,
            bankName,
            customerNote: `إكمال سداد طلب معاينة #${o.orderId}`,
            depositPurpose: 'inspection_remaining',
            receiptBase64,
            status: 'pending',
            createdAt: new Date(),
          });
          await fsAdd('depositDocs', {
            userId: u.uid,
            userName: u.name || 'عميل',
            userPhone: u.phone || '',
            userRole: u.role || 'customer',
            depositType: 'inspection_remaining',
            referenceId: orderId,
            orderNum: o.orderId,
            amount: parseFloat(remaining),
            bankName,
            transferDate: new Date().toISOString().split('T')[0],
            receiptUrl: receiptBase64,
            status: 'pending',
            createdAt: new Date(),
          });
        }
      }

      await fsUpdate('orders', orderId, {
        status: 'inspection_accepted_paid',
        customerDecision: 'accepted',
        customerAcceptedAt: new Date(),
        remainingPaid: true,
        remainingPaidAmount: remaining,
        remainingPaymentMethod: method,
        remainingReceiptBase64: receiptBase64 || null,
        paidAmount: Number(o.inspectionInitialPaid || 0) + remaining,
        deliveryFee: Number(o.deliveryFeeOneWay || 0),
        total: Number(o.targetFullTotal || (Number(o.productPrice || 0) + Number(o.taxAmount || 0) + Number(o.deliveryFeeOneWay || 0))),
        paymentStatus: method === 'wallet' ? 'paid' : (method === 'bank_transfer' ? 'verifying_remaining' : 'cod_handover'),
        [`statusHistory.inspection_accepted_paid`]: firebase.firestore.FieldValue.serverTimestamp(),
      });

      _inspNotifyUser(
        o.driverId,
        '✅ العميل وافق على الطلب وأكمل الدفع!',
        `طلب #${o.orderId}: أكمل العميل سداد ${remaining} ريال (${method === 'wallet' ? 'المحفظة' : method === 'bank_transfer' ? 'تحويل بنكي' : 'نقداً'}). يرجى تصوير إيصال الدفع وتأكيد إكمال الطلب.`,
        orderId,
        'order'
      );

      closeModal();
      toast('✅ تم تأكيد القبول والدفع! بانتظار المندوب لإرفاق إيصال الدفع وإغلاق الطلب', 'success');
      await loadAllData();
      await render();
    } catch (e) {
      console.error('[Inspection] settlement error:', e);
      toast('حدث خطأ أثناء إتمام الدفع: ' + (e.message || e), 'error');
    } finally {
      hideLoader();
    }
  };

  // ── 11. رفض العميل للمنتج أثناء المعاينة وإرجاعه للمندوب ────────
  window.insp_openCustomerRejectModal = function (orderId) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const reasons = window.CUSTOMER_INSPECTION_REJECT_REASONS;

    openModal(`
      <div class="modal-header">
        <h2 class="modal-title">↩️ رفض استلام طلب المعاينة</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="insp-modal-wrap">
        <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.25);border-radius:10px;padding:12px;margin-bottom:14px;font-size:13px;color:#34d399">
          ℹ️ لن تدفع أي رسوم إضافية لإرجاع الطلب؛ لأن مبلغ المعاينة المدفوع مسبقاً (${Number(o.inspectionInitialPaid || 0).toLocaleString('ar-YE')} ريال) يغطي الذهاب والإياب.
        </div>

        <div class="form-group">
          <label class="form-label">اختر سبب عدم مناسبة المنتج <span class="req">*</span></label>
          <select class="form-control" id="insp-cust-rej-sel" onchange="document.getElementById('insp-cust-rej-custom-wrap').style.display=this.value==='other'?'block':'none'">
            <option value="">-- اختر السبب --</option>
            ${reasons.map(r => `<option value="${escAttr(r.id)}">${escHtml(r.label)}</option>`).join('')}
          </select>
        </div>

        <div class="form-group" id="insp-cust-rej-custom-wrap" style="display:none">
          <label class="form-label">اكتب سبب الرفض <span class="req">*</span></label>
          <textarea class="form-control" id="insp-cust-rej-custom" rows="2" placeholder="اكتب السبب..."></textarea>
        </div>

        <div style="display:flex;gap:10px;margin-top:14px">
          <button class="btn btn-secondary" style="flex:1" onclick="closeModal()">تراجع</button>
          <button class="btn btn-danger" style="flex:2" onclick="insp_confirmCustomerReject('${orderId}')">↩️ تأكيد الرفض وإرجاع الطلب للمندوب</button>
        </div>
      </div>
    `);
  };

  window.insp_confirmCustomerReject = async function (orderId) {
    const o = (AppData.orders || []).find(x => x.id === orderId);
    if (!o) return;
    const selVal = document.getElementById('insp-cust-rej-sel')?.value || '';
    if (!selVal) { toast('يرجى اختيار سبب رفض المنتج', 'error'); return; }

    let reasonText = (window.CUSTOMER_INSPECTION_REJECT_REASONS.find(r => r.id === selVal)?.label) || selVal;
    if (selVal === 'other') {
      const custom = (document.getElementById('insp-cust-rej-custom')?.value || '').trim();
      if (!custom) { toast('يرجى كتابة سبب الرفض', 'error'); return; }
      reasonText = custom;
    }

    showLoader('جاري تسجيل رفض الاستلام...');
    try {
      await fsUpdate('orders', orderId, {
        status: 'inspection_rejected_returning',
        customerDecision: 'rejected',
        customerRejectionReason: reasonText,
        customerRejectedAt: new Date(),
        [`statusHistory.inspection_rejected_returning`]: firebase.firestore.FieldValue.serverTimestamp(),
      });

      _inspNotifyUser(
        o.driverId,
        '↩️ العميل رفض طلب المعاينة — أرجعه للمزود',
        `طلب #${o.orderId}: اختار العميل رفض المنتج (${reasonText}). استلم الطلب منه وأعده لمزود الخدمة.`,
        orderId,
        'order'
      );

      const provId = o.vendorId || o.providerUid;
      _inspNotifyUser(
        provId,
        '↩️ العميل رفض المنتج بعد المعاينة',
        `طلب #${o.orderId}: سيتم إرجاع المنتج إليك عبر المندوب (السبب: ${reasonText}).`,
        orderId,
        'order'
      );

      closeModal();
      toast('↩️ تم تسجيل الرفض — سيتولى المندوب إرجاع الطلب للمزود دون رسوم إضافية', 'info');
      await loadAllData();
      await render();
    } catch (e) {
      console.error('[Inspection] customer reject error:', e);
      toast('حدث خطأ أثناء تسجيل الرفض', 'error');
    } finally {
      hideLoader();
    }
  };

  // ── 12. بطاقة ملخص المعاينة في تفاصيل الطلب ────────────────────
  window.insp_renderOrderDetailsBlock = function (o) {
    if (!o || !o.isInspectionOrder) return '';
    return `
      <div class="insp-details-panel">
        <div class="insp-details-hdr">
          <span>🔍 تفاصيل نظام المعاينة</span>
          <span class="badge badge-purple">${o.inspectionStoreType === 'rental' ? 'متجر تأجير' : 'متجر محجوز'}</span>
        </div>
        <div class="insp-details-grid">
          <div><span>سعر المنتج:</span> <strong>${Number(o.productPrice || 0).toLocaleString('ar-YE')} ريال</strong></div>
          <div><span>رسوم توصيل الاتجاه:</span> <strong>${Number(o.deliveryFeeOneWay || 0).toLocaleString('ar-YE')} ريال</strong></div>
          <div><span>مدفوع مسبقاً (ذهاب×2):</span> <strong style="color:#a78bfa">${Number(o.inspectionInitialPaid || 0).toLocaleString('ar-YE')} ريال</strong></div>
          <div><span>المتبقي عند القبول:</span> <strong style="color:#10b981">${Number(o.remainingAmount || 0).toLocaleString('ar-YE')} ريال ${o.remainingPaid ? '(✅ مسدد)' : ''}</strong></div>
        </div>
        ${o.notMetReason ? `<div class="insp-detail-alert" style="color:#fbbf24">⚠️ سبب عدم المقابلة: ${escHtml(o.notMetReason)}</div>` : ''}
        ${o.noRefundForfeited ? `<div class="insp-detail-alert" style="color:#f87171">🚫 تمت مصادرة رسوم التوصيل المسبقة دون استرداد للمحفظة بسبب عدم المقابلة.</div>` : ''}
        ${o.customerRejectionReason ? `<div class="insp-detail-alert" style="color:#f87171">↩️ سبب رفض العميل للمنتج: ${escHtml(o.customerRejectionReason)}</div>` : ''}
        ${o.inspectionRejectionReason ? `<div class="insp-detail-alert" style="color:#f87171">❌ سبب رفض طلب المعاينة: ${escHtml(o.inspectionRejectionReason)}</div>` : ''}
        ${Array.isArray(o.paymentReceiptPhotos) && o.paymentReceiptPhotos.length ? `
          <div style="margin-top:10px">
            <div style="font-size:12px;font-weight:700;margin-bottom:6px">🧾 صور إيصال الدفع المرفقة من المندوب:</div>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              ${o.paymentReceiptPhotos.map(src => `<img src="${src}" style="width:72px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--border);cursor:pointer" onclick="window.open('${src}','_blank')">`).join('')}
            </div>
          </div>` : ''}
      </div>`;
  };

  console.log('[InspectionSystem v1.0] نظام المعاينة الذكي جاهز 🔍');
})();
