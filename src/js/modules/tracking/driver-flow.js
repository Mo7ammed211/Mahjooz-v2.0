// ═══════════════════════════════════════════════════════════════════
//  محجوز — نظام تدفق المندوب المتكامل (Phase Driver-Flow v1.0)
//  ┌─ 7 خطوات لتدفق المندوب مع تفريع "قابل / لم يقابل العميل"
//  ├─ رفع صور منزل العميل عند الوصول (Firebase Storage)
//  ├─ 5 مراحل تتبع حية للعميل متزامنة مع خطوات المندوب
//  └─ إشعارات تلقائية عند كل تغيير حالة
// ═══════════════════════════════════════════════════════════════════
'use strict';

if (typeof registerI18N === 'function') {
  registerI18N({
    ar: {
      df_order_not_found: 'الطلب غير موجود',
      df_track_booking: '🏨 تتبع مراحل الحجز',
      df_track_profession: '🛠️ تتبع مراحل الطلب المهني',
      df_track_pickup: '🛍️ تتبع تجهيز الطلب للاستلام',
      df_info_order_no: 'رقم الطلب',
      df_info_datetime: 'التاريخ / الموعد',
      df_info_total: 'الإجمالي',
      df_contact_admin: '💬 تواصل مع إدارة محجوز للاستفسار',
      df_arrival_photos: '📸 صور وصول المندوب لمنزلك وباب المنزل:',
      df_accept_and_pay: '✅ قبول وإكمال الدفع',
      df_reject_and_return: '❌ رفض وإرجاع الطلب',
    },
    en: {
      df_order_not_found: 'Order not found',
      df_track_booking: '🏨 Track Booking Stages',
      df_track_profession: '🛠️ Track Service Order Stages',
      df_track_pickup: '🛍️ Track Order Pickup Preparation',
      df_info_order_no: 'Order #',
      df_info_datetime: 'Date / Time',
      df_info_total: 'Total',
      df_contact_admin: '💬 Contact MAHJOOZ Support',
      df_arrival_photos: '📸 Courier arrival photos:',
      df_accept_and_pay: '✅ Accept & Complete Payment',
      df_reject_and_return: '❌ Reject & Return Order',
    },
  });
}

// ── حالات الطلب الجديدة ──────────────────────────────────────────
const DRIVER_STATUSES = {
  // ── الحالات القديمة (متوافقة) ──
  pending:                       { label: '⏳ بانتظار الموافقة',                step: 0, color: '#f59e0b' },
  pending_admin:                 { label: '⏳ بانتظار موافقة الإدارة',           step: 0, color: '#f59e0b' },
  pending_provider:              { label: '🔔 بانتظار مزود الخدمة',              step: 0, color: '#8b5cf6' },
  provider_accepted:             { label: '🔄 بانتظار المندوب للبدء',            step: 0, color: '#f59e0b' },
  accepted:                      { label: '✅ تمت الموافقة',                    step: 0, color: '#10b981' },
  // ── الحالات الجديدة ──
  driver_accepted:               { label: '🚗 المندوب قبِل الطلب',              step: 1, color: '#8b5cf6' },
  going_to_provider:             { label: '🏃 في طريقه للمزود',                 step: 2, color: '#6d28d9' },
  picked_from_provider:          { label: '📦 استلم من المزود',                  step: 3, color: '#7c3aed' },
  going_to_customer:             { label: '🚗 في الطريق إليك',                  step: 4, color: '#0d9488' },
  arrived_at_customer:           { label: '📍 وصل للموقع',                       step: 5, color: '#0f766e' },
  received_by_customer:          { label: '🤝 استلم العميل الطلب',               step: 6, color: '#059669' },
  // ── حالات نظام المعاينة ──
  inspection_waiting:            { label: '🔍 قيد المعاينة عند العميل',          step: 6, color: '#8b5cf6' },
  inspection_customer_accepted:  { label: '💳 وافق العميل — بانتظار السداد',    step: 6, color: '#10b981' },
  inspection_accepted_paid:      { label: '🧾 تم السداد — بانتظار إرفاق الإيصال', step: 6, color: '#059669' },
  inspection_not_met:            { label: '⚠️ لم يقابل العميل — مراجعة الإدارة', step: 5, color: '#ef4444' },
  inspection_rejected_returning: { label: '↩️ رفض العميل المعاينة — جاري الإرجاع', step: 6, color: '#ef4444' },
  at_provider_return:            { label: '🏪 وصل المندوب للمزود للإرجاع',       step: 7, color: '#dc2626' },
  completed:                     { label: '🎉 مكتمل',                           step: 7, color: '#047857' },
  returning_to_provider:         { label: '↩️ في طريقه لإرجاع الطلب',           step: 6, color: '#ef4444' },
  returned:                      { label: '🔄 تم الإرجاع للمزود',                step: 7, color: '#dc2626' },
  rejection_pending:             { label: '⏳ طلب رفض معلق — مراجعة الإدارة',     step: 0, color: '#f59e0b' },
  cancelled:                     { label: '❌ ملغي',                             step: -1, color: '#6b7280' },
  delivered:                     { label: '📦 تم التوصيل',                       step: 7, color: '#047857' }, // قديم للتوافق
};

// ── إشعارات كل مرحلة للعميل ─────────────────────────────────────
const CUSTOMER_NOTIFICATIONS = {
  pending_admin:                 { title: '⏳ طلبك قيد المراجعة',                         body: 'تم استلام طلبك وهو بانتظار موافقة الإدارة.' },
  pending_provider:              { title: '⏳ طلبك قيد المراجعة',                         body: 'بانتظار موافقة مزود الخدمة على طلبك.' },
  approved:                      { title: '✅ تم الموافقة على طلبك!',                     body: 'تمت الموافقة وتأكيد حجزك بنجاح.' },
  accepted:                      { title: '✅ تم الموافقة على طلبك!',                     body: 'تمت الموافقة على طلبك — بانتظار استلام مندوب التوصيل.' },
  provider_accepted:             { title: '✅ تم الموافقة على طلبك!',                     body: 'تمت الموافقة على طلبك — بانتظار استلام طلبك لمندوب التوصيل.' },
  driver_accepted:               { title: '🚗 طلبك مع المندوب!',                          body: 'قبل مندوب التوصيل طلبك وهو الآن بانتظار التوجه لاستلامه.' },
  going_to_provider:             { title: '🏪 جاري استلام طلبك من مزود الخدمة',            body: 'المندوب يتوجه الآن إلى مزود الخدمة لاستلام طلبك.' },
  picked_from_provider:          { title: '📦 تم الاستلام — طلبك مع المندوب!',             body: 'استلم المندوب طلبك من مزود الخدمة وهو متجه إليك.' },
  going_to_customer:             { title: '🛣️ المندوب في طريقه إليك!',                     body: 'المندوب في طريقه إلى موقعك المختار الآن.' },
  with_driver:                   { title: '🛣️ المندوب في طريقه إليك!',                     body: 'المندوب في طريقه إلى موقعك المختار الآن.' },
  arrived_at_customer:           { title: '📍 المندوب وصل إلى موقعك المختار!',              body: 'وصل المندوب لموقعك المختار وأرفق صور المنزل وباب المنزل.' },
  received_by_customer:          { title: '🤝 تم استلام الطلب بنجاح!',                    body: 'تم استلام طلبك بنجاح — جاري إكمال وإغلاق الطلب.' },
  inspection_waiting:            { title: '🔍 المندوب ينتظر لمعاينة الطلب!',               body: 'تمت مقابلة المندوب — افحص المنتج الآن واختر الموافقة والدفع أو الرفض من طلباتي.' },
  inspection_customer_accepted:  { title: '💳 أكمل دفع المتبقي لاعتماد الطلب!',             body: 'تم تأكيد موافقتك على المنتج — يرجى إكمال سداد الفارق المتبقي في المنصة.' },
  inspection_accepted_paid:      { title: '🧾 تم سداد المتبقي بنجاح!',                    body: 'تم استلام الدفعة المتبقية — يقوم المندوب الآن بإرفاق الإيصال وإغلاق الطلب.' },
  inspection_not_met:            { title: '⚠️ لم يتم تسليم طلب المعاينة',                  body: 'لم يتمكن المندوب من مقابلتك. الطلب بانتظار إجراء الإدارة.' },
  inspection_rejected_returning: { title: '↩️ جاري إرجاع طلب المعاينة للمزود',            body: 'سيُرجع المندوب الطلب للمزود دون أي رسوم إضافية عليك.' },
  at_provider_return:            { title: '🏪 وصل المندوب لمزود الخدمة لإرجاع الطلب',       body: 'وصل المندوب إلى مزود الخدمة لتسليم الطلب المرتجع.' },
  completed:                     { title: '🎉 تم إكمال طلبك بنجاح!',                      body: 'اكتمل طلبك وتم إغلاقه بنجاح. شكراً لاستخدامك محجوز.' },
  delivered:                     { title: '🎉 تم إكمال طلبك بنجاح!',                      body: 'اكتمل تسليم طلبك بنجاح. شكراً لاستخدامك محجوز.' },
  returning_to_provider:         { title: '↩️ المندوب في طريقه لإرجاع الطلب للمزود',       body: 'لم تتم المقابلة — المندوب في طريقه لإرجاع الطلب لمزود الخدمة.' },
  returned:                      { title: '🔄 تم إرجاع الطلب لمزود الخدمة واكتمل الإغلاق', body: 'تم تسليم الطلب للمزود وإغلاق الطلب.' },
  rejection_pending:             { title: '⏳ طلب الرفض قيد مراجعة الإدارة',               body: 'تم إرسال طلب الرفض مع السبب إلى الإدارة لاتخاذ القرار.' },
  rejected:                      { title: '❌ تم رفض الطلب',                               body: 'نعتذر، تم رفض الطلب. يمكنك مراجعة التفاصيل في طلباتي.' },
  cancelled:                     { title: '❌ تم إلغاء الطلب',                              body: 'تم إلغاء طلبك.' },
};

// ── إشعارات لمزود الخدمة ────────────────────────────────────────
const PROVIDER_NOTIFICATIONS = {
  driver_accepted:               { title: '🚗 مندوب التوصيل قبِل الطلب!',                 body: 'المندوب قبِل الطلب وسيتوجه لاستلامه منك.' },
  going_to_provider:             { title: '🏃 المندوب في طريقه إليك للاستلام!',            body: 'يرجى تجهيز الطلب للمندوب.' },
  picked_from_provider:          { title: '📦 تم استلام الطلب منك بنجاح',                  body: 'استلم المندوب الطلب وهو متجه الآن للعميل.' },
  going_to_customer:             { title: '🛣️ المندوب في طريقه للعميل',                    body: 'انطلق المندوب لتوصيل الطلب إلى العميل.' },
  arrived_at_customer:           { title: '📍 وصل المندوب لموقع العميل',                   body: 'وصل المندوب إلى موقع العميل وأرفق صور التوثيق.' },
  received_by_customer:          { title: '🤝 استلم العميل الطلب بنجاح',                  body: 'تم تسليم الطلب للعميل بنجاح.' },
  completed:                     { title: '🎉 اكتمل الطلب وأُغلق بنجاح!',                  body: 'تم تسليم الطلب وإكمال وإغلاق المعاملة بنجاح.' },
  inspection_accepted_paid:      { title: '💳 وافق العميل وسدد المبلغ المتبقي',            body: 'وافق العميل على منتج المعاينة وأكمل السداد عبر المنصة.' },
  inspection_rejected_returning: { title: '↩️ العميل رفض طلب المعاينة',                    body: 'المندوب سيعيد الطلب إليك قريباً.' },
  returning_to_provider:         { title: '↩️ المندوب في طريقه لإرجاع الطلب إليك',         body: 'المندوب عائد إليك بالطلب لإرجاعه.' },
  at_provider_return:            { title: '🏪 وصل المندوب لمحلك لإرجاع الطلب',             body: 'المندوب عندك الآن لتسليم الطلب المرتجع.' },
  returned:                      { title: '🔄 تم إرجاع الطلب وإغلاقه',                    body: 'تم تسليم الطلب المُرجَع وإغلاق الطلب.' },
};

// ════════════════════════════════════════════════════════════════════
//  1) الدالة المركزية لتحديث حالة الطلب + إرسال الإشعارات
// ════════════════════════════════════════════════════════════════════
window.driverUpdateStep = async function(orderId, newStatus, extraData = {}) {
  if (!orderId || !newStatus) return;
  const order = (AppData.orders || []).find(o => o.id === orderId);
  if (!order) { toast('الطلب غير موجود', 'error'); return; }

  showLoader('جاري تحديث حالة الطلب...');
  try {
    // ── تحديث Firestore ──
    const updatePayload = {
      status: newStatus,
      [`statusHistory.${newStatus}`]: firebase.firestore.FieldValue.serverTimestamp(),
      ...extraData,
    };

    // تسوية الطلب محاسبياً وأرشفته عند الإكمال أو الإرجاع مع حفظ كافة البيانات المحدثة
    if (newStatus === 'completed' || newStatus === 'returned' || newStatus === 'delivered') {
      Object.assign(order, extraData, {
        status: newStatus,
        updatedAt: new Date(),
      });
      if (!order.statusHistory || typeof order.statusHistory !== 'object') order.statusHistory = {};
      order.statusHistory[newStatus] = new Date();
      if (typeof AccountingEngine !== 'undefined') {
        await AccountingEngine.settleCompletedOrder(order, newStatus).catch(() => {});
      }
      if (typeof ph53_archiveOrder === 'function') {
        await ph53_archiveOrder(order.id, newStatus);
      } else {
        await fsUpdate('orders', orderId, updatePayload);
      }
    } else {
      await fsUpdate('orders', orderId, updatePayload);
      // تحديث الكاش المحلي
      const idx = (AppData.orders || []).findIndex(o => o.id === orderId);
      if (idx >= 0) AppData.orders[idx] = { ...AppData.orders[idx], ...updatePayload, status: newStatus };
    }

    // ── إرسال إشعار للعميل ──
    const custNotif = CUSTOMER_NOTIFICATIONS[newStatus];
    if (custNotif && order.customerId) {
      _sendDriverFlowNotif(order.customerId, custNotif.title, custNotif.body, orderId, 'orders');
    }

    // ── إرسال إشعار للمزود إذا لزم ──
    const provNotif = PROVIDER_NOTIFICATIONS[newStatus];
    if (provNotif) {
      const providerId = order.vendorId || order.providerUid || order.providerId || order.acceptedBy;
      if (providerId) {
        _sendDriverFlowNotif(providerId, provNotif.title, provNotif.body, orderId, 'vendor');
      }
    }

    toast(DRIVER_STATUSES[newStatus]?.label || 'تم التحديث', 'success');
    await render();
  } catch (err) {
    console.error('[DriverFlow] driverUpdateStep error:', err);
    toast('حدث خطأ أثناء التحديث', 'error');
  } finally {
    hideLoader();
  }
};

// ── إرسال إشعار مساعد (يكتب userId + uid لضمان التوافق مع كل المستمعات) ──
function _sendDriverFlowNotif(userId, title, body, orderId, navLink = 'orders') {
  try {
    if (!userId) return;
    if (typeof db !== 'undefined' && db?.collection) {
      db.collection('user_notifications').add({
        userId,
        uid: userId,
        title,
        body,
        type: 'order',
        icon: '📦',
        link: navLink,
        data: { orderId },
        read: false,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      }).catch(() => {});
    }
    // إشعار محلي إذا كان المستخدم الحالي هو المستهدف
    if (State.currentUser?.uid === userId && typeof notificationManager !== 'undefined') {
      notificationManager.showNotification(title, { body, data: { orderId } });
    }
  } catch (e) {}
}
window.CUSTOMER_NOTIFICATIONS = CUSTOMER_NOTIFICATIONS;
window.PROVIDER_NOTIFICATIONS = PROVIDER_NOTIFICATIONS;
window.df_sendNotif = _sendDriverFlowNotif;

// ════════════════════════════════════════════════════════════════════
//  2) عرض خطوات المندوب في بطاقة الطلب
// ════════════════════════════════════════════════════════════════════
window.renderDriverOrderSteps = function(order) {
  const st = order.status;
  const isInsp = !!order.isInspectionOrder;

  // ── طلب رفض معلق بانتظار قرار الإدارة ───────────────────────────
  if (st === 'rejection_pending') {
    const r = order.rejectionRequest || {};
    return `
    <div style="background:rgba(245,158,11,0.1);border:1.5px solid rgba(245,158,11,0.35);border-radius:12px;padding:14px;margin-top:12px">
      <div style="font-size:13px;font-weight:800;color:#fbbf24;margin-bottom:4px">⏳ طلب رفض معلق بانتظار قرار الإدارة</div>
      ${r.reasonLabel ? `<div style="font-size:12px;color:var(--text-secondary)">السبب: <strong>${escHtml(r.reasonLabel)}</strong></div>` : ''}
      <div style="font-size:11.5px;color:var(--text-muted);margin-top:4px">سيتم استئناف أو تحويل أو إغلاق الطلب فور قرار الإدارة.</div>
    </div>`;
  }

  // ── الخطوة 1: قبول الطلب ──────────────────────────────────────────
  if (st === 'accepted' || st === 'provider_accepted') {
    return _driverStepBtn(order, '1',
      isInsp ? '✅ قبول طلب المعاينة والبدء' : '✅ قبول الطلب والبدء',
      'driver_accepted',
      isInsp ? 'وافق على طلب المعاينة للانتقال للتوجه نحو مزود الخدمة' : 'قبِل الطلب وسيتوجه لاستلامه من المزود')
      + (window.RejApproval ? `<div style="margin-top:8px;text-align:center">${window.RejApproval.renderDriverRejectButton(order)}</div>` : '');
  }
  // ── الخطوة 2: في طريقه لاستلام الطلب ──────────────────────────────
  if (st === 'driver_accepted') {
    return _driverStepBtn(order, '2', '🏃 في طريقي لاستلام الطلب من مزود الخدمة', 'going_to_provider',
      'تأكيد التوجه الآن نحو مزود الخدمة لاستلام الطلب')
      + (window.RejApproval ? `<div style="margin-top:8px;text-align:center">${window.RejApproval.renderDriverRejectButton(order)}</div>` : '');
  }
  // ── الخطوة 3: تم استلام الطلب من المزود ───────────────────────────
  if (st === 'going_to_provider') {
    return _driverStepBtn(order, '3', '📦 تم استلام الطلب من مزود الخدمة', 'picked_from_provider',
      'تأكيد استلام الطلب من مزود الخدمة')
      + (window.RejApproval ? `<div style="margin-top:8px;text-align:center">${window.RejApproval.renderDriverRejectButton(order)}</div>` : '');
  }
  // ── الخطوة 4: في طريقه للعميل ─────────────────────────────────────
  if (st === 'picked_from_provider') {
    return _driverStepBtn(order, '4', '🚗 المندوب في طريقه للعميل', 'going_to_customer',
      'انطلق الآن إلى موقع العميل لتسليم الطلب' + (isInsp ? ' للمعاينة' : ''));
  }
  // ── الخطوة 5: وصل للعميل (رفع صور المنزل وباب المنزل) ─────────────
  if (st === 'going_to_customer') {
    return _renderStep5PhotoUpload(order);
  }
  // ── تفرع الوصول: قابل أم لم يقابل العميل ──────────────────────────
  if (st === 'arrived_at_customer') {
    return isInsp ? _renderInspectionStep5Branch(order) : _renderStep5Branch(order);
  }

  // ══ مسارات نظام المعاينة الخاصة ══════════════════════════════════
  if (isInsp && st === 'inspection_not_met') {
    return `
    <div style="background:rgba(239,68,68,0.08);border:1.5px solid rgba(239,68,68,0.3);border-radius:12px;padding:14px;margin-top:12px">
      <div style="font-size:12px;font-weight:800;color:#f87171;margin-bottom:6px">⚠️ لم يتم تسليم الطلب — بانتظار قرار الإدارة</div>
      <div style="font-size:12.5px;color:var(--text-secondary);margin-bottom:6px">
        <strong>السبب المسجل:</strong> ${escHtml(order.notMetReason || 'لم يتم تحديد سبب')}
      </div>
      <div style="font-size:11.5px;color:var(--text-muted);line-height:1.5">
        تم إشعار الإدارة للتحقق وإلغاء طلب العميل (دون استرداد رسوم التوصيل لمحفظته). ستنتقل للخطوة 6 فور اعتماد الإدارة للإرجاع.
      </div>
    </div>`;
  }

  if (isInsp && st === 'inspection_waiting') {
    return _renderInspectionWaitingStep(order);
  }

  if (isInsp && (st === 'inspection_customer_accepted' || st === 'inspection_accepted_paid')) {
    return _renderInspectionReceiptStep(order);
  }

  if (isInsp && st === 'inspection_rejected_returning') {
    return _driverStepBtn(order, '7', '🔄 تم إرجاع الطلب لمزود الخدمة (إكمال وإغلاق)', 'returned',
      `العميل رفض استلام الطلب${order.customerRejectionReason ? ' (' + escHtml(order.customerRejectionReason) + ')' : ''}. خذ الطلب وأرجعه لمزود الخدمة ثم أكد الإرجاع.`,
      'btn-danger');
  }

  // ── مسار الإرجاع الموحّد (6: في الطريق ووصول للمزود، 7: تم الإرجاع وإغلاق الطلب) ──
  if (st === 'returning_to_provider') {
    return _driverStepBtn(order, '6', '🏪 وصلت لمزود الخدمة لإرجاع الطلب', 'at_provider_return',
      'المندوب في طريقه لإرجاع الطلب لمزود الخدمة — اضغط للموافقة عند وصولك للمزود',
      'btn-danger');
  }

  if (st === 'at_provider_return') {
    return _driverStepBtn(order, '7', '🔄 تم إرجاع الطلب لمزود الخدمة (إكمال وإغلاق)', 'returned',
      'تأكيد تسليم الطلب المرتجع لمزود الخدمة وإغلاق الطلب نهائياً',
      'btn-danger');
  }

  // ── مسار الاكتمال الطبيعي ─────────────────────────────────────────
  if (st === 'received_by_customer') {
    return _driverStepBtn(order, '7', '🎉 تم اكتمال الطلب بنجاح (إغلاق الطلب)', 'completed',
      'تم استلام الطلب بنجاح — اضغط لإكمال وإغلاق الطلب نهائياً', 'btn-success');
  }

  // ── حالات منتهية ────────────────────────────────────────────────
  if (['completed', 'returned', 'delivered', 'cancelled'].includes(st)) {
    return `<div style="text-align:center;padding:12px;color:var(--text-muted);font-size:13px">
      ${DRIVER_STATUSES[st]?.label || st}
    </div>`;
  }

  return '';
};

// ── زر خطوة عام ─────────────────────────────────────────────────
function _driverStepBtn(order, stepNum, label, nextStatus, desc, btnClass = 'btn-primary') {
  return `
  <div style="background:rgba(139,92,246,0.06);border:1px solid rgba(139,92,246,0.18);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">الخطوة ${stepNum} من 7</div>
    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px">${desc}</div>
    <button class="btn btn-sm ${btnClass}" style="width:100%;font-size:14px;padding:10px"
      onclick="driverUpdateStep('${order.id}','${nextStatus}')">
      ${label}
    </button>
  </div>`;
}

// ── الخطوة 5: رفع صور ────────────────────────────────────────────
function _renderStep5PhotoUpload(order) {
  return `
  <div style="background:rgba(139,92,246,0.06);border:1px solid rgba(139,92,246,0.18);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">الخطوة 5 من 7 — الوصول للعميل</div>
    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px">
      📸 يجب رفع صورة لمنزل العميل وباب منزله قبل التأكيد
    </div>

    <!-- منطقة رفع الصور -->
    <div class="driver-photo-upload" id="df-photo-area-${order.id}">
      <label class="driver-photo-label" for="df-photos-${order.id}">
        <span class="driver-photo-icon">📷</span>
        <span>اضغط لرفع صور المنزل والباب</span>
        <span style="font-size:11px;color:var(--text-muted);margin-top:3px">JPG, PNG — حتى 5 صور</span>
      </label>
      <input type="file" id="df-photos-${order.id}" multiple accept="image/*"
        style="display:none" onchange="df_previewPhotos(this,'${order.id}')">
      <div id="df-preview-${order.id}" class="driver-photo-preview-row"></div>
    </div>

    <button class="btn btn-sm btn-primary" style="width:100%;font-size:14px;padding:10px;margin-top:10px"
      onclick="df_confirmArrival('${order.id}')">
      📍 تأكيد الوصول ورفع الصور
    </button>
  </div>`;
}

// ── الخطوة 5: اختيار قابل / لم يقابل ───────────────────────────
function _renderStep5Branch(order) {
  return `
  <div style="background:rgba(139,92,246,0.06);border:1px solid rgba(139,92,246,0.18);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:var(--text-muted);margin-bottom:6px">الخطوة 6 من 7 — التسليم للعميل</div>
    <div style="font-size:14px;font-weight:700;color:var(--text-main);margin-bottom:12px;text-align:center">
      هل تمكنت من مقابلة العميل؟
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <button class="btn btn-sm btn-success"
        style="padding:14px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="driverUpdateStep('${order.id}','received_by_customer')">
        <span style="font-size:22px">🤝</span>
        <span>تم مقابلة العميل</span>
      </button>
      <button class="btn btn-sm btn-danger"
        style="padding:14px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="df_customerNotMet('${order.id}')">
        <span style="font-size:22px">❌</span>
        <span>لم يقابلني العميل</span>
      </button>
    </div>
  </div>`;
}

// ── خطوة الوصول لطلب المعاينة: تم مقابلة العميل / لم يقابلني ─────
function _renderInspectionStep5Branch(order) {
  return `
  <div style="background:rgba(139,92,246,0.08);border:1.5px solid rgba(139,92,246,0.28);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:#a78bfa;font-weight:700;margin-bottom:6px">🔍 طلب معاينة — وصلت لموقع العميل</div>
    <div style="font-size:14px;font-weight:800;color:var(--text-main);margin-bottom:12px;text-align:center">
      هل تمكنت من مقابلة العميل لبدء المعاينة؟
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <button class="btn btn-sm btn-success"
        style="padding:14px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="driverUpdateStep('${order.id}','inspection_waiting')">
        <span style="font-size:22px">🤝</span>
        <span>تم مقابلة العميل</span>
      </button>
      <button class="btn btn-sm btn-danger"
        style="padding:14px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="df_inspNotMetPrompt('${order.id}')">
        <span style="font-size:22px">❌</span>
        <span>لم يقابلني العميل</span>
      </button>
    </div>
  </div>`;
}

// ── الخطوة 6 للمعاينة: انتظار فحص العميل وقراره (موافقة أو رفض) ──
function _renderInspectionWaitingStep(order) {
  const rem = Number(order.remainingAmount ?? Math.max(0, (order.targetFullTotal || 0) - (order.inspectionInitialPaid || 0)));
  return `
  <div style="background:rgba(139,92,246,0.08);border:1.5px solid rgba(139,92,246,0.28);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:#a78bfa;font-weight:700;margin-bottom:6px">الخطوة 6 من 7 — انتظار فحص العميل</div>
    <div style="font-size:13px;color:var(--text-secondary);margin-bottom:10px;line-height:1.6">
      ينتظر المندوب عند العميل لحين فحص الطلب. اسأل العميل: <strong>هل توافق على استلام الطلب أم ترفضه؟</strong>
    </div>
    <div style="background:rgba(16,185,129,0.08);border:1px solid rgba(16,185,129,0.25);border-radius:8px;padding:8px 10px;font-size:12px;color:#34d399;margin-bottom:12px">
      💳 المتبقي على العميل عند الموافقة: <strong>${rem.toLocaleString('ar-YE')} ريال</strong> (بعد خصم التوصيل المدفوع مسبقاً)
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
      <button class="btn btn-sm btn-success"
        style="padding:12px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="driverUpdateStep('${order.id}','inspection_customer_accepted')">
        <span style="font-size:20px">✅</span>
        <span>وافق العميل على الطلب</span>
      </button>
      <button class="btn btn-sm btn-danger"
        style="padding:12px 8px;font-size:13px;font-weight:700;border-radius:12px;flex-direction:column;gap:4px;display:flex;align-items:center;justify-content:center"
        onclick="df_inspDriverCustomerRejectPrompt('${order.id}')">
        <span style="font-size:20px">❌</span>
        <span>رفض العميل الطلب</span>
      </button>
    </div>
  </div>`;
}

// ── الخطوة 6/7 للمعاينة: انتظار السداد + تصوير وإرفاق إيصال الدفع ─
function _renderInspectionReceiptStep(order) {
  const isPaid = !!(order.remainingPaid || order.status === 'inspection_accepted_paid');
  const rem = Number(order.remainingPaidAmount || order.remainingAmount || 0);
  return `
  <div style="background:rgba(16,185,129,0.07);border:1.5px solid rgba(16,185,129,0.28);border-radius:12px;padding:14px;margin-top:12px">
    <div style="font-size:11px;color:#34d399;font-weight:700;margin-bottom:6px">الخطوة 6 من 7 — إكمال الدفع وإرفاق الإيصال</div>
    <div style="padding:10px 12px;border-radius:8px;margin-bottom:12px;font-size:12.5px;background:${isPaid ? 'rgba(16,185,129,0.14)' : 'rgba(245,158,11,0.12)'};color:${isPaid ? '#34d399' : '#fbbf24'};font-weight:700">
      ${isPaid
        ? `✅ أكمل العميل سداد المتبقي (${rem.toLocaleString('ar-YE')} ريال) في المنصة. صور إيصال الدفع وأرفقه أدناه لإغلاق الطلب.`
        : `⏳ انتظر عند العميل حتى يكمل دفع المبلغ المتبقي (${rem.toLocaleString('ar-YE')} ريال) في المنصة، ثم صور إيصال الدفع وأرفقه.`}
    </div>

    <div class="driver-photo-upload" id="df-receipt-area-${order.id}">
      <label class="driver-photo-label" for="df-receipt-photos-${order.id}">
        <span class="driver-photo-icon">🧾</span>
        <span>اضغط لتصوير وإرفاق إيصال الدفع</span>
        <span style="font-size:11px;color:var(--text-muted);margin-top:3px">صورة إيصال السداد — إلزامي</span>
      </label>
      <input type="file" id="df-receipt-photos-${order.id}" multiple accept="image/*"
        style="display:none" onchange="df_previewReceiptPhotos(this,'${order.id}')">
      <div id="df-receipt-preview-${order.id}" class="driver-photo-preview-row"></div>
    </div>

    <div style="display:flex;gap:8px;margin-top:10px">
      <button class="btn btn-sm btn-success" style="flex:2;font-size:13px;padding:10px;font-weight:800"
        onclick="df_confirmInspectionReceipt('${order.id}')">
        🎉 وافق العميل (إرفاق الإيصال وإكمال الطلب)
      </button>
      <button class="btn btn-sm btn-danger" style="flex:1;font-size:12px;padding:10px"
        onclick="df_inspDriverCustomerRejectPrompt('${order.id}')">
        ↩️ تراجع ورفض
      </button>
    </div>
  </div>`;
}

// ════════════════════════════════════════════════════════════════════
//  3) معالجة الصور ورفعها
// ════════════════════════════════════════════════════════════════════
window.df_previewPhotos = function(input, orderId) {
  const previewRow = document.getElementById(`df-preview-${orderId}`);
  if (!previewRow) return;
  previewRow.innerHTML = '';
  const files = Array.from(input.files).slice(0, 5);
  files.forEach(file => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = document.createElement('img');
      img.src = e.target.result;
      img.className = 'driver-photo-thumb';
      img.onclick = () => openModal(`<div style="text-align:center"><img src="${e.target.result}" style="max-width:100%;max-height:80vh;border-radius:12px"></div>`);
      previewRow.appendChild(img);
    };
    reader.readAsDataURL(file);
  });
};

window.df_confirmArrival = async function(orderId) {
  const input = document.getElementById(`df-photos-${orderId}`);
  const files = input ? Array.from(input.files) : [];

  if (files.length === 0) {
    toast('يجب رفع صورة واحدة على الأقل لمنزل العميل', 'error');
    return;
  }

  showLoader('جاري رفع الصور...');
  try {
    const uploadedUrls = [];

    // ── رفع كل صورة إلى Firebase Storage ──
    for (const file of files.slice(0, 5)) {
      try {
        if (typeof firebase !== 'undefined' && firebase.storage) {
          const storageRef = firebase.storage().ref(`order-photos/${orderId}/${Date.now()}_${file.name}`);
          const snapshot = await storageRef.put(file);
          const url = await snapshot.ref.getDownloadURL();
          uploadedUrls.push(url);
        } else {
          // احتياطي: تحويل لـ base64 وحفظ مباشرة
          const b64 = await new Promise(res => {
            const r = new FileReader();
            r.onload = e => res(e.target.result);
            r.readAsDataURL(file);
          });
          uploadedUrls.push(b64);
        }
      } catch (uploadErr) {
        console.warn('[DriverFlow] Photo upload failed for file:', file.name, uploadErr);
      }
    }

    await driverUpdateStep(orderId, 'arrived_at_customer', {
      arrivalPhotos: uploadedUrls,
      arrivedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });

  } catch (err) {
    console.error('[DriverFlow] df_confirmArrival error:', err);
    toast('حدث خطأ أثناء رفع الصور', 'error');
    hideLoader();
  }
};

// ── معالجة "لم يقابلني العميل" للطلبات العادية ──────────────────
window.df_customerNotMet = function(orderId) {
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">❌ لم يقابلني العميل</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="insp-modal-wrap">
      <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:12px;margin-bottom:14px;font-size:12.5px;color:#fbbf24;line-height:1.6">
        سيتم تحويل الطلب إلى مسار الإرجاع (الخطوة 6: في طريقك لإرجاع الطلب لمزود الخدمة، ثم الخطوة 7: إغلاق الطلب عند تسليمه للمزود).
      </div>
      <div class="form-group">
        <label class="form-label">سبب / ملاحظة (اختياري)</label>
        <input class="form-control" id="df-regular-notmet-note" placeholder="مثال: العميل لم يرد على الهاتف / الموقع مغلق">
      </div>
      <button class="btn btn-danger btn-block" onclick="df_confirmRegularNotMet('${orderId}')">
        ↩️ تأكيد وبدء إرجاع الطلب للمزود
      </button>
    </div>
  `);
};

window.df_confirmRegularNotMet = async function(orderId) {
  const note = (document.getElementById('df-regular-notmet-note')?.value || '').trim();
  closeModal();
  await driverUpdateStep(orderId, 'returning_to_provider', {
    notMet: true,
    notMetReason: note || 'لم يقابلني العميل',
    customerNotMetAt: firebase.firestore.FieldValue.serverTimestamp(),
  });
};

// ── لم يقابل العميل لطلب المعاينة (مع ذكر السبب وانتظار الإدارة) ──
window.df_inspNotMetPrompt = function(orderId) {
  const reasons = window.DRIVER_NOT_MET_REASONS || [
    { id: 'customer_sleeping', label: 'العميل نائم أو لم يفتح الباب' },
    { id: 'no_answer',         label: 'العميل لا يرد على الاتصالات' },
    { id: 'closed_location',   label: 'الموقع مغلق' },
    { id: 'other',             label: 'سبب آخر' },
  ];
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">⚠️ لم يتم تسليم طلب المعاينة</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="insp-modal-wrap">
      <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.3);border-radius:10px;padding:12px;margin-bottom:14px;font-size:12.5px;color:#fbbf24">
        اذكر سبب عدم مقابلة العميل — سيتم رفع الحالة للإدارة لاتخاذ الإجراء وإلغاء الطلب قبل بدء الإرجاع للمزود.
      </div>
      <div class="form-group">
        <label class="form-label">سبب عدم المقابلة <span class="req">*</span></label>
        <select class="form-control" id="df-notmet-sel" onchange="document.getElementById('df-notmet-custom-wrap').style.display=this.value==='other'?'block':'none'">
          <option value="">-- اختر السبب --</option>
          ${reasons.map(r => `<option value="${escAttr(r.id)}">${escHtml(r.label)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" id="df-notmet-custom-wrap" style="display:none">
        <label class="form-label">تفاصيل السبب <span class="req">*</span></label>
        <textarea class="form-control" id="df-notmet-custom" rows="2" placeholder="اكتب سبب عدم المقابلة..."></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">ملاحظة إضافية للمدير (اختياري)</label>
        <input class="form-control" id="df-notmet-note" placeholder="مثلاً: تم الاتصال 3 مرات والانتظار 15 دقيقة">
      </div>
      <button class="btn btn-danger btn-block" onclick="df_inspConfirmNotMet('${orderId}')">📤 رفع للإدارة وانتظار الإجراءات</button>
    </div>
  `);
};

window.df_inspConfirmNotMet = async function(orderId) {
  const reasons = window.DRIVER_NOT_MET_REASONS || [];
  const selVal = document.getElementById('df-notmet-sel')?.value || '';
  if (!selVal) { toast('يرجى اختيار سبب عدم المقابلة', 'error'); return; }
  let reasonText = reasons.find(r => r.id === selVal)?.label || selVal;
  if (selVal === 'other') {
    const custom = (document.getElementById('df-notmet-custom')?.value || '').trim();
    if (!custom) { toast('يرجى كتابة سبب عدم المقابلة', 'error'); return; }
    reasonText = custom;
  }
  const extra = (document.getElementById('df-notmet-note')?.value || '').trim();
  const fullReason = extra ? `${reasonText} — ${extra}` : reasonText;

  closeModal();
  await driverUpdateStep(orderId, 'inspection_not_met', {
    notMet: true,
    notMetReason: fullReason,
    customerNotMetAt: firebase.firestore.FieldValue.serverTimestamp(),
  });

  // إشعار الإدارة بضرورة المراجعة
  try {
    const order = (AppData.orders || []).find(o => o.id === orderId);
    if (typeof notificationManager !== 'undefined' && typeof notificationManager.notifyAdmin === 'function') {
      notificationManager.notifyAdmin(`⚠️ لم يقابل المندوب العميل في طلب المعاينة #${order?.orderId || orderId}: ${fullReason}`, 'order');
    }
    (AppData.users || []).filter(u => u.role === 'admin' || u.role === 'staff').forEach(a => {
      _sendDriverFlowNotif(a.uid || a.id, '⚠️ لم يقابل العميل — طلب معاينة', `طلب #${order?.orderId || ''}: ${fullReason}. بانتظار الإلغاء وتوجيه الإرجاع.`, orderId);
    });
  } catch (e) {}
};

// ── رفض العميل عند المندوب (تحديد السبب ثم الانتقال للإرجاع) ──────
window.df_inspDriverCustomerRejectPrompt = function(orderId) {
  const reasons = window.CUSTOMER_INSPECTION_REJECT_REASONS || [
    { id: 'material_unsuitable', label: 'نوعية القماش أو الخامة غير مناسبة' },
    { id: 'size_mismatch',       label: 'المقاس غير مناسب' },
    { id: 'changed_mind',        label: 'العميل غيّر رأيه بعد الفحص' },
    { id: 'other',               label: 'سبب آخر' },
  ];
  openModal(`
    <div class="modal-header">
      <h2 class="modal-title">↩️ رفض العميل استلام طلب المعاينة</h2>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="insp-modal-wrap">
      <div class="form-group">
        <label class="form-label">سبب رفض العميل للمنتج <span class="req">*</span></label>
        <select class="form-control" id="df-cust-rej-sel" onchange="document.getElementById('df-cust-rej-custom-wrap').style.display=this.value==='other'?'block':'none'">
          <option value="">-- اختر السبب --</option>
          ${reasons.map(r => `<option value="${escAttr(r.id)}">${escHtml(r.label)}</option>`).join('')}
        </select>
      </div>
      <div class="form-group" id="df-cust-rej-custom-wrap" style="display:none">
        <label class="form-label">اكتب السبب <span class="req">*</span></label>
        <textarea class="form-control" id="df-cust-rej-custom" rows="2" placeholder="سبب رفض العميل..."></textarea>
      </div>
      <button class="btn btn-danger btn-block" onclick="df_inspConfirmDriverCustomerReject('${orderId}')">↩️ تأكيد الرفض وبدء إرجاع الطلب للمزود</button>
    </div>
  `);
};

window.df_inspConfirmDriverCustomerReject = async function(orderId) {
  const reasons = window.CUSTOMER_INSPECTION_REJECT_REASONS || [];
  const selVal = document.getElementById('df-cust-rej-sel')?.value || '';
  if (!selVal) { toast('يرجى اختيار سبب الرفض', 'error'); return; }
  let reasonText = reasons.find(r => r.id === selVal)?.label || selVal;
  if (selVal === 'other') {
    const custom = (document.getElementById('df-cust-rej-custom')?.value || '').trim();
    if (!custom) { toast('يرجى كتابة السبب', 'error'); return; }
    reasonText = custom;
  }
  closeModal();
  await driverUpdateStep(orderId, 'inspection_rejected_returning', {
    customerDecision: 'rejected',
    customerRejectionReason: reasonText,
    customerRejectedAt: new Date(),
  });
};

// ── معاينة ورفع صورة إيصال الدفع عند قبول العميل للمعاينة ────────
window.df_previewReceiptPhotos = function(input, orderId) {
  const previewRow = document.getElementById(`df-receipt-preview-${orderId}`);
  if (!previewRow) return;
  previewRow.innerHTML = '';
  Array.from(input.files).slice(0, 5).forEach(file => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = document.createElement('img');
      img.src = e.target.result;
      img.className = 'driver-photo-thumb';
      img.onclick = () => openModal(`<div style="text-align:center"><img src="${e.target.result}" style="max-width:100%;max-height:80vh;border-radius:12px"></div>`);
      previewRow.appendChild(img);
    };
    reader.readAsDataURL(file);
  });
};

window.df_confirmInspectionReceipt = async function(orderId) {
  const order = (AppData.orders || []).find(o => o.id === orderId);
  if (!order) return;
  const input = document.getElementById(`df-receipt-photos-${orderId}`);
  const files = input ? Array.from(input.files) : [];

  if (files.length === 0) {
    toast('يرجى تصوير وإرفاق صورة إيصال الدفع أولاً', 'error');
    return;
  }

  showLoader('جاري رفع إيصال الدفع وإكمال الطلب...');
  try {
    const uploadedUrls = [];
    for (const file of files.slice(0, 5)) {
      try {
        if (typeof firebase !== 'undefined' && firebase.storage) {
          const storageRef = firebase.storage().ref(`order-receipts/${orderId}/${Date.now()}_${file.name}`);
          const snapshot = await storageRef.put(file);
          const url = await snapshot.ref.getDownloadURL();
          uploadedUrls.push(url);
        } else {
          const b64 = await new Promise(res => {
            const r = new FileReader();
            r.onload = e => res(e.target.result);
            r.readAsDataURL(file);
          });
          uploadedUrls.push(b64);
        }
      } catch (uploadErr) {
        console.warn('[DriverFlow] Receipt upload failed:', file.name, uploadErr);
      }
    }

    const finalTotal = Number(order.targetFullTotal || (Number(order.productPrice || 0) + Number(order.taxAmount || 0) + Number(order.deliveryFeeOneWay || 0)));
    await driverUpdateStep(orderId, 'completed', {
      paymentReceiptPhotos: uploadedUrls,
      customerDecision: 'accepted',
      remainingPaid: true,
      deliveryFee: Number(order.deliveryFeeOneWay || 0),
      total: finalTotal,
      paidAmount: finalTotal,
      completedAt: new Date(),
    });
  } catch (err) {
    console.error('[DriverFlow] df_confirmInspectionReceipt error:', err);
    toast('حدث خطأ أثناء رفع الإيصال', 'error');
    hideLoader();
  }
};

// ════════════════════════════════════════════════════════════════════
//  4) Patch renderDriverOrders — استبدال الأزرار القديمة بالجديدة
// ════════════════════════════════════════════════════════════════════
(function patchRenderDriverOrders() {
  const __orig = window.renderDriverOrders;
  if (typeof __orig !== 'function') { setTimeout(patchRenderDriverOrders, 700); return; }

  window.renderDriverOrders = function() {
    let html = __orig.apply(this, arguments);

    // استبدل زر "بدء التوصيل" القديم بعارض الخطوات الجديد
    const orders = (AppData.orders || []).filter(o => {
      const u = State.currentUser;
      return o.driverId === u?.uid &&
        ['accepted','provider_accepted','driver_accepted','going_to_provider','picked_from_provider',
         'going_to_customer','arrived_at_customer','received_by_customer',
         'inspection_waiting','inspection_customer_accepted','inspection_accepted_paid',
         'inspection_not_met','inspection_rejected_returning',
         'returning_to_provider','at_provider_return'].includes(o.status);
    });

    orders.forEach(o => {
      const stepsHtml = renderDriverOrderSteps(o);
      if (!stepsHtml) return;

      // تجنب التكرار إذا كان renderDriverOrders استدعى renderDriverOrderSteps بالفعل
      if (html.includes(`df-step-order-${o.id}`) || html.includes(`df-steps-wrap-${o.id}`)) return;
      const marker = `showDeliveryMap('${o.id}')`;
      if (html.includes(marker)) {
        // أدرج شريط التقدم بعد نهاية بلوك الأزرار
        const insertAfter = `</div>\n        </div>`;
        const cardEnd = html.indexOf(insertAfter, html.indexOf(marker));
        if (cardEnd !== -1) {
          html = html.slice(0, cardEnd) +
            `\n          <div class="df-steps-wrap" id="df-steps-wrap-${o.id}">${stepsHtml}</div>` +
            html.slice(cardEnd);
        }
      }
    });

    return html;
  };

  console.log('[DriverFlow] renderDriverOrders patched ✓');
})();

// ════════════════════════════════════════════════════════════════════
//  5) تتبع العميل الحي الموحّد — المتاجر، التأجير، المعاينة، الحجوزات، المهن
// ════════════════════════════════════════════════════════════════════

// خريطة مراحل التتبع للعميل (طلبات الشراء والتأجير الموصلة)
const CUSTOMER_TRACKING_MILESTONES = [
  {
    statuses: ['pending', 'pending_admin', 'pending_payment', 'pending_provider', 'pending_final_admin'],
    waitMsg: '⏳ بانتظار موافقة طلبك',
    doneMsg: '✅ تم الموافقة على طلبك',
  },
  {
    statuses: ['accepted', 'provider_accepted', 'approved'],
    waitMsg: '✅ تم الموافقة على طلبك — 🚗 بانتظار استلام طلبك لمندوب التوصيل',
    doneMsg: '🚗 طلبك مع المندوب',
  },
  {
    statuses: ['driver_accepted', 'going_to_provider'],
    waitMsg: '🏪 جاري استلام طلبك من مزود الخدمة',
    doneMsg: '📦 تم الاستلام — طلبك مع المندوب',
  },
  {
    statuses: ['picked_from_provider', 'going_to_customer', 'with_driver', 'arrived_at_customer'],
    waitMsg: '🛣️ المندوب في طريقه إليك',
    doneMsg: '📍 المندوب وصل إلى موقعك المختار',
  },
  {
    statuses: ['received_by_customer', 'completed', 'delivered', 'returning_to_provider', 'at_provider_return', 'returned'],
    waitMsg: '🤝 تم استلام الطلب بنجاح — جاري الإغلاق',
    doneMsg: '🎉 تم إكمال طلبك بنجاح',
  },
];

// ── تصنيف نوع الطلب وبناء نموذج المراحل الحيّة المناسب له ───────────
window.df_getCustomerTrackingModel = function(o) {
  if (!o) return null;
  if (o.status === 'rejection_pending') {
    const prev = o.previousStatus || o.rejectionRequest?.previousStatus || 'pending';
    const base = window.df_getCustomerTrackingModel({ ...o, status: prev });
    const reqRole = o.rejectionRequest?.requestedByRole || 'customer';
    const msg = reqRole === 'customer'
      ? `⏳ بانتظار موافقة الإدارة على طلب الرفض${o.rejectionRequest?.reasonLabel ? ' (' + o.rejectionRequest.reasonLabel + ')' : ''}`
      : '⏳ جاري مراجعة حالة طلبك من الإدارة — سيتم إشعارك بالقرار فوراً';
    return base ? { ...base, currentMsg: msg, allDone: false, isCancelled: false } : null;
  }
  const st = o.status || 'pending';
  const isCancelled = st === 'cancelled' || st === 'rejected';
  const isReturned = ['returning_to_provider', 'at_provider_return', 'returned', 'inspection_rejected_returning'].includes(st);

  // 1. طلبات المعاينة (7 مراحل)
  if (o.isInspectionOrder) {
    const steps = [
      { icon: '✅', label: 'الموافقة' },
      { icon: '🏃', label: 'للمزود' },
      { icon: '📦', label: 'استلم الطلب' },
      { icon: '🚗', label: 'في الطريق' },
      { icon: '📍', label: 'وصل للموقع' },
      { icon: '🔍', label: 'المعاينة' },
      { icon: '🎉', label: isReturned ? '↩️ الإرجاع' : 'الاكتمال' },
    ];
    const stepMap = {
      pending_admin: 0, pending_payment: 0, pending_provider: 0, accepted: 0, provider_accepted: 0,
      driver_accepted: 1, going_to_provider: 1,
      picked_from_provider: 2,
      going_to_customer: 3,
      arrived_at_customer: 4, inspection_not_met: 4,
      inspection_waiting: 5, inspection_customer_accepted: 5, inspection_accepted_paid: 5,
      inspection_rejected_returning: 6, returning_to_provider: 6, at_provider_return: 6,
      completed: 6, returned: 6,
    };
    const msgMap = {
      pending_payment:               '💳 بانتظار التحقق من إيصال الدفع',
      pending_admin:                 '⏳ بانتظار موافقة الإدارة على طلب المعاينة',
      pending_provider:              '🔔 بانتظار قبول مزود الخدمة لطلب المعاينة',
      accepted:                      '✅ تم قبول الطلب — بانتظار المندوب',
      provider_accepted:             '✅ تم قبول الطلب — بانتظار مندوب التوصيل',
      driver_accepted:               '🚗 المندوب وافق على طلب المعاينة — طلبك مع المندوب',
      going_to_provider:             '🏃 المندوب في طريقه لاستلام طلبك من المزود',
      picked_from_provider:          '📦 تم استلام طلبك من مزود الخدمة — طلبك مع المندوب',
      going_to_customer:             '🛣️ المندوب في طريقه إليك',
      arrived_at_customer:           '📍 المندوب وصل إلى موقعك المختار (تم إرفاق صور المنزل والباب)',
      inspection_waiting:            '🔍 المندوب ينتظر عندك — افحص المنتج واتخذ قرارك بالأسفل',
      inspection_customer_accepted:  `💳 وافقت على الطلب — أكمل دفع المتبقي (${Number(o.remainingAmount || 0).toLocaleString('ar-YE')} ريال)`,
      inspection_accepted_paid:      '🧾 تم سداد المتبقي — المندوب يرفق إيصال الدفع لإكمال الطلب',
      inspection_not_met:            '<span style="color:#ef4444">⚠️ لم يتمكن المندوب من مقابلتك — الطلب بانتظار قرار الإدارة</span>',
      inspection_rejected_returning: '<span style="color:#ef4444">↩️ تم رفض الطلب — المندوب في طريقه لإرجاعه للمزود دون رسوم إضافية</span>',
      returning_to_provider:         '<span style="color:#ef4444">↩️ المندوب في طريقه لإرجاع الطلب لمزود الخدمة</span>',
      at_provider_return:            '<span style="color:#ef4444">🏪 وصل المندوب لمزود الخدمة لتسليم الطلب المرتجع</span>',
      returned:                      '<span style="color:#ef4444">🔄 تم إرجاع الطلب لمزود الخدمة وتم إغلاقه</span>',
      completed:                     '🎉 اكتمل طلب المعاينة والشراء بنجاح',
      rejected:                      '<span style="color:#ef4444">❌ تم رفض طلب المعاينة</span>',
      cancelled:                     '<span style="color:#ef4444">❌ تم إلغاء الطلب' + (o.noRefundForfeited ? ' (رسوم التوصيل المسبقة غير مستردة)' : '') + '</span>',
    };
    const showDecisionBtns = ['inspection_waiting', 'inspection_customer_accepted'].includes(st) && !o.remainingPaid;
    return {
      mode: 'inspection',
      needsDriverMap: true,
      steps,
      curIdx: stepMap[st] ?? 0,
      allDone: ['completed', 'returned'].includes(st),
      currentMsg: msgMap[st] || st,
      isCancelled,
      isReturned,
      showDecisionBtns,
    };
  }

  // 2. طلبات الاستلام الشخصي من المتجر (بدون مندوب)
  if (o.deliveryType === 'pickup') {
    const steps = [
      { icon: '⏳', label: 'الموافقة' },
      { icon: '🛍️', label: 'التجهيز' },
      { icon: '📦', label: 'جاهز للاستلام' },
      { icon: '🎉', label: 'تم الاستلام' },
    ];
    const stepMap = {
      pending: 0, pending_admin: 0, pending_payment: 0, pending_provider: 0,
      accepted: 1, provider_accepted: 1, approved: 1,
      ready_for_pickup: 2, with_driver: 2,
      received_by_customer: 3, completed: 3, delivered: 3,
    };
    const msgMap = {
      pending:              '⏳ بانتظار موافقة طلبك',
      pending_admin:        '⏳ بانتظار موافقة الإدارة على طلبك',
      pending_provider:     '🔔 بانتظار تجهيز الطلب',
      accepted:             '✅ تم الموافقة على طلبك — جاري تجهيزه للاستلام',
      provider_accepted:    '🛍️ جاري تجهيز طلبك للاستلام',
      approved:             '🛍️ جاري تجهيز طلبك للاستلام',
      ready_for_pickup:     '📦 طلبك جاهز للاستلام الآن من نقطة الاستلام',
      received_by_customer: '🤝 تم استلام طلبك بنجاح',
      completed:            '🎉 تم إكمال طلبك بنجاح',
      delivered:            '🎉 تم إكمال طلبك بنجاح',
      rejected:             '<span style="color:#ef4444">❌ تم رفض الطلب</span>',
      cancelled:            '<span style="color:#ef4444">❌ تم إلغاء الطلب</span>',
    };
    return {
      mode: 'pickup',
      needsDriverMap: false,
      steps,
      curIdx: stepMap[st] ?? 0,
      allDone: ['completed', 'delivered', 'received_by_customer'].includes(st),
      currentMsg: msgMap[st] || st,
      isCancelled,
      isReturned: false,
    };
  }

  // 3. الطلبات المهنية (بدون مندوب)
  if (o.isProfession || o.type === 'prof_order' || ['pending_inspection', 'pending_agreement', 'awaiting_payment'].includes(st)) {
    const steps = [
      { icon: '🛠️', label: 'المعاينة' },
      { icon: '📝', label: 'الاتفاق' },
      { icon: '💳', label: 'الدفع' },
      { icon: '⚙️', label: 'التنفيذ' },
      { icon: '🎉', label: 'الاكتمل' },
    ];
    const stepMap = {
      pending: 0, pending_admin: 0, pending_provider: 0, pending_inspection: 0,
      pending_agreement: 1,
      awaiting_payment: 2,
      accepted: 3, approved: 3, in_progress: 3, paid: 3,
      completed: 4, delivered: 4,
    };
    const msgMap = {
      pending:            '⏳ بانتظار مراجعة الطلب المهني',
      pending_inspection: '🛠️ تم إرسال الطلب — بانتظار المعاينة وتحديد تفاصيل العمل',
      pending_agreement:  '📝 جاري إتمام الاتفاق على السعر والمدة بين الطرفين',
      awaiting_payment:   '💳 تم الاتفاق — يرجى سداد المبلغ المتفق عليه لبدء التنفيذ',
      accepted:           '⚙️ تم الدفع وتأكيد الطلب — جاري تنفيذ العمل',
      approved:           '⚙️ جاري تنفيذ الخدمة المطلوبة',
      in_progress:        '⚙️ الفني يباشر تنفيذ العمل الآن',
      completed:          '🎉 تم إتمام الخدمة بنجاح',
      rejected:           '<span style="color:#ef4444">❌ تم رفض الطلب</span>',
      cancelled:          '<span style="color:#ef4444">❌ تم إلغاء الطلب</span>',
    };
    return {
      mode: 'profession',
      needsDriverMap: false,
      steps,
      curIdx: stepMap[st] ?? 0,
      allDone: ['completed', 'delivered'].includes(st),
      currentMsg: msgMap[st] || st,
      isCancelled,
      isReturned: false,
    };
  }

  // 4. الحجوزات غير المرتبطة بمندوب توصيل (فنادق، قاعات، منتجعات، شاليهات، خدمات)
  if (o.requiresDelivery === false || o.type === 'booking_order') {
    const steps = [
      { icon: '⏳', label: 'استلام الطلب' },
      { icon: '🔔', label: 'تأكيد الحجز' },
      { icon: '✅', label: 'حجز مؤكد' },
      { icon: '🎉', label: 'مكتمل' },
    ];
    const stepMap = {
      pending: 0, pending_admin: 0, pending_payment: 0,
      pending_provider: 1, pending_final_admin: 1,
      approved: 2, accepted: 2, in_progress: 2,
      completed: 3, delivered: 3,
    };
    const msgMap = {
      pending:             '⏳ بانتظار موافقة طلب الحجز',
      pending_payment:     '💳 بانتظار التحقق من إيصال الدفع',
      pending_admin:       '⏳ بانتظار موافقة الإدارة على الحجز',
      pending_provider:    '🔔 تمت الموافقة المبدئية — جاري تأكيد الحجز',
      pending_final_admin: '🛡️ بانتظار التأكيد النهائي للحجز',
      approved:            '✅ تم تأكيد حجزك بنجاح — للاستفسار تواصل مع إدارة محجوز',
      accepted:            '✅ تم تأكيد حجزك بنجاح — للاستفسار تواصل مع إدارة محجوز',
      in_progress:         '✨ حجزك قيد التنفيذ في الموعد المحدد',
      completed:           '🎉 تم إتمام حجزك بنجاح — شكراً لاستخدامك محجوز',
      rejected:            '<span style="color:#ef4444">❌ تم رفض الحجز</span>',
      cancelled:           '<span style="color:#ef4444">❌ تم إلغاء الحجز</span>',
    };
    return {
      mode: 'booking',
      needsDriverMap: false,
      steps,
      curIdx: stepMap[st] ?? 0,
      allDone: ['completed', 'delivered'].includes(st),
      currentMsg: msgMap[st] || st,
      isCancelled,
      isReturned: false,
    };
  }

  // 5. الافتراضي: طلبات التوصيل العادية (شراء منتج من المتجر / حجز منتج تأجير) — 5 مراحل دقيقة
  const steps = [
    { icon: '⏳', label: 'الموافقة' },
    { icon: '🚗', label: 'عند المندوب' },
    { icon: '🏪', label: 'استلام المزود' },
    { icon: '🛣️', label: 'في الطريق/وصل' },
    { icon: '🎉', label: isReturned ? '↩️ الإرجاع' : 'الاكتمال' },
  ];
  const curIdx = df_getCustomerMilestone(st);
  const statusMsgMap = {
    pending:               '⏳ بانتظار موافقة طلبك',
    pending_payment:       '💳 بانتظار التحقق من إيصال الدفع',
    pending_admin:         '⏳ بانتظار موافقة طلبك',
    pending_provider:      '⏳ بانتظار موافقة طلبك',
    pending_final_admin:   '⏳ بانتظار الموافقة النهائية على طلبك',
    accepted:              '✅ تم الموافقة على طلبك — بانتظار استلام طلبك لمندوب التوصيل',
    provider_accepted:     '✅ تم الموافقة على طلبك — بانتظار استلام طلبك لمندوب التوصيل',
    approved:              '✅ تم الموافقة على طلبك — بانتظار استلام طلبك لمندوب التوصيل',
    driver_accepted:       '🚗 طلبك مع المندوب — يستعد للتوجه لاستلامه من مزود الخدمة',
    going_to_provider:     '🏪 جاري استلام طلبك من مزود الخدمة',
    picked_from_provider:  '📦 تم الاستلام — طلبك مع المندوب وفي طريقه إليك',
    going_to_customer:     '🛣️ المندوب في طريقه إليك',
    with_driver:           '🛣️ المندوب في طريقه إليك',
    arrived_at_customer:   '📍 المندوب وصل إلى موقعك المختار!',
    received_by_customer:  '🤝 تم استلام الطلب بنجاح — جاري إكمال وإغلاق الطلب',
    completed:             '🎉 تم إكمال طلبك بنجاح',
    delivered:             '🎉 تم إكمال طلبك بنجاح',
    returning_to_provider: '<span style="color:#ef4444">↩️ المندوب في طريقه لإرجاع الطلب لمزود الخدمة</span>',
    at_provider_return:    '<span style="color:#ef4444">🏪 وصل المندوب لمزود الخدمة لإرجاع الطلب</span>',
    returned:              '<span style="color:#ef4444">🔄 تم إرجاع الطلب لمزود الخدمة وتم إغلاقه</span>',
    rejected:              '<span style="color:#ef4444">❌ تم رفض الطلب</span>',
    cancelled:             '<span style="color:#ef4444">❌ تم إلغاء الطلب</span>',
  };

  return {
    mode: 'delivery',
    needsDriverMap: true,
    steps,
    curIdx,
    allDone: ['completed', 'delivered', 'returned'].includes(st),
    currentMsg: statusMsgMap[st] || (CUSTOMER_TRACKING_MILESTONES[curIdx]?.waitMsg || st),
    isCancelled,
    isReturned,
  };
};

// ── دالة تحديد المرحلة الحالية للعميل ───────────────────────────
window.df_getCustomerMilestone = function(status) {
  for (let i = 0; i < CUSTOMER_TRACKING_MILESTONES.length; i++) {
    if (CUSTOMER_TRACKING_MILESTONES[i].statuses.includes(status)) return i;
  }
  return 0;
};

// ── رسم شريط حي مدمج داخل بطاقة الطلب في صفحة "طلباتي" ─────────────
window.df_renderOrderCardLiveBar = function(o) {
  const m = window.df_getCustomerTrackingModel(o);
  if (!m) return '';
  if (m.isCancelled) {
    return `<div class="df-order-status-bar df-status-cancelled">${m.currentMsg}</div>`;
  }
  const doneBoundary = m.allDone ? m.steps.length : m.curIdx;
  return `
    <div class="df-card-live-track" data-order-id="${escAttr(o.id)}">
      <div class="df-order-status-bar">${m.currentMsg}</div>
      <div class="df-mini-steps">
        ${m.steps.map((s, i) => `
          <div class="df-mini-step ${i < doneBoundary ? 'is-done' : (!m.allDone && i === m.curIdx ? 'is-active' : '')}" title="${escAttr(s.label)}">
            <span class="df-mini-dot">${i < doneBoundary ? '✓' : s.icon}</span>
            <span class="df-mini-lbl">${s.label}</span>
          </div>
          ${i < m.steps.length - 1 ? `<div class="df-mini-line ${i < doneBoundary ? 'is-done' : ''}"></div>` : ''}
        `).join('')}
      </div>
    </div>
  `;
};

// ── فتح متتبع الحجز / المهنة / الاستلام الشخصي (بدون خريطة مندوب) ──
window.df_openNonDeliveryTracker = function(orderId) {
  const o = (AppData.orders || []).find(x => x.id === orderId);
  if (!o) { toast(t('df_order_not_found'), 'error'); return; }
  const m = window.df_getCustomerTrackingModel(o);
  if (!m) return;

  const doneBoundary = m.allDone ? m.steps.length : m.curIdx;
  const waAdmin = (AppData.platformSettings?.whatsappNumber || '').replace(/\D/g, '');
  const modeTitle = m.mode === 'booking'
    ? t('df_track_booking')
    : m.mode === 'profession'
      ? t('df_track_profession')
      : t('df_track_pickup');

  openModal(`
    <div class="ph10-tracker">
      <div class="ph10-trk-header">
        <div>
          <div class="ph10-trk-title">${modeTitle}</div>
          <div class="ph10-trk-sub">${o.svcIcon || '🔷'} ${escHtml(o.svcName || '')} — <span style="opacity:.8">${escHtml(o.orderId || '')}</span></div>
        </div>
        <button class="modal-close" onclick="closeModal()" aria-label="${t('close')}">✕</button>
      </div>

      <div class="df-customer-timeline" style="margin-top:16px">
        <div class="df-timeline-msg">${m.currentMsg}</div>
        <div class="df-timeline-steps">
          ${m.steps.map((s, i) => `
            <div class="df-step ${i < doneBoundary ? 'df-step-done' : (!m.allDone && i === m.curIdx ? 'df-step-active' : '')}">
              <div class="df-step-bubble">${i < doneBoundary ? '✓' : s.icon}</div>
              <div class="df-step-label">${s.label}</div>
            </div>
            ${i < m.steps.length - 1 ? `<div class="df-step-line ${i < doneBoundary ? 'df-line-done' : ''}"></div>` : ''}
          `).join('')}
        </div>
      </div>

      <div class="ph10-trk-info" style="margin-top:12px">
        <div class="ph10-info-cell">
          <div class="ph10-info-k">${t('df_info_order_no')}</div>
          <div class="ph10-info-v">${escHtml(o.orderId || '—')}</div>
        </div>
        <div class="ph10-info-cell">
          <div class="ph10-info-k">${t('df_info_datetime')}</div>
          <div class="ph10-info-v">${escHtml((o.date || '—') + (o.time ? ' ' + o.time : ''))}</div>
        </div>
        <div class="ph10-info-cell">
          <div class="ph10-info-k">${t('df_info_total')}</div>
          <div class="ph10-info-v" style="color:#10b981">${typeof fmtNum === 'function' ? fmtNum(o.total || o.servicePrice || 0) : Number(o.total || o.servicePrice || 0).toLocaleString('ar-YE')} ${t('sar')}</div>
        </div>
      </div>

      ${waAdmin ? `
      <div style="margin-top:14px;text-align:center">
        <a href="https://wa.me/${waAdmin}?text=${encodeURIComponent('أهلاً إدارة محجوز، أستفسر عن الطلب رقم: ' + (o.orderId || o.id))}" target="_blank" rel="noopener" class="btn btn-sm" style="background:rgba(37,211,102,0.14);color:#25d366;border:1px solid rgba(37,211,102,0.35);font-weight:700">
          ${t('df_contact_admin')}
        </a>
      </div>` : ''}
    </div>
  `, { wide: true });
};

// ── تحديث لوحة المعلومات في الخريطة بمراحل جديدة ────────────────
(function patchRefreshInfoPanel() {
  const __orig = window.ph10_refreshInfoPanel;
  if (typeof __orig !== 'function') { setTimeout(patchRefreshInfoPanel, 700); return; }

  window.ph10_refreshInfoPanel = function(o) {
    // استدعِ الأصلي أولاً
    __orig.apply(this, arguments);

    // أضف / حدّث شريط مراحل التتبع
    _df_renderCustomerTimeline(o);
  };
})();

// ── رسم الخط الزمني الحي للعميل داخل modal التتبع ────────────────
function _df_renderCustomerTimeline(o) {
  const modalBody = document.getElementById('modal-body');
  if (!modalBody) return;

  const old = modalBody.querySelector('.df-customer-timeline');
  if (old) old.remove();

  const m = window.df_getCustomerTrackingModel(o);
  if (!m) return;

  const doneBoundary = m.allDone ? m.steps.length : m.curIdx;
  const arrivalPicsHtml = (Array.isArray(o.arrivalPhotos) && o.arrivalPhotos.length)
    ? `<div style="margin-top:12px;padding-top:10px;border-top:1px solid rgba(139,92,246,0.18)">
         <div style="font-size:12px;font-weight:700;color:var(--text-secondary);margin-bottom:6px">${t('df_arrival_photos')}</div>
         <div style="display:flex;gap:8px;flex-wrap:wrap">
           ${o.arrivalPhotos.map(src => `<img src="${escAttr(src)}" style="width:68px;height:68px;object-fit:cover;border-radius:8px;border:1.5px solid rgba(139,92,246,0.35);cursor:pointer" onclick="window.open('${escAttr(src)}','_blank')">`).join('')}
         </div>
       </div>`
    : '';

  const timelineHtml = `
  <div class="df-customer-timeline">
    <div class="df-timeline-msg">${m.currentMsg}</div>
    ${m.isCancelled ? '' : `
    <div class="df-timeline-steps">
      ${m.steps.map((s, i) => `
        <div class="df-step ${i < doneBoundary ? 'df-step-done' : (!m.allDone && i === m.curIdx ? 'df-step-active' : '')}">
          <div class="df-step-bubble">${i < doneBoundary ? '✓' : s.icon}</div>
          <div class="df-step-label">${s.label}</div>
        </div>
        ${i < m.steps.length - 1 ? `<div class="df-step-line ${i < doneBoundary ? 'df-line-done' : ''}"></div>` : ''}
      `).join('')}
    </div>`}
    ${m.showDecisionBtns ? `
    <div style="margin-top:12px;padding-top:12px;border-top:1px solid rgba(139,92,246,0.2);display:grid;grid-template-columns:1fr 1fr;gap:8px">
      <button class="btn btn-sm btn-success" onclick="insp_openSettlementModal('${o.id}')">
        ${t('df_accept_and_pay')} (${typeof fmtNum === 'function' ? fmtNum(o.remainingAmount || 0) : Number(o.remainingAmount || 0).toLocaleString('ar-YE')} ${t('sar')})
      </button>
      <button class="btn btn-sm btn-danger" onclick="insp_openCustomerRejectModal('${o.id}')">
        ${t('df_reject_and_return')}
      </button>
    </div>` : ''}
    ${arrivalPicsHtml}
  </div>`;

  const driverRow = modalBody.querySelector('#ph10-driver-row');
  if (driverRow) driverRow.insertAdjacentHTML('beforebegin', timelineHtml);
  else modalBody.insertAdjacentHTML('beforeend', timelineHtml);
}

// ════════════════════════════════════════════════════════════════════
//  6) جميع الحالات القابلة للتتبع في "طلباتي"
// ════════════════════════════════════════════════════════════════════
const TRACKABLE_STATUSES = [
  'pending', 'pending_admin', 'pending_payment', 'pending_provider', 'pending_final_admin',
  'pending_inspection', 'pending_agreement', 'awaiting_payment',
  'accepted', 'approved', 'provider_accepted', 'driver_accepted', 'going_to_provider',
  'picked_from_provider', 'going_to_customer', 'arrived_at_customer', 'received_by_customer',
  'inspection_waiting', 'inspection_customer_accepted', 'inspection_accepted_paid',
  'inspection_not_met', 'inspection_rejected_returning',
  'returning_to_provider', 'at_provider_return', 'returned', 'completed', 'delivered',
  'ready_for_pickup', 'in_progress', 'with_driver',
];

// استدعاء ذكي يوجه الطلب الموصل إلى الخريطة، وطلب الحجز/المهنة إلى متتبع المراحل
window.df_openOrderTrackerSmart = function(orderId) {
  const o = (AppData.orders || []).find(x => x.id === orderId);
  if (!o) { toast(t('df_order_not_found'), 'error'); return; }
  const m = window.df_getCustomerTrackingModel(o);
  if (m && !m.needsDriverMap) {
    window.df_openNonDeliveryTracker(orderId);
  } else if (typeof window.ph10_openTracker === 'function') {
    window.ph10_openTracker(orderId);
  }
};

// ════════════════════════════════════════════════════════════════════
//  7) تحديث STATUS_TXT في live-tracking.js ليشمل الحالات الجديدة
// ════════════════════════════════════════════════════════════════════
(function extendLiveTrackingNotifs() {
  // انتظر حتى يتم تحميل live-tracking ثم وسّع STATUS_TXT
  setTimeout(() => {
    // Patch wrap fn ليشمل الحالات الجديدة
    const originalPushFn = window.__df_origPushIfChanged;

    function extendedPush(orderId, newStatus) {
      const custNotif = CUSTOMER_NOTIFICATIONS[newStatus];
      if (!custNotif) return;
      const o = (AppData.orders || []).find(x => x.id === orderId);
      if (!o || !o.customerId) return;
      _sendDriverFlowNotif(o.customerId, custNotif.title, custNotif.body, orderId);
    }

    // Patch updateOrderStatus and updateDeliveryStatus
    ['updateOrderStatus', 'updateDeliveryStatus'].forEach(fnName => {
      const __orig = window[fnName];
      if (typeof __orig !== 'function') return;
      const __already = window[`__df_patched_${fnName}`];
      if (__already) return;
      window[`__df_patched_${fnName}`] = true;
      window[fnName] = async function(orderId, status) {
        const r = await __orig.apply(this, arguments);
        extendedPush(orderId, status);
        return r;
      };
    });
  }, 1200);
})();

// ════════════════════════════════════════════════════════════════════
//  8) CSS مدمج — أنماط شريط التقدم وبطاقات الخطوات
// ════════════════════════════════════════════════════════════════════
(function injectDriverFlowCSS() {
  if (document.getElementById('driver-flow-styles')) return;
  const style = document.createElement('style');
  style.id = 'driver-flow-styles';
  style.textContent = `

  /* ── شريط التقدم للمندوب ── */
  .df-steps-wrap {
    margin-top: 8px;
  }

  /* ── منطقة رفع الصور ── */
  .driver-photo-upload {
    border: 2px dashed rgba(139,92,246,0.35);
    border-radius: 12px;
    padding: 14px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.2s, background 0.2s;
    background: rgba(139,92,246,0.04);
  }
  .driver-photo-upload:hover {
    border-color: rgba(139,92,246,0.7);
    background: rgba(139,92,246,0.08);
  }
  .driver-photo-label {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    cursor: pointer;
    color: var(--text-secondary);
    font-size: 13px;
    font-weight: 600;
  }
  .driver-photo-icon {
    font-size: 28px;
  }
  .driver-photo-preview-row {
    display: flex;
    gap: 8px;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 10px;
  }
  .driver-photo-thumb {
    width: 70px;
    height: 70px;
    object-fit: cover;
    border-radius: 10px;
    border: 2px solid rgba(139,92,246,0.3);
    cursor: pointer;
    transition: transform 0.15s;
  }
  .driver-photo-thumb:hover { transform: scale(1.08); }

  /* ── خط زمني تتبع العميل (داخل modal) ── */
  .df-customer-timeline {
    background: rgba(139,92,246,0.06);
    border: 1px solid rgba(139,92,246,0.18);
    border-radius: 14px;
    padding: 14px 16px;
    margin: 14px 0;
  }
  .df-timeline-msg {
    text-align: center;
    font-size: 14px;
    font-weight: 700;
    color: var(--primary, #7c3aed);
    margin-bottom: 14px;
    padding-bottom: 10px;
    border-bottom: 1px solid rgba(139,92,246,0.15);
  }
  .df-timeline-steps {
    display: flex;
    align-items: flex-start;
    justify-content: center;
    gap: 0;
    overflow-x: auto;
    padding-bottom: 4px;
  }
  .df-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    min-width: 52px;
    flex-shrink: 0;
  }
  .df-step-bubble {
    width: 34px;
    height: 34px;
    border-radius: 50%;
    background: rgba(139,92,246,0.12);
    border: 2px solid rgba(139,92,246,0.25);
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    color: var(--text-muted);
    transition: all 0.3s;
    font-weight: 700;
  }
  .df-step-done .df-step-bubble {
    background: linear-gradient(135deg, #7c3aed, #6d28d9);
    border-color: #7c3aed;
    color: #fff;
    box-shadow: 0 2px 8px rgba(124,58,237,0.35);
  }
  .df-step-active .df-step-bubble {
    background: linear-gradient(135deg, rgba(124,58,237,0.2), rgba(109,40,217,0.3));
    border-color: #7c3aed;
    color: #7c3aed;
    box-shadow: 0 0 0 4px rgba(124,58,237,0.15);
    animation: df-pulse 2s ease-in-out infinite;
  }
  @keyframes df-pulse {
    0%,100% { box-shadow: 0 0 0 4px rgba(124,58,237,0.15); }
    50%      { box-shadow: 0 0 0 8px rgba(124,58,237,0.05); }
  }
  .df-step-label {
    font-size: 10px;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.3;
    max-width: 52px;
  }
  .df-step-done .df-step-label,
  .df-step-active .df-step-label {
    color: var(--primary, #7c3aed);
    font-weight: 600;
  }
  .df-step-line {
    flex: 1;
    height: 2px;
    background: rgba(139,92,246,0.2);
    margin-top: 16px;
    min-width: 16px;
    transition: background 0.3s;
  }
  .df-line-done {
    background: linear-gradient(90deg, #7c3aed, #6d28d9);
  }

  /* ── شريط حالة الطلب في بطاقة العميل ── */
  .df-card-live-track {
    margin: 10px 0 12px;
    padding: 10px 12px;
    background: rgba(139,92,246,0.05);
    border: 1px solid rgba(139,92,246,0.2);
    border-radius: 12px;
  }
  .df-order-status-bar {
    font-size: 12.5px;
    color: var(--primary, #a78bfa);
    font-weight: 700;
    padding: 6px 10px;
    background: rgba(139,92,246,0.09);
    border-radius: 8px;
    margin-bottom: 10px;
    text-align: center;
    line-height: 1.45;
  }
  .df-status-cancelled {
    margin: 10px 0 12px;
    color: #f87171;
    background: rgba(239,68,68,0.09);
    border: 1px solid rgba(239,68,68,0.25);
  }
  .df-mini-steps {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 2px;
    overflow-x: auto;
    padding-bottom: 2px;
  }
  .df-mini-step {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    min-width: 48px;
    flex-shrink: 0;
  }
  .df-mini-dot {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 12px;
    font-weight: 800;
    background: rgba(139,92,246,0.12);
    border: 1.5px solid rgba(139,92,246,0.25);
    color: var(--text-muted);
    transition: all 0.25s;
  }
  .df-mini-step.is-done .df-mini-dot {
    background: linear-gradient(135deg, #7c3aed, #059669);
    border-color: #10b981;
    color: #fff;
  }
  .df-mini-step.is-active .df-mini-dot {
    background: rgba(124,58,237,0.22);
    border-color: #a78bfa;
    color: #fff;
    box-shadow: 0 0 0 3px rgba(139,92,246,0.2);
    animation: df-pulse 2s ease-in-out infinite;
  }
  .df-mini-lbl {
    font-size: 9.5px;
    color: var(--text-muted);
    text-align: center;
    line-height: 1.25;
    max-width: 54px;
  }
  .df-mini-step.is-done .df-mini-lbl,
  .df-mini-step.is-active .df-mini-lbl {
    color: var(--text-main);
    font-weight: 700;
  }
  .df-mini-line {
    flex: 1;
    height: 2px;
    margin-top: 12px;
    min-width: 10px;
    background: rgba(139,92,246,0.2);
  }
  .df-mini-line.is-done {
    background: linear-gradient(90deg, #7c3aed, #10b981);
  }

  /* ── تحديث تسميات الحالات في بطاقات المندوب ── */
  @media (max-width: 480px) {
    .df-timeline-steps { gap: 0; }
    .df-step-bubble { width: 28px; height: 28px; font-size: 12px; }
    .df-step-label  { font-size: 9px; max-width: 44px; }
    .df-mini-dot    { width: 22px; height: 22px; font-size: 11px; }
    .df-mini-lbl    { font-size: 8.5px; max-width: 44px; }
  }
  `;
  document.head.appendChild(style);
})();

// ════════════════════════════════════════════════════════════════════
//  9) تحديث إشعارات المندوب لتشمل الحالات الجديدة
// ════════════════════════════════════════════════════════════════════
(function extendDriverAlertsForNewStatuses() {
  // انتظر تحميل driver-alerts
  const interval = setInterval(() => {
    if (typeof window.DRIVER_ALERTS === 'undefined') return;
    clearInterval(interval);

    const __origCheck = window.DRIVER_ALERTS._checkNewOrders;
    if (typeof __origCheck !== 'function') return;

    // أضف الحالة الجديدة "accepted" لقائمة الطلبات الجديدة للمندوب
    // (المنطق الأصلي يبحث فقط عن accepted)
    // لا يحتاج تعديل — الحالات accepted هي نقطة البداية للمندوب
  }, 500);
})();

// ════════════════════════════════════════════════════════════════════
//  10) توقف البث التلقائي عند الحالات الجديدة
// ════════════════════════════════════════════════════════════════════
(function extendBroadcastAutoStop() {
  const __origInterval = window.__ph10_broadcast;
  // انتظر حتى تُعرَّف broadcast
  const interval = setInterval(() => {
    if (!window.__ph10_broadcast) return;
    clearInterval(interval);

    // الحالات التي يجب إيقاف البث عندها
    const STOP_STATUSES = ['completed', 'delivered', 'returned', 'cancelled', 'received_by_customer'];

    setInterval(() => {
      const b = window.__ph10_broadcast;
      if (!b.orderId) return;
      const o = (AppData.orders || []).find(x => x.id === b.orderId);
      if (o && STOP_STATUSES.includes(o.status)) {
        ph10_stopBroadcast();
      }
    }, 4000);
  }, 500);
})();

// ════════════════════════════════════════════════════════════════════
//  11) تحديث تسميات الحالات في ph10_refreshInfoPanel
// ════════════════════════════════════════════════════════════════════
(function extendStatusLabels() {
  const __orig = window.ph10_refreshInfoPanel;
  if (typeof __orig !== 'function') { setTimeout(extendStatusLabels, 800); return; }

  window.ph10_refreshInfoPanel = function(o) {
    // تمرير النسخة المحدّثة مع الحالات الجديدة
    const patchedO = { ...o };
    __orig.call(this, patchedO);

    // تحديث نص الحالة في المودال
    const statusEl = document.getElementById('ph10-status');
    if (statusEl && DRIVER_STATUSES[o.status]) {
      statusEl.innerHTML = DRIVER_STATUSES[o.status].label;
      statusEl.style.color = DRIVER_STATUSES[o.status].color || '';
    }
  };
})();

console.log('[DriverFlow v1.0] نظام تدفق المندوب المتكامل — تم التحميل ✓');
