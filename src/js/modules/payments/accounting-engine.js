/* ═══════════════════════════════════════════════════════════════════════
   MAHJOOZ — AUTOMATED ACCOUNTING, SETTLEMENT & LEDGER ENGINE
   النظام المحاسبي المتكامل: تسوية الطلبات، عُهد الكاش (COD)، طلبات السحب،
   دفتر الضرائب والمصروفات التشغيلية، وقيود اليومية العامة
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const REALIZED_STATUSES = new Set([
    'completed', 'delivered', 'received_by_customer', 'inspection_accepted_paid'
  ]);
  const SETTLEABLE_STATUSES = new Set([
    ...REALIZED_STATUSES, 'returned'
  ]);

  function _esc(str) {
    if (typeof window.escHtml === 'function') return window.escHtml(str);
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function _escAttr(str) {
    if (typeof window.escAttr === 'function') return window.escAttr(str);
    return _esc(str).replace(/'/g, '&#39;');
  }
  function _toast(msg, type) {
    if (typeof window.toast === 'function') window.toast(msg, type);
  }
  function _round2(n) {
    return Math.round((Number(n) || 0) * 100) / 100;
  }

  /**
   * تفكيك الطلب إلى بنوده المحاسبية الدقيقة:
   * - يفصل رسوم الدفع عند الاستلام (codFee) والضريبة (taxAmount) وأجر التوصيل (deliveryFee)
   *   عن صافي قاعدة عمولة المزود (serviceGross)
   * - يُعزي خصم الكوبون بوضوح (platform = مصروف تسويقي على المنصة ولا ينتقص من حصة المزود ما لم يُنص خلاف ذلك)
   */
  function computeOrderBreakdown(order) {
    const rawSt = String(order?.status || 'pending').toLowerCase();
    const archReason = String(order?.archiveReason || '').toLowerCase();
    const status = (!SETTLEABLE_STATUSES.has(rawSt) && SETTLEABLE_STATUSES.has(archReason)) ? archReason : rawSt;
    const isRealized = REALIZED_STATUSES.has(status);
    const isReturned = status === 'returned';
    const isSettleable = isRealized || isReturned;

    const gross = Number(order?.total ?? order?.finalPrice ?? order?.servicePrice ?? 0) || 0;
    const taxAmount = Number(order?.taxAmount || 0) || 0;
    const codFee = Number(order?.codFee || 0) || 0;
    const couponDiscount = Number(order?.couponDiscount || 0) || 0;
    const couponAttribution = order?.couponAttribution || (couponDiscount > 0 ? 'platform' : '');
    const deliveryFee = order?.deliveryType === 'pickup'
      ? 0
      : (Number(order?.deliveryFee ?? order?.driverFee ?? (order?.isInspectionOrder ? order?.inspectionInitialPaid : 0)) || 0);

    const rawServiceBase = Number(
      order?.servicePrice ??
      order?.productPrice ??
      Math.max(0, gross + (couponAttribution === 'platform' ? couponDiscount : 0) - deliveryFee - taxAmount - codFee)
    ) || 0;
    const vendorId = order?.vendorId || order?.providerUid || order?.providerId || null;
    const driverId = order?.deliveryType === 'pickup' ? null : (order?.driverId || order?.assignedDriverId || null);

    const vRate = order?.platformCommissionRate != null
      ? Number(order.platformCommissionRate)
      : (Number(window.AppData?.platformSettings?.vendorCommissionPercent ?? 10) / 100);
    const dRate = Number(window.AppData?.platformSettings?.driverCommissionPercent ?? 5) / 100;

    const vendorCommissionBase = couponAttribution === 'vendor'
      ? Math.max(0, rawServiceBase - couponDiscount)
      : rawServiceBase;

    const vendorCommission = isRealized && vendorId ? _round2(vendorCommissionBase * vRate) : 0;
    const vendorNetPayable = isRealized && vendorId ? Math.max(0, _round2(vendorCommissionBase - vendorCommission)) : 0;

    const driverEligible = (isRealized || (isReturned && deliveryFee > 0)) && !!driverId;
    const driverCommission = driverEligible ? _round2(deliveryFee * dRate) : 0;
    const driverNetPayable = driverEligible ? Math.max(0, _round2(deliveryFee - driverCommission)) : 0;

    const pm = String(order?.paymentMethod || order?.paymentType || '').toLowerCase();
    const isCod = pm === 'cod' || pm === 'cod_handover';
    const cashCollectedByDriver = (isCod && isRealized && driverId) ? _round2(gross) : 0;
    const codLiabilityDelta = (isCod && isRealized && driverId)
      ? _round2(cashCollectedByDriver - driverNetPayable)
      : 0;

    const marketingExpense = (isRealized && couponAttribution === 'platform') ? _round2(couponDiscount) : 0;
    const platformGrossComm = _round2(vendorCommission + driverCommission + codFee);
    const platformNetOperating = _round2(platformGrossComm - marketingExpense);

    return {
      status,
      isRealized,
      isReturned,
      isSettleable,
      isCod,
      vendorId,
      driverId,
      gross,
      servicePrice: rawServiceBase,
      deliveryFee,
      taxAmount,
      codFee,
      couponDiscount,
      couponAttribution,
      vendorCommission,
      vendorNetPayable,
      driverCommission,
      driverNetPayable,
      cashCollectedByDriver,
      codLiabilityDelta,
      marketingExpense,
      platformNetOperating,
    };
  }

  function _canMutateArbitraryWallets() {
    const role = window.State?.currentUser?.role || '';
    if (role === 'admin') return true;
    if (role === 'staff' && typeof window.userHasPerm === 'function') {
      return !!window.userHasPerm(window.State.currentUser, 'adjust_wallets');
    }
    return false;
  }

  async function _upsertOrderSettlementFlag(orderId, patch) {
    for (const col of ['orders', 'archivedOrders']) {
      if (window.db?.collection) {
        try {
          const ref = window.db.collection(col).doc(orderId);
          const snap = await ref.get();
          if (snap.exists) await ref.update(patch);
        } catch (_) {}
      }
    }
    const localOrd = (window.AppData?.orders || []).find(o => o.id === orderId)
      || (window.AppData?.archivedOrders || []).find(o => o.id === orderId);
    if (localOrd) Object.assign(localOrd, patch);
  }

  /**
   * تسوية الطلب محاسبياً فور اكتماله أو إرجاعه (Idempotent — لا يتكرر القيد أبداً)
   * - إذا كان المستخدم إدارياً (أو يملك صلاحية المحافظ): تُرحَّل الأرباح وعُهد الكاش لحظياً عبر Transaction
   * - إذا كان المندوب أو المزود هو من أنهى الطلب: يُسجَّل القيد بحالة awaiting_settlement لتسويته ذرياً دون خرق صلاحيات Firestore
   */
  async function settleCompletedOrder(orderInput, forcedStatus) {
    const order = typeof orderInput === 'string'
      ? ((window.AppData?.orders || []).find(o => o.id === orderInput) ||
         (window.AppData?.archivedOrders || []).find(o => o.id === orderInput) ||
         await window.fsGet?.('orders', orderInput) ||
         await window.fsGet?.('archivedOrders', orderInput))
      : orderInput;

    if (!order || !order.id) return { settled: false, reason: 'order_not_found' };
    const effective = forcedStatus ? { ...order, status: forcedStatus } : order;
    const bd = computeOrderBreakdown(effective);
    if (!bd.isSettleable) return { settled: false, reason: 'status_not_settleable' };
    if (order.accountingSettled === true) return { settled: false, reason: 'already_settled' };

    const nowIso = new Date().toISOString();
    const orderLabel = order.orderId || order.id;

    // مسار الشريك غير الإداري: تسجيل طلب تسوية مبدئي آمن في ledger_entries لتنفيذه ذرياً عند الإدارة
    if (!_canMutateArbitraryWallets()) {
      const pendingPatch = {
        settlementStatus: 'awaiting_settlement',
        settlementBreakdown: bd,
        settlementQueuedAt: nowIso
      };
      await _upsertOrderSettlementFlag(order.id, pendingPatch);
      const ledgerId = 'settle_' + order.id;
      try {
        await window.fsSet?.('ledger_entries', ledgerId, {
          ...bd,
          entryType: 'order_settlement',
          orderStatus: bd.status,
          status: 'awaiting_settlement',
          orderId: order.id,
          orderNum: orderLabel,
          vendorId: bd.vendorId || '',
          driverId: bd.driverId || '',
          isCod: bd.isCod,
          createdAt: nowIso
        });
      } catch (_) {}
      return { settled: false, queued: true, breakdown: bd };
    }

    // مسار الإدارة / الصلاحيات المالية: تنفيذ Transaction ذري بالكامل
    const ledgerId = 'settle_' + order.id;
    const ledgerRef = window.db?.collection ? window.db.collection('ledger_entries').doc(ledgerId) : null;

    if (window.db && typeof window.db.runTransaction === 'function' && ledgerRef) {
      let already = false;
      await window.db.runTransaction(async tx => {
        const lSnap = await tx.get(ledgerRef);
        if (lSnap.exists && lSnap.data().status === 'settled') {
          already = true;
          return;
        }

        // قراءة المحافظ المطلوبة أولاً (شرط Firestore Transactions: كل Reads قبل Writes)
        const wRefs = {};
        const wSnaps = {};
        if (bd.vendorId && bd.vendorNetPayable > 0) {
          wRefs.vendor = window.db.collection('wallets').doc(bd.vendorId);
          wSnaps.vendor = await tx.get(wRefs.vendor);
        }
        if (bd.driverId && (bd.driverNetPayable > 0 || bd.codLiabilityDelta !== 0)) {
          wRefs.driver = window.db.collection('wallets').doc(bd.driverId);
          wSnaps.driver = await tx.get(wRefs.driver);
        }

        // 1. ترحيل صافي المزود لمحفظته (عند الاكتمال)
        if (bd.vendorId && bd.vendorNetPayable > 0 && wRefs.vendor) {
          const vCur = wSnaps.vendor.exists ? Number(wSnaps.vendor.data().balance || 0) : 0;
          const vNext = _round2(vCur + bd.vendorNetPayable);
          tx.set(wRefs.vendor, { balance: vNext, uid: bd.vendorId, updatedAt: nowIso }, { merge: true });
          const vTxRef = window.db.collection('transactions').doc();
          tx.set(vTxRef, {
            uid: bd.vendorId,
            type: 'credit',
            amount: bd.vendorNetPayable,
            balanceBefore: vCur,
            balanceAfter: vNext,
            note: `صافي مستحق طلب #${orderLabel} (بعد عمولة ${bd.vendorCommission} ر)`,
            orderId: orderLabel,
            createdAt: nowIso
          });
        }

        // 2. ترحيل حصة المندوب + عهدة COD
        if (bd.driverId && wRefs.driver) {
          const dData = wSnaps.driver.exists ? wSnaps.driver.data() : {};
          const dCurBal = Number(dData.balance || 0);
          const dCurCod = Number(dData.codOwed || 0);

          if (!bd.isCod && bd.driverNetPayable > 0) {
            const dNextBal = _round2(dCurBal + bd.driverNetPayable);
            tx.set(wRefs.driver, { balance: dNextBal, uid: bd.driverId, updatedAt: nowIso }, { merge: true });
            const dTxRef = window.db.collection('transactions').doc();
            tx.set(dTxRef, {
              uid: bd.driverId,
              type: 'credit',
              amount: bd.driverNetPayable,
              balanceBefore: dCurBal,
              balanceAfter: dNextBal,
              note: `أجر توصيل طلب #${orderLabel} (بعد عمولة ${bd.driverCommission} ر)`,
              orderId: orderLabel,
              createdAt: nowIso
            });
          } else if (bd.isCod && (bd.codLiabilityDelta !== 0 || bd.driverNetPayable > 0)) {
            // في الدفع عند الاستلام: المندوب يقبض الإجمالي كاش وتُطرح أجرته الصافية تلقائياً لتبقى صافي العهدة الواجب توريدها للمنصة
            const nextCod = Math.max(0, _round2(dCurCod + bd.codLiabilityDelta));
            const bonusCredit = bd.codLiabilityDelta < 0 ? Math.abs(bd.codLiabilityDelta) : 0;
            const dNextBal = _round2(dCurBal + bonusCredit);
            tx.set(wRefs.driver, {
              balance: dNextBal,
              codOwed: nextCod,
              uid: bd.driverId,
              updatedAt: nowIso
            }, { merge: true });
          }
        }

        // 3. تسجيل القيد المحاسبي الدائم في ledger_entries
        tx.set(ledgerRef, {
          ...bd,
          entryType: 'order_settlement',
          orderStatus: bd.status,
          status: 'settled',
          orderId: order.id,
          orderNum: orderLabel,
          vendorId: bd.vendorId || '',
          driverId: bd.driverId || '',
          isCod: bd.isCod,
          settledBy: window.State?.currentUser?.name || window.State?.currentUser?.uid || 'system',
          settledAt: nowIso,
          createdAt: lSnap.exists ? (lSnap.data().createdAt || nowIso) : nowIso
        }, { merge: true });
      });

      if (already) return { settled: false, reason: 'already_settled' };
    }

    await _upsertOrderSettlementFlag(order.id, {
      accountingSettled: true,
      settlementStatus: 'settled',
      settledAt: nowIso,
      settlementSummary: bd
    });

    return { settled: true, breakdown: bd };
  }

  /** مزامنة تلقائية لكل الطلبات المكتملة التي لم تُسوَّ قيودها بعد (تُشغل عند المدير/الموظف المالي) */
  async function syncPendingSettlements() {
    if (!_canMutateArbitraryWallets()) return 0;
    const allOrders = typeof window.getAllOrdersMerged === 'function'
      ? window.getAllOrdersMerged()
      : [...(window.AppData?.orders || []), ...(window.AppData?.archivedOrders || [])];

    const unSettled = allOrders.filter(o => {
      const st = String(o.status || '').toLowerCase();
      const ar = String(o.archiveReason || '').toLowerCase();
      return (SETTLEABLE_STATUSES.has(st) || SETTLEABLE_STATUSES.has(ar)) && o.accountingSettled !== true;
    });

    let count = 0;
    for (const ord of unSettled) {
      try {
        const res = await settleCompletedOrder(ord);
        if (res.settled) count++;
      } catch (e) {
        console.warn('[AccountingEngine] sync settlement skipped:', ord.id, e?.message);
      }
    }
    return count;
  }

  /** تقديم طلب سحب آمن مع فحص الرصيد المتاح وحجز المبلغ في heldBalance */
  async function requestWithdrawal({ amount, method = 'bank', bankDetails = '' }) {
    const u = window.State?.currentUser;
    if (!u || !u.uid) { _toast('يرجى تسجيل الدخول أولاً', 'error'); return false; }
    const amt = _round2(Number(amount || 0));
    if (!Number.isFinite(amt) || amt < 50) {
      _toast('الحد الأدنى لطلب السحب هو 50 ريال', 'error');
      return false;
    }
    const cleanBank = String(bankDetails || '').trim();
    if (method === 'bank' && cleanBank.length < 5) {
      _toast('يرجى إدخال بيانات الحساب البنكي كاملة للتحويل', 'error');
      return false;
    }

    const nowIso = new Date().toISOString();
    let newBalance = 0;

    try {
      if (window.db && typeof window.db.runTransaction === 'function') {
        await window.db.runTransaction(async tx => {
          const wRef = window.db.collection('wallets').doc(u.uid);
          const wSnap = await tx.get(wRef);
          const wData = wSnap.exists ? wSnap.data() : { balance: 0, heldBalance: 0, codOwed: 0 };
          const curBal = Number(wData.balance || 0);
          const curHeld = Number(wData.heldBalance || 0);
          const codOwed = Number(wData.codOwed || 0);
          const withdrawable = _round2(Math.max(0, curBal - codOwed));

          if (amt > withdrawable) {
            throw new Error(`WITHDRAWABLE_EXCEEDED:${withdrawable}:${codOwed}`);
          }

          newBalance = _round2(curBal - amt);
          const nextHeld = _round2(curHeld + amt);

          tx.set(wRef, {
            balance: newBalance,
            heldBalance: nextHeld,
            uid: u.uid,
            updatedAt: nowIso
          }, { merge: true });

          const txRef = window.db.collection('transactions').doc();
          tx.set(txRef, {
            uid: u.uid,
            type: 'debit',
            amount: amt,
            balanceBefore: curBal,
            balanceAfter: newBalance,
            note: `حجز مبلغ لطلب سحب أرباح (${method === 'bank' ? 'تحويل بنكي' : 'كاش'})`,
            createdAt: nowIso
          });

          const wrRef = window.db.collection('withdrawal_requests').doc();
          tx.set(wrRef, {
            userId: u.uid,
            userName: u.name || u.displayName || 'شريك',
            userRole: u.role || 'vendor',
            amount: amt,
            method,
            bankDetails: cleanBank,
            balanceHeld: true,
            status: 'pending',
            createdAt: nowIso
          });
        });
      }

      if (window.AppData?.wallets) {
        if (!window.AppData.wallets[u.uid]) window.AppData.wallets[u.uid] = { uid: u.uid };
        window.AppData.wallets[u.uid].balance = newBalance;
      }

      if (typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore('ADMIN_BROADCAST', {
          targetRole: 'admin',
          title: '💸 طلب سحب أرباح جديد',
          body: `طلب ${u.name || 'شريك'} سحب مبلغ ${amt.toLocaleString('ar-YE')} ر.ي (${method === 'bank' ? 'تحويل بنكي' : 'كاش'}).`,
          type: 'withdrawal_request',
          icon: '💸'
        }).catch(() => {});
      }

      _toast(`✅ تم إرسال طلب السحب (${amt.toLocaleString('ar-YE')} ر.ي) وحجز المبلغ للمراجعة`, 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      const msg = String(e?.message || '');
      if (msg.startsWith('WITHDRAWABLE_EXCEEDED:')) {
        const [, avail, cod] = msg.split(':');
        const codMsg = Number(cod) > 0 ? ` (مخصوم منها عُهدة كاش ${Number(cod).toLocaleString('ar-YE')} ر)` : '';
        _toast(`⚠️ المتاح للسحب من محفظتك هو ${Number(avail).toLocaleString('ar-YE')} ر.ي فقط${codMsg}`, 'error');
      } else {
        console.error('[AccountingEngine.requestWithdrawal]', e);
        _toast('تعذر إرسال طلب السحب: ' + msg, 'error');
      }
      return false;
    }
  }

  /** اعتماد طلب السحب من الإدارة وتحرير المبلغ المحجوز + تسجيل قيد الدفع */
  async function approveWithdrawal(reqId, transferRef) {
    const cleanRef = String(transferRef || '').trim();
    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.email || 'الإدارة';
    const nowIso = new Date().toISOString();

    try {
      let targetUid = '', amt = 0;
      await window.db.runTransaction(async tx => {
        const wrRef = window.db.collection('withdrawal_requests').doc(reqId);
        const wrSnap = await tx.get(wrRef);
        if (!wrSnap.exists) throw new Error('NOT_FOUND');
        const req = wrSnap.data();
        if (req.status !== 'pending') throw new Error('ALREADY_PROCESSED');

        targetUid = req.userId;
        amt = Number(req.amount || 0);
        const wRef = window.db.collection('wallets').doc(targetUid);
        const wSnap = await tx.get(wRef);
        const wData = wSnap.exists ? wSnap.data() : { balance: 0, heldBalance: 0 };

        if (req.balanceHeld) {
          const nextHeld = Math.max(0, _round2(Number(wData.heldBalance || 0) - amt));
          tx.set(wRef, { heldBalance: nextHeld, updatedAt: nowIso }, { merge: true });
        } else {
          // طلب قديم لم يُحجز مبلغه مسبقاً
          const curBal = Number(wData.balance || 0);
          if (curBal < amt) throw new Error('INSUFFICIENT_PARTNER_BALANCE');
          const nextBal = _round2(curBal - amt);
          tx.set(wRef, { balance: nextBal, updatedAt: nowIso }, { merge: true });
          const txRef = window.db.collection('transactions').doc();
          tx.set(txRef, {
            uid: targetUid,
            type: 'debit',
            amount: amt,
            balanceBefore: curBal,
            balanceAfter: nextBal,
            note: `صرف سحب أرباح معتمد (#${reqId})`,
            createdAt: nowIso
          });
        }

        tx.update(wrRef, {
          status: 'approved',
          transferRef: cleanRef,
          reviewedBy: adminName,
          reviewedAt: nowIso
        });

        const lRef = window.db.collection('ledger_entries').doc('wd_' + reqId);
        tx.set(lRef, {
          entryType: 'withdrawal_payout',
          status: 'settled',
          uid: targetUid,
          withdrawalId: reqId,
          amount: amt,
          transferRef: cleanRef,
          reviewedBy: adminName,
          createdAt: nowIso
        });
      });

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('approve_withdrawal', reqId, `اعتماد سحب أرباح بمبلغ ${amt} ر.ي (مرجع: ${cleanRef || '—'})`);
      }
      if (targetUid && typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore(targetUid, {
          title: '✅ تم تحويل وصرف أرباحك',
          body: `تم اعتماد طلب السحب بمبلغ ${amt.toLocaleString('ar-YE')} ر.ي وتحويله لحسابك.${cleanRef ? ' مرجع الحوالة: ' + cleanRef : ''}`,
          type: 'withdrawal_approved',
          icon: '💸'
        });
      }

      _toast(`✅ تم اعتماد وصرف مبلغ ${amt.toLocaleString('ar-YE')} ر.ي بنجاح`, 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      const m = String(e?.message || '');
      _toast(m === 'ALREADY_PROCESSED' ? '⚠️ تمت معالجة هذا الطلب مسبقاً' : ('خطأ: ' + m), 'error');
      return false;
    }
  }

  /** رفض طلب السحب وإرجاع المبلغ المحجوز لمحفظة الشريك */
  async function rejectWithdrawal(reqId, reason) {
    const cleanReason = String(reason || '').trim() || 'رفض إداري لطلب السحب';
    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.email || 'الإدارة';
    const nowIso = new Date().toISOString();

    try {
      let targetUid = '', amt = 0;
      await window.db.runTransaction(async tx => {
        const wrRef = window.db.collection('withdrawal_requests').doc(reqId);
        const wrSnap = await tx.get(wrRef);
        if (!wrSnap.exists) throw new Error('NOT_FOUND');
        const req = wrSnap.data();
        if (req.status !== 'pending') throw new Error('ALREADY_PROCESSED');

        targetUid = req.userId;
        amt = Number(req.amount || 0);
        const wRef = window.db.collection('wallets').doc(targetUid);
        const wSnap = await tx.get(wRef);
        const wData = wSnap.exists ? wSnap.data() : { balance: 0, heldBalance: 0 };

        if (req.balanceHeld) {
          const curBal = Number(wData.balance || 0);
          const nextBal = _round2(curBal + amt);
          const nextHeld = Math.max(0, _round2(Number(wData.heldBalance || 0) - amt));
          tx.set(wRef, { balance: nextBal, heldBalance: nextHeld, updatedAt: nowIso }, { merge: true });
          const txRef = window.db.collection('transactions').doc();
          tx.set(txRef, {
            uid: targetUid,
            type: 'credit',
            amount: amt,
            balanceBefore: curBal,
            balanceAfter: nextBal,
            note: `فك حجز طلب سحب مرفوض (${cleanReason})`,
            createdAt: nowIso
          });
        }

        tx.update(wrRef, {
          status: 'rejected',
          rejectReason: cleanReason,
          reviewedBy: adminName,
          reviewedAt: nowIso
        });
      });

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('reject_withdrawal', reqId, `رفض سحب ${amt} ر.ي — السبب: ${cleanReason}`);
      }
      if (targetUid && typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore(targetUid, {
          title: '❌ تم رفض طلب السحب وإرجاع الرصيد للمحفظة',
          body: `طلب السحب بمبلغ ${amt.toLocaleString('ar-YE')} ر.ي مرفوض. السبب: ${cleanReason}`,
          type: 'withdrawal_rejected',
          icon: '❌'
        });
      }

      _toast('تم رفض طلب السحب وإعادة الرصيد لمحفظة الشريك', 'info');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      _toast('تعذر رفض طلب السحب: ' + (e?.message || ''), 'error');
      return false;
    }
  }

  /** توريد / تسوية عُهدة الكاش (COD) من المندوب للإدارة */
  async function settleDriverCodRemittance(driverId, amount, refNo, note) {
    const amt = _round2(Number(amount || 0));
    if (!driverId || amt <= 0) { _toast('أدخل مبلغ توريد صحيح أكبر من صفر', 'error'); return false; }
    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.email || 'الإدارة';
    const nowIso = new Date().toISOString();

    try {
      let remainingCod = 0;
      await window.db.runTransaction(async tx => {
        const wRef = window.db.collection('wallets').doc(driverId);
        const wSnap = await tx.get(wRef);
        const wData = wSnap.exists ? wSnap.data() : { balance: 0, codOwed: 0 };
        const curCod = Number(wData.codOwed || 0);
        const paid = Math.min(amt, Math.max(0, curCod));
        remainingCod = Math.max(0, _round2(curCod - paid));
        const extraToWallet = _round2(amt - paid);
        const curBal = Number(wData.balance || 0);
        const nextBal = _round2(curBal + extraToWallet);

        tx.set(wRef, { codOwed: remainingCod, balance: nextBal, uid: driverId, updatedAt: nowIso }, { merge: true });

        const lRef = window.db.collection('ledger_entries').doc();
        tx.set(lRef, {
          entryType: 'cod_remittance',
          status: 'settled',
          driverId,
          amount: amt,
          codReduced: paid,
          creditedExtra: extraToWallet,
          remainingCod,
          refNo: String(refNo || '').trim(),
          note: String(note || '').trim(),
          recordedBy: adminName,
          createdAt: nowIso
        });
      });

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('cod_remittance', driverId, `توريد عهدة كاش بمبلغ ${amt} ر.ي (المتبقي: ${remainingCod} ر)`);
      }
      if (typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore(driverId, {
          title: '💵 تم استلام توريد الكاش (COD)',
          body: `تم قيد مبلغ ${amt.toLocaleString('ar-YE')} ر.ي كمُورّد من عهدتك النقدية. المتبقي عليك: ${remainingCod.toLocaleString('ar-YE')} ر.ي.`,
          type: 'cod_remittance',
          icon: '💵'
        });
      }

      _toast(`✅ تم تسجيل توريد ${amt.toLocaleString('ar-YE')} ر.ي (المتبقي على المندوب: ${remainingCod.toLocaleString('ar-YE')} ر.ي)`, 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      console.error('[AccountingEngine.settleDriverCodRemittance]', e);
      _toast('حدث خطأ أثناء تسجيل التوريد', 'error');
      return false;
    }
  }

  /** تسجيل مصروف تشغيلي للمنصة (تسويق، رواتب، سيرفرات، إلخ) */
  async function recordPlatformExpense({ title, category = 'operations', amount, note = '' }) {
    const amt = _round2(Number(amount || 0));
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle || amt <= 0) { _toast('أدخل بيان المصروف ومبلغاً صحيحاً', 'error'); return false; }
    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.email || 'الإدارة';
    const nowIso = new Date().toISOString();

    try {
      const expId = await window.fsAdd('platform_expenses', {
        title: cleanTitle,
        category,
        amount: amt,
        note: String(note || '').trim(),
        recordedBy: adminName,
        createdAt: nowIso
      });
      await window.fsAdd('ledger_entries', {
        entryType: 'platform_expense',
        status: 'settled',
        expenseId: expId,
        title: cleanTitle,
        category,
        amount: amt,
        recordedBy: adminName,
        createdAt: nowIso
      });
      _toast(`✅ تم تسجيل المصروف (${amt.toLocaleString('ar-YE')} ر.ي)`, 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      _toast('تعذر حفظ المصروف', 'error');
      return false;
    }
  }

  /** تحميل كسول لسجلات القيود والمصروفات دون إثقال شاشات العملاء */
  async function _ensureAdminFinanceLoaded() {
    if (window.State._acctFinanceLoading) return;
    window.State._acctFinanceLoading = true;
    try {
      const [ledgers, expenses, wrs] = await Promise.all([
        window.fsGetAll ? window.fsGetAll('ledger_entries').catch(() => []) : [],
        window.fsGetAll ? window.fsGetAll('platform_expenses').catch(() => []) : [],
        window.fsGetAll ? window.fsGetAll('withdrawal_requests').catch(() => []) : []
      ]);
      window.AppData.ledgerEntries = ledgers || [];
      window.AppData.platformExpenses = expenses || [];
      if (Array.isArray(wrs)) window.AppData.withdrawReqs = wrs;
      window.State._acctFinanceLoaded = true;
    } finally {
      window.State._acctFinanceLoading = false;
    }
  }

  /** واجهة الإدارة المتكاملة للمحاسبة: طلبات السحب + عُهد COD + الضرائب والمصروفات + دفتر اليومية */
  function renderAdminPayoutsAndLedger() {
    if (!window.State._acctFinanceLoaded) {
      _ensureAdminFinanceLoaded().then(() => {
        if (typeof window.render === 'function') window.render();
      });
    }

    const subTab = window.State.acctSubTab || 'withdrawals';
    const wrs = (window.AppData?.withdrawReqs || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const walletsObj = window.AppData?.wallets || {};
    const users = window.AppData?.users || [];
    const ledgers = (window.AppData?.ledgerEntries || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const expenses = (window.AppData?.platformExpenses || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const allOrders = typeof window.getAllOrdersMerged === 'function'
      ? window.getAllOrdersMerged()
      : [...(window.AppData?.orders || []), ...(window.AppData?.archivedOrders || [])];
    const unSettledCount = allOrders.filter(o => SETTLEABLE_STATUSES.has(String(o.status || '').toLowerCase()) && o.accountingSettled !== true).length;

    const pendingWrs = wrs.filter(w => w.status === 'pending');
    const driversWithCod = users.filter(u => u.role === 'driver').map(u => {
      const uid = u.uid || u.id;
      const w = walletsObj[uid] || {};
      return {
        uid,
        name: u.name || u.email || uid,
        phone: u.phone || '—',
        walletBal: Number(w.balance || 0),
        codOwed: Number(w.codOwed || 0)
      };
    });
    const totalCodOwed = driversWithCod.reduce((s, d) => s + d.codOwed, 0);
    const totalTax = allOrders
      .filter(o => REALIZED_STATUSES.has(String(o.status || '').toLowerCase()))
      .reduce((s, o) => s + Number(o.taxAmount || 0), 0);
    const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

    return `
      <div class="admin-orders-container">
        <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px">
          <div>
            <h2 style="margin:0">⚖️ المحاسبة، التسويات، وطلبات السحب</h2>
            <p style="color:var(--text-muted);font-size:12px;margin:4px 0 0">ترحيل قيود الإكمال، اعتماد طلبات سحب الشركاء، متابعة عُهد الكاش (COD)، وسجل الضرائب والمصروفات</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            ${unSettledCount > 0 ? `
              <button class="btn btn-primary btn-sm" onclick="AccountingEngine.syncPendingSettlements().then(c=>{toast('✅ تم تسوية '+c+' طلبات مكتملة','success');render();})">
                ⚡ تسوية ${unSettledCount} طلبات مكتملة الآن
              </button>` : `<span class="badge badge-teal" style="padding:7px 12px">✅ كافة الطلبات المكتملة مسوّاة</span>`}
            <button class="btn btn-secondary btn-sm" onclick="AccountingEngine.exportLedgerCsv()">📥 تصدير دفتر القيود (CSV)</button>
          </div>
        </div>

        <!-- KPIs -->
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:12px;margin-bottom:18px">
          <div class="stat-card"><div class="stat-num" style="color:#f59e0b">${pendingWrs.length}</div><div class="stat-label">💸 طلبات سحب معلقة (${pendingWrs.reduce((s,w)=>s+Number(w.amount||0),0).toLocaleString('ar-YE')} ر)</div></div>
          <div class="stat-card"><div class="stat-num" style="color:#f97316">${totalCodOwed.toLocaleString('ar-YE')} ر</div><div class="stat-label">💵 إجمالي عُهد الكاش (COD)</div></div>
          <div class="stat-card"><div class="stat-num" style="color:#3b82f6">${totalTax.toLocaleString('ar-YE')} ر</div><div class="stat-label">🧾 ضرائب محصلة مستحقة</div></div>
          <div class="stat-card"><div class="stat-num" style="color:#ef4444">${totalExpenses.toLocaleString('ar-YE')} ر</div><div class="stat-label">📉 المصروفات التشغيلية</div></div>
        </div>

        <!-- Tabs -->
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">
          ${[
            ['withdrawals', `💸 طلبات السحب (${pendingWrs.length})`],
            ['cod', `💵 عُهد المناديب COD (${driversWithCod.filter(d=>d.codOwed>0).length})`],
            ['expenses', `🧾 الضرائب والمصروفات (${expenses.length})`],
            ['ledger', `📒 دفتر القيود اليومية (${ledgers.length})`]
          ].map(([k, lbl]) => `
            <button class="btn btn-sm ${subTab === k ? 'btn-primary' : 'btn-secondary'}" onclick="State.acctSubTab='${k}';render()">${lbl}</button>
          `).join('')}
        </div>

        ${subTab === 'withdrawals' ? `
          ${wrs.length ? `
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>الشريك</th><th>الدور</th><th>المبلغ</th><th>الطريقة / بيانات الحساب</th><th>الحالة</th><th>إجراءات</th></tr></thead>
            <tbody>${wrs.map(w => {
              const stBadge = w.status === 'pending' ? 'badge-gold' : w.status === 'approved' ? 'badge-teal' : 'badge-rose';
              const stLabel = w.status === 'pending' ? '⏳ معلق' : w.status === 'approved' ? '✅ مصروف' : '❌ مرفوض';
              return `<tr>
                <td style="font-weight:700">${_esc(w.userName || w.userId)}</td>
                <td><span class="badge badge-purple">${w.userRole === 'driver' ? 'مندوب' : 'مزود'}</span></td>
                <td style="font-weight:800;color:#10b981">${Number(w.amount || 0).toLocaleString('ar-YE')} ر.ي</td>
                <td style="font-size:12px">
                  <div>${w.method === 'bank' ? '🏦 تحويل بنكي' : '💵 كاش'}</div>
                  <div style="color:var(--text-muted)">${_esc(w.bankDetails || '—')}</div>
                  ${w.transferRef ? `<div style="color:#10b981;font-family:monospace">مرجع: ${_esc(w.transferRef)}</div>` : ''}
                </td>
                <td><span class="badge ${stBadge}">${stLabel}</span></td>
                <td>${w.status === 'pending' ? `
                  <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button class="btn btn-sm btn-success" onclick="AccountingEngine.openApproveWithdrawalModal('${_escAttr(w.id)}','${_escAttr(w.userName || '')}',${Number(w.amount || 0)})">✅ صرف</button>
                    <button class="btn btn-sm btn-danger" onclick="AccountingEngine.openRejectWithdrawalModal('${_escAttr(w.id)}')">❌ رفض</button>
                  </div>` : `<span style="font-size:11px;color:var(--text-muted)">${_esc(w.reviewedBy || '—')}</span>`}
                </td>
              </tr>`;
            }).join('')}</tbody>
          </table></div>` : '<div class="empty-state"><div class="empty-icon">💸</div><div class="empty-title">لا توجد طلبات سحب حالياً</div></div>'}
        ` : ''}

        ${subTab === 'cod' ? `
          ${driversWithCod.length ? `
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>المندوب</th><th>الجوال</th><th>عُهدة كاش واجب توريدها (COD)</th><th>رصيد محفظته المتاح</th><th>إجراء</th></tr></thead>
            <tbody>${driversWithCod.map(d => `<tr>
              <td style="font-weight:700">${_esc(d.name)}</td>
              <td>${_esc(d.phone)}</td>
              <td style="font-weight:800;color:${d.codOwed > 0 ? '#f97316' : '#10b981'}">${d.codOwed.toLocaleString('ar-YE')} ر.ي</td>
              <td style="font-weight:700">${d.walletBal.toLocaleString('ar-YE')} ر.ي</td>
              <td><button class="btn btn-sm btn-primary" onclick="AccountingEngine.openCodRemittanceModal('${_escAttr(d.uid)}','${_escAttr(d.name)}',${d.codOwed})">💵 تسجيل توريد كاش</button></td>
            </tr>`).join('')}</tbody>
          </table></div>` : '<div class="empty-state"><div class="empty-icon">🚗</div><div class="empty-title">لا يوجد مندوبون مسجلون</div></div>'}
        ` : ''}

        ${subTab === 'expenses' ? `
          <div style="margin-bottom:14px">
            <button class="btn btn-primary btn-sm" onclick="AccountingEngine.openRecordExpenseModal()">➕ تسجيل مصروف تشغيلي جديد</button>
          </div>
          ${expenses.length ? `
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>البيان</th><th>الفئة</th><th>المبلغ</th><th>بواسطة</th><th>التاريخ</th></tr></thead>
            <tbody>${expenses.map(ex => `<tr>
              <td><strong>${_esc(ex.title)}</strong>${ex.note ? `<div style="font-size:11px;color:var(--text-muted)">${_esc(ex.note)}</div>` : ''}</td>
              <td><span class="badge badge-purple">${_esc(ex.category || 'تشغيلي')}</span></td>
              <td style="font-weight:800;color:#ef4444">${Number(ex.amount || 0).toLocaleString('ar-YE')} ر.ي</td>
              <td>${_esc(ex.recordedBy || '—')}</td>
              <td style="font-size:11px;color:var(--text-muted)">${_esc(String(ex.createdAt || '').slice(0, 10))}</td>
            </tr>`).join('')}</tbody>
          </table></div>` : '<div class="empty-state"><div class="empty-icon">🧾</div><div class="empty-title">لم تُسجَّل مصروفات تشغيلية بعد</div></div>'}
        ` : ''}

        ${subTab === 'ledger' ? `
          ${ledgers.length ? `
          <div class="table-wrap"><table class="admin-table">
            <thead><tr><th>نوع القيد</th><th>المرجع</th><th>الإجمالي / المبلغ</th><th>صافي المزود / المندوب</th><th>صافي دخل المنصة</th><th>الحالة</th></tr></thead>
            <tbody>${ledgers.slice(0, 100).map(l => `<tr>
              <td><span class="badge badge-purple">${_esc(l.entryType || 'entry')}</span></td>
              <td style="font-family:monospace;font-size:12px">${_esc(l.orderNum || l.withdrawalId || l.title || l.id)}</td>
              <td style="font-weight:700">${Number(l.gross ?? l.amount ?? 0).toLocaleString('ar-YE')} ر.ي</td>
              <td style="font-size:12px">${l.entryType === 'order_settlement' ? `مزود: ${Number(l.vendorNetPayable||0).toLocaleString()} · مندوب: ${Number(l.driverNetPayable||0).toLocaleString()}` : '—'}</td>
              <td style="font-weight:800;color:${Number(l.platformNetOperating||0) >= 0 ? '#10b981' : '#ef4444'}">${l.entryType === 'order_settlement' ? Number(l.platformNetOperating||0).toLocaleString('ar-YE') + ' ر' : (l.entryType === 'platform_expense' ? '-' + Number(l.amount||0).toLocaleString() + ' ر' : '—')}</td>
              <td><span class="badge ${l.status === 'settled' ? 'badge-teal' : 'badge-gold'}">${_esc(l.status)}</span></td>
            </tr>`).join('')}</tbody>
          </table></div>` : '<div class="empty-state"><div class="empty-icon">📒</div><div class="empty-title">لا توجد قيود مسجلة بعد — اضغط «تسوية الطلبات المكتملة الآن»</div></div>'}
        ` : ''}
      </div>
    `;
  }

  function openApproveWithdrawalModal(reqId, userName, amount) {
    window.openModal(`
      <div class="modal-header"><h2 class="modal-title">✅ تأكيد وصرف طلب السحب</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
      <div style="margin-bottom:14px;font-size:14px">صرف مبلغ <strong style="color:#10b981">${Number(amount).toLocaleString('ar-YE')} ر.ي</strong> للشريك <strong>${_esc(userName)}</strong></div>
      <div class="form-group"><label class="form-label">رقم مرجع الحوالة البنكية / الإيصال (اختياري)</label><input class="form-control" id="wd-app-ref" placeholder="مثال: TRF-99812"></div>
      <button class="btn btn-success btn-block" onclick="AccountingEngine.approveWithdrawal('${_escAttr(reqId)}', document.getElementById('wd-app-ref').value)">✅ اعتماد وإثبات الصرف</button>
    `);
  }
  function openRejectWithdrawalModal(reqId) {
    window.openModal(`
      <div class="modal-header"><h2 class="modal-title">❌ رفض طلب السحب</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
      <div class="form-group"><label class="form-label">سبب الرفض (يُعاد الرصيد تلقائياً لمحفظة الشريك) *</label><textarea class="form-control" id="wd-rej-reason" rows="3" placeholder="مثال: بيانات الحساب البنكي غير مطابقة..."></textarea></div>
      <button class="btn btn-danger btn-block" onclick="AccountingEngine.rejectWithdrawal('${_escAttr(reqId)}', document.getElementById('wd-rej-reason').value)">❌ تأكيد الرفض وإعادة الرصيد</button>
    `);
  }
  function openCodRemittanceModal(driverId, driverName, currentOwed) {
    window.openModal(`
      <div class="modal-header"><h2 class="modal-title">💵 توريد عُهدة كاش (COD)</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
      <div style="margin-bottom:12px;font-size:13px">المندوب: <strong>${_esc(driverName)}</strong> — العُهدة الحالية: <strong style="color:#f97316">${Number(currentOwed).toLocaleString('ar-YE')} ر.ي</strong></div>
      <div class="form-group"><label class="form-label">المبلغ المورّد (ر.ي) *</label><input class="form-control" id="cod-rem-amt" type="number" min="1" value="${Number(currentOwed || 0)}"></div>
      <div class="form-group"><label class="form-label">مرجع السند / الحوالة</label><input class="form-control" id="cod-rem-ref" placeholder="رقم السند أو الحوالة"></div>
      <div class="form-group"><label class="form-label">ملاحظة</label><input class="form-control" id="cod-rem-note" placeholder="استلام نقدي بالإدارة..."></div>
      <button class="btn btn-primary btn-block" onclick="AccountingEngine.settleDriverCodRemittance('${_escAttr(driverId)}', document.getElementById('cod-rem-amt').value, document.getElementById('cod-rem-ref').value, document.getElementById('cod-rem-note').value)">✅ تسجيل التوريد</button>
    `);
  }
  function openRecordExpenseModal() {
    window.openModal(`
      <div class="modal-header"><h2 class="modal-title">➕ تسجيل مصروف تشغيلي</h2><button class="modal-close" onclick="closeModal()">✕</button></div>
      <div class="form-group"><label class="form-label">بيان المصروف *</label><input class="form-control" id="exp-title" placeholder="مثال: رسوم استضافة السيرفرات / حملة إعلانية"></div>
      <div class="form-group"><label class="form-label">التصنيف</label>
        <select class="form-control" id="exp-cat">
          <option value="operations">تشغيلية وإدارية</option>
          <option value="marketing">تسويق وإعلانات</option>
          <option value="tech">تقنية وسيرفرات</option>
          <option value="salaries">رواتب ومكافآت</option>
        </select>
      </div>
      <div class="form-group"><label class="form-label">المبلغ (ر.ي) *</label><input class="form-control" id="exp-amt" type="number" min="1"></div>
      <div class="form-group"><label class="form-label">ملاحظة</label><input class="form-control" id="exp-note"></div>
      <button class="btn btn-primary btn-block" onclick="AccountingEngine.recordPlatformExpense({ title: document.getElementById('exp-title').value, category: document.getElementById('exp-cat').value, amount: document.getElementById('exp-amt').value, note: document.getElementById('exp-note').value })">💾 حفظ المصروف</button>
    `);
  }

  function exportLedgerCsv() {
    const ledgers = window.AppData?.ledgerEntries || [];
    if (!ledgers.length) { _toast('لا توجد قيود لتصديرها', 'warning'); return; }
    const rows = [
      ['نوع القيد', 'المرجع', 'الحالة', 'المبلغ الإجمالي', 'حصة المزود', 'عمولة المزود', 'حصة المندوب', 'الضريبة', 'خصم الكوبون', 'صافي دخل المنصة', 'التاريخ'].join(',')
    ];
    ledgers.forEach(l => {
      rows.push([
        l.entryType || '', l.orderNum || l.withdrawalId || l.title || l.id, l.status || '',
        Number(l.gross ?? l.amount ?? 0), Number(l.vendorNetPayable || 0), Number(l.vendorCommission || 0),
        Number(l.driverNetPayable || 0), Number(l.taxAmount || 0), Number(l.couponDiscount || 0),
        Number(l.platformNetOperating || 0), String(l.settledAt || l.createdAt || '').slice(0, 19)
      ].join(','));
    });
    const blob = new Blob(['\uFEFF' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mahjooz_ledger_' + new Date().toISOString().slice(0, 10) + '.csv';
    a.click();
  }

  window.AccountingEngine = {
    computeOrderBreakdown,
    settleCompletedOrder,
    syncPendingSettlements,
    requestWithdrawal,
    approveWithdrawal,
    rejectWithdrawal,
    settleDriverCodRemittance,
    recordPlatformExpense,
    renderAdminPayoutsAndLedger,
    openApproveWithdrawalModal,
    openRejectWithdrawalModal,
    openCodRemittanceModal,
    openRecordExpenseModal,
    exportLedgerCsv
  };
})();
