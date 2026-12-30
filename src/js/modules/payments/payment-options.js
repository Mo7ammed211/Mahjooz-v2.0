// ═══════════════════════════════════════════════════════
//  محجوز v2.2 — Phase 20: Dynamic Payments & Delivery Fees
// ═══════════════════════════════════════════════════════
'use strict';

if (typeof registerI18N === 'function') {
  registerI18N({
    ar: {
      pay_options_title: '💳 خيارات الدفع',
      pay_total_due: 'إجمالي المبلغ المطلوب',
      pay_service_price: 'سعر الخدمة',
      pay_delivery_label: '🚚 التوصيل',
      pay_free_badge: 'مجاني 🎉',
      pay_delivery_fee: 'رسوم التوصيل:',
      pay_available_bal: 'الرصيد المتاح',
      pay_swap_hint: '💱 لديك رصيد بعملة أخرى؟ حوّله فوراً عبر المصارفة',
      pay_no_methods: 'لا توجد طرق دفع متاحة حالياً',
      pay_bank_box_title: 'بيانات التحويل البنكي ورفع الإيصال',
      pay_transfer_notes: 'ملاحظات التحويل',
      pay_attach_receipt: 'إرفاق إيصال التحويل',
      pay_confirm_submit: 'تأكيد الدفع وإرسال الطلب',
      pay_no_banks_admin: 'لا توجد حسابات بنكية مضافة من الإدارة',
      pay_choose_bank: 'اختر الحساب المحول إليه',
      pay_attach_receipt_err: 'يرجى إرفاق إيصال التحويل',
      pay_choose_bank_err: 'يرجى اختيار الحساب البنكي',
      pay_processing_order: 'جاري معالجة الطلب...',
      pay_insufficient_bal: 'رصيدك بعملة {cur} ({bal}) غير كافٍ. المطلوب: {req}. يمكنك الشحن أو المصارفة من المحفظة.',
      pay_method_wallet: 'المحفظة',
      pay_method_cod: 'دفع عند الاستلام',
      pay_method_bank: 'إيداع بنكي',
    },
    en: {
      pay_options_title: '💳 Payment Options',
      pay_total_due: 'Total Amount Due',
      pay_service_price: 'Service Price',
      pay_delivery_label: '🚚 Delivery',
      pay_free_badge: 'Free 🎉',
      pay_delivery_fee: 'Delivery fee:',
      pay_available_bal: 'Available Balance',
      pay_swap_hint: '💱 Have balance in another currency? Swap it instantly',
      pay_no_methods: 'No payment methods are currently available',
      pay_bank_box_title: 'Bank Transfer Details & Receipt Upload',
      pay_transfer_notes: 'Transfer Notes',
      pay_attach_receipt: 'Attach Transfer Receipt',
      pay_confirm_submit: 'Confirm Payment & Submit Order',
      pay_no_banks_admin: 'No bank accounts have been added by admin yet',
      pay_choose_bank: 'Select destination bank account',
      pay_attach_receipt_err: 'Please attach the transfer receipt',
      pay_choose_bank_err: 'Please select a bank account',
      pay_processing_order: 'Processing your order...',
      pay_insufficient_bal: 'Your {cur} balance ({bal}) is insufficient. Required: {req}. You can top up or swap currencies from your wallet.',
      pay_method_wallet: 'Wallet',
      pay_method_cod: 'Cash on Delivery',
      pay_method_bank: 'Bank Transfer',
    },
  });
}

// ─── INIT DATA ─────────────────────────────────────────
if (typeof AppData !== 'undefined') {
  if (!AppData.paymentMethods) {
    AppData.paymentMethods = [
      { id: 'wallet', name: 'المحفظة', icon: '💰', active: true, type: 'wallet' },
      { id: 'cod', name: 'دفع عند الاستلام', icon: '💵', active: true, type: 'cod' },
      { id: 'bank_transfer', name: 'إيداع بنكي', icon: '🏦', active: true, type: 'bank_transfer', note: 'يرجى إرفاق إيصال التحويل لإكمال الطلب' }
    ];
  }
  if (!AppData.bankDeposits) AppData.bankDeposits = [];
  if (!AppData.platformSettings) AppData.platformSettings = { deliveryFee: 15 };
}

// ─── DATA LOADER OVERRIDE ──────────────────────────────
const __ph20_originalLoadAllData = window.loadAllData;
window.loadAllData = async function() {
  if (__ph20_originalLoadAllData) await __ph20_originalLoadAllData.apply(this, arguments);
  
  const uid = window.State?.currentUser?.uid || '';
  const role = window.State?.currentUser?.role || '';
  const isStaffOrAdmin = role === 'admin' || role === 'staff';

  const safe = async (col) => {
    try {
      return await Promise.race([
        fsGetAll(col),
        new Promise(r => setTimeout(()=>r([]), 4500)),
      ]);
    } catch(e) { return []; }
  };

  const loadScopedDeposits = async () => {
    if (!uid) return [];
    if (isStaffOrAdmin) return await safe('bank_deposits');
    try {
      const snap = await Promise.race([
        db.collection('bank_deposits').where('customerId', '==', uid).get(),
        new Promise(r => setTimeout(() => r(null), 4500))
      ]);
      if (!snap || !snap.docs) return [];
      return snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (e) {
      return [];
    }
  };
  
  const [methods, deposits, settings] = await Promise.all([
    safe('payment_methods'),
    loadScopedDeposits(),
    safe('platform_settings')
  ]);
  
  // Initialize default payment methods only if privileged user and empty
  if (methods.length === 0) {
    const defaults = [
      { id: 'wallet', name: 'المحفظة', icon: '💰', active: true, type: 'wallet', createdAt: new Date() },
      { id: 'cod', name: 'دفع عند الاستلام', icon: '💵', active: true, type: 'cod', createdAt: new Date() },
      { id: 'bank_transfer', name: 'إيداع بنكي', icon: '🏦', active: true, type: 'bank_transfer', note: 'يرجى إرفاق الإيصال', createdAt: new Date() }
    ];
    for (let d of defaults) {
      if (role === 'admin') {
        try { await fsSet('payment_methods', d.id, d); } catch (_) {}
      }
      methods.push(d);
    }
  }
  
  AppData.paymentMethods = methods;
  AppData.bankDeposits = deposits;
  
  // Platform settings are stored as a single document 'main'
  const mainSetting = settings.find(s => s.id === 'main');
  if (mainSetting) {
    AppData.platformSettings = mainSetting;
  } else {
    if (role === 'admin') {
      try { await fsSet('platform_settings', 'main', { deliveryFee: 15 }); } catch (_) {}
    }
    AppData.platformSettings = { deliveryFee: 15 };
  }
};


// ── Finance & Settings tabs moved to Master Router (phase26.js) ──



// ─── ADMIN: PLATFORM SETTINGS ──────────────────────────
function renderAdminPlatformSettings() {
  const fee             = AppData.platformSettings?.deliveryFee          || 15;
  const waNum           = AppData.platformSettings?.whatsappNumber        || '';
  const waBookings      = AppData.platformSettings?.whatsappNumberBookings || '';
  const waServices      = AppData.platformSettings?.whatsappNumberServices || '';
  const waStores        = AppData.platformSettings?.whatsappNumberStores   || '';
  const waDigital       = AppData.platformSettings?.whatsappNumberDigital  || '';
  const walletThreshold = AppData.platformSettings?.walletAlertThreshold  ?? 500;
  const purchaseThresh  = AppData.platformSettings?.purchaseAlertThreshold ?? 1000;
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px">
      <h2>⚙️ الإعدادات العامة للمنصة</h2>
    </div>

    <!-- ═══ إدارة العملات والمحافظ متعددة العملات ونظام المصارفة ═══ -->
    ${window.CurrencyEngine && typeof window.CurrencyEngine.renderAdminCurrencySettings === 'function'
      ? window.CurrencyEngine.renderAdminCurrencySettings()
      : ''}

    <!-- ═══ إعدادات نطاق المنطقة للمتاجر والشفافية الجغرافية (#72) ═══ -->
    ${window.RegionScopeEngine && typeof window.RegionScopeEngine.renderAdminSettingsCard === 'function'
      ? window.RegionScopeEngine.renderAdminSettingsCard()
      : ''}

    <!-- ═══ واتساب الاستفسار ═══ -->
    <div class="settings-card" style="max-width:600px;margin-bottom:20px;border:1.5px solid rgba(37,211,102,0.25);background:rgba(37,211,102,0.04)">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <div style="width:40px;height:40px;border-radius:12px;background:#25d36618;display:flex;align-items:center;justify-content:center;font-size:22px">💬</div>
        <div>
          <h3 style="margin:0 0 2px;font-size:16px">أرقام واتساب الاستفسار للأقسام</h3>
          <p style="margin:0;color:var(--text-secondary);font-size:13px">تخصيص أرقام تواصل واتساب مختلفة لكل قسم من أقسام المنصة</p>
        </div>
      </div>
      
      <div class="form-group" style="margin-bottom:14px">
        <label class="form-label">الرقم الافتراضي / الدعم الفني العام (مع رمز الدولة، بدون +)</label>
        <input class="form-control" id="adm-wa-number" type="tel" placeholder="مثال: 9677XXXXXXXX" value="${escAttr(waNum)}" style="direction:ltr;text-align:left;font-family:monospace;letter-spacing:0.5px">
      </div>

      <div class="form-group" style="margin-bottom:14px">
        <label class="form-label">رقم واتساب قسم الحجوزات 📅</label>
        <input class="form-control" id="adm-wa-bookings" type="tel" placeholder="مثال: 9677XXXXXXXX" value="${escAttr(waBookings)}" style="direction:ltr;text-align:left;font-family:monospace;letter-spacing:0.5px">
      </div>

      <div class="form-group" style="margin-bottom:14px">
        <label class="form-label">رقم واتساب قسم الخدمات المهنية 🔧</label>
        <input class="form-control" id="adm-wa-services" type="tel" placeholder="مثال: 9677XXXXXXXX" value="${escAttr(waServices)}" style="direction:ltr;text-align:left;font-family:monospace;letter-spacing:0.5px">
      </div>

      <div class="form-group" style="margin-bottom:14px">
        <label class="form-label">رقم واتساب قسم المتاجر المحلية 🏪</label>
        <input class="form-control" id="adm-wa-stores" type="tel" placeholder="مثال: 9677XXXXXXXX" value="${escAttr(waStores)}" style="direction:ltr;text-align:left;font-family:monospace;letter-spacing:0.5px">
      </div>

      <div class="form-group" style="margin-bottom:16px">
        <label class="form-label">رقم واتساب قسم المتاجر الرقمية ⚡</label>
        <input class="form-control" id="adm-wa-digital" type="tel" placeholder="مثال: 9677XXXXXXXX" value="${escAttr(waDigital)}" style="direction:ltr;text-align:left;font-family:monospace;letter-spacing:0.5px">
      </div>

      <button class="btn btn-primary btn-block" style="background:#25d366;color:#fff;border:none" onclick="savePlatformSettings()">💾 حفظ أرقام الواتساب</button>
    </div>

    <!-- ═══ رسوم التوصيل ═══ -->
    <div class="settings-card" style="max-width:600px;margin-bottom:20px;">
      <h3 style="margin-bottom:16px">رسوم التوصيل</h3>
      <p style="color:var(--text-secondary);font-size:14px;margin-bottom:16px">
        تعيين رسوم التوصيل الافتراضية التي سيتم إضافتها على طلبات الخدمات والمنتجات.
      </p>
      <div class="form-group">
        <label class="form-label">مبلغ رسوم التوصيل (ريال)</label>
        <input class="form-control" id="adm-delivery-fee" type="number" min="0" value="${fee}">
      </div>
      <button class="btn btn-primary" onclick="savePlatformSettings()">حفظ الإعدادات</button>
    </div>

    <!-- ═══ حدود التنبيهات المالية ═══ -->
    <div class="settings-card" style="max-width:600px;border:1.5px solid rgba(124,58,237,0.3);background:rgba(124,58,237,0.04)">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:6px">
        <div style="width:40px;height:40px;border-radius:12px;background:rgba(124,58,237,0.15);display:flex;align-items:center;justify-content:center;font-size:22px">🔔</div>
        <div>
          <h3 style="margin:0 0 2px;font-size:16px">حدود التنبيهات المالية</h3>
          <p style="margin:0;color:var(--text-secondary);font-size:13px">يتلقى المدير إشعاراً فورياً عند تجاوز أي عملية للحد المحدد</p>
        </div>
      </div>
      <div style="height:1px;background:var(--border);margin:14px 0"></div>

      <!-- حد عمليات المحفظة الإدارية -->
      <div class="form-group" style="margin-bottom:18px">
        <label class="form-label" style="display:flex;align-items:center;gap:6px">
          💰 حد تنبيه عمليات المحفظة (إضافة / خصم / تعيين)
        </label>
        <p style="font-size:12px;color:var(--text-muted);margin:0 0 8px">
          يُنبّه عند قيام المدير أو الموظف بعملية محفظة تتجاوز هذا المبلغ
        </p>
        <div style="display:flex;gap:10px;align-items:center">
          <input class="form-control" id="adm-wallet-alert-threshold" type="number" min="1"
            value="${walletThreshold}"
            placeholder="500"
            style="flex:1;max-width:220px">
          <span style="font-size:13px;color:var(--text-muted);white-space:nowrap">ريال يمني</span>
        </div>
        <div style="margin-top:6px;font-size:12px;color:rgba(124,58,237,0.8)">
          ⚡ الإعداد الحالي: كل عملية ≥ <strong>${walletThreshold.toLocaleString('ar-YE')} ر.ي</strong> تُولّد تنبيهاً
        </div>
      </div>

      <!-- حد عمليات الشراء والإيداعات -->
      <div class="form-group" style="margin-bottom:18px">
        <label class="form-label" style="display:flex;align-items:center;gap:6px">
          🏦 حد تنبيه الشراء والإيداعات البنكية
        </label>
        <p style="font-size:12px;color:var(--text-muted);margin:0 0 8px">
          يُنبّه عند استلام إيداع بنكي أو عملية شراء من عميل تتجاوز هذا المبلغ
        </p>
        <div style="display:flex;gap:10px;align-items:center">
          <input class="form-control" id="adm-purchase-alert-threshold" type="number" min="1"
            value="${purchaseThresh}"
            placeholder="1000"
            style="flex:1;max-width:220px">
          <span style="font-size:13px;color:var(--text-muted);white-space:nowrap">ريال يمني</span>
        </div>
        <div style="margin-top:6px;font-size:12px;color:rgba(16,185,129,0.8)">
          ⚡ الإعداد الحالي: كل إيداع ≥ <strong>${purchaseThresh.toLocaleString('ar-YE')} ر.ي</strong> يُولّد تنبيهاً
        </div>
      </div>

      <button class="btn btn-primary" onclick="savePlatformSettings()" style="background:linear-gradient(135deg,#7c3aed,#5b21b6);border:none">
        💾 حفظ حدود التنبيهات
      </button>
    </div>
  `;
}
window.renderPh17Settings = renderAdminPlatformSettings;

window.savePlatformSettings = async function() {
  const fee             = parseFloat(document.getElementById('adm-delivery-fee')?.value || '15');
  const waRaw           = (document.getElementById('adm-wa-number')?.value || '').trim();
  const waNum           = waRaw.replace(/\D/g, '');
  const waBookingsRaw   = (document.getElementById('adm-wa-bookings')?.value || '').trim();
  const waBookings      = waBookingsRaw.replace(/\D/g, '');
  const waServicesRaw   = (document.getElementById('adm-wa-services')?.value || '').trim();
  const waServices      = waServicesRaw.replace(/\D/g, '');
  const waStoresRaw     = (document.getElementById('adm-wa-stores')?.value || '').trim();
  const waStores        = waStoresRaw.replace(/\D/g, '');
  const waDigitalRaw    = (document.getElementById('adm-wa-digital')?.value || '').trim();
  const waDigital       = waDigitalRaw.replace(/\D/g, '');

  const walletThreshold = parseFloat(document.getElementById('adm-wallet-alert-threshold')?.value || '500');
  const purchaseThresh  = parseFloat(document.getElementById('adm-purchase-alert-threshold')?.value || '1000');

  if (isNaN(fee) || fee < 0)             { toast('يرجى إدخال مبلغ رسوم توصيل صحيح', 'error'); return; }
  if (waRaw && waNum.length < 7)         { toast('رقم الواتساب الافتراضي قصير جداً، تأكد من إدخاله مع رمز الدولة', 'error'); return; }
  if (waBookingsRaw && waBookings.length < 7) { toast('رقم واتساب قسم الحجوزات قصير جداً، تأكد من إدخاله مع رمز الدولة', 'error'); return; }
  if (waServicesRaw && waServices.length < 7) { toast('رقم واتساب قسم الخدمات المهنية قصير جداً، تأكد من إدخاله مع رمز الدولة', 'error'); return; }
  if (waStoresRaw && waStores.length < 7)     { toast('رقم واتساب قسم المتاجر المحلية قصير جداً، تأكد من إدخاله مع رمز الدولة', 'error'); return; }
  if (waDigitalRaw && waDigital.length < 7)   { toast('رقم واتساب قسم المتاجر الرقمية قصير جداً، تأكد من إدخاله مع رمز الدولة', 'error'); return; }

  if (isNaN(walletThreshold) || walletThreshold < 1) { toast('يرجى إدخال حد تنبيه محفظة صحيح (1 على الأقل)', 'error'); return; }
  if (isNaN(purchaseThresh)  || purchaseThresh  < 1) { toast('يرجى إدخال حد تنبيه شراء صحيح (1 على الأقل)', 'error'); return; }

  const updates = {
    deliveryFee:           fee,
    whatsappNumber:        waNum,
    whatsappNumberBookings: waBookings,
    whatsappNumberServices: waServices,
    whatsappNumberStores:   waStores,
    whatsappNumberDigital:  waDigital,
    walletAlertThreshold:  walletThreshold,
    purchaseAlertThreshold: purchaseThresh,
  };
  await fsUpdate('platform_settings', 'main', updates);
  AppData.platformSettings = { ...(AppData.platformSettings || {}), ...updates };

  /* إعادة تهيئة مراقبات الإشعارات بالحدود الجديدة */
  if (typeof window.wsecReloadThresholds === 'function') {
    window.wsecReloadThresholds(walletThreshold, purchaseThresh);
  }

  toast('✅ تم حفظ الإعدادات بنجاح', 'success');
  await render();
}

// ─── ADMIN: PAYMENT METHODS ───────────────────────────
function renderAdminPaymentMethods() {
  const methods = AppData.paymentMethods || [];
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:24px">
      <h2>💳 إدارة طرق الدفع</h2>
      <button class="btn btn-primary" onclick="showAddPaymentMethodModal()">➕ إضافة طريقة دفع</button>
    </div>
    <div class="table-wrap">
      <table class="admin-table">
        <thead><tr><th>الأيقونة</th><th>الاسم</th><th>النوع</th><th>الحالة</th><th>إجراءات</th></tr></thead>
        <tbody>
          ${methods.map(m => `
            <tr>
              <td style="font-size:24px">${m.icon||'💳'}</td>
              <td style="font-weight:600">${m.name}</td>
              <td><span class="badge badge-purple">${m.type}</span></td>
              <td><span class="badge ${m.active?'badge-teal':'badge-rose'}">${m.active?'مفعل':'معطل'}</span></td>
              <td>
                <button class="btn btn-sm btn-secondary" onclick="showEditPaymentMethodModal('${m.id}')">✏️ تعديل</button>
                <button class="btn btn-sm ${m.active?'btn-warning':'btn-success'}" onclick="togglePaymentMethod('${m.id}')">${m.active?'⏸️ إيقاف':'▶️ تفعيل'}</button>
                <button class="btn btn-sm btn-danger" onclick="deletePaymentMethod('${m.id}')">🗑️ حذف</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

window.showAddPaymentMethodModal = function() {
  openModal(`
    <div class="modal-header"><h2 class="modal-title">➕ إضافة طريقة دفع</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="form-group">
      <label class="form-label">اسم طريقة الدفع</label>
      <input class="form-control" id="pm-name" placeholder="مثال: حوالة كريمي">
    </div>
    <div class="form-group">
      <label class="form-label">الأيقونة (ايموجي)</label>
      <input class="form-control" id="pm-icon" placeholder="💳" value="💳">
    </div>
    <div class="form-group">
      <label class="form-label">نوع الدفع</label>
      <select class="form-control" id="pm-type">
        <option value="bank_transfer">إيداع / حوالة</option>
        <option value="cod">عند الاستلام</option>
        <option value="wallet">محفظة رقمية</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">ملاحظات تظهر للعميل (للمدير فقط)</label>
      <textarea class="form-control" id="pm-note" rows="2" placeholder="اكتب تعليمات للعميل مثل: يرجى التحويل ثم إرفاق السند"></textarea>
    </div>
    <button class="btn btn-primary btn-block" onclick="saveNewPaymentMethod()">حفظ</button>
  `);
}

window.saveNewPaymentMethod = async function() {
  const name = document.getElementById('pm-name').value.trim();
  const icon = document.getElementById('pm-icon').value.trim();
  const type = document.getElementById('pm-type').value;
  const note = document.getElementById('pm-note').value.trim();
  
  if (!name) { toast('الاسم مطلوب', 'error'); return; }
  
  await fsAdd('payment_methods', { name, icon, type, note, active: true, createdAt: new Date() });
  closeModal(); toast('تم الإضافة بنجاح', 'success'); await loadAllData(); await render();
}

window.showEditPaymentMethodModal = function(id) {
  const m = AppData.paymentMethods.find(x => x.id === id);
  if (!m) return;
  openModal(`
    <div class="modal-header"><h2 class="modal-title">✏️ تعديل طريقة الدفع</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
    <div class="form-group">
      <label class="form-label">الاسم</label>
      <input class="form-control" id="pm-name" value="${m.name||''}">
    </div>
    <div class="form-group">
      <label class="form-label">الأيقونة</label>
      <input class="form-control" id="pm-icon" value="${m.icon||''}">
    </div>
    <div class="form-group">
      <label class="form-label">ملاحظات تظهر للعميل</label>
      <textarea class="form-control" id="pm-note" rows="2">${m.note||''}</textarea>
    </div>
    <button class="btn btn-primary btn-block" onclick="updatePaymentMethod('${m.id}')">حفظ التعديلات</button>
  `);
}

window.updatePaymentMethod = async function(id) {
  const name = document.getElementById('pm-name').value.trim();
  const icon = document.getElementById('pm-icon').value.trim();
  const note = document.getElementById('pm-note').value.trim();
  if (!name) return;
  await fsUpdate('payment_methods', id, { name, icon, note });
  closeModal(); toast('تم التحديث بنجاح', 'success'); await loadAllData(); await render();
}

window.togglePaymentMethod = async function(id) {
  const m = AppData.paymentMethods.find(x => x.id === id);
  await fsUpdate('payment_methods', id, { active: !m.active });
  await loadAllData(); await render();
}

window.deletePaymentMethod = async function(id) {
  if (!confirm('هل أنت متأكد من حذف طريقة الدفع هذه؟')) return;
  await fsDelete('payment_methods', id);
  toast('تم الحذف بنجاح', 'success'); await loadAllData(); await render();
}


// ─── ADMIN: BANK DEPOSITS (مربوط مع محرك كشف التزوير) ─────
function renderAdminBankDeposits() {
  const deposits = (AppData.bankDeposits || []).slice().sort((a,b)=>{
    const ta = a.createdAt?.seconds || (a.createdAt ? new Date(a.createdAt).getTime()/1000 : 0);
    const tb = b.createdAt?.seconds || (b.createdAt ? new Date(b.createdAt).getTime()/1000 : 0);
    return tb - ta;
  });

  const fraudCount = deposits.filter(d => d.status === 'fraud' || (d.riskScore || 0) >= 50).length;

  return `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin-bottom:20px">
      <h2>🏦 الإيداعات البنكية والفحص الجنائي</h2>
      ${fraudCount ? `<span class="badge badge-rose" style="font-size:12px;padding:6px 12px">🚨 ${fraudCount} تنبيه مخاطر/تلاعب</span>` : ''}
    </div>
    ${deposits.length ? `<div class="table-wrap"><table class="admin-table">
      <thead><tr><th>رقم الطلب</th><th>العميل</th><th>المبلغ</th><th>رقم المرجع / البنك</th><th>المخاطر</th><th>الحالة</th><th>إجراءات</th></tr></thead>
      <tbody>${deposits.map(d => {
        const rs = Number(d.riskScore || 0);
        const riskBadge = rs >= 75 ? '<span class="badge badge-rose">🔴 حرج ' + rs + '%</span>'
          : rs >= 50 ? '<span class="badge" style="background:rgba(234,88,12,0.15);color:#ea580c">🟠 مرتفع ' + rs + '%</span>'
          : rs >= 25 ? '<span class="badge badge-gold">🟡 متوسط ' + rs + '%</span>'
          : '<span class="badge badge-teal">🟢 طبيعي</span>';
        const stBadge = d.status === 'pending' ? '<span class="badge badge-gold">⏳ بانتظار المراجعة</span>'
          : d.status === 'approved' ? '<span class="badge badge-teal">✅ معتمد</span>'
          : d.status === 'fraud' ? '<span class="badge badge-rose">🚨 إيصال مزور</span>'
          : '<span class="badge badge-rose">❌ مرفوض</span>';
        const dCur = window.CurrencyEngine ? window.CurrencyEngine.normalizeCurrencyCode(d.currency || 'YER_NEW') : 'YER_NEW';
        const dAmtFmt = window.CurrencyEngine ? window.CurrencyEngine.formatAmount(d.amount || 0, dCur) : `${Number(d.amount || 0).toLocaleString('ar-YE')} ر.ي`;
        return `<tr>
          <td style="font-weight:700">${escHtml(d.orderNum || d.orderId || '—')}</td>
          <td>${escHtml(d.customerName || '—')}</td>
          <td style="font-weight:700;color:var(--primary)">${escHtml(dAmtFmt)}</td>
          <td>
            <div style="font-family:monospace;font-size:12px;font-weight:700">${escHtml(d.refNo || d.referenceNumber || '—')}</div>
            <div style="font-size:11px;color:var(--text-muted)">${escHtml(d.bankName || '—')}</div>
          </td>
          <td>${riskBadge}</td>
          <td>${stBadge}</td>
          <td>
            <button class="btn btn-sm btn-primary" onclick="viewDepositDetails('${escAttr(d.id)}')">🔬 فحص ومراجعة</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table></div>` : `<div class="empty-state"><div class="empty-icon">🏦</div><div class="empty-title">لا يوجد إيداعات حالياً</div></div>`}
  `;
}

window.viewDepositDetails = function(id) {
  const d = (AppData.bankDeposits || []).find(x => x.id === id);
  if (typeof BankDepositEngine !== 'undefined') {
    return BankDepositEngine.openForensicInspectorModal({
      bankDepositId: id,
      depositDocId: d?.depositDocId || '',
      rechargeReqId: d?.rechargeReqId || '',
      orderId: d?.dbOrderId || d?.orderId || ''
    });
  }
  if (!d) return;
  openModal(`<div class="modal-header"><h2 class="modal-title">تفاصيل الإيداع</h2><button class="modal-close" onclick="closeModal()">✕</button></div><pre>${escHtml(JSON.stringify(d, null, 2))}</pre>`);
};

window.approveDeposit = async function(depositId, orderId) {
  if (!confirm('هل أنت متأكد من الموافقة على هذا الإيداع وتأكيد الطلب؟')) return;
  if (typeof BankDepositEngine !== 'undefined') {
    return await BankDepositEngine.approveDepositUnified({ bankDepositId: depositId, orderId: orderId || '' });
  }
};

window.rejectDeposit = async function(depositId) {
  const deposit = AppData.bankDeposits?.find(d => d.id === depositId);
  if (typeof BankDepositEngine !== 'undefined') {
    return BankDepositEngine.openForensicInspectorModal({
      bankDepositId: depositId,
      depositDocId: deposit?.depositDocId || '',
      rechargeReqId: deposit?.rechargeReqId || '',
      orderId: deposit?.dbOrderId || deposit?.orderId || ''
    });
  }
};

window.confirmRejectDeposit = async function(depositId) {
  const reason = (document.getElementById('deposit-reject-reason')?.value || document.getElementById('bde-action-reason')?.value || '').trim();
  if (typeof BankDepositEngine !== 'undefined') {
    return await BankDepositEngine.rejectDepositUnified({ bankDepositId: depositId }, reason || 'مرفوض من الإدارة');
  }
};


// ─── CHECKOUT OVERRIDE ──────────────────────────────────
// Overriding confirmBooking from pages.js to open Payment Modal
window.confirmBooking = async function(svcId) {
  const date = document.getElementById('bk-date').value;
  const time = document.getElementById('bk-time').value;
  const addr = (document.getElementById('bk-addr')?.value || '').trim();
  const note = (document.getElementById('bk-note')?.value || '').trim();

  if (!date) { toast('يرجى اختيار التاريخ','error'); return; }

  const s = AppData.services.find(x=>x.id===svcId);
  const u = State.currentUser;
  const requiresDelivery = s?.requiresDelivery !== false;
  const deliveryType     = State._deliveryType || 'delivery';
  const isPickup         = requiresDelivery && deliveryType === 'pickup';

  // ─── حساب سعر التوصيل من النظام الجديد ─────────────────
  let deliveryFee = 0;
  let deliveryRoute = null;
  const fromArea = s?.location || s?.area || s?.address || '';
  const toArea   = addr || u?.address || u?.area || '';

  if (!isPickup && fromArea && toArea && typeof dp_calculateFee === 'function') {
    const result = dp_calculateFee(fromArea, toArea);
    if (result.found) {
      deliveryFee = result.fee;
      deliveryRoute = { from: fromArea, to: toArea, fee: result.fee };
    } else {
      // مسار غير مسجل — استخدم السعر الافتراضي وأشعر المدير
      deliveryFee = AppData.platformSettings?.deliveryFee || 0;
      toast('⚠️ سعر التوصيل لهذا المسار غير مسجّل — سيتم إشعار المدير', 'warning');
    }
  } else {
    deliveryFee = AppData.platformSettings?.deliveryFee || 0;
  }

  // ── التوصيل المجاني ───────────────────────────────────────────
  const tier      = window.__ph40_selectedTier;
  const _svcPrice = tier ? Number(tier.price || 0) : Number(s?.price || 0);
  const _sectionId = s?.section || s?.sectionId || s?.category || 'professions';
  if (deliveryFee > 0 && typeof fs_isFreeShipping === 'function' && fs_isFreeShipping(_svcPrice, _sectionId)) {
    deliveryFee = 0;
    if (deliveryRoute) deliveryRoute.fee = 0;
  }

  const total = _svcPrice + deliveryFee;

  // إذا اختار العميل التحويل البنكي وأرفق الإيصال مباشرة في نموذج الحجز نفسه: نُعالج الطلب فوراً دون إجباره على الرفع مرتين
  if (State.selectedPaymentMethod === 'bank_transfer' && typeof BankDepositEngine !== 'undefined') {
    const preFile = document.getElementById('bk-bank-receipt')?.files?.[0];
    const preRef  = document.getElementById('bk-bank-ref')?.value?.trim() || '';
    if (preFile || preRef) {
      const bankPrep = await BankDepositEngine.collectAndValidateFromUI('bk', total);
      if (!bankPrep.ok) return;

      showLoader('جاري تسجيل الحجز وفحص الإيصال...');
      try {
        const orderId = await generateOrderId();
        const assignedVendorId = tier?.vendorId || s?.vendorId || s?.providerUid || null;
        const assignedVendorUser = assignedVendorId ? (AppData.users||[]).find(x => x.uid === assignedVendorId || x.id === assignedVendorId) : null;
        const dbOrderId = await fsAdd('orders', {
          orderId, svcId,
          svcName: s?.name, svcIcon: s?.icon,
          tierName: tier?.name || null,
          servicePrice: _svcPrice, deliveryFee, total,
          customerId: u.uid, userId: u.uid, customerName: u.name, customerAddr: addr,
          vendorId: assignedVendorId,
          vendorName: assignedVendorUser?.name || s?.provider || s?.providerName || '—',
          date, time, note,
          status: 'pending_payment',
          paymentMethod: 'bank_transfer',
          paymentType: 'bank_transfer',
          paymentStatus: 'verifying',
          depositVerified: false,
          bankRefNumber: bankPrep.refNo,
          bankName: bankPrep.bankName,
          deliveryType: isPickup ? 'pickup' : 'delivery',
          orderRegionId: u?.regionId || State.currentUser?.regionId || null
        });
        await BankDepositEngine.recordDepositSubmission({
          orderId, dbOrderId,
          depositType: 'order_payment',
          depositPurpose: `حجز خدمة: ${s?.name || ''}${tier?.name ? ' — ' + tier.name : ''}`,
          amount: total,
          ...bankPrep
        });
        window.__ph40_selectedTier = null;
        hideLoader();
        closeModal();
        toast(`✅ تم إرسال الحجز والإيصال للمراجعة! العملية: ${orderId}`, 'success');
        await loadAllData();
        await navigate('myorders');
      } catch (e) {
        hideLoader();
        toast('حدث خطأ أثناء تأكيد الحجز: ' + (e?.message || ''), 'error');
      }
      return;
    }
  }

  const orderDetails = {
    svcId, date, time, addr, note, total, deliveryFee, deliveryRoute, s, u,
    tierName: tier?.name || null,
    tierVendorId: tier?.vendorId || null,
    deliveryType: isPickup ? 'pickup' : 'delivery',
  };

  // Close the booking modal and open payment options
  closeModal();
  setTimeout(() => showDynamicPaymentModal(orderDetails), 300);
}

// ─── DYNAMIC PAYMENT MODAL ──────────────────────────────
window.showDynamicPaymentModal = async function(orderDetails) {
  const methods = (AppData.paymentMethods || []).filter(m => m.active);
  const _ce = window.CurrencyEngine;
  const orderCurrency = _ce ? _ce.normalizeCurrencyCode(orderDetails.currency || orderDetails.s?.currency || _ce.BASE_CODE) : 'YER_NEW';
  orderDetails.currency = orderCurrency;
  const fmtAmt = (val) => _ce ? _ce.formatAmount(val, orderCurrency) : `${Number(val||0).toLocaleString('ar-YE')} ريال`;
  const walletBal = await getBalance(orderDetails.u.uid, orderCurrency);
  const canSwap = _ce && _ce.isExchangeVisible() && _ce.isExchangeEnabled() && walletBal < orderDetails.total;
  
  State.pendingOrder = orderDetails;
  const defaultMethod = methods.find(m => m.type === State.selectedPaymentMethod) || methods[0];
  State.selectedPaymentMethod = defaultMethod ? defaultMethod.id : '';
  State.selectedPaymentType   = defaultMethod ? defaultMethod.type : '';

  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">${t('pay_options_title')}</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    
    <div style="background:rgba(124,58,237,0.1);border:1px solid rgba(124,58,237,0.2);border-radius:var(--radius-sm);padding:16px;margin-bottom:20px">
      <div style="text-align:center;margin-bottom:12px">
        <div style="color:var(--text-secondary);margin-bottom:4px">${t('pay_total_due')}</div>
        <div style="font-size:32px;font-weight:800;color:var(--primary)">${escHtml(fmtAmt(orderDetails.total))}</div>
      </div>
      ${orderDetails.deliveryRoute ? `
      <div style="background:rgba(16,185,129,.08);border:1px solid rgba(16,185,129,.2);border-radius:8px;padding:10px;font-size:13px">
        <div style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span style="color:var(--text-muted)">${t('pay_service_price')}</span>
          <strong>${typeof fmtNum === 'function' ? fmtNum(orderDetails.total - orderDetails.deliveryFee) : (orderDetails.total - orderDetails.deliveryFee).toLocaleString('ar')} ${t('sar')}</strong>
        </div>
        <div style="display:flex;justify-content:space-between;margin-bottom:4px">
          <span style="color:var(--text-muted)">${t('pay_delivery_label')} (${escHtml(orderDetails.deliveryRoute.from)} ← ${escHtml(orderDetails.deliveryRoute.to)})</span>
          <strong style="color:${orderDetails.deliveryFee === 0 ? '#10b981' : 'inherit'}">${orderDetails.deliveryFee === 0 ? t('pay_free_badge') : (typeof fmtNum === 'function' ? fmtNum(orderDetails.deliveryFee) : orderDetails.deliveryFee.toLocaleString('ar')) + ' ' + t('sar')}</strong>
        </div>
      </div>` : orderDetails.deliveryFee > 0 ? `
      <div style="text-align:center;font-size:13px;color:var(--text-muted);margin-top:4px">${t('pay_delivery_fee')} ${orderDetails.deliveryFee} ${t('sar')}</div>` : ''}
    </div>
    ${typeof fs_getShippingHintHTML === 'function' ? fs_getShippingHintHTML(orderDetails.total - (orderDetails.deliveryFee||0), orderDetails.s?.section || orderDetails.s?.sectionId || orderDetails.s?.category || 'professions') : ''}
    
    ${methods.length ? `
      <div class="payment-methods" style="display:flex;flex-direction:column;gap:12px;margin-bottom:20px">
        ${methods.map(m => {
          const isActive = m.id === State.selectedPaymentMethod;
          const mLabel = (typeof getLang === 'function' && getLang() === 'en')
            ? (m.type === 'wallet' ? t('pay_method_wallet') : m.type === 'cod' ? t('pay_method_cod') : m.type === 'bank_transfer' ? t('pay_method_bank') : m.name)
            : m.name;
          return `
          <button class="payment-method ${isActive?'active':''}" style="display:flex;align-items:center;padding:16px;border:1px solid ${isActive?'var(--primary)':'var(--border)'};border-radius:var(--radius-sm);background:var(--bg-card);text-align:${typeof isRTL === 'function' && !isRTL() ? 'left' : 'right'};width:100%;transition:all 0.2s" onclick="selectDynPaymentMethod(this, '${m.id}', '${m.type}')">
            <div style="font-size:28px;margin-inline-end:16px">${m.icon}</div>
            <div style="flex:1">
              <div style="font-weight:700;font-size:16px">${escHtml(mLabel)}</div>
              ${m.type === 'wallet' ? `
                <div style="font-size:13px;color:${walletBal>=orderDetails.total?'#10b981':'#f43f5e'}">
                  ${t('pay_available_bal')} (${_ce ? escHtml(_ce.getCurrency(orderCurrency).name) : t('currency_yer')}): ${escHtml(fmtAmt(walletBal))}
                </div>
                ${canSwap ? `<div style="margin-top:4px"><span class="currency-exchange-btn" style="font-size:11.5px;color:#06b6d4;font-weight:700;text-decoration:underline;cursor:pointer" onclick="event.stopPropagation();closeModal();CurrencyEngine.openExchangeModal('SAR','${escAttr(orderCurrency)}')">${t('pay_swap_hint')}</span></div>` : ''}
              ` : ''}
              ${m.note ? `<div style="font-size:12px;color:var(--text-muted);margin-top:4px">${m.note}</div>` : ''}
            </div>
            <div class="check-icon" style="font-size:20px;display:${isActive?'block':'none'}">✅</div>
          </button>`;
        }).join('')}
      </div>
    ` : `<p style="color:#f43f5e">${t('pay_no_methods')}</p>`}
    
    <!-- حقول التحويل البنكي الموحدة مع فحص التزوير -->
    <div id="bank-transfer-fields" style="display:${State.selectedPaymentType==='bank_transfer'?'block':'none'};margin-bottom:20px;">
      ${typeof BankDepositEngine !== 'undefined'
        ? BankDepositEngine.renderInlineBankBox('dyn', { title: t('pay_bank_box_title'), amount: orderDetails.total })
        : `${renderBankSelection()}<div class="form-group" style="margin-top:12px"><label class="form-label">${t('pay_transfer_notes')}</label><textarea class="form-control" id="dyn-pm-note" rows="2"></textarea></div><div class="form-group"><label class="form-label">${t('pay_attach_receipt')} <span class="req">*</span></label><input class="form-control" id="dyn-pm-receipt" type="file" accept="image/*" onchange="previewDynReceipt(this)"></div><div id="dyn-receipt-preview"></div>`}
    </div>
    
    <button class="btn btn-primary btn-block btn-lg" onclick="processDynamicPayment()" ${methods.length===0?'disabled':''}>
      ${t('pay_confirm_submit')}
    </button>
  `);
}

window.renderBankSelection = function() {
  const banks = AppData.bankAccounts?.filter(b => b.active !== false) || [];
  if (!banks.length) return `<div class="empty-state" style="padding:10px">${t('pay_no_banks_admin')}</div>`;
  return `
    <label class="form-label">${t('pay_choose_bank')} <span class="req">*</span></label>
    <select class="form-control" id="dyn-pm-bank">
      ${banks.map(b => `<option value="${b.bankName} - ${b.accountNumber}">${b.bankName} (${b.accountNumber})</option>`).join('')}
    </select>
  `;
}

window.selectDynPaymentMethod = function(btn, id, type) {
  document.querySelectorAll('.payment-method').forEach(b => {
    b.classList.remove('active');
    b.style.borderColor = 'var(--border)';
    b.querySelector('.check-icon').style.display = 'none';
  });
  
  btn.classList.add('active');
  btn.style.borderColor = 'var(--primary)';
  btn.querySelector('.check-icon').style.display = 'block';
  
  State.selectedPaymentMethod = id;
  State.selectedPaymentType = type;
  
  const bankFields = document.getElementById('bank-transfer-fields');
  if (bankFields) {
    bankFields.style.display = type === 'bank_transfer' ? 'block' : 'none';
  }
}

window.previewDynReceipt = function(input) {
  const file = input.files[0]; if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    document.getElementById('dyn-receipt-preview').innerHTML = `<img src="${e.target.result}" style="width:100%;border-radius:8px;max-height:150px;object-fit:cover;margin-top:10px">`;
  };
  reader.readAsDataURL(file);
}

window.processDynamicPayment = async function() {
  const details = State.pendingOrder;
  if (!details) return;
  
  const methodId = State.selectedPaymentMethod;
  const method = AppData.paymentMethods.find(m => m.id === methodId);
  const type = State.selectedPaymentType || method?.type || 'wallet';
  
  let bankPrep = null;
  let receiptBase64 = null;
  let bankName = null;
  let customerNote = null;
  
  // Wallet validation (strict matching currency for accounting safety!)
  const _ce = window.CurrencyEngine;
  const orderCur = _ce ? _ce.normalizeCurrencyCode(details.currency || details.s?.currency || _ce.BASE_CODE) : 'YER_NEW';
  const fmtAmt = (val) => _ce ? _ce.formatAmount(val, orderCur) : `${Number(val||0)} ريال`;
  if (type === 'wallet') {
    const bal = await getBalance(details.u.uid, orderCur);
    if (bal < details.total) {
      toast(t('pay_insufficient_bal', {
        cur: _ce ? _ce.getCurrency(orderCur).name : orderCur,
        bal: fmtAmt(bal),
        req: fmtAmt(details.total)
      }), 'error');
      return;
    }
  }
  
  // Bank Transfer Validation via unified anti-fraud engine
  if (type === 'bank_transfer') {
    if (typeof BankDepositEngine !== 'undefined') {
      bankPrep = await BankDepositEngine.collectAndValidateFromUI('dyn', details.total, {
        currentOrderId: details.dbOrderId || details.orderId || ''
      });
      if (!bankPrep.ok) return;
      bankName = bankPrep.bankName;
      customerNote = bankPrep.senderNote;
      receiptBase64 = bankPrep.receiptBase64;
    } else {
      const file = document.getElementById('dyn-pm-receipt')?.files[0];
      if (!file) { toast(t('pay_attach_receipt_err'), 'error'); return; }
      bankName = document.getElementById('dyn-pm-bank')?.value;
      if (!bankName) { toast(t('pay_choose_bank_err'), 'error'); return; }
      customerNote = document.getElementById('dyn-pm-note')?.value.trim();
      receiptBase64 = await new Promise(res => {
        const r = new FileReader(); r.onload = e => res(e.target.result); r.readAsDataURL(file);
      });
    }
  }
  
  showLoader(t('pay_processing_order'));
  let walletDeducted = false;
  let generatedOrderId = details.isExistingOrder ? details.orderId : null;

  try {
    const isUpdate = !!details.isExistingOrder;
    const orderId = isUpdate ? details.orderId : await generateOrderId();
    generatedOrderId = orderId;
    
    let orderStatus = 'pending';
    let paymentStatus = 'unpaid';
    
    if (type === 'wallet') {
      orderStatus = isUpdate ? 'approved' : 'pending';
      paymentStatus = 'paid';
      if ((details.total || 0) > 0) {
        await deductWallet(details.u.uid, details.total, `حجز خدمة: ${details.s.name}`, orderId, orderCur);
        walletDeducted = true;
      }
    } else if (type === 'bank_transfer') {
      orderStatus = 'pending_payment';
      paymentStatus = 'verifying';
    } else if (type === 'cod') {
      orderStatus = isUpdate ? 'approved' : 'pending';
      paymentStatus = 'cod';
    }

    const matchedAddr = (window.__ph41_addresses || []).find(a => a.address === details.addr);
    const housePics = matchedAddr ? (matchedAddr.pics || []) : (details.u?.housePics || []);

    const orderObj = {
      orderId, 
      svcId: details.svcId, 
      svcName: details.s?.name, 
      svcIcon: details.s?.icon,
      tierName: details.tierName || null,
      servicePrice: details.total - (details.deliveryFee||0), 
      deliveryFee: details.deliveryFee || 0, 
      total: details.total,
      customerId: details.u.uid, 
      userId: details.u.uid,
      customerName: details.u.name, 
      customerAddr: details.addr,
      vendorId: details.tierVendorId || details.s?.vendorId || details.s?.providerUid || null, 
      vendorName: details.s?.provider || details.s?.providerName || '—',
      date: details.date, 
      time: details.time, 
      note: details.note, 
      status: orderStatus,
      paymentMethod: type,
      paymentMethodId: methodId,
      paymentType: type,
      paymentStatus: paymentStatus,
      depositVerified: type === 'wallet',
      bankRefNumber: bankPrep ? bankPrep.refNo : '',
      bankName: bankName || '',
      housePics: housePics,
      orderRegionId: details.u?.regionId || State.currentUser?.regionId || null
    };

    let targetDbOrderId = details.dbOrderId || '';
    if (isUpdate) {
      await fsUpdate('orders', details.dbOrderId, orderObj);
    } else {
      targetDbOrderId = await fsAdd('orders', { ...orderObj, createdAt: new Date(), driverId: null, driverName: null });
    }

    if (type === 'bank_transfer') {
      if (bankPrep && typeof BankDepositEngine !== 'undefined') {
        await BankDepositEngine.recordDepositSubmission({
          orderId,
          dbOrderId: targetDbOrderId,
          depositType: 'order_payment',
          depositPurpose: `دفع خدمة: ${details.s?.name || orderId}`,
          amount: details.total,
          user: details.u,
          ...bankPrep
        });
      } else {
        await fsAdd('bank_deposits', {
          orderId,
          dbOrderId: targetDbOrderId,
          customerId: details.u.uid,
          customerName: details.u.name,
          amount: details.total,
          bankName,
          customerNote,
          receiptBase64,
          status: 'pending',
          createdAt: new Date()
        });
        await fsAdd('depositDocs', {
          userId: details.u.uid,
          userName: details.u.name,
          userPhone: details.u.phone || '',
          userRole: details.u.role || 'customer',
          depositType: 'order_payment',
          referenceId: targetDbOrderId || orderId,
          orderNum: orderId,
          amount: parseFloat(details.total),
          bankName: bankName || 'إيداع بنكي لدفع طلب',
          transferDate: new Date().toISOString().split('T')[0],
          receiptUrl: receiptBase64,
          status: 'pending',
          createdAt: new Date()
        });
      }
      if (typeof notificationManager !== 'undefined') {
        notificationManager.notifyAdmin(`تم استلام إيداع بنكي جديد لطلب ${orderId}`, 'deposit');
      }
    }
    
    window.__ph40_selectedTier = null;
    if (typeof hideLoader === 'function') hideLoader();
    closeModal();
    toast(isUpdate ? `✅ تم إرسال إثبات الدفع لطلب رقم ${orderId}` : `تم إرسال طلبك! رقم العملية: ${orderId} ✅`, 'success');
    State.pendingOrder = null;
    await loadAllData();
    await navigate('myorders');

  } catch(e) {
    console.error(e);
    if (walletDeducted && (details.total || 0) > 0 && typeof creditWallet === 'function') {
      await creditWallet(details.u.uid, details.total, `استرداد تلقائي — تعذّر إتمام الطلب #${generatedOrderId}`, generatedOrderId).catch(()=>{});
    }
    if (typeof hideLoader === 'function') hideLoader();
    toast(e?.message || 'حدث خطأ أثناء معالجة الطلب', 'error');
  }
}
