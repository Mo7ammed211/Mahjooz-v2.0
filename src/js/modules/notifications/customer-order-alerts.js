/* ═══════════════════════════════════════════════════════════════════
   محجوز — Customer Live Order Tracking Alerts
   مستمع لحظي مباشر لحالات طلبات العميل (شراء · تأجير · معاينة · حجوزات · مهن · استلام)
   ── يستمع لـ orders حيث customerId == currentUser.uid عبر onSnapshot
   ── عند أي تغيير حالة: يحدّث AppData.orders + يعرض بانر حي + صوت + الجرس الموحد
   ── يحدّث صفحة "طلباتي" أو نافذة التتبع المفتوحة فوراً دون إعادة تحميل
   ═══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const COA = {
    unsub: null,
    boundUid: null,
    initialDone: false,
    lastStatus: {},
    feed: [],
    newCount: 0,
    soundOff: localStorage.getItem('coa_sound_off') === '1',
  };
  window.CUSTOMER_ORDER_ALERTS = COA;

  function _esc(s) {
    if (s == null) return '';
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function _playChime() {
    if (COA.soundOff) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.setValueAtTime(880, ctx.currentTime + 0.11);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.38);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch (_) {}
  }

  function _ensureStyles() {
    if (document.getElementById('coa-styles')) return;
    const s = document.createElement('style');
    s.id = 'coa-styles';
    s.textContent = `
      #coa-banner {
        position: fixed; top: -140px; left: 50%; transform: translateX(-50%);
        z-index: 99997; width: min(94vw, 480px);
        background: linear-gradient(135deg, #4c1d95, #0f766e);
        color: #fff; border-radius: 16px; padding: 13px 16px;
        box-shadow: 0 12px 36px rgba(0,0,0,0.35);
        border: 1px solid rgba(255,255,255,0.2);
        transition: top 0.35s cubic-bezier(0.22, 1, 0.36, 1);
        direction: rtl; font-family: 'Cairo', sans-serif;
      }
      #coa-banner.coa-open { top: 16px; }
      #coa-banner-inner { display: flex; align-items: center; gap: 12px; }
      #coa-banner-icon { font-size: 26px; flex-shrink: 0; }
      #coa-banner-text { flex: 1; min-width: 0; }
      #coa-banner-title { font-size: 14px; font-weight: 800; line-height: 1.3; }
      #coa-banner-sub { font-size: 12px; opacity: 0.9; margin-top: 2px; line-height: 1.35; }
      .coa-btn {
        border: none; border-radius: 10px; padding: 6px 11px;
        font-size: 12px; font-weight: 700; cursor: pointer;
        font-family: 'Cairo', sans-serif;
      }
      .coa-btn-view { background: #fff; color: #4c1d95; }
      .coa-btn-close { background: rgba(255,255,255,0.2); color: #fff; }
    `;
    document.head.appendChild(s);
  }

  let _bannerTimer = null;
  function _showBanner(title, sub, orderId) {
    _ensureStyles();
    let el = document.getElementById('coa-banner');
    if (!el) {
      el = document.createElement('div');
      el.id = 'coa-banner';
      el.innerHTML = `<div id="coa-banner-inner">
        <div id="coa-banner-icon">📦</div>
        <div id="coa-banner-text">
          <div id="coa-banner-title"></div>
          <div id="coa-banner-sub"></div>
        </div>
        <div style="display:flex;gap:6px;flex-shrink:0">
          <button type="button" class="coa-btn coa-btn-view" id="coa-view-btn">متابعة</button>
          <button type="button" class="coa-btn coa-btn-close" onclick="COA_closeBanner()">✕</button>
        </div>
      </div>`;
      document.body.appendChild(el);
    }
    document.getElementById('coa-banner-title').textContent = title;
    document.getElementById('coa-banner-sub').textContent = sub;
    const viewBtn = document.getElementById('coa-view-btn');
    if (viewBtn) {
      viewBtn.onclick = () => {
        window.COA_closeBanner();
        if (orderId && typeof window.df_openOrderTrackerSmart === 'function') {
          window.df_openOrderTrackerSmart(orderId);
        } else if (typeof window.navigate === 'function') {
          window.navigate('myorders');
        }
      };
    }
    el.classList.add('coa-open');
    clearTimeout(_bannerTimer);
    _bannerTimer = setTimeout(() => window.COA_closeBanner(), 8000);
  }

  window.COA_closeBanner = function () {
    const el = document.getElementById('coa-banner');
    if (el) el.classList.remove('coa-open');
    clearTimeout(_bannerTimer);
  };

  function _getAlertText(order) {
    const st = order?.status;
    if (!st) return null;
    const map = window.CUSTOMER_NOTIFICATIONS || {};
    if (map[st]) return map[st];
    const m = typeof window.df_getCustomerTrackingModel === 'function'
      ? window.df_getCustomerTrackingModel(order)
      : null;
    if (m?.currentMsg) {
      return { title: m.currentMsg.replace(/<[^>]*>/g, ''), body: `طلب #${order.orderId || order.id?.slice(-6) || ''}` };
    }
    return null;
  }

  function _syncOrderCache(docData, type) {
    if (!window.AppData?.orders) return false;
    const idx = window.AppData.orders.findIndex(o => o.id === docData.id);
    if (type === 'added') {
      if (idx < 0) { window.AppData.orders.unshift(docData); return true; }
    } else if (type === 'modified') {
      if (idx >= 0) { window.AppData.orders[idx] = { ...window.AppData.orders[idx], ...docData }; return true; }
      window.AppData.orders.unshift(docData);
      return true;
    } else if (type === 'removed') {
      if (idx >= 0) { window.AppData.orders.splice(idx, 1); return true; }
    }
    return false;
  }

  function _detach() {
    if (COA.unsub) { try { COA.unsub(); } catch (_) {} }
    COA.unsub = null;
    COA.boundUid = null;
    COA.initialDone = false;
    COA.lastStatus = {};
    COA.feed = [];
    COA.newCount = 0;
    window.COA_closeBanner?.();
  }

  function _attach(user) {
    if (typeof db === 'undefined' || !db?.collection || !user?.uid) return;
    _detach();
    COA.boundUid = user.uid;
    _ensureStyles();

    try {
      COA.unsub = db.collection('orders')
        .where('customerId', '==', user.uid)
        .onSnapshot(snap => {
          let needsRender = false;

          if (!COA.initialDone) {
            snap.docs.forEach(d => {
              const data = { id: d.id, ...d.data() };
              COA.lastStatus[d.id] = data.status;
              _syncOrderCache(data, 'added');
            });
            COA.initialDone = true;
            return;
          }

          snap.docChanges().forEach(ch => {
            const docData = { id: ch.doc.id, ...ch.doc.data() };
            const prevStatus = COA.lastStatus[docData.id];
            const nextStatus = docData.status;
            if (_syncOrderCache(docData, ch.type)) needsRender = true;

            if (ch.type === 'added') {
              COA.lastStatus[docData.id] = nextStatus;
              return;
            }
            if (ch.type === 'modified') {
              COA.lastStatus[docData.id] = nextStatus;
              if (prevStatus && prevStatus !== nextStatus) {
                const txt = _getAlertText(docData);
                if (txt) {
                  const ref = `#${docData.orderId || docData.id.slice(-6)}`;
                  _playChime();
                  _showBanner(txt.title, `${ref} · ${txt.body}`, docData.id);
                  if (typeof window.toast === 'function') {
                    window.toast(`${txt.title} (${ref})`, 'info');
                  }
                  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                    try { new Notification(txt.title, { body: `${ref} — ${txt.body}` }); } catch (_) {}
                  }
                  COA.feed.unshift({
                    icon: '📦',
                    title: txt.title,
                    body: `${ref} — ${txt.body}`,
                    time: 'الآن',
                    link: 'orders',
                    read: false,
                  });
                  if (COA.feed.length > 30) COA.feed.length = 30;
                  COA.newCount++;
                  window.__unifiedNotif?.update('notif', COA.feed, COA.newCount);
                }
                // إذا كانت نافذة التتبع مفتوحة لهذا الطلب حدّثها مباشرة
                if (window.__ph10_tracker?.orderId === docData.id && typeof window.ph10_refreshInfoPanel === 'function') {
                  window.ph10_refreshInfoPanel(docData);
                }
              }
            } else if (ch.type === 'removed') {
              delete COA.lastStatus[docData.id];
            }
          });

          if (needsRender && window.State?.page === 'orders' && typeof window.render === 'function') {
            window.render();
          }
        }, err => console.warn('[CustomerOrderAlerts] listener error:', err?.message || err));
    } catch (e) {
      console.warn('[CustomerOrderAlerts] attach failed:', e);
    }
  }

  let _lastUid = null;
  let _lastRole = null;
  function _poll() {
    const u = window.State?.currentUser;
    const uid = u?.uid || null;
    const role = u?.role || null;
    if (uid !== _lastUid || role !== _lastRole) {
      _lastUid = uid;
      _lastRole = role;
      if (uid && role === 'customer') _attach(u);
      else if (COA.boundUid) _detach();
    }
  }

  setInterval(_poll, 1500);
  setTimeout(_poll, 1800);

  window.COA_toggleSound = function () {
    COA.soundOff = !COA.soundOff;
    localStorage.setItem('coa_sound_off', COA.soundOff ? '1' : '0');
  };

  console.log('[CustomerOrderAlerts] نظام تتبع وتنبيهات طلبات العميل الحية جاهز 🔔');
})();
