/* ═══════════════════════════════════════════════════════════════════════
   محجوز — نظام مراجعة واعتماد طلبات الرفض والإلغاء الموحّد (Accounting & SLA)
   ── يشمل: العميل · مزود الخدمة (بحسب مجاله) · مندوب التوصيل
   ── لا يتم رفض أو إلغاء أي طلب تلقائياً — يُعلَّق لحين قرار الإدارة:
      1) قبول الرفض (استرداد كامل أو جزئي لمحفظة العميل مع منع التكرار)
      2) رفض طلب الرفض (بدون استرداد — مصادرة المبلغ المدفوع محاسبياً)
      3) إكمال الطلب (استئناف الطلب من حالته السابقة وكأنه لم يُرفض)
      4) إعادة تعيين لمزود / مندوب آخر (عند اعتذار المزود أو المندوب)
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const ACTOR_LABELS = {
    customer: 'العميل',
    provider: 'مزود الخدمة',
    driver: 'مندوب التوصيل',
  };

  const DOMAIN_LABELS = {
    booking: 'حجوزات (فنادق / قاعات / منتجعات)',
    store: 'متاجر محجوز',
    rental: 'متاجر التأجير',
    profession: 'خدمات مهنية',
    delivery: 'توصيل',
  };

  const REASONS = {
    customer: [
      { id: 'changed_plans',     label: 'تغيير الخطط أو الموعد' },
      { id: 'ordered_by_mistake', label: 'تم إرسال الطلب بالخطأ' },
      { id: 'delay_concern',     label: 'تأخر في معالجة أو توصيل الطلب' },
      { id: 'price_issue',       label: 'عدم ملاءمة السعر أو الرسوم' },
      { id: 'found_alternative', label: 'تم إيجاد بديل آخر' },
      { id: 'emergency',         label: 'ظرف طارئ' },
      { id: 'other',             label: 'سبب آخر' },
    ],
    provider_booking: [
      { id: 'booked_same_day',   label: 'الخدمة/الموقع محجوز في نفس اليوم' },
      { id: 'maintenance',       label: 'صيانة أو إغلاق طارئ للموقع' },
      { id: 'tier_unavailable',  label: 'الفئة/الغرفة/القاعة المطلوبة غير متاحة' },
      { id: 'schedule_conflict', label: 'تعارض في المواعيد' },
      { id: 'other',             label: 'سبب آخر' },
    ],
    provider_store: [
      { id: 'out_of_stock',      label: 'نفذ المنتج من المخزون' },
      { id: 'damaged_item',      label: 'المنتج تالف أو غير مطابق للمواصفات' },
      { id: 'closed_hours',      label: 'المتجر خارج أوقات العمل حالياً' },
      { id: 'price_changed',     label: 'تغيّر سعر التوريد / غير متاح مؤقتاً' },
      { id: 'other',             label: 'سبب آخر' },
    ],
    provider_rental: [
      { id: 'rented_same_date',  label: 'القطعة مؤجرة في نفس التاريخ المطلوب' },
      { id: 'in_maintenance',    label: 'المنتج قيد الصيانة أو التنظيف' },
      { id: 'out_of_stock',      label: 'نفذت الكمية المتاحة للتأجير' },
      { id: 'closed_hours',      label: 'المتجر خارج أوقات العمل حالياً' },
      { id: 'other',             label: 'سبب آخر' },
    ],
    provider_profession: [
      { id: 'busy_now',          label: 'مشغول حالياً في عمل آخر' },
      { id: 'out_of_area',       label: 'الموقع خارج نطاق تغطيتي' },
      { id: 'no_parts',          label: 'لا تتوفر قطع الغيار أو المعدات اللازمة' },
      { id: 'unsupported_task',  label: 'العطل/الخدمة خارج نطاق تخصصي' },
      { id: 'other',             label: 'سبب آخر' },
    ],
    driver: [
      { id: 'vehicle_issue',     label: 'عطل في المركبة / الدراجة' },
      { id: 'emergency',         label: 'ظرف شخصي طارئ' },
      { id: 'too_far',           label: 'الموقع بعيد جداً عن منطقتي الحالية' },
      { id: 'traffic_closed',    label: 'ازدحام شديد أو إغلاق طريق' },
      { id: 'oversize',          label: 'حجم أو وزن الطلب لا يناسب المركبة' },
      { id: 'other',             label: 'سبب آخر' },
    ],
  };

  function _esc(s) {
    if (typeof window.escHtml === 'function') return window.escHtml(String(s ?? ''));
    return String(s ?? '')
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function _toast(msg, type = 'info') {
    if (typeof window.toast === 'function') window.toast(msg, type);
  }

  function _fmtNum(n) {
    return Number(n || 0).toLocaleString('ar-YE');
  }

  function _elapsedLabel(isoOrTs) {
    if (!isoOrTs) return '';
    try {
      const ms = isoOrTs.toMillis ? isoOrTs.toMillis()
        : isoOrTs.seconds ? isoOrTs.seconds * 1000
        : new Date(isoOrTs).getTime();
      if (!Number.isFinite(ms)) return '';
      const mins = Math.max(0, Math.floor((Date.now() - ms) / 60000));
      if (mins < 1) return 'الآن';
      if (mins < 60) return `منذ ${mins} د`;
      const hrs = Math.floor(mins / 60);
      return `منذ ${hrs} س ${mins % 60} د`;
    } catch (_) {
      return '';
    }
  }

  function _isSlaBreached(isoOrTs, limitMins = 15) {
    try {
      const ms = isoOrTs?.toMillis ? isoOrTs.toMillis()
        : isoOrTs?.seconds ? isoOrTs.seconds * 1000
        : new Date(isoOrTs).getTime();
      return Number.isFinite(ms) && (Date.now() - ms) >= limitMins * 60000;
    } catch (_) {
      return false;
    }
  }

  function _sendNotif(userId, title, body, orderId, link = 'orders') {
    if (!userId) return;
    if (typeof window.df_sendNotif === 'function') {
      window.df_sendNotif(userId, title, body, orderId, link);
      return;
    }
    try {
      if (typeof db !== 'undefined' && db?.collection) {
        db.collection('user_notifications').add({
          userId,
          uid: userId,
          title,
          body,
          type: 'order',
          icon: '⚖️',
          link,
          data: { orderId },
          read: false,
          createdAt: firebase.firestore.FieldValue.serverTimestamp(),
        }).catch(() => {});
      }
    } catch (_) {}
  }

  function _notifyAdmins(title, body, orderId) {
    const admins = (window.AppData?.users || []).filter(u => ['admin', 'staff'].includes(u.role));
    admins.forEach(a => _sendNotif(a.uid || a.id, title, body, orderId, 'admin'));
  }

  function _detectDomain(order) {
    if (!order) return 'booking';
    if (order.type === 'rental_order' || order.rentalProductId || order.inspectionStoreType === 'rental') return 'rental';
    if (order.type === 'store_order' || (Array.isArray(order.items) && order.items.length > 0) || order.productId) return 'store';
    if (order.isProfession || order.type === 'prof_order' || ['pending_inspection', 'pending_agreement', 'awaiting_payment'].includes(order.status)) return 'profession';
    if (order.type === 'booking_order' || order.requiresDelivery === false) return 'booking';
    return 'booking';
  }

  function _getReasonsFor(actorRole, order) {
    if (actorRole === 'driver') return REASONS.driver;
    if (actorRole === 'customer') return REASONS.customer;
    const dom = _detectDomain(order);
    return REASONS[`provider_${dom}`] || REASONS.provider_booking;
  }

  function _getPaidAmount(order) {
    if (!order) return 0;
    const pm = String(order.paymentMethod || '').toLowerCase();
    const ps = String(order.paymentStatus || '').toLowerCase();
    const VERIFIED_BANK_STATUSES = ['paid', 'deposit_paid', 'inspection_fee_paid', 'inspection_remaining_paid'];
    const isBlockedBank = (
      ['verifying', 'rejected', 'fraud_rejected', 'unpaid'].includes(ps) ||
      order.fraudFlagged === true ||
      (pm === 'bank_transfer' && !order.depositVerified && !VERIFIED_BANK_STATUSES.includes(ps))
    );

    if (order.isInspectionOrder) {
      let paid = 0;
      const initPm = String(order.inspectionFeePaymentMethod || pm).toLowerCase();
      const initVerified = initPm === 'wallet' || order.depositVerified === true || VERIFIED_BANK_STATUSES.includes(ps);
      if (initVerified && ps !== 'rejected' && ps !== 'fraud_rejected' && !order.fraudFlagged) {
        paid += Number(order.inspectionInitialPaid || 0);
      }
      if (order.remainingPaid) {
        const remPm = String(order.remainingPaymentMethod || '').toLowerCase();
        const remOk = remPm !== 'bank_transfer' || order.remainingDepositVerified === true || ps === 'paid';
        if (remOk) paid += Number(order.remainingPaidAmount || 0);
      }
      return paid;
    }

    if (isBlockedBank) return 0;
    if (Number(order.paidAmount) > 0) return Number(order.paidAmount);
    if (pm === 'wallet' || ps === 'paid' || ps === 'inspection_fee_paid' || (pm === 'bank_transfer' && (order.depositVerified === true || VERIFIED_BANK_STATUSES.includes(ps)))) {
      return Number(order.total || order.finalPrice || order.servicePrice || 0);
    }
    return 0;
  }

  function _prevStatusLabel(st) {
    const map = {
      pending: 'معلق',
      pending_admin: 'بانتظار الإدارة',
      pending_provider: 'عند المزود',
      pending_inspection: 'بانتظار المعاينة المهنية',
      pending_agreement: 'بانتظار الاتفاق',
      awaiting_payment: 'بانتظار الدفع',
      accepted: 'مقبول',
      approved: 'مؤكد',
      provider_accepted: 'وافق المزود — بانتظار المندوب',
      driver_accepted: 'مع المندوب',
      going_to_provider: 'المندوب في طريقه للمزود',
      picked_from_provider: 'استلم المندوب الطلب',
      going_to_customer: 'في الطريق للعميل',
      arrived_at_customer: 'وصل المندوب للعميل',
      in_progress: 'قيد التنفيذ',
    };
    return map[st] || st || '—';
  }

  // ── API العامة ───────────────────────────────────────────────────
  window.RejApproval = {
    ACTOR_LABELS,
    DOMAIN_LABELS,
    REASONS,
    detectDomain: _detectDomain,
    getReasons: _getReasonsFor,
    getPaidAmount: _getPaidAmount,

    canCustomerRequestRejection(order) {
      if (!order) return false;
      const blocked = ['cancelled', 'rejected', 'returned', 'completed', 'delivered', 'rejection_pending', 'pending_payment'];
      if (blocked.includes(order.status)) return false;
      if (order.isInspectionOrder && ['inspection_waiting', 'inspection_customer_accepted'].includes(order.status)) return false;
      return true;
    },

    canProviderRequestRejection(order) {
      if (!order) return false;
      return ['pending_provider', 'pending', 'accepted', 'approved'].includes(order.status);
    },

    canDriverRequestRejection(order) {
      if (!order) return false;
      return ['accepted', 'provider_accepted', 'driver_accepted', 'going_to_provider'].includes(order.status);
    },

    renderCustomerCancelButton(order) {
      if (!this.canCustomerRequestRejection(order)) return '';
      return `<button class="btn btn-sm ra-btn-cust-cancel" onclick="RejApproval.openRequestModal('${_esc(order.id)}','customer')">❌ طلب رفض / إلغاء</button>`;
    },

    renderDriverRejectButton(order) {
      if (!this.canDriverRequestRejection(order)) return '';
      return `<button class="btn btn-sm ra-btn-driver-rej" onclick="RejApproval.openRequestModal('${_esc(order.id)}','driver')">🚫 رفض الطلب (مع السبب)</button>`;
    },

    // ── نافذة تقديم طلب الرفض (عميل / مزود / مندوب) ──────────────
    openRequestModal(orderId, actorRole = 'customer') {
      const order = (window.AppData?.orders || []).find(o => o.id === orderId);
      if (!order) { _toast('الطلب غير موجود', 'error'); return; }
      if (order.status === 'rejection_pending') {
        _toast('يوجد طلب رفض معلق بالفعل لهذا الطلب — بانتظار قرار الإدارة', 'warning');
        return;
      }

      const dom = _detectDomain(order);
      const reasons = _getReasonsFor(actorRole, order);
      const actorLbl = ACTOR_LABELS[actorRole] || 'المستخدم';
      const titleIcon = actorRole === 'customer' ? '❌' : actorRole === 'provider' ? '🏪' : '🚗';
      const domainHint = actorRole === 'provider' ? `<div class="ra-domain-pill">مجال الطلب: ${_esc(DOMAIN_LABELS[dom] || dom)}</div>` : '';

      openModal(`
        <div class="modal-header">
          <h2 class="modal-title">${titleIcon} طلب رفض (${actorLbl})</h2>
          <button class="modal-close" onclick="closeModal()">✕</button>
        </div>
        <div class="ra-modal-body">
          <div class="ra-order-chip">
            <div>
              <strong>${order.svcIcon || '🔷'} ${_esc(order.svcName || 'طلب')}</strong>
              <div style="font-size:12px;color:var(--text-muted)">#${_esc(order.orderId || order.id?.slice(-6))}</div>
            </div>
            ${domainHint}
          </div>

          <div class="ra-info-alert">
            ℹ️ <strong>تنبيه مهم:</strong> لن يُلغى الطلب أو يُرفض تلقائياً. سيُعلَّق طلبك ويُرسل مع السبب إلى <strong>إدارة محجوز</strong> للمراجعة واتخاذ القرار المناسب.
          </div>

          <div class="form-group">
            <label class="form-label">اختر سبب الرفض <span style="color:#f43f5e">*</span></label>
            <select class="form-control" id="ra-reason-sel"
                    onchange="document.getElementById('ra-other-wrap').style.display=this.value==='other'?'block':'none'">
              <option value="">-- اختر السبب المناسب --</option>
              ${reasons.map(r => `<option value="${_esc(r.id)}">${_esc(r.label)}</option>`).join('')}
            </select>
          </div>

          <div class="form-group" id="ra-other-wrap" style="display:none">
            <label class="form-label">اكتب سبب الرفض بالتفصيل <span style="color:#f43f5e">*</span></label>
            <textarea class="form-control" id="ra-other-text" rows="2" placeholder="وضّح السبب بدقة للإدارة..."></textarea>
          </div>

          <div class="form-group">
            <label class="form-label">ملاحظة إضافية للإدارة (اختياري)</label>
            <textarea class="form-control" id="ra-note" rows="2" placeholder="أي توضيح يساعد الإدارة في المراجعة والمحاسبة..."></textarea>
          </div>

          <button class="btn btn-danger btn-block btn-lg" onclick="RejApproval.submitRequest('${_esc(orderId)}','${_esc(actorRole)}')">
            📤 إرسال طلب الرفض بانتظار موافقة الإدارة
          </button>
        </div>
      `);
    },

    async submitRequest(orderId, actorRole = 'customer') {
      const order = (window.AppData?.orders || []).find(o => o.id === orderId);
      if (!order) { _toast('الطلب غير موجود', 'error'); return; }

      const selVal = document.getElementById('ra-reason-sel')?.value || '';
      if (!selVal) { _toast('يرجى اختيار سبب الرفض', 'error'); return; }

      const reasons = _getReasonsFor(actorRole, order);
      let reasonLabel = reasons.find(r => r.id === selVal)?.label || selVal;
      if (selVal === 'other') {
        const custom = (document.getElementById('ra-other-text')?.value || '').trim();
        if (!custom) { _toast('يرجى كتابة سبب الرفض بالتفصيل', 'error'); return; }
        reasonLabel = custom;
      }

      const note = (document.getElementById('ra-note')?.value || '').trim();
      const user = window.State?.currentUser || {};
      const dom = _detectDomain(order);
      const actorLbl = ACTOR_LABELS[actorRole] || 'المستخدم';
      const nowIso = new Date().toISOString();
      const prevStatus = order.status === 'rejection_pending' ? (order.previousStatus || 'pending') : order.status;

      const reqObj = {
        requestedByRole: actorRole,
        requestedByUid: user.uid || user.id || '',
        requestedByName: user.name || actorLbl,
        domain: actorRole === 'driver' ? 'delivery' : dom,
        reasonId: selVal,
        reasonLabel,
        note,
        previousStatus: prevStatus,
        requestedAt: nowIso,
      };

      const history = Array.isArray(order.rejectionHistory) ? [...order.rejectionHistory] : [];
      history.push({ kind: 'request', ...reqObj });

      const upd = {
        status: 'rejection_pending',
        previousStatus: prevStatus,
        rejectionRequest: reqObj,
        rejectionOutcome: 'pending_review',
        rejectionHistory: history,
        updatedAt: new Date(),
      };

      if (typeof window.showLoader === 'function') window.showLoader('جاري إرسال طلب الرفض للإدارة...');
      try {
        await window.fsUpdate('orders', orderId, upd);
        Object.assign(order, upd);

        const ref = `#${order.orderId || orderId.slice(-6)}`;
        const adminTitle = `⚖️ طلب رفض معلّق من ${actorLbl}`;
        const adminBody = `${ref} (${order.svcName || ''}) — السبب: ${reasonLabel}${note ? ' · ' + note : ''}`;
        _notifyAdmins(adminTitle, adminBody, orderId);

        if (actorRole === 'customer' && order.customerId) {
          _sendNotif(order.customerId, '⏳ بانتظار موافقة الإدارة على طلبك', `تم إرسال طلب رفض الطلب ${ref} (${reasonLabel}) بانتظار مراجعة وقرار الإدارة.`, orderId, 'orders');
        }
        if (actorRole !== 'customer' && order.customerId) {
          _sendNotif(order.customerId, '⏳ جاري مراجعة طلبك من الإدارة', `يقوم فريق محجوز بمراجعة تحديث على طلبك ${ref} وسيتم إشعارك بالقرار فوراً.`, orderId, 'orders');
        }

        if (typeof window.closeModal === 'function') window.closeModal();
        _toast('⏳ تم إرسال طلب الرفض — بانتظار موافقة الإدارة', 'warning');
        if (typeof window.render === 'function') await window.render();
      } catch (err) {
        console.error('[RejApproval] submitRequest error:', err);
        _toast('تعذّر إرسال طلب الرفض، حاول مجدداً', 'error');
      } finally {
        if (typeof window.hideLoader === 'function') window.hideLoader();
      }
    },

    // ── نافذة قرار الإدارة (قبول+استرداد / رفض+مصادرة / إكمال / إعادة تعيين) ──
    openAdminDecisionModal(orderId) {
      const order = (window.AppData?.orders || []).find(o => o.id === orderId);
      if (!order) { _toast('الطلب غير موجود', 'error'); return; }
      const req = order.rejectionRequest || {};
      const actorLbl = ACTOR_LABELS[req.requestedByRole] || '—';
      const domLbl = DOMAIN_LABELS[req.domain] || req.domain || '—';
      const paidAmt = _getPaidAmount(order);
      const waitTxt = _elapsedLabel(req.requestedAt);
      const breached = _isSlaBreached(req.requestedAt);
      const isProvOrDriver = req.requestedByRole === 'provider' || req.requestedByRole === 'driver';
      const refundAlreadyDone = Boolean(order.rejectionDecision?.refundProcessed || order.refundCompleted);

      openModal(`
        <div class="modal-header">
          <h2 class="modal-title">⚖️ قرار الإدارة حول طلب الرفض</h2>
          <button class="modal-close" onclick="closeModal()">✕</button>
        </div>
        <div class="ra-modal-body">
          <div class="ra-decision-summary">
            <div class="ra-ds-row">
              <span>رقم الطلب والخدمة</span>
              <strong>#${_esc(order.orderId || order.id?.slice(-6))} · ${_esc(order.svcName || '—')}</strong>
            </div>
            <div class="ra-ds-row">
              <span>الجهة الرافضة</span>
              <strong>${_esc(actorLbl)}: ${_esc(req.requestedByName || '—')} <span class="ra-domain-pill">${_esc(domLbl)}</span></strong>
            </div>
            <div class="ra-ds-row">
              <span>سبب الرفض المختار</span>
              <strong style="color:#f87171">${_esc(req.reasonLabel || '—')}</strong>
            </div>
            ${req.note ? `<div class="ra-ds-row"><span>ملاحظة</span><span>${_esc(req.note)}</span></div>` : ''}
            <div class="ra-ds-row">
              <span>الحالة قبل الرفض</span>
              <strong>${_esc(_prevStatusLabel(order.previousStatus || req.previousStatus))}</strong>
            </div>
            <div class="ra-ds-row">
              <span>زمن الانتظار</span>
              <span class="${breached ? 'ra-sla-late' : 'ra-sla-ok'}">${_esc(waitTxt || '—')}${breached ? ' ⚠️ تجاوز 15 دقيقة' : ''}</span>
            </div>
            <div class="ra-ds-row">
              <span>المبلغ المدفوع القابل للمراجعة</span>
              <strong style="color:#10b981;font-size:15px">${_fmtNum(paidAmt)} ريال (${_esc(order.paymentMethod || '—')})</strong>
            </div>
          </div>

          ${isProvOrDriver ? `
            <div class="ra-fair-tip">
              💡 <strong>توصية اقتصادية:</strong> بما أن طلب الرفض صادر من <strong>${_esc(actorLbl)}</strong> وليس من العميل، يُفضَّل <strong>إعادة تعيين ${req.requestedByRole === 'driver' ? 'مندوب آخر' : 'مزود آخر'}</strong> للحفاظ على البيعة، أو <strong>قبول الرفض وإرجاع كامل المبلغ للعميل</strong>.
            </div>
          ` : ''}

          ${refundAlreadyDone ? `
            <div class="ra-info-alert" style="border-color:rgba(16,185,129,0.4);color:#34d399">
              ✅ تم تنفيذ استرداد مالي لهذا الطلب مسبقاً — لن يتكرر الاسترداد تلقائياً حمايةً للمحفظة.
            </div>
          ` : ''}

          <div class="form-group">
            <label class="form-label">💰 مبلغ الاسترداد عند اختيار «قبول الرفض» (كامل أو جزئي من 0 إلى ${_fmtNum(paidAmt)} ريال)</label>
            <input type="number" class="form-control" id="ra-refund-amt"
                   min="0" max="${paidAmt}" value="${paidAmt}"
                   oninput="RejApproval.updatePreview(${paidAmt})" />
            <div id="ra-refund-preview" class="ra-refund-preview">
              المسترد لمحفظة العميل: <strong style="color:#10b981">${_fmtNum(paidAmt)} ريال</strong> · المحتفظ به كإيراد/رسوم: <strong style="color:#f59e0b">0 ريال</strong>
            </div>
          </div>

          <div class="form-group">
            <label class="form-label">📝 ملاحظة الإدارة (تُحفظ في سجل المحاسبة وتظهر في تفاصيل الطلب)</label>
            <textarea class="form-control" id="ra-admin-note" rows="2" placeholder="سبب القرار الإداري لتوضيحه في مراجعة الحسابات..."></textarea>
          </div>

          <div class="ra-decision-grid">
            <button type="button" class="btn btn-success ra-dec-btn" onclick="RejApproval.applyDecision('${_esc(orderId)}','approved_refund')">
              <span class="ra-dec-title">✅ قبول الرفض</span>
              <span class="ra-dec-sub">يُغلق الطلب ويُردّ المبلغ لمحفظة العميل تلقائياً</span>
            </button>

            <button type="button" class="btn btn-danger ra-dec-btn" onclick="RejApproval.applyDecision('${_esc(orderId)}','denied_forfeit')">
              <span class="ra-dec-title">🚫 رفض الطلب (بدون استرداد)</span>
              <span class="ra-dec-sub">يرفض طلب الرفض ولا يعود المبلغ للعميل (مصادرة محاسبية)</span>
            </button>

            <button type="button" class="btn btn-primary ra-dec-btn" onclick="RejApproval.applyDecision('${_esc(orderId)}','denied_continue')">
              <span class="ra-dec-title">▶️ إكمال الطلب</span>
              <span class="ra-dec-sub">يرفض طلب الرفض وتُستكمل الإجراءات وكأنه لم يُرفض</span>
            </button>

            ${isProvOrDriver ? `
            <button type="button" class="btn ra-dec-btn ra-btn-reassign" onclick="RejApproval.applyDecision('${_esc(orderId)}','reassigned')">
              <span class="ra-dec-title">🔄 إعادة التعيين</span>
              <span class="ra-dec-sub">${req.requestedByRole === 'driver' ? 'تحرير الطلب لتعيين مندوب توصيل آخر' : 'إعادة الطلب لمراجعة/تحويل لمزود آخر'}</span>
            </button>
            ` : ''}
          </div>
        </div>
      `, 'large');
    },

    updatePreview(paidAmt) {
      const inp = document.getElementById('ra-refund-amt');
      const box = document.getElementById('ra-refund-preview');
      if (!inp || !box) return;
      const val = Math.min(paidAmt, Math.max(0, Number(inp.value) || 0));
      const kept = Math.max(0, paidAmt - val);
      box.innerHTML = `المسترد لمحفظة العميل: <strong style="color:#10b981">${_fmtNum(val)} ريال</strong> · المحتفظ به كإيراد/رسوم: <strong style="color:#f59e0b">${_fmtNum(kept)} ريال</strong>`;
    },

    async applyDecision(orderId, action) {
      const order = (window.AppData?.orders || []).find(o => o.id === orderId);
      if (!order) { _toast('الطلب غير موجود', 'error'); return; }
      const req = order.rejectionRequest || {};
      const actorRole = req.requestedByRole || 'customer';
      const actorLbl = ACTOR_LABELS[actorRole] || 'الجهة';
      const adminUser = window.State?.currentUser || {};
      const adminNote = (document.getElementById('ra-admin-note')?.value || '').trim();
      const paidAmt = _getPaidAmount(order);
      const refundAlreadyDone = Boolean(order.rejectionDecision?.refundProcessed || order.refundCompleted);

      let refundAmount = 0;
      let forfeitedAmount = 0;
      let outcome = action;
      let nextStatus = order.previousStatus || req.previousStatus || 'accepted';
      let accountingStatus = 'pending';
      let actionLabel = '';
      let shouldArchive = false;

      if (action === 'approved_refund') {
        const rawInput = Number(document.getElementById('ra-refund-amt')?.value);
        refundAmount = Number.isFinite(rawInput) ? Math.min(paidAmt, Math.max(0, rawInput)) : paidAmt;
        forfeitedAmount = Math.max(0, paidAmt - refundAmount);
        outcome = (paidAmt > 0 && refundAmount > 0 && refundAmount < paidAmt) ? 'approved_partial_refund' : 'approved_refund';
        nextStatus = 'cancelled';
        accountingStatus = refundAmount > 0 ? (forfeitedAmount > 0 ? 'partial_refund' : 'full_refund') : 'cancelled_no_payment';
        actionLabel = outcome === 'approved_partial_refund'
          ? `قبلت الإدارة رفض ${actorLbl} (استرداد جزئي ${_fmtNum(refundAmount)} ر)`
          : `رفض ${actorLbl} الطلب — قبلت الإدارة الرفض (استرداد ${_fmtNum(refundAmount)} ر)`;
        shouldArchive = true;
      } else if (action === 'denied_forfeit') {
        refundAmount = 0;
        forfeitedAmount = paidAmt;
        outcome = 'denied_forfeit';
        nextStatus = 'cancelled';
        accountingStatus = 'forfeited_no_refund';
        actionLabel = `مرفوض طلب الرفض — بدون استرداد (مصادر ${_fmtNum(forfeitedAmount)} ر)`;
        shouldArchive = true;
      } else if (action === 'denied_continue') {
        refundAmount = 0;
        forfeitedAmount = 0;
        outcome = 'denied_continue';
        nextStatus = order.previousStatus || req.previousStatus || 'accepted';
        accountingStatus = 'continued_normal';
        actionLabel = `رُفض طلب رفض ${actorLbl} — وأكملت الإدارة الطلب`;
      } else if (action === 'reassigned') {
        refundAmount = 0;
        forfeitedAmount = 0;
        outcome = 'reassigned';
        nextStatus = actorRole === 'driver' ? 'provider_accepted' : 'pending_admin';
        accountingStatus = 'reassigned_active';
        actionLabel = `تمت إعادة التعيين بعد اعتذار ${actorLbl}`;
      } else {
        return;
      }

      const decisionObj = {
        action: outcome,
        actionLabel,
        requestedByRole: actorRole,
        requestedByUid: req.requestedByUid || '',
        reasonLabel: req.reasonLabel || '',
        paidAmount: paidAmt,
        refundAmount,
        forfeitedAmount,
        accountingStatus,
        refundProcessed: refundAlreadyDone || (action === 'approved_refund' && refundAmount > 0),
        adminNote,
        decidedByUid: adminUser.uid || adminUser.id || 'admin',
        decidedByName: adminUser.name || 'الإدارة',
        decidedAt: new Date().toISOString(),
      };

      const history = Array.isArray(order.rejectionHistory) ? [...order.rejectionHistory] : [];
      history.push({ kind: 'decision', ...decisionObj });

      if (typeof window.showLoader === 'function') window.showLoader('جاري تطبيق قرار الإدارة...');
      try {
        // تنفيذ الاسترداد مرة واحدة فقط (حماية من التكرار)
        if (action === 'approved_refund' && refundAmount > 0 && !refundAlreadyDone && order.customerId && typeof window.creditWallet === 'function') {
          await window.creditWallet(
            order.customerId,
            refundAmount,
            `استرداد قرار الإدارة على رفض طلب #${order.orderId || orderId.slice(-6)}${forfeitedAmount > 0 ? ' (استرداد جزئي)' : ''}`
          );
        }

        const updatePayload = {
          status: nextStatus,
          rejectionOutcome: outcome,
          rejectionDecision: decisionObj,
          rejectionHistory: history,
          refundAmount,
          forfeitedAmount,
          refundCompleted: decisionObj.refundProcessed,
          noRefundForfeited: action === 'denied_forfeit',
          updatedAt: new Date(),
        };

        if (action === 'reassigned') {
          if (actorRole === 'driver') {
            updatePayload.driverId = null;
            updatePayload.driverName = null;
            updatePayload.assignedDriverId = null;
          } else if (actorRole === 'provider') {
            updatePayload.vendorId = null;
            updatePayload.providerUid = null;
            updatePayload.vendorName = '';
            updatePayload.providerName = '';
          }
        }

        Object.assign(order, updatePayload);
        if (shouldArchive && typeof window.ph53_archiveOrder === 'function') {
          await window.ph53_archiveOrder(orderId, 'cancelled');
        } else {
          await window.fsUpdate('orders', orderId, updatePayload);
        }

        // إشعارات فورية لجميع الأطراف
        const ref = `#${order.orderId || orderId.slice(-6)}`;
        if (order.customerId) {
          if (action === 'approved_refund') {
            _sendNotif(order.customerId, '✅ تم قبول طلب الرفض واسترداد المبلغ', `طلب ${ref}: تم قبول الرفض وإرجاع ${_fmtNum(refundAmount)} ريال إلى محفظتك.${adminNote ? ' (' + adminNote + ')' : ''}`, orderId, 'orders');
          } else if (action === 'denied_forfeit') {
            _sendNotif(order.customerId, '🚫 تم رفض طلب الرفض (دون استرداد)', `طلب ${ref}: قررت الإدارة رفض طلب الرفض وعدم إرجاع المبلغ المدفوع.${adminNote ? ' (' + adminNote + ')' : ''}`, orderId, 'orders');
          } else if (action === 'denied_continue') {
            _sendNotif(order.customerId, '▶️ استمرار تنفيذ طلبك', `طلب ${ref}: رفضت الإدارة طلب الرفض وسيتم إكمال إجراءات الطلب بشكل طبيعي.`, orderId, 'orders');
          } else if (action === 'reassigned') {
            _sendNotif(order.customerId, '🔄 جاري تعيين بديل لطلبك', `طلب ${ref}: تم تحويل طلبك لمزود/مندوب آخر لإكماله بأسرع وقت.`, orderId, 'orders');
          }
        }
        if (req.requestedByUid && req.requestedByUid !== order.customerId) {
          const link = actorRole === 'driver' ? 'driver' : 'vendor';
          _sendNotif(req.requestedByUid, `⚖️ قرار الإدارة حول رفض الطلب ${ref}`, `${actionLabel}${adminNote ? ' — ' + adminNote : ''}`, orderId, link);
        }

        if (typeof window.closeModal === 'function') window.closeModal();
        _toast(`✅ تم اعتماد القرار: ${actionLabel}`, 'success');
        if (typeof window.render === 'function') await window.render();

        if (action === 'reassigned' && actorRole === 'driver' && typeof window.adminAssignDriver === 'function') {
          setTimeout(() => window.adminAssignDriver(orderId), 250);
        }
      } catch (err) {
        console.error('[RejApproval] applyDecision error:', err);
        _toast('حدث خطأ أثناء تطبيق القرار', 'error');
      } finally {
        if (typeof window.hideLoader === 'function') window.hideLoader();
      }
    },

    // ── شارة حالة واضحة للإدارة في جدول/بطاقات الطلبات ────────────
    renderOutcomeBadge(order) {
      if (!order) return '';
      if (order.status === 'rejection_pending') {
        const req = order.rejectionRequest || {};
        const actorLbl = ACTOR_LABELS[req.requestedByRole] || 'جهة';
        const wait = _elapsedLabel(req.requestedAt);
        const late = _isSlaBreached(req.requestedAt);
        return `<div class="ra-table-badge ra-tb-pending ${late ? 'is-late' : ''}">⏳ طلب رفض معلق من ${actorLbl}${wait ? ' · ' + wait : ''}</div>`;
      }
      const oc = order.rejectionOutcome || order.rejectionDecision?.action;
      if (!oc || oc === 'pending_review') return '';
      const d = order.rejectionDecision || {};
      const actorLbl = ACTOR_LABELS[d.requestedByRole || order.rejectionRequest?.requestedByRole] || 'العميل';

      if (oc === 'approved_refund') {
        return `<div class="ra-table-badge ra-tb-refund">✅ رفض ${actorLbl} — قبلت الإدارة الرفض (استُرد ${_fmtNum(d.refundAmount)} ر)</div>`;
      }
      if (oc === 'approved_partial_refund') {
        return `<div class="ra-table-badge ra-tb-partial">⚖️ رفض ${actorLbl} — استرداد جزئي ${_fmtNum(d.refundAmount)} ر / مصادر ${_fmtNum(d.forfeitedAmount)} ر</div>`;
      }
      if (oc === 'denied_forfeit') {
        return `<div class="ra-table-badge ra-tb-forfeit">🚫 مرفوض طلب الرفض (مصادر ${_fmtNum(d.forfeitedAmount)} ر)</div>`;
      }
      if (oc === 'denied_continue') {
        return `<div class="ra-table-badge ra-tb-continue">▶️ رُفض طلب الرفض — وأكملت الإدارة الطلب</div>`;
      }
      if (oc === 'reassigned') {
        return `<div class="ra-table-badge ra-tb-reassign">🔄 أُعيد التعيين بعد رفض ${actorLbl}</div>`;
      }
      return '';
    },

    // ── بطاقة التفاصيل المحاسبية داخل نافذة تفاصيل الطلب ────────────
    renderOrderDetailsBlock(order) {
      if (!order || (!order.rejectionRequest && !order.rejectionDecision)) return '';
      const req = order.rejectionRequest || {};
      const dec = order.rejectionDecision || null;
      const actorLbl = ACTOR_LABELS[req.requestedByRole] || '—';
      const isAdminOrStaff = ['admin', 'staff'].includes(window.State?.currentUser?.role || '');

      return `
        <div class="ra-detail-card">
          <div class="ra-detail-head">⚖️ سجل طلب الرفض والمراجعة المحاسبية</div>
          ${req.reasonLabel ? `
            <div class="ra-ds-row"><span>الجهة الرافضة</span><strong>${_esc(actorLbl)}: ${_esc(req.requestedByName || '—')}</strong></div>
            <div class="ra-ds-row"><span>السبب</span><strong style="color:#f87171">${_esc(req.reasonLabel)}</strong></div>
            ${req.note ? `<div class="ra-ds-row"><span>ملاحظة مقدم الطلب</span><span>${_esc(req.note)}</span></div>` : ''}
          ` : ''}
          ${dec ? `
            <div class="ra-ds-row"><span>قرار الإدارة</span><strong>${_esc(dec.actionLabel || dec.action)}</strong></div>
            <div class="ra-ds-row"><span>المدير / الموظف</span><span>${_esc(dec.decidedByName || 'الإدارة')}</span></div>
            <div class="ra-ds-row"><span>الحالة المحاسبية</span><span>مسترد: <strong style="color:#10b981">${_fmtNum(dec.refundAmount)} ر</strong> · مصادر: <strong style="color:#f59e0b">${_fmtNum(dec.forfeitedAmount)} ر</strong></span></div>
            ${dec.adminNote ? `<div class="ra-ds-row"><span>ملاحظة الإدارة</span><span>${_esc(dec.adminNote)}</span></div>` : ''}
          ` : (order.status === 'rejection_pending' && isAdminOrStaff ? `
            <button type="button" class="btn btn-primary btn-block" style="margin-top:10px" onclick="closeModal();RejApproval.openAdminDecisionModal('${_esc(order.id)}')">
              ⚖️ اتخاذ قرار الإدارة الآن (قبول / رفض / إكمال)
            </button>
          ` : '')}
        </div>
      `;
    },

    getPaidAmount: _getPaidAmount,

    // ── ملخص محاسبي علوي لتبويب «طلبات الرفض» في لوحة الإدارة ───────
    renderAccountingKpis(orders = []) {
      const pending = orders.filter(o => o.status === 'rejection_pending').length;
      let totalRefunded = 0;
      let totalForfeited = 0;
      let continuedCount = 0;
      orders.forEach(o => {
        const d = o.rejectionDecision;
        if (!d) return;
        totalRefunded += Number(d.refundAmount || 0);
        totalForfeited += Number(d.forfeitedAmount || 0);
        if (d.action === 'denied_continue') continuedCount++;
      });
      return `
        <div class="ra-kpi-strip">
          <div class="ra-kpi-card is-pending">
            <div class="ra-kpi-num">${pending}</div>
            <div class="ra-kpi-lbl">⏳ طلبات رفض معلقة</div>
          </div>
          <div class="ra-kpi-card is-refund">
            <div class="ra-kpi-num">${_fmtNum(totalRefunded)} ر</div>
            <div class="ra-kpi-lbl">✅ إجمالي المسترد للعملاء</div>
          </div>
          <div class="ra-kpi-card is-forfeit">
            <div class="ra-kpi-num">${_fmtNum(totalForfeited)} ر</div>
            <div class="ra-kpi-lbl">🚫 إجمالي المصادر (بدون استرداد)</div>
          </div>
          <div class="ra-kpi-card is-continue">
            <div class="ra-kpi-num">${continuedCount}</div>
            <div class="ra-kpi-lbl">▶️ طلبات استُكملت بعد رفضها</div>
          </div>
        </div>
      `;
    },
  };

  console.log('[RejApproval] نظام مراجعة واعتماد طلبات الرفض والمحاسبة جاهز ⚖️');
})();
