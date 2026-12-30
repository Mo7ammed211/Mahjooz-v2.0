/* ============================================================
   Help Chatbot PRO — مساعد محجوز الذكي المتكامل
   ------------------------------------------------------------
   - حركة حرة + تداخل ذكي مع أطراف الشاشة الأربعة عند السحب
   - وعي حي بالسياق (الحساب، المحفظة، الطلبات، السلة، الصفحة الحالية)
   - محرك فهم ذكي ثنائي اللغة (عربي/إنجليزي) + تطبيع وبحث في المنتجات/الخدمات
   - أزرار إجراءات فورية + تتبع الطلب + فتح تذكرة دعم حيّة + واتساب ديناميكي
   ============================================================ */
'use strict';

(function () {

  const ALLOWED_ROLES = new Set(['customer', 'vendor', 'provider', 'driver', 'staff', 'admin', 'guest']);
  const LS_HIDDEN = 'mahjooz_help_fab_hidden';
  const LS_POS    = 'mahjooz_help_fab_pos';
  const DRAG_THRESHOLD = 6;
  const EDGE_SNAP_DIST = 26;
  const TUCK_RATIO     = 0.46;

  // ── Styles (Dark & Light Theme + 4-Edge Docking + Rich Action Cards) ──
  const css = `
    #help-fab-wrap {
      position: fixed; left: 20px; bottom: 88px;
      width: 52px; height: 52px;
      direction: ltr;
      z-index: 10002; touch-action: none;
      user-select: none;
      transition: left 0.28s cubic-bezier(0.34, 1.35, 0.64, 1),
                  top 0.28s cubic-bezier(0.34, 1.35, 0.64, 1),
                  transform 0.22s ease,
                  opacity 0.22s ease;
    }
    #help-fab-wrap.fab-float #help-fab { animation: helpFabAura 2.8s ease-in-out infinite; }
    #help-fab-wrap.fab-float:hover #help-fab,
    #help-fab-wrap.fab-float:focus-within #help-fab { animation-play-state: paused; }
    #help-fab-wrap.fab-dragging {
      animation: none !important;
      transition: none !important;
      cursor: grabbing;
      z-index: 10015;
    }
    #help-fab-wrap.is-open { z-index: 10015; }
    #help-fab-wrap.is-docked { animation: none !important; opacity: 0.8; }
    #help-fab-wrap.is-docked:hover { opacity: 1; }
    #help-fab-wrap.is-docked.dock-left:hover   { transform: translateX(6px); }
    #help-fab-wrap.is-docked.dock-right:hover  { transform: translateX(-6px); }
    #help-fab-wrap.is-docked.dock-top:hover    { transform: translateY(6px); }
    #help-fab-wrap.is-docked.dock-bottom:hover { transform: translateY(-6px); }

    @keyframes helpFabAura {
      0%, 100% { box-shadow: 0 8px 24px rgba(124,58,237,0.45), 0 0 0 0 rgba(124,58,237,0.34); }
      50%      { box-shadow: 0 10px 28px rgba(124,58,237,0.58), 0 0 0 7px rgba(124,58,237,0); }
    }

    #help-fab {
      position: relative;
      width: 52px; height: 52px; border-radius: 50%;
      background: linear-gradient(135deg, #7c3aed, #4f46e5);
      border: 1.5px solid rgba(255,255,255,0.24);
      cursor: grab; z-index: 2;
      box-shadow: 0 8px 24px rgba(124,58,237,0.45);
      display: flex; align-items: center; justify-content: center;
      font-size: 21px; color: white;
      transition: box-shadow 0.25s, background 0.25s, border-radius 0.25s, transform 0.2s;
      touch-action: none;
    }
    #help-fab:hover { box-shadow: 0 12px 32px rgba(124,58,237,0.58); }
    #help-fab.open  { background: linear-gradient(135deg, #ef4444, #dc2626); cursor: grab; }

    #help-fab .hc-fab-ic { display: inline-flex; transition: transform 0.22s ease; }
    #help-fab-wrap.is-docked #help-fab {
      box-shadow: 0 4px 16px rgba(124,58,237,0.38);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
    }
    #help-fab-wrap.dock-left #help-fab   { border-radius: 14px 50% 50% 14px; }
    #help-fab-wrap.dock-right #help-fab  { border-radius: 50% 14px 14px 50%; }
    #help-fab-wrap.dock-top #help-fab    { border-radius: 14px 14px 50% 50%; }
    #help-fab-wrap.dock-bottom #help-fab { border-radius: 50% 50% 14px 14px; }
    #help-fab-wrap.dock-left .hc-fab-ic   { transform: translateX(7px) scale(0.86); }
    #help-fab-wrap.dock-right .hc-fab-ic  { transform: translateX(-7px) scale(0.86); }
    #help-fab-wrap.dock-top .hc-fab-ic    { transform: translateY(7px) scale(0.86); }
    #help-fab-wrap.dock-bottom .hc-fab-ic { transform: translateY(-7px) scale(0.86); }
    #help-fab-wrap.is-docked .fab-badge   { display: none; }

    #help-fab .fab-badge {
      position: absolute; top: -4px; right: -4px;
      min-width: 18px; height: 18px; border-radius: 99px;
      padding: 0 4px;
      background: #ef4444; color: white;
      font-size: 10px; font-weight: 800;
      display: flex; align-items: center; justify-content: center;
      border: 2px solid var(--bg-main, #0f0c20);
      animation: fabPulse 1.8s infinite;
      pointer-events: none;
    }
    @keyframes fabPulse { 0%,100%{transform:scale(1);} 50%{transform:scale(1.16);} }

    @media (max-width: 640px) {
      #help-fab-wrap { left: 10px; bottom: 72px; width: 42px; height: 42px; }
      #help-fab { width: 42px; height: 42px; font-size: 18px; box-shadow: 0 5px 16px rgba(124,58,237,0.38); }
    }

    /* ── Assistant Panel Container ─────────────────────────── */
    #help-chat-panel {
      position: fixed;
      width: 356px; max-height: 540px;
      background: #17132b;
      border: 1px solid rgba(139,92,246,0.35);
      border-radius: 20px;
      box-shadow: 0 24px 64px rgba(0,0,0,0.58), 0 0 0 1px rgba(139,92,246,0.12);
      z-index: 10014;
      display: flex; flex-direction: column;
      font-family: var(--font, 'Cairo', sans-serif);
      overflow: hidden;
      transform: scale(0.93) translateY(12px); opacity: 0;
      transition: transform 0.26s cubic-bezier(0.34,1.3,0.64,1), opacity 0.22s ease;
      pointer-events: none;
      color: #f8fafc;
    }
    #help-chat-panel.open {
      transform: scale(1) translateY(0); opacity: 1;
      pointer-events: all;
    }

    .hc-header {
      background: linear-gradient(135deg, #7c3aed, #4f46e5);
      padding: 10px 12px;
      display: flex; align-items: center; gap: 8px;
      flex-shrink: 0;
    }
    .hc-avatar {
      width: 32px; height: 32px; border-radius: 10px;
      background: rgba(255,255,255,0.18);
      border: 1px solid rgba(255,255,255,0.28);
      display: flex; align-items: center; justify-content: center;
      font-size: 16px; flex-shrink: 0;
    }
    .hc-header-text { flex: 1; min-width: 0; }
    .hc-header-name {
      font-size: 12.5px; font-weight: 800; color: #fff;
      display: flex; align-items: center; gap: 5px; flex-wrap: nowrap; white-space: nowrap;
    }
    .hc-header-name-txt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .hc-pro-pill {
      font-size: 9px; font-weight: 900; letter-spacing: 0.4px;
      background: rgba(255,255,255,0.22); color: #fff;
      padding: 1px 6px; border-radius: 99px; flex-shrink: 0;
    }
    .hc-header-status {
      font-size: 10.5px; color: rgba(255,255,255,0.84);
      display: flex; align-items: center; gap: 5px; margin-top: 2px;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .hc-status-dot { width: 7px; height: 7px; border-radius: 50%; background: #4ade80; flex-shrink: 0; }
    .hc-header-actions { display: flex; gap: 4px; flex-shrink: 0; }
    .hc-btn-icon {
      min-width: 26px; height: 26px; border-radius: 8px; padding: 0 5px;
      border: 1px solid rgba(255,255,255,0.26);
      background: rgba(0,0,0,0.18); color: #fff;
      cursor: pointer; font-size: 11.5px; font-weight: 700; line-height: 1;
      display: inline-flex; align-items: center; justify-content: center; gap: 3px;
      transition: background 0.18s; font-family: inherit;
    }
    .hc-btn-icon:hover { background: rgba(0,0,0,0.34); }
    .hc-btn-stop { font-size: 10px; padding: 0 7px; white-space: nowrap; }

    /* Live Context Strip */
    .hc-context-bar {
      display: flex; align-items: center; gap: 6px;
      padding: 5px 10px;
      background: rgba(139,92,246,0.1);
      border-bottom: 1px solid rgba(139,92,246,0.18);
      overflow-x: auto; scrollbar-width: none;
      flex-shrink: 0;
    }
    .hc-context-bar::-webkit-scrollbar { display: none; }
    .hc-ctx-chip {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 3px 9px; border-radius: 99px;
      font-size: 10.5px; font-weight: 700; white-space: nowrap;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(139,92,246,0.24);
      color: #e2e8f0; cursor: pointer; font-family: inherit;
      transition: all 0.15s;
    }
    .hc-ctx-chip:hover { border-color: #a78bfa; background: rgba(139,92,246,0.2); }
    .hc-ctx-chip.warn {
      background: rgba(245,158,11,0.15); border-color: rgba(245,158,11,0.45); color: #fbbf24;
    }
    .hc-ctx-chip.ok {
      background: rgba(16,185,129,0.14); border-color: rgba(16,185,129,0.35); color: #34d399;
    }

    /* Topic Category Tabs */
    .hc-cats-bar {
      display: flex; align-items: center; gap: 5px;
      padding: 5px 10px;
      border-bottom: 1px solid var(--subtle-divider, rgba(255,255,255,0.06));
      overflow-x: auto; scrollbar-width: none;
      flex-shrink: 0;
    }
    .hc-cats-bar::-webkit-scrollbar { display: none; }
    .hc-cat-pill {
      padding: 3px 9px; border-radius: 99px;
      font-size: 10.5px; font-weight: 700; white-space: nowrap;
      background: transparent;
      border: 1px solid rgba(255,255,255,0.1);
      color: #a7a5b8; cursor: pointer; font-family: inherit;
      transition: all 0.15s;
    }
    .hc-cat-pill.active, .hc-cat-pill:hover {
      background: rgba(124,58,237,0.22); border-color: rgba(139,92,246,0.5); color: #fff;
    }

    .hc-messages {
      flex: 1 1 auto; min-height: 52px; overflow-y: auto;
      padding: 9px 10px 6px;
      display: flex; flex-direction: column; gap: 8px;
    }
    .hc-messages::-webkit-scrollbar { width: 4px; }
    .hc-messages::-webkit-scrollbar-thumb { background: rgba(124,58,237,0.35); border-radius: 99px; }

    .hc-msg {
      max-width: 94%; padding: 9px 12px;
      border-radius: 14px; font-size: 12.5px; line-height: 1.62;
      animation: hcMsgIn 0.2s ease;
      word-break: break-word;
      box-sizing: border-box;
    }
    .hc-msg.bot.hc-msg-wide { width: 100%; max-width: 100%; }
    @keyframes hcMsgIn { from{ opacity:0; transform:translateY(6px); } to{ opacity:1; transform:translateY(0); } }
    .hc-msg.bot {
      background: rgba(139,92,246,0.11);
      border: 1px solid rgba(139,92,246,0.24);
      color: #f8fafc;
      align-self: flex-start;
      border-start-start-radius: 4px;
    }
    .hc-msg.user {
      background: linear-gradient(135deg, #7c3aed, #4f46e5);
      color: #fff; align-self: flex-end;
      border-start-end-radius: 4px;
    }
    .hc-msg-title { font-weight: 800; margin-bottom: 4px; color: #c4b5fd; font-size: 12.5px; }
    .hc-msg-body  { white-space: pre-line; }

    .hc-msg-actions {
      display: flex; flex-wrap: wrap; gap: 5px; margin-top: 8px;
    }
    .hc-action-btn {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 5px 10px; border-radius: 9px;
      font-size: 11px; font-weight: 800; font-family: inherit;
      background: linear-gradient(135deg, rgba(139,92,246,0.28), rgba(79,70,229,0.22));
      border: 1px solid rgba(167,139,250,0.4); color: #fff;
      cursor: pointer; text-decoration: none; transition: all 0.16s;
    }
    .hc-action-btn:hover { background: #7c3aed; border-color: #a78bfa; transform: translateY(-1px); }
    .hc-action-btn.wa {
      background: rgba(37,211,102,0.15); border-color: rgba(37,211,102,0.4); color: #4ade80;
    }
    .hc-action-btn.wa:hover { background: #16a34a; color: #fff; }

    .hc-live-card {
      background: rgba(15,12,32,0.55);
      border: 1px solid rgba(139,92,246,0.28);
      border-radius: 10px; padding: 8px 10px; margin-top: 6px;
      font-size: 11.5px;
      display: flex; flex-direction: column; gap: 4px;
    }
    .hc-live-card-head { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-weight: 800; }

    .hc-typing {
      display: inline-flex; align-items: center; gap: 4px; padding: 4px 2px;
    }
    .hc-typing span {
      width: 6px; height: 6px; border-radius: 50%; background: #a78bfa;
      animation: hcBounce 1s infinite;
    }
    .hc-typing span:nth-child(2) { animation-delay: 0.15s; }
    .hc-typing span:nth-child(3) { animation-delay: 0.3s; }
    @keyframes hcBounce { 0%,80%,100%{transform:translateY(0);opacity:0.45;} 40%{transform:translateY(-4px);opacity:1;} }

    /* Ticket Form inside Bot */
    .hc-ticket-form {
      display: flex; flex-direction: column; gap: 6px; margin-top: 8px;
      background: rgba(15,12,32,0.45); border: 1px solid rgba(139,92,246,0.25);
      border-radius: 11px; padding: 9px;
    }
    .hc-ticket-form input, .hc-ticket-form textarea, .hc-ticket-form select {
      width: 100%; box-sizing: border-box;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 8px; padding: 7px 9px;
      color: inherit; font-family: inherit; font-size: 11.5px; outline: none;
      resize: none;
    }

    /* Quick Replies / Suggest Chips */
    .hc-quick-replies {
      display: flex; flex-wrap: nowrap; gap: 6px;
      padding: 6px 10px;
      overflow-x: auto; overflow-y: hidden;
      scrollbar-width: none;
      flex-shrink: 0;
    }
    .hc-quick-replies::-webkit-scrollbar { display: none; }
    .hc-quick-replies:empty { display: none; }
    .hc-qr {
      background: rgba(124,58,237,0.12);
      border: 1px solid rgba(124,58,237,0.28);
      color: #c4b5fd; border-radius: 99px;
      padding: 4px 10px; font-size: 11px; font-weight: 700;
      white-space: nowrap; flex-shrink: 0;
      cursor: pointer; transition: all 0.16s; font-family: inherit;
    }
    .hc-qr:hover { background: rgba(124,58,237,0.28); color: #fff; }

    /* Footer Channels + Input */
    .hc-channels-row {
      display: flex; gap: 6px; padding: 5px 11px 4px; flex-shrink: 0;
    }
    .hc-channel-btn {
      flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 5px;
      padding: 6px 8px; border-radius: 10px; font-size: 11px; font-weight: 800;
      text-decoration: none; cursor: pointer; font-family: inherit; transition: all 0.18s;
      white-space: nowrap;
    }
    .hc-channel-btn.wa {
      background: rgba(37,211,102,0.12); border: 1px solid rgba(37,211,102,0.32); color: #34d399;
    }
    .hc-channel-btn.wa:hover { background: rgba(37,211,102,0.24); }
    .hc-channel-btn.ticket {
      background: rgba(59,130,246,0.12); border: 1px solid rgba(59,130,246,0.32); color: #60a5fa;
    }
    .hc-channel-btn.ticket:hover { background: rgba(59,130,246,0.24); }

    .hc-footer {
      padding: 8px 11px;
      border-top: 1px solid rgba(255,255,255,0.08);
      display: flex; gap: 7px; align-items: center;
      flex-shrink: 0;
    }
    .hc-input {
      flex: 1; background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.12);
      border-radius: 10px; padding: 8px 11px;
      font-size: 12.5px; color: #f8fafc;
      font-family: inherit; outline: none;
    }
    .hc-input:focus { border-color: rgba(139,92,246,0.6); }
    .hc-send {
      width: 34px; height: 34px; border-radius: 10px;
      background: linear-gradient(135deg, #7c3aed, #4f46e5);
      border: none; cursor: pointer; color: #fff;
      font-size: 14px; display: flex; align-items: center; justify-content: center;
      flex-shrink: 0; transition: transform 0.15s;
    }
    .hc-send:hover { transform: scale(1.06); }

    /* Light Theme Support */
    body.light-theme #help-chat-panel {
      background: #ffffff;
      border-color: #ddd6f0;
      color: #181528;
      box-shadow: 0 20px 52px rgba(109, 40, 217, 0.16);
    }
    body.light-theme .hc-context-bar {
      background: #f6f3fd;
      border-bottom-color: #ece6fa;
    }
    body.light-theme .hc-ctx-chip {
      background: #ffffff;
      border-color: #ddd6f0;
      color: #3f3b56;
    }
    body.light-theme .hc-ctx-chip.warn { background: #fffbeb; border-color: #fcd34d; color: #b45309; }
    body.light-theme .hc-ctx-chip.ok   { background: #ecfdf5; border-color: #6ee7b7; color: #047857; }
    body.light-theme .hc-cats-bar { border-bottom-color: #f0ecf9; }
    body.light-theme .hc-cat-pill { border-color: #e4ddf5; color: #6b687f; }
    body.light-theme .hc-cat-pill.active, body.light-theme .hc-cat-pill:hover {
      background: #ede9fe; border-color: #8b5cf6; color: #5b21b6;
    }
    body.light-theme .hc-msg.bot {
      background: #f5f2fc;
      border-color: #e4ddf5;
      color: #181528;
    }
    body.light-theme .hc-msg-title { color: #6d28d9; }
    body.light-theme .hc-action-btn {
      background: #ede9fe; border-color: #c4b5fd; color: #5b21b6;
    }
    body.light-theme .hc-action-btn:hover { background: #7c3aed; color: #fff; }
    body.light-theme .hc-action-btn.wa { background: #ecfdf5; border-color: #86efac; color: #15803d; }
    body.light-theme .hc-live-card, body.light-theme .hc-ticket-form {
      background: #ffffff; border-color: #ddd6f0; color: #181528;
    }
    body.light-theme .hc-ticket-form input,
    body.light-theme .hc-ticket-form textarea,
    body.light-theme .hc-ticket-form select {
      background: #f9f7fe; border-color: #ddd6f0; color: #181528;
    }
    body.light-theme .hc-qr { background: #f4f1fc; border-color: #ddd6f0; color: #6d28d9; }
    body.light-theme .hc-qr:hover { background: #7c3aed; color: #fff; }
    body.light-theme .hc-channel-btn.wa { background: #ecfdf5; border-color: #86efac; color: #15803d; }
    body.light-theme .hc-channel-btn.ticket { background: #eff6ff; border-color: #93c5fd; color: #1d4ed8; }
    body.light-theme .hc-footer { border-top-color: #ece6fa; }
    body.light-theme .hc-input { background: #f7f5fc; border-color: #ddd6f0; color: #181528; }

    @media (max-width: 540px) {
      #help-chat-panel { width: calc(100vw - 16px); border-radius: 20px; }
      #help-fab-wrap.is-open { opacity: 0 !important; pointer-events: none !important; }
    }
  `;

  if (!document.getElementById('hc-styles')) {
    const styleEl = document.createElement('style');
    styleEl.id = 'hc-styles';
    styleEl.textContent = css;
    document.head.appendChild(styleEl);
  }

  // ── Utilities: Security, i18n & Arabic NLP Normalization ──
  function _esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function _lang() {
    if (typeof window.getLang === 'function') return window.getLang() === 'en' ? 'en' : 'ar';
    return document.documentElement.lang === 'en' ? 'en' : 'ar';
  }

  function _norm(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\u064B-\u065F\u0670]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[ؤ]/g, 'و')
      .replace(/[ئ]/g, 'ي')
      .replace(/[^\u0600-\u06FFa-z0-9\s#]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function _tokens(normStr) {
    const STOP = new Set(['من', 'في', 'على', 'الي', 'عن', 'مع', 'او', 'ما', 'هل', 'كيف', 'وين', 'ليش', 'ايش', 'وش', 'كم', 'متى', 'ابغى', 'اريد', 'بدي', 'كيفاش', 'لو', 'ان', 'the', 'is', 'how', 'to', 'what', 'where', 'can', 'i', 'my', 'for', 'in', 'on', 'a']);
    return normStr.split(' ').filter(w => w.length >= 2 && !STOP.has(w)).map(w => (w.startsWith('ال') && w.length > 4) ? w.slice(2) : w);
  }

  function resolveSupportWhatsApp() {
    const ps = (window.AppData && AppData.platformSettings) || {};
    const page = (window.State && State.currentPage) || '';
    const sec  = (window.State && State.params && State.params.section) || '';
    let num = '';
    if (page === 'store' || sec === 'stores' || (State.params && State.params.digital)) {
      num = (State.params && State.params.digital)
        ? (ps.whatsappNumberDigital || ps.whatsappNumberStores || ps.whatsappNumber)
        : (ps.whatsappNumberStores || ps.whatsappNumber);
    } else if (sec === 'bookings' || page === 'rentalstore') {
      num = ps.whatsappNumberBookings || ps.whatsappNumber;
    } else if (sec === 'services' || sec === 'professions') {
      num = ps.whatsappNumberServices || ps.whatsappNumber;
    } else {
      num = ps.whatsappNumber || ps.whatsappNumberStores || ps.whatsappNumberBookings || ps.whatsappNumberServices || '';
    }
    return String(num || '').replace(/\D/g, '');
  }

  // ── Comprehensive Knowledge Base (All Roles & New Features) ──
  const KB = [
    // Customer & Shared Guides
    {
      id: 'book_service', cat: 'orders', roles: ['customer', 'guest'],
      q: '📅 كيف أحجز خدمة أو أشتري منتجاً؟',
      qEn: '📅 How do I book a service or buy a product?',
      kw: ['احجز', 'حجز', 'طلب', 'خدمه', 'خدمات', 'متجر', 'منتج', 'شراء', 'تاجير', 'book', 'service', 'order', 'buy'],
      a: '1) اختر القسم (الحجوزات، الخدمات المهنية، المتاجر، أو التأجير).\n2) إذا كان للمنتج مقاسات أو ألوان أو فئات اختر المواصفات المطلوبة.\n3) اضغط «أضف للسلة» ثم افتح السلة وأكد العنوان وطريقة الدفع.',
      aEn: '1) Choose a section (Bookings, Services, Stores, or Rentals).\n2) Pick required size/color/tier if any.\n3) Tap Add to Cart, then confirm your address and payment method.',
      actions: [{ icon: '🏠', label: 'تصفح الأقسام', labelEn: 'Browse Home', fn: () => _go('home') }]
    },
    {
      id: 'wallet_recharge', cat: 'wallet', roles: ['customer', 'vendor', 'driver'],
      q: '💰 كيف أشحن محفظتي أو أسحب رصيدي؟',
      qEn: '💰 How do I recharge or withdraw wallet funds?',
      kw: ['محفظه', 'شحن', 'رصيد', 'ايداع', 'حواله', 'بنكي', 'ايصال', 'سحب', 'فلوس', 'مبلغ', 'wallet', 'recharge', 'deposit', 'withdraw'],
      a: '• للشحن: افتح «محفظتي» ← «شحن الرصيد»، حوّل لأحد حسابات المنصة الموضحة وارفع صورة الإيصال، وسيُراجع ويُعتمد تلقائياً بعد التحقق.\n• للمزود والمندوب: طلب السحب متاح من لوحة التحكم ← المحفظة والمالية.',
      aEn: 'To recharge: go to Wallet → Recharge, transfer to a listed bank account and upload the receipt.\nVendors/Drivers can request withdrawals from their Wallet section.',
      actions: [{ icon: '💰', label: 'فتح المحفظة', labelEn: 'Open Wallet', fn: () => _openWalletOrRecharge() }]
    },
    {
      id: 'variants_pricing', cat: 'orders', roles: ['customer', 'guest', 'vendor', 'admin'],
      q: '🏷️ ما معنى «يبدأ من» وكيف أختار المقاسات والألوان والفئات؟',
      qEn: '🏷️ How do product variants, sizes, colors & prices work?',
      kw: ['فئه', 'فئات', 'مقاس', 'مقاسات', 'لون', 'الوان', 'تخزين', 'وزن', 'كيلو', 'خروف', 'يبدا', 'تشكيله', 'variant', 'size', 'color'],
      a: 'عند اختلاف أسعار المقاسات أو السعات أو الأوزان يظهر أقل سعر متاح بصيغة «يبدأ من».\nعند فتح المنتج يجب تحديد جميع الخصائص المطلوبة (مثل المقاس + اللون) ليظهر لك السعر الدقيق والتوفر الفعلي قبل الإضافة للسلة.',
      aEn: 'Products with differing options show the lowest available price ("Starts from"). Select all required attributes (e.g. size + color) inside the product modal to unlock exact pricing & stock.'
    },
    {
      id: 'inspection_flow', cat: 'orders', roles: ['customer', 'vendor', 'admin'],
      q: '🔍 كيف يعمل نظام «المعاينة قبل الشراء»؟',
      qEn: '🔍 How does Pre-Purchase Inspection work?',
      kw: ['معاينه', 'فحص', 'تجربه', 'قبل الشراء', 'مندوب المعاينه', 'تاجير', 'ارجاع', 'inspect', 'inspection', 'preview'],
      a: 'اضغط زر «🔍 معاينة» على المنتج المدعوم، ستدفع رسوم توصيل المعاينة (ذهاباً وإياباً) فقط أولاً.\nيوصّل المندوب المنتج لتعاينه؛ إن أعجبك تكمل بقية المبلغ عبر «طلباتي»، وإن رفضته يعاد للمتجر دون دفع ثمن المنتج.',
      aEn: 'Tap Inspect on eligible products. You initially pay round-trip delivery only; inspect upon arrival and either settle the item price or return it safely.',
      actions: [{ icon: '📋', label: 'طلباتي', labelEn: 'My Orders', fn: () => _go('myorders') }]
    },
    {
      id: 'track_orders', cat: 'orders', roles: ['customer'],
      q: '📍 كيف أتتبع طلبي لحظياً؟',
      qEn: '📍 How do I track my active orders?',
      kw: ['تتبع', 'طلباتي', 'طلبي', 'وين', 'تاخر', 'حاله', 'خريطه', 'وصل', 'track', 'status', 'delivery', 'where'],
      dynamic: 'live_orders',
      a: 'من صفحة «طلباتي» يظهر الجدول الزمني الكامل لحالة الطلب، وعند خروج المندوب تظهر الخريطة المباشرة وبيانات التواصل.',
      aEn: 'Open My Orders to view the live milestone timeline and map tracking once assigned to a driver.',
      actions: [{ icon: '📋', label: 'عرض طلباتي', labelEn: 'Open My Orders', fn: () => _go('myorders') }]
    },
    {
      id: 'cancel_reject', cat: 'orders', roles: ['customer', 'vendor', 'driver', 'admin'],
      q: '❌ كيف ألغي أو أرفض طلباً واسترد المبلغ؟',
      qEn: '❌ How do cancellations, rejections & refunds work?',
      kw: ['الغاء', 'الغي', 'رفض', 'استرجاع', 'استرداد', 'موافقه', 'معلق', 'رجوع المبلغ', 'cancel', 'reject', 'refund'],
      a: 'عند رفض طلب من العميل أو المزود أو المندوب يتم اختيار سبب الرفض ويُحال الطلب لمراجعة الإدارة:\n• قبول الرفض: يعود المبلغ تلقائياً للمحفظة.\n• إكمال الطلب أو رفض الطلب: تبتّ الإدارة فيه لضبط المحاسبة بدقة.',
      aEn: 'Rejections include a clear reason and enter Admin review to either approve (auto-refund to wallet), decline, or continue fulfillment.',
      actions: [{ icon: '📋', label: 'مراجعة الطلبات', labelEn: 'Review Orders', fn: () => _openOrdersByRole() }]
    },
    {
      id: 'cart_help', cat: 'orders', roles: ['customer'],
      q: '🛒 كيف أستخدم السلة والكوبونات؟',
      qEn: '🛒 How do Cart & Discount Coupons work?',
      kw: ['سله', 'كوبون', 'خصم', 'قسيمه', 'مشتريات', 'عروض', 'cart', 'coupon', 'discount'],
      a: 'أضف منتجات المتاجر أو خدماتك للسلة، ثم افتح السلة لمراجعة الكميات وتطبيق كود الخصم واختيار الدفع بالمحفظة أو عند الاستلام أو بالحوالة البنكية.',
      aEn: 'Add items to your Cart, apply promo codes inside the cart summary, and choose Wallet, Cash, or Bank Transfer.',
      actions: [
        { icon: '🛒', label: 'فتح السلة', labelEn: 'Open Cart', fn: () => typeof window.ph43_showCart === 'function' ? window.ph43_showCart() : _go('stores') },
        { icon: '🏷️', label: 'العروض', labelEn: 'Offers', fn: () => _go('offers') }
      ]
    },
    {
      id: 'verify_account', cat: 'account', roles: ['customer', 'vendor', 'driver'],
      q: '✅ لماذا أحتاج لتوثيق رقم الجوال أو كلمة المرور؟',
      qEn: '✅ Account verification & security settings',
      kw: ['توثيق', 'جوال', 'رقم', 'كود', 'تحقق', 'امان', 'باسورد', 'كلمه المرور', 'حسابي', 'اعدادات', 'verify', 'otp', 'password', 'settings'],
      a: 'توثيق رقم الجوال يحمي حسابك وهو مطلوب لإتمام الحجوزات والطلبات. يمكنك توثيق الجوال أو تفعيل المصادقة الثنائية (2FA) وتغيير اللغة والمظهر من «الإعدادات».',
      aEn: 'Phone verification secures your orders and wallet. Manage verification, 2FA, theme & language under Settings.',
      actions: [
        { icon: '📱', label: 'توثيق الجوال', labelEn: 'Verify Phone', fn: () => typeof window.startVerification === 'function' ? window.startVerification('phone') : _go('settings') },
        { icon: '⚙️', label: 'الإعدادات', labelEn: 'Settings', fn: () => _go('settings') }
      ]
    },
    {
      id: 'addresses_loyalty', cat: 'account', roles: ['customer'],
      q: '📍 كيف أحفظ عناويني وما هي نقاط الولاء؟',
      qEn: '📍 Saved addresses & loyalty rewards points',
      kw: ['عنوان', 'عناوين', 'موقع', 'نقاط', 'ولاء', 'مكافات', 'كاش باك', 'address', 'location', 'points', 'rewards'],
      a: 'احفظ عناوينك (المنزل، العمل...) في «دفتر العناوين» لاختيارها بضغطة زر عند الطلب. ومع كل طلب مكتمل تجمع نقاط ولاء يمكنك تحويلها إلى رصيد حقيقي في محفظتك.',
      aEn: 'Save frequent locations in your Address Book for fast checkout, and convert earned Loyalty Points into wallet credit.',
      actions: [{ icon: '📍', label: 'العناوين المحفوظة', labelEn: 'Saved Addresses', fn: () => typeof window.ph41_showAddressBook === 'function' ? window.ph41_showAddressBook() : _go('addresses') }]
    },
    // Vendor / Provider
    {
      id: 'vendor_orders', cat: 'vendor', roles: ['vendor', 'provider'],
      q: '🔔 كيف أستقبل الطلبات وأدير منتجاتي وفئاتها؟',
      qEn: '🔔 Manage incoming orders & variant products',
      kw: ['مزود', 'لوحتي', 'وارده', 'قبول', 'كتالوج', 'اضافه منتج', 'فئات', 'تعديل سعر', 'ارباح', 'vendor', 'provider', 'catalog'],
      a: 'من لوحتك:\n• «الطلبات الواردة»: اقبل الطلب بسرعة أو اختر سبب الرفض المخصص لمجالك.\n• «المنتجات»: أضف من الكتالوج وحدد المقاسات والألوان والأسعار والمخزون لكل تشكيلة.',
      aEn: 'Manage incoming orders cleanly, accept or decline with a reason, and configure variant pricing/stock under Products.',
      actions: [{ icon: '💼', label: 'لوحتي', labelEn: 'My Dashboard', fn: () => _go('vendor') }]
    },
    // Driver
    {
      id: 'driver_flow', cat: 'driver', roles: ['driver'],
      q: '🚗 كيف أستلم طلبات التوصيل وأورّد عهدة الكاش؟',
      qEn: '🚗 Accepting deliveries & COD remittance',
      kw: ['مندوب', 'توصيل', 'عهده', 'كاش', 'توريد', 'اجره', 'خريطه', 'استلام', 'driver', 'delivery', 'cod'],
      a: 'اقبل إشعار الطلب الوارد، انتقل لموقع المزود للاستلام ثم لموقع العميل للتسليم.\nتُحسب أجورك تلقائياً في محفظتك، ويمكنك توريد مبالغ الكاش (COD) من تبويب العهدة في لوحة المندوب.',
      aEn: 'Accept delivery alerts, pick up from the vendor, deliver to customer, and settle COD custody balances directly from your Driver dashboard.',
      actions: [{ icon: '🚗', label: 'طلبات التوصيل', labelEn: 'Driver Orders', fn: () => _go('driver') }]
    },
    // Admin / Staff
    {
      id: 'admin_ops', cat: 'admin', roles: ['admin', 'staff'],
      q: '👑 كيف أراجع الإيداعات وطلبات الرفض وتقارير المنصة؟',
      qEn: '👑 Reviewing deposits, rejections & analytics',
      kw: ['اداره', 'مدير', 'موظف', 'اعتماد', 'حوالات', 'طلبات مرفوضه', 'تعيين', 'احصائيات', 'واتساب', 'admin', 'staff', 'approval', 'analytics'],
      a: 'من لوحة الإدارة والموظفين يمكنك:\n• مراجعة الإيصالات البنكية واعتمادها بأمان.\n• البت في طلبات الرفض (قبول وإرجاع، رفض، أو إكمال الطلب).\n• تحديث أرقام واتساب الأقسام من الإعدادات العامة.',
      aEn: 'Approve bank deposits, resolve customer/provider rejection requests, assign drivers, and configure section WhatsApp numbers.',
      actions: [{ icon: '⚙️', label: 'فتح اللوحة', labelEn: 'Open Dashboard', fn: () => _openOrdersByRole() }]
    },
    // Guest onboarding
    {
      id: 'guest_start', cat: 'account', roles: ['guest'],
      q: '👋 كيف أبدأ باستخدام المنصة وأنشئ حساباً؟',
      qEn: '👋 How do I register or sign in?',
      kw: ['تسجيل', 'دخول', 'حساب جديد', 'ضيف', 'بدايه', 'login', 'signup', 'register', 'guest'],
      a: 'يمكنك تصفح كافة المتاجر والخدمات كضيف، وعند الرغبة في الطلب أو الشراء سجل حسابك مجاناً في ثوانٍ للاستفادة من المحفظة والعروض والتتبع المباشر.',
      aEn: 'You can browse freely as a guest, and create an account in seconds to place orders, use the wallet & track deliveries.',
      actions: [{ icon: '🔑', label: 'تسجيل / إنشاء حساب', labelEn: 'Sign In / Sign Up', fn: () => _go('login') }]
    }
  ];

  // ── State ─────────────────────────────────────────────────
  let wrapEl = null, panelEl = null, messagesEl = null, inputEl = null, fabEl = null;
  let contextBarEl = null, catsBarEl = null, qrEl = null;
  let isOpen = false;
  let currentRole = 'customer';
  let activeCat = 'all';
  let isDragging = false, dragMoved = false;
  let dragStartX = 0, dragStartY = 0, wrapStartX = 0, wrapStartY = 0;
  let dockedEdge = null, dockedBeforeOpen = null;
  let lastUnmatchedQuery = '';

  function normalizeRole(role) {
    if (role === 'provider') return 'vendor';
    return role || 'guest';
  }

  function _go(page, params) {
    try {
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.navigate === 'function') window.navigate(page, params);
      closePanel();
    } catch (e) { console.warn('[HelpChatbot] navigate err', e); }
  }

  function _openOrdersByRole() {
    const r = window.State?.currentUser?.role;
    if (r === 'admin') return _go('admin');
    if (r === 'staff') return _go('staff');
    if (r === 'vendor' || r === 'provider') return _go('vendor');
    if (r === 'driver') return _go('driver');
    return _go('myorders');
  }

  function _openWalletOrRecharge() {
    const r = window.State?.currentUser?.role;
    if (r === 'admin' || r === 'staff') return _go(r);
    if (r === 'customer' && typeof window.showRechargeModal === 'function') {
      closePanel();
      window.showRechargeModal();
      return;
    }
    _go('wallet');
  }

  function isHiddenByUser() {
    try { return localStorage.getItem(LS_HIDDEN) === '1'; } catch (e) { return false; }
  }

  function shouldShowFab() {
    if (isHiddenByUser()) return false;
    const role = (window.State && State.currentUser) ? State.currentUser.role : null;
    if (!role) return false;
    return ALLOWED_ROLES.has(role);
  }

  function syncVisibility() {
    if (!wrapEl) return;
    const show = shouldShowFab();
    wrapEl.style.display = show ? '' : 'none';
    if (panelEl) panelEl.style.display = show ? '' : 'none';
    if (!show && isOpen) closePanel();
    updateFabAlertBadge();
  }

  function updateFabAlertBadge() {
    if (!fabEl) return;
    const badge = fabEl.querySelector('.fab-badge');
    if (!badge) return;
    const u = window.State?.currentUser;
    let count = 0;
    if (u?.role === 'customer' && u.phoneVerified === false) count += 1;
    if (u?.role === 'customer') {
      const act = (window.AppData?.orders || []).filter(o => o.customerId === u.uid && !['completed', 'cancelled', 'delivered'].includes(o.status)).length;
      if (act > 0) count += act;
    }
    badge.textContent = count > 0 ? (count > 9 ? '9+' : String(count)) : (_lang() === 'en' ? '?' : '؟');
  }

  // ── 4-Edge Docking Geometry ───────────────────────────────
  function getFabSize() {
    const fw = (fabEl && fabEl.offsetWidth)  || (wrapEl && wrapEl.offsetWidth)  || 46;
    const fh = (fabEl && fabEl.offsetHeight) || (wrapEl && wrapEl.offsetHeight) || 46;
    return { fw, fh };
  }

  function applyDockedClasses(edge) {
    dockedEdge = edge || null;
    if (!wrapEl) return;
    wrapEl.classList.remove('is-docked', 'dock-left', 'dock-right', 'dock-top', 'dock-bottom');
    if (dockedEdge) {
      wrapEl.classList.add('is-docked', 'dock-' + dockedEdge);
      wrapEl.classList.remove('fab-float');
    } else if (!isOpen && !isDragging && !isHiddenByUser()) {
      wrapEl.classList.add('fab-float');
    }
  }

  function getDockedCoords(edge, left, top) {
    const W = window.innerWidth, H = window.innerHeight;
    const { fw, fh } = getFabSize();
    const tuckX = Math.round(fw * TUCK_RATIO);
    const tuckY = Math.round(fh * TUCK_RATIO);
    const clampedTop  = Math.min(Math.max(58, top),  Math.max(58, H - fh - 16));
    const clampedLeft = Math.min(Math.max(12, left), Math.max(12, W - fw - 12));
    if (edge === 'left')   return { left: -tuckX,          top: clampedTop };
    if (edge === 'right')  return { left: W - fw + tuckX,  top: clampedTop };
    if (edge === 'top')    return { left: clampedLeft,     top: -tuckY };
    if (edge === 'bottom') return { left: clampedLeft,     top: H - fh + tuckY };
    return {
      left: Math.min(Math.max(10, left), Math.max(10, W - fw - 10)),
      top:  Math.min(Math.max(10, top),  Math.max(10, H - fh - 10))
    };
  }

  function detectClosestEdge(left, top) {
    const W = window.innerWidth, H = window.innerHeight;
    const { fw, fh } = getFabSize();
    const dists = [
      { edge: 'left',   d: left },
      { edge: 'right',  d: W - (left + fw) },
      { edge: 'top',    d: top },
      { edge: 'bottom', d: H - (top + fh) }
    ];
    dists.sort((a, b) => a.d - b.d);
    return dists[0].d <= EDGE_SNAP_DIST ? dists[0].edge : null;
  }

  function positionPanelSmartly(targetRect) {
    if (!panelEl || !wrapEl) return;
    const W = window.innerWidth, H = window.innerHeight;
    if (W <= 540) {
      const mh = Math.max(320, Math.min(600, H - 84));
      panelEl.style.width     = (W - 16) + 'px';
      panelEl.style.left      = '8px';
      panelEl.style.right     = 'auto';
      panelEl.style.top       = 'auto';
      panelEl.style.bottom    = '12px';
      panelEl.style.maxHeight = mh + 'px';
      return;
    }
    panelEl.style.width = '';
    const r = targetRect || (fabEl || wrapEl).getBoundingClientRect();
    const pw = Math.min(356, W - 16);

    let pLeft = (r.left + r.width / 2 < W / 2) ? r.left : (r.right - pw);
    pLeft = Math.min(Math.max(8, pLeft), Math.max(8, W - pw - 8));

    const spaceAbove = r.top - 22;
    const spaceBelow = H - r.bottom - 22;
    panelEl.style.left  = pLeft + 'px';
    panelEl.style.right = 'auto';
    if (spaceAbove >= 380 || spaceAbove >= spaceBelow) {
      const mh = Math.max(220, Math.min(540, spaceAbove));
      panelEl.style.maxHeight = mh + 'px';
      panelEl.style.top       = 'auto';
      panelEl.style.bottom    = Math.max(10, H - r.top + 10) + 'px';
    } else {
      const mh = Math.max(220, Math.min(540, spaceBelow));
      panelEl.style.maxHeight = mh + 'px';
      panelEl.style.bottom    = 'auto';
      panelEl.style.top       = Math.max(10, r.bottom + 10) + 'px';
    }
  }

  function loadSavedPosition() {
    if (!wrapEl) return;
    try {
      const raw = localStorage.getItem(LS_POS);
      if (!raw) return;
      const pos = JSON.parse(raw);
      if (typeof pos.left !== 'number' || typeof pos.top !== 'number') return;
      const edge = pos.dockedEdge || null;
      const coords = getDockedCoords(edge, pos.left, pos.top);
      wrapEl.style.left   = coords.left + 'px';
      wrapEl.style.top    = coords.top  + 'px';
      wrapEl.style.bottom = 'auto';
      applyDockedClasses(edge);
    } catch (e) { /* ignore */ }
  }

  function savePosition() {
    if (!wrapEl) return;
    const r = wrapEl.getBoundingClientRect();
    try {
      localStorage.setItem(LS_POS, JSON.stringify({ left: r.left, top: r.top, dockedEdge }));
    } catch (e) { /* ignore */ }
  }

  function clampWrapToViewport(keepDocked) {
    if (!wrapEl) return null;
    const r = wrapEl.getBoundingClientRect();
    const { fw, fh } = getFabSize();
    const edge = keepDocked ? dockedEdge : null;
    const coords = getDockedCoords(edge, r.left, r.top);
    wrapEl.style.left   = coords.left + 'px';
    wrapEl.style.top    = coords.top  + 'px';
    wrapEl.style.bottom = 'auto';
    if (!keepDocked) applyDockedClasses(null);
    savePosition();
    return { left: coords.left, top: coords.top, right: coords.left + fw, bottom: coords.top + fh, width: fw, height: fh };
  }

  function setupDrag() {
    if (!wrapEl || !fabEl) return;

    const onPointerDown = (e) => {
      const pt = e.touches ? e.touches[0] : e;
      isDragging = true;
      dragMoved = false;
      dragStartX = pt.clientX;
      dragStartY = pt.clientY;
      const r = wrapEl.getBoundingClientRect();
      wrapStartX = r.left;
      wrapStartY = r.top;
      wrapEl.classList.add('fab-dragging');
      wrapEl.classList.remove('fab-float');
      wrapEl.style.bottom = 'auto';
      wrapEl.style.left = wrapStartX + 'px';
      wrapEl.style.top  = wrapStartY + 'px';
      if (e.cancelable) e.preventDefault();
    };

    const onPointerMove = (e) => {
      if (!isDragging) return;
      const pt = e.touches ? e.touches[0] : e;
      const dx = pt.clientX - dragStartX;
      const dy = pt.clientY - dragStartY;
      if (Math.abs(dx) > DRAG_THRESHOLD || Math.abs(dy) > DRAG_THRESHOLD) dragMoved = true;
      if (!dragMoved) return;

      const W = window.innerWidth, H = window.innerHeight;
      const { fw, fh } = getFabSize();
      const tuckX = Math.round(fw * TUCK_RATIO);
      const tuckY = Math.round(fh * TUCK_RATIO);

      let left = Math.min(Math.max(-tuckX, wrapStartX + dx), W - fw + tuckX);
      let top  = Math.min(Math.max(-tuckY, wrapStartY + dy), H - fh + tuckY);

      wrapEl.style.left = left + 'px';
      wrapEl.style.top  = top  + 'px';

      if (!isOpen) applyDockedClasses(detectClosestEdge(left, top));
      if (isOpen)  positionPanelSmartly();
      if (e.cancelable) e.preventDefault();
    };

    const onPointerUp = () => {
      if (!isDragging) return;
      const wasDrag = dragMoved;
      isDragging = false;
      wrapEl.classList.remove('fab-dragging');
      if (wasDrag) {
        dockedBeforeOpen = null;
        const r = wrapEl.getBoundingClientRect();
        const edge = isOpen ? null : detectClosestEdge(r.left, r.top);
        const finalPos = getDockedCoords(edge, r.left, r.top);
        wrapEl.style.left = finalPos.left + 'px';
        wrapEl.style.top  = finalPos.top  + 'px';
        applyDockedClasses(edge);
        savePosition();
        if (isOpen) {
          const { fw, fh } = getFabSize();
          positionPanelSmartly({ left: finalPos.left, top: finalPos.top, right: finalPos.left + fw, bottom: finalPos.top + fh, width: fw, height: fh });
        }
      } else {
        togglePanel();
      }
      dragMoved = false;
    };

    fabEl.addEventListener('mousedown', onPointerDown);
    fabEl.addEventListener('touchstart', onPointerDown, { passive: false });
    window.addEventListener('mousemove', onPointerMove);
    window.addEventListener('touchmove', onPointerMove, { passive: false });
    window.addEventListener('mouseup', onPointerUp);
    window.addEventListener('touchend', onPointerUp);
    window.addEventListener('resize', () => {
      if (wrapEl) {
        clampWrapToViewport(true);
        if (isOpen) positionPanelSmartly();
      }
    });
  }

  // ── Live Context & Smart Diagnostics ──────────────────────
  function getPageLabel(en) {
    const p = window.State?.currentPage || 'home';
    const map = {
      home: en ? 'Home' : 'الرئيسية',
      listing: en ? 'Browse' : 'الأقسام',
      store: en ? 'Store' : 'المتجر',
      rentalstore: en ? 'Rentals' : 'التأجير',
      wallet: en ? 'Wallet' : 'المحفظة',
      myorders: en ? 'My Orders' : 'طلباتي',
      orders: en ? 'Orders' : 'الطلبات',
      settings: en ? 'Settings' : 'الإعدادات',
      vendor: en ? 'Vendor Hub' : 'لوحة المزود',
      driver: en ? 'Driver Hub' : 'لوحة المندوب',
      admin: en ? 'Admin Panel' : 'لوحة الإدارة',
      staff: en ? 'Staff Panel' : 'لوحة الموظف',
      offers: en ? 'Offers' : 'العروض',
      'help-center': en ? 'Help Center' : 'مركز المساعدة',
      'support-chat': en ? 'Live Support' : 'تذاكر الدعم'
    };
    return map[p] || p;
  }

  function renderContextBar() {
    if (!contextBarEl) return;
    const en = _lang() === 'en';
    const u = window.State?.currentUser;
    const chips = [];

    chips.push({ label: `📍 ${getPageLabel(en)}`, cls: '', onClick: () => {} });

    if (u?.role === 'customer') {
      const bal = Number(window.State?.walletBalance || 0).toLocaleString('ar-YE');
      chips.push({
        label: en ? `💰 Wallet: ${bal}` : `💰 محفظتي: ${bal} ر`,
        cls: 'ok',
        onClick: () => _openWalletOrRecharge()
      });

      const myActive = (window.AppData?.orders || []).filter(o => o.customerId === u.uid && !['completed', 'cancelled', 'delivered'].includes(o.status));
      if (myActive.length > 0) {
        chips.push({
          label: en ? `📦 Active (${myActive.length})` : `📦 طلب نشط (${myActive.length})`,
          cls: '',
          onClick: () => _showLiveOrderSnapshot()
        });
      }

      if (typeof window.ph43_cartCount === 'function') {
        const cc = window.ph43_cartCount();
        if (cc > 0) {
          chips.push({
            label: en ? `🛒 Cart (${cc})` : `🛒 السلة (${cc})`,
            cls: '',
            onClick: () => { if (typeof window.ph43_showCart === 'function') { closePanel(); window.ph43_showCart(); } }
          });
        }
      }

      if (u.phoneVerified === false) {
        chips.push({
          label: en ? '⚠️ Verify Phone' : '⚠️ وثّق جوالك',
          cls: 'warn',
          onClick: () => { closePanel(); if (typeof window.startVerification === 'function') window.startVerification('phone'); else _go('settings'); }
        });
      }
    } else if (u?.role === 'vendor' || u?.role === 'provider') {
      const pendingV = (window.AppData?.orders || []).filter(o => (o.vendorId === u.uid || o.providerUid === u.uid) && (o.status === 'pending' || o.status === 'pending_provider')).length;
      chips.push({
        label: en ? `🔔 Pending (${pendingV})` : `🔔 طلبات جديدة (${pendingV})`,
        cls: pendingV > 0 ? 'warn' : 'ok',
        onClick: () => _go('vendor')
      });
    } else if (u?.role === 'driver') {
      const drvOrd = (window.AppData?.orders || []).filter(o => o.assignedDriverId === u.uid && !['completed', 'cancelled', 'delivered'].includes(o.status)).length;
      chips.push({
        label: en ? `🚗 Deliveries (${drvOrd})` : `🚗 توصيلاتك (${drvOrd})`,
        cls: drvOrd > 0 ? 'ok' : '',
        onClick: () => _go('driver')
      });
    } else if (u?.role === 'admin' || u?.role === 'staff') {
      const pRej = (window.AppData?.rejectionRequests || []).filter(r => r.status === 'pending').length;
      const pDep = (window.AppData?.rechargeReqs || []).filter(r => r.status === 'pending').length;
      chips.push({ label: en ? `💳 Deposits (${pDep})` : `💳 إيداعات (${pDep})`, cls: pDep > 0 ? 'warn' : 'ok', onClick: () => _openOrdersByRole() });
      chips.push({ label: en ? `⚖️ Rejections (${pRej})` : `⚖️ طلبات رفض (${pRej})`, cls: pRej > 0 ? 'warn' : '', onClick: () => _openOrdersByRole() });
    }

    contextBarEl.innerHTML = '';
    chips.forEach(c => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hc-ctx-chip' + (c.cls ? ' ' + c.cls : '');
      btn.textContent = c.label;
      btn.onclick = c.onClick;
      contextBarEl.appendChild(btn);
    });
  }

  function renderCategoryBar() {
    if (!catsBarEl) return;
    const en = _lang() === 'en';
    const role = normalizeRole(window.State?.currentUser?.role);
    const allCats = [
      { id: 'all',     ar: 'الكل',           en: 'All' },
      { id: 'orders',  ar: '📦 الطلبات والشراء', en: '📦 Orders' },
      { id: 'wallet',  ar: '💰 المحفظة',       en: '💰 Wallet' },
      { id: 'account', ar: '🔐 الحساب والأمان', en: '🔐 Account' }
    ];
    if (role === 'vendor') allCats.push({ id: 'vendor', ar: '💼 المزود', en: '💼 Vendor' });
    if (role === 'driver') allCats.push({ id: 'driver', ar: '🚗 المندوب', en: '🚗 Driver' });
    if (role === 'admin' || role === 'staff') allCats.push({ id: 'admin', ar: '👑 الإدارة', en: '👑 Admin' });

    catsBarEl.innerHTML = '';
    allCats.forEach(c => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hc-cat-pill' + (activeCat === c.id ? ' active' : '');
      b.textContent = en ? c.en : c.ar;
      b.onclick = () => {
        activeCat = c.id;
        renderCategoryBar();
        showQuickReplies();
      };
      catsBarEl.appendChild(b);
    });
  }

  // ── Live Order Snapshot inside Chat ───────────────────────
  function _statusLabel(st, en) {
    const map = {
      pending:           en ? 'Pending' : 'قيد الانتظار',
      pending_provider:  en ? 'Awaiting Provider' : 'بانتظار المزود',
      pending_admin:     en ? 'Awaiting Admin' : 'بانتظار الإدارة',
      accepted:          en ? 'Accepted' : 'تم القبول',
      with_driver:       en ? 'Out for Delivery' : 'مع المندوب 🚗',
      delivered:         en ? 'Delivered' : 'تم التسليم',
      completed:         en ? 'Completed' : 'مكتمل ✅',
      cancelled:         en ? 'Cancelled' : 'ملغي ❌',
      pending_rejection: en ? 'Rejection Pending' : 'طلب رفض معلق ⏳'
    };
    return map[st] || st || (en ? 'Unknown' : 'غير محدد');
  }

  function _showLiveOrderSnapshot(explicitQuery) {
    const en = _lang() === 'en';
    const u = window.State?.currentUser;
    if (!u || u.role === 'guest') {
      addRichBotMsg({
        title: en ? '🔑 Sign In Required' : '🔑 يلزم تسجيل الدخول',
        body: en ? 'Please sign in to inspect your personal orders.' : 'يرجى تسجيل الدخول لمتابعة طلباتك الخاصة.',
        actions: [{ icon: '🔑', label: 'دخول', labelEn: 'Sign In', fn: () => _go('login') }]
      });
      return true;
    }

    const orders = (window.AppData?.orders || []).filter(o =>
      o.customerId === u.uid || o.vendorId === u.uid || o.providerUid === u.uid || o.assignedDriverId === u.uid || u.role === 'admin' || u.role === 'staff'
    );

    let matched = orders;
    const ordCodeMatch = String(explicitQuery || '').match(/#?[A-Za-z0-9_-]{4,}/);
    if (ordCodeMatch) {
      const token = ordCodeMatch[0].replace(/^#/, '').toLowerCase();
      const specific = orders.filter(o => String(o.orderId || o.id || '').toLowerCase().includes(token));
      if (specific.length) matched = specific;
    }

    const recent = matched.slice(-3).reverse();
    if (!recent.length) {
      addRichBotMsg({
        title: en ? '📦 Orders' : '📦 حالة الطلبات',
        body: en ? 'You have no matching orders yet.' : 'لا توجد طلبات مسجلة تطابق طلبك حالياً.',
        actions: [{ icon: '🛍️', label: 'ابدأ التسوق', labelEn: 'Browse Now', fn: () => _go('home') }]
      });
      return true;
    }

    const cardsHtml = recent.map(o => {
      const code = _esc(o.orderId || String(o.id || '').slice(0, 8));
      const amt  = Number(o.total || o.totalAmount || o.price || 0).toLocaleString('ar-YE');
      const st   = _esc(_statusLabel(o.status, en));
      return `<div class="hc-live-card">
        <div class="hc-live-card-head">
          <span>#${code}</span>
          <span style="color:#a78bfa">${st}</span>
        </div>
        <div style="opacity:0.85">${_esc(o.serviceName || o.storeName || (Array.isArray(o.items) && o.items[0]?.name) || (en ? 'Mahjooz Order' : 'طلب محجوز'))}</div>
        <div style="font-weight:800">${amt} ${en ? 'RY' : 'ريال'}</div>
      </div>`;
    }).join('');

    addRichBotMsg({
      title: en ? '📦 Latest Orders Snapshot' : '📦 ملخص أحدث طلباتك',
      body: en ? 'Here is your real-time order status:' : 'إليك حالة طلباتك مباشرة من النظام:',
      extraHtml: cardsHtml,
      actions: [{ icon: '📋', label: 'فتح صفحة الطلبات', labelEn: 'Open Orders', fn: () => _openOrdersByRole() }]
    });
    return true;
  }

  // ── Live Catalog / Store / Service Search inside Chat ───────
  function _searchPlatformItems(rawQuery) {
    const q = _norm(rawQuery);
    const terms = _tokens(q);
    if (!terms.length && !q.includes('#')) return [];
    const results = [];

    const checkMatch = (obj, fields) => {
      const hay = _norm(fields.map(f => obj[f] || '').join(' '));
      return terms.some(t => t.length >= 3 && hay.includes(t));
    };

    (window.AppData?.storeProducts || []).filter(p => p.active !== false).forEach(p => {
      if (checkMatch(p, ['name', 'sku', 'desc'])) {
        results.push({ type: 'product', item: p, price: p.price, fn: () => _go('store', { storeId: p.storeId, productId: p.id }) });
      }
    });
    (window.AppData?.services || []).forEach(s => {
      if (checkMatch(s, ['name', 'sku', 'desc'])) {
        results.push({ type: 'service', item: s, price: s.price, fn: () => _go('service', { id: s.id }) });
      }
    });
    (window.AppData?.stores || []).filter(s => s.active !== false).forEach(s => {
      if (checkMatch(s, ['name', 'desc'])) {
        results.push({ type: 'store', item: s, price: null, fn: () => _go('store', { storeId: s.id }) });
      }
    });
    return results.slice(0, 3);
  }

  // ── Intent Scoring Engine ─────────────────────────────────
  function findBestIntents(queryText) {
    const qNorm = _norm(queryText);
    const qToks = _tokens(qNorm);
    const role  = normalizeRole(window.State?.currentUser?.role);
    const rawRole = window.State?.currentUser?.role || 'guest';

    const scored = [];
    KB.forEach(entry => {
      let score = 0;
      const roleMatch = entry.roles.includes(role) || entry.roles.includes(rawRole) || entry.roles.includes('all');
      if (roleMatch) score += 1.5;

      const qText = _norm(entry.q + ' ' + entry.qEn);
      entry.kw.forEach(k => {
        const nk = _norm(k);
        if (qNorm.includes(nk)) score += 6;
        else if (qToks.some(t => t.length >= 3 && (nk.includes(t) || t.includes(nk)))) score += 3.5;
      });
      qToks.forEach(t => {
        if (t.length >= 3 && qText.includes(t)) score += 2.5;
      });
      if (score >= 4.5) scored.push({ entry, score });
    });

    scored.sort((a, b) => b.score - a.score);
    return scored.map(x => x.entry);
  }

  // ── Inline Live Support Ticket Form ───────────────────────
  function showTicketForm(prefillSubject) {
    const en = _lang() === 'en';
    const u = window.State?.currentUser;
    if (!u || u.role === 'guest') {
      addRichBotMsg({
        title: en ? '🔑 Sign In Required' : '🔑 يلزم تسجيل الدخول',
        body: en ? 'Sign in first to open a support ticket with our team.' : 'سجّل دخولك أولاً لتتمكن من إرسال تذكرة دعم مباشر للفريق المختص.',
        actions: [{ icon: '🔑', label: 'تسجيل الدخول', labelEn: 'Sign In', fn: () => _go('login') }]
      });
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'hc-msg bot hc-msg-wide';
    const subjVal = _esc(prefillSubject || lastUnmatchedQuery || '');
    wrap.innerHTML = `
      <div class="hc-msg-title">${en ? '🎫 Open Live Support Ticket' : '🎫 فتح تذكرة دعم فني مباشر'}</div>
      <div class="hc-ticket-form">
        <input class="hc-tk-subj" placeholder="${en ? 'Issue subject...' : 'عنوان المشكلة أو الاستفسار...'}" value="${subjVal}">
        <textarea class="hc-tk-desc" rows="2" placeholder="${en ? 'Describe details (order #, amount, etc.)...' : 'اشرح التفاصيل (رقم الطلب، المبلغ، إلخ)...'}"></textarea>
        <div style="display:flex;gap:6px">
          <select class="hc-tk-prio" style="flex:1">
            <option value="medium">${en ? 'Priority: Normal' : 'الأولوية: عادية'}</option>
            <option value="high">${en ? 'Priority: Urgent' : 'الأولوية: عاجلة'}</option>
          </select>
          <button type="button" class="hc-action-btn hc-tk-submit" style="padding:6px 12px">${en ? 'Send 🎫' : 'إرسال 🎫'}</button>
        </div>
      </div>`;

    const submitBtn = wrap.querySelector('.hc-tk-submit');
    submitBtn.onclick = async () => {
      const subj = wrap.querySelector('.hc-tk-subj').value.trim();
      const desc = wrap.querySelector('.hc-tk-desc').value.trim() || subj;
      const prio = wrap.querySelector('.hc-tk-prio').value || 'medium';
      if (!subj) {
        if (typeof window.toast === 'function') window.toast(en ? 'Enter a subject' : 'أدخل عنواناً للتذكرة', 'warning');
        return;
      }
      submitBtn.disabled = true;
      submitBtn.textContent = en ? 'Sending...' : 'جاري الإرسال...';
      try {
        let ticketId = null;
        if (window.chatManager && typeof window.chatManager.createSupportTicket === 'function') {
          ticketId = await window.chatManager.createSupportTicket(u.uid, subj, desc, prio);
        } else if (typeof window.fsAdd === 'function') {
          ticketId = await window.fsAdd('support_tickets', { userId: u.uid, subject: subj, description: desc, priority: prio, status: 'open', createdAt: new Date() });
        }
        wrap.innerHTML = `<div class="hc-msg-title">✅ ${en ? 'Support Ticket Created' : 'تم إرسال تذكرة الدعم بنجاح'}</div>
          <div class="hc-msg-body">${en ? 'Our team was notified. Ticket ID:' : 'تم إشعار موظفي الدعم وسيتم الرد عليك قريباً. رقم التذكرة:'} <strong>${_esc(String(ticketId || 'OK').slice(0, 10))}</strong></div>
          <div class="hc-msg-actions"></div>`;
        const actBox = wrap.querySelector('.hc-msg-actions');
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'hc-action-btn';
        b.textContent = en ? '💬 View Support Tickets' : '💬 متابعة تذاكر الدعم';
        b.onclick = () => _go(u.role === 'customer' ? 'support-chat' : 'suggestions-complaints');
        actBox.appendChild(b);
      } catch (err) {
        submitBtn.disabled = false;
        submitBtn.textContent = en ? 'Send 🎫' : 'إرسال 🎫';
        addRichBotMsg({
          title: en ? '⚠️ Connection Issue' : '⚠️ تعذر إرسال التذكرة',
          body: en ? 'Could not reach server; you can open Suggestions/Support page or WhatsApp.' : 'تعذر الإرسال المباشر الآن — يمكنك استخدام صفحة الشكاوى أو واتساب.',
          actions: [{ icon: '📝', label: 'الاقتراحات والشكاوى', labelEn: 'Feedback Page', fn: () => _go('suggestions-complaints') }]
        });
      }
      messagesEl.scrollTop = messagesEl.scrollHeight;
    };

    messagesEl.appendChild(wrap);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  // ── Messaging UI Builders ─────────────────────────────────
  function addUserMsg(text) {
    const msg = document.createElement('div');
    msg.className = 'hc-msg user';
    msg.textContent = text;
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addRichBotMsg({ title, body, extraHtml, actions }) {
    const en = _lang() === 'en';
    const msg = document.createElement('div');
    msg.className = 'hc-msg bot';

    if (title) {
      const tEl = document.createElement('div');
      tEl.className = 'hc-msg-title';
      tEl.textContent = title;
      msg.appendChild(tEl);
    }
    if (body) {
      const bEl = document.createElement('div');
      bEl.className = 'hc-msg-body';
      bEl.textContent = body;
      msg.appendChild(bEl);
    }
    if (extraHtml) {
      const ex = document.createElement('div');
      ex.innerHTML = extraHtml;
      msg.appendChild(ex);
    }
    if (Array.isArray(actions) && actions.length) {
      const actRow = document.createElement('div');
      actRow.className = 'hc-msg-actions';
      actions.forEach(a => {
        if (a.href) {
          const link = document.createElement('a');
          link.className = 'hc-action-btn' + (a.cls ? ' ' + a.cls : '');
          link.href = a.href;
          link.target = '_blank';
          link.rel = 'noopener';
          link.textContent = `${a.icon ? a.icon + ' ' : ''}${en && a.labelEn ? a.labelEn : a.label}`;
          actRow.appendChild(link);
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'hc-action-btn' + (a.cls ? ' ' + a.cls : '');
          btn.textContent = `${a.icon ? a.icon + ' ' : ''}${en && a.labelEn ? a.labelEn : a.label}`;
          btn.onclick = a.fn;
          actRow.appendChild(btn);
        }
      });
      msg.appendChild(actRow);
    }
    messagesEl.appendChild(msg);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function showTypingAndReply(replyFn) {
    const typing = document.createElement('div');
    typing.className = 'hc-msg bot';
    typing.innerHTML = '<div class="hc-typing"><span></span><span></span><span></span></div>';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;
    setTimeout(() => {
      if (typing.parentNode) typing.remove();
      replyFn();
    }, 220);
  }

  function showQuickReplies(filterQuery) {
    if (!qrEl) return;
    const en = _lang() === 'en';
    const role = normalizeRole(window.State?.currentUser?.role);
    const rawRole = window.State?.currentUser?.role || 'guest';

    let items;
    if (filterQuery && filterQuery.trim().length >= 2) {
      items = findBestIntents(filterQuery).slice(0, 3);
    } else {
      items = KB.filter(x => {
        const matchRole = x.roles.includes(role) || x.roles.includes(rawRole) || role === 'admin';
        const matchCat  = activeCat === 'all' || x.cat === activeCat;
        return matchRole && matchCat;
      }).slice(0, 5);
    }

    qrEl.innerHTML = '';
    items.forEach(entry => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hc-qr';
      btn.textContent = en ? entry.qEn : entry.q;
      btn.onclick = () => {
        addUserMsg(en ? entry.qEn : entry.q);
        showTypingAndReply(() => {
          if (entry.dynamic === 'live_orders') _showLiveOrderSnapshot();
          else addRichBotMsg({ title: en ? entry.qEn : entry.q, body: en ? entry.aEn : entry.a, actions: entry.actions });
        });
      };
      qrEl.appendChild(btn);
    });
  }

  function _updateDynamicWhatsAppLink() {
    const waAnchor = document.getElementById('hc-wa-channel');
    if (!waAnchor) return;
    const en = _lang() === 'en';
    const wa = resolveSupportWhatsApp();
    if (wa) {
      waAnchor.href = 'https://wa.me/' + wa + '?text=' + encodeURIComponent(en ? 'Hello, I need help on Mahjooz platform' : 'مرحباً، أحتاج مساعدة في منصة محجوز');
      waAnchor.style.display = '';
    } else {
      waAnchor.style.display = 'none';
    }
  }

  function handleUserQuery(text) {
    const en = _lang() === 'en';
    const norm = _norm(text);

    // 1. Live Order Lookup shortcut (#ID or order status intent)
    const isOrderStatusAsk = /(#?[a-z0-9]{4,}|وين طلبي|حاله طلب|تتبع|track|my order|order status)/.test(norm)
      && (norm.includes('طلب') || norm.includes('order') || norm.includes('#'));
    if (isOrderStatusAsk && /حاله|وين|اين|status|where|track|#/.test(norm)) {
      _showLiveOrderSnapshot(text);
      return;
    }

    // 2. Direct Support Ticket request
    if (/(تذكره|دعم فني|موظف|شكوي|تواصل مع الاداره|ticket|support agent|human)/.test(norm)) {
      lastUnmatchedQuery = text;
      showTicketForm(text);
      return;
    }

    // 3. Intent Engine Match
    const hits = findBestIntents(text);
    const catalogHits = _searchPlatformItems(text);

    if (hits.length > 0) {
      const top = hits[0];
      let extraHtml = '';
      const actions = [...(top.actions || [])];

      if (catalogHits.length > 0) {
        extraHtml = catalogHits.map(h => `<div class="hc-live-card"><div class="hc-live-card-head"><span>${h.type === 'store' ? '🏪' : h.type === 'service' ? '🔷' : '📦'} ${_esc(h.item.name)}</span>${h.price ? `<span style="color:#a78bfa">${Number(h.price).toLocaleString('ar-YE')} ر</span>` : ''}</div></div>`).join('');
        catalogHits.forEach(h => {
          const arLbl = catalogHits.length === 1 ? (h.type === 'store' ? 'فتح المتجر' : h.type === 'service' ? 'عرض الخدمة' : 'عرض المنتج') : h.item.name.slice(0, 16);
          const enLbl = catalogHits.length === 1 ? (h.type === 'store' ? 'Open Store' : h.type === 'service' ? 'View Service' : 'View Product') : h.item.name.slice(0, 16);
          actions.push({ icon: '👁️', label: arLbl, labelEn: enLbl, fn: h.fn });
        });
      }
      addRichBotMsg({
        title: en ? top.qEn : top.q,
        body: en ? top.aEn : top.a,
        extraHtml,
        actions
      });
      return;
    }

    // 4. Platform Product / Service / Store Search Fallback
    if (catalogHits.length > 0) {
      const extraHtml = catalogHits.map(h => `<div class="hc-live-card"><div class="hc-live-card-head"><span>${h.type === 'store' ? '🏪' : h.type === 'service' ? '🔷' : '📦'} ${_esc(h.item.name)}</span>${h.price ? `<span style="color:#a78bfa">${Number(h.price).toLocaleString('ar-YE')} ر</span>` : ''}</div></div>`).join('');
      addRichBotMsg({
        title: en ? '🔎 Found Matching Results in Platform' : '🔎 وجدت نتائج مطابقة في المنصة:',
        body: en ? 'Tap any item below to open it directly:' : 'اضغط لفتح العنصر المطلوب مباشرة:',
        extraHtml,
        actions: catalogHits.map(h => ({
          icon: '↗️',
          label: catalogHits.length === 1 ? (h.type === 'store' ? 'فتح المتجر' : h.type === 'service' ? 'عرض الخدمة' : 'عرض المنتج') : h.item.name.slice(0, 18),
          labelEn: catalogHits.length === 1 ? (h.type === 'store' ? 'Open Store' : h.type === 'service' ? 'View Service' : 'View Product') : h.item.name.slice(0, 18),
          fn: h.fn
        }))
      });
      return;
    }

    // 5. Helpful Guided Escalation (Ticket + Help Center + WhatsApp if configured)
    lastUnmatchedQuery = text;
    const wa = resolveSupportWhatsApp();
    const escActions = [
      { icon: '🎫', label: 'فتح تذكرة دعم مباشر', labelEn: 'Open Support Ticket', fn: () => showTicketForm(text) },
      { icon: '📚', label: 'مركز المساعدة', labelEn: 'Help Center', fn: () => _go('help-center') }
    ];
    if (wa) {
      escActions.push({
        icon: '💬', label: 'واتساب', labelEn: 'WhatsApp', cls: 'wa',
        href: 'https://wa.me/' + wa + '?text=' + encodeURIComponent(text)
      });
    }
    addRichBotMsg({
      title: en ? '🤔 Need a Specialist?' : '🤔 كيف تحب نساعدك أكثر؟',
      body: en
        ? 'I could not match an exact guide for that query. You can open a live support ticket or browse the full Help Center.'
        : 'لم أجد إجابة دقيقة لهذا السؤال بعينه — يمكنك فتح تذكرة دعم مباشر لفريق الخدمة خلال ثوانٍ أو زيارة مركز المساعدة.',
      actions: escActions
    });
  }

  window._hcSend = function () {
    if (!inputEl) return;
    const text = inputEl.value.trim();
    if (!text) return;
    inputEl.value = '';
    addUserMsg(text);
    showQuickReplies('');
    showTypingAndReply(() => handleUserQuery(text));
  };

  // ── UI Build & Lifecycle ──────────────────────────────────
  function _renderWelcome() {
    const en = _lang() === 'en';
    const u = window.State?.currentUser;
    const name = u?.name ? ` ${u.name.split(' ')[0]}` : '';
    const role = normalizeRole(u?.role);
    const greetings = {
      customer: en ? `Welcome${name}! 👋 Ask anything or tap a topic below to jump straight to any feature.` : `أهلاً بك${name}! 👋 أنا مساعد محجوز الذكي.\nاسألني أي سؤال، ابحث عن منتج أو طلب، أو اختر من الأقسام أعلاه.`,
      vendor:   en ? `Welcome Partner${name}! 💼 Manage orders, variant prices & profits directly from here.` : `أهلاً بك شريكنا${name}! 💼 أسألني عن قبول الطلبات، تعديل الفئات والأسعار، أو سحب الأرباح.`,
      driver:   en ? `Hello Captain${name}! 🚗 Ask about deliveries, navigation or COD settlements.` : `أهلاً كابتن${name}! 🚗 اسألني عن التوصيل، الخرائط، أو توريد عهدة الكاش.`,
      admin:    en ? `Admin Assistant ready${name} 👑 Quick diagnostics & direct jumps enabled.` : `مرحباً بك في الإدارة${name} 👑 يمكنك فحص الإيداعات المعلقة وطلبات الرفض والتنقل السريع.`,
      staff:    en ? `Staff Assistant ready${name} 🖥️ Quick diagnostics & support enabled.` : `أهلاً بك في فريق العمل${name} 🖥️ جاهز لمساعدتك في المهام والتذاكر.`,
      guest:    en ? `Welcome to Mahjooz! 👋 Browse stores, services & deals, or sign in anytime.` : `أهلاً بك في محجوز! 👋 يمكنك الاستفسار عن الخدمات والعروض أو إنشاء حساب للطلب.`
    };
    addRichBotMsg({
      body: greetings[role] || greetings.customer,
      actions: [
        { icon: '📚', label: 'مركز المساعدة', labelEn: 'Help Center', fn: () => _go('help-center') },
        ...(u?.role === 'customer' ? [{ icon: '📦', label: 'حالة طلباتي', labelEn: 'Track Orders', fn: () => _showLiveOrderSnapshot() }] : [])
      ]
    });
  }

  function _syncPanelTexts() {
    if (!panelEl) return;
    const en = _lang() === 'en';
    panelEl.dir = en ? 'ltr' : 'rtl';
    const nameEl = panelEl.querySelector('.hc-header-name-txt');
    const stEl   = panelEl.querySelector('.hc-header-status-txt');
    const stopEl = panelEl.querySelector('#hc-stop-btn');
    const clrEl  = panelEl.querySelector('#hc-clear-btn');
    const tkEl   = panelEl.querySelector('#hc-ticket-btn');
    const waEl   = panelEl.querySelector('#hc-wa-channel');
    if (nameEl) nameEl.textContent = en ? 'Mahjooz Smart Assistant' : 'مساعد محجوز الذكي';
    if (stEl)   stEl.textContent   = en ? 'Online · Context-Aware' : 'متاح الآن · ذكاء تفاعلي';
    if (stopEl) stopEl.textContent = en ? 'Hide' : 'إخفاء';
    if (clrEl)  clrEl.title        = en ? 'Clear Chat' : 'مسح المحادثة';
    if (tkEl)   tkEl.textContent   = en ? '🎫 Live Support Ticket' : '🎫 فتح تذكرة دعم';
    if (waEl)   waEl.textContent   = en ? '💬 WhatsApp Support' : '💬 واتساب الدعم';
    if (inputEl) inputEl.placeholder = en ? 'Ask a question or search product/#order...' : 'اكتب سؤالك، اسم منتج، أو رقم طلب...';
    _updateDynamicWhatsAppLink();
  }

  function buildUI() {
    wrapEl = document.createElement('div');
    wrapEl.id = 'help-fab-wrap';
    wrapEl.className = 'fab-float';

    fabEl = document.createElement('button');
    fabEl.id = 'help-fab';
    fabEl.type = 'button';
    fabEl.title = 'مساعد محجوز الذكي — اسحب لتحريك المكان أو للأطراف لإخفائه';
    fabEl.innerHTML = '<span class="fab-badge">؟</span><span class="hc-fab-ic">💬</span>';

    panelEl = document.createElement('div');
    panelEl.id = 'help-chat-panel';
    panelEl.innerHTML = `
      <div class="hc-header">
        <div class="hc-avatar">🤖</div>
        <div class="hc-header-text">
          <div class="hc-header-name">
            <span class="hc-header-name-txt">مساعد محجوز الذكي</span>
            <span class="hc-pro-pill">PRO</span>
          </div>
          <div class="hc-header-status">
            <span class="hc-status-dot"></span>
            <span class="hc-header-status-txt">متاح الآن · ذكاء تفاعلي</span>
          </div>
        </div>
        <div class="hc-header-actions">
          <button type="button" class="hc-btn-icon" id="hc-clear-btn" title="مسح المحادثة">🗑️</button>
          <button type="button" class="hc-btn-icon hc-btn-stop" id="hc-stop-btn" title="إخفاء الزر العائم">إخفاء</button>
          <button type="button" class="hc-btn-icon" id="hc-close-btn" title="إغلاق">✕</button>
        </div>
      </div>
      <div class="hc-context-bar" id="hc-context-bar"></div>
      <div class="hc-cats-bar" id="hc-cats-bar"></div>
      <div class="hc-messages" id="hc-messages"></div>
      <div class="hc-quick-replies" id="hc-qr"></div>
      <div class="hc-channels-row">
        <button type="button" class="hc-channel-btn ticket" id="hc-ticket-btn">🎫 فتح تذكرة دعم</button>
        <a class="hc-channel-btn wa" id="hc-wa-channel" href="#" target="_blank" rel="noopener">💬 واتساب الدعم</a>
      </div>
      <div class="hc-footer">
        <input class="hc-input" id="hc-input" placeholder="اكتب سؤالك، اسم منتج، أو رقم طلب..." autocomplete="off" />
        <button type="button" class="hc-send" id="hc-send-btn">➤</button>
      </div>`;

    wrapEl.appendChild(fabEl);
    document.body.appendChild(panelEl);
    document.body.appendChild(wrapEl);

    messagesEl   = document.getElementById('hc-messages');
    inputEl      = document.getElementById('hc-input');
    contextBarEl = document.getElementById('hc-context-bar');
    catsBarEl    = document.getElementById('hc-cats-bar');
    qrEl         = document.getElementById('hc-qr');

    document.getElementById('hc-close-btn').onclick  = closePanel;
    document.getElementById('hc-stop-btn').onclick   = hideAssistantPermanently;
    document.getElementById('hc-clear-btn').onclick  = () => {
      if (messagesEl) messagesEl.innerHTML = '';
      _renderWelcome();
      showQuickReplies('');
    };
    document.getElementById('hc-ticket-btn').onclick = () => showTicketForm('');
    document.getElementById('hc-send-btn').onclick   = () => window._hcSend();

    if (inputEl) {
      inputEl.addEventListener('input', () => showQuickReplies(inputEl.value));
      inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') window._hcSend(); });
    }

    _syncPanelTexts();
    loadSavedPosition();
    setupDrag();
    syncVisibility();
  }

  function openPanel() {
    isOpen = true;
    wrapEl.classList.add('is-open');
    dockedBeforeOpen = dockedEdge;
    applyDockedClasses(null);
    const targetRect = clampWrapToViewport(false);
    _syncPanelTexts();
    positionPanelSmartly(targetRect);
    panelEl.classList.add('open');
    fabEl.classList.add('open');
    fabEl.innerHTML = '<span class="hc-fab-ic">✕</span>';
    wrapEl.classList.remove('fab-float');

    currentRole = normalizeRole(window.State?.currentUser?.role);
    renderContextBar();
    renderCategoryBar();
    if (!messagesEl.children.length) _renderWelcome();
    showQuickReplies(inputEl?.value || '');
    updateFabAlertBadge();
  }

  function closePanel() {
    isOpen = false;
    wrapEl.classList.remove('is-open');
    panelEl.classList.remove('open');
    fabEl.classList.remove('open');
    fabEl.innerHTML = '<span class="fab-badge">؟</span><span class="hc-fab-ic">💬</span>';
    updateFabAlertBadge();
    if (dockedBeforeOpen) {
      applyDockedClasses(dockedBeforeOpen);
      clampWrapToViewport(true);
      dockedBeforeOpen = null;
    } else if (!dockedEdge && !isHiddenByUser()) {
      wrapEl.classList.add('fab-float');
    }
  }

  function togglePanel() {
    if (isOpen) closePanel();
    else openPanel();
  }

  function hideAssistantPermanently() {
    try { localStorage.setItem(LS_HIDDEN, '1'); } catch (e) { /* ignore */ }
    closePanel();
    if (wrapEl) wrapEl.style.display = 'none';
    if (panelEl) panelEl.style.display = 'none';
    if (typeof window.toast === 'function') {
      const en = _lang() === 'en';
      window.toast(en ? 'Assistant hidden. Re-enable anytime from Settings.' : 'تم إخفاء الزر العائم. يمكنك إعادة تفعيله في أي وقت من الإعدادات ✨', 'info');
    }
  }

  window._hcShowAssistant = function () {
    try { localStorage.removeItem(LS_HIDDEN); } catch (e) { /* ignore */ }
    syncVisibility();
    if (typeof window.toast === 'function') {
      const en = _lang() === 'en';
      window.toast(en ? 'Smart Assistant enabled ✅' : 'تم تفعيل مساعد محجوز الذكي ✅', 'success');
    }
  };

  window._hcToggleAssistant = function (enabled) {
    if (enabled) window._hcShowAssistant();
    else hideAssistantPermanently();
  };

  window._hcIsAssistantVisible = function () {
    return !isHiddenByUser();
  };

  function init() {
    if (document.getElementById('help-fab-wrap')) return;
    buildUI();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(init, 600));
  } else {
    setTimeout(init, 600);
  }

  window.addEventListener('mahjooz:rendered', () => {
    if (!wrapEl) return;
    const role = normalizeRole(window.State?.currentUser?.role);
    if (role !== currentRole) {
      currentRole = role;
      activeCat = 'all';
      if (messagesEl) messagesEl.innerHTML = '';
    }
    syncVisibility();
    if (isOpen) {
      renderContextBar();
      _syncPanelTexts();
    }
  });

  setInterval(() => {
    if (!wrapEl) return;
    const norm = normalizeRole(window.State?.currentUser?.role);
    if (norm && norm !== currentRole) {
      currentRole = norm;
      activeCat = 'all';
      if (messagesEl) messagesEl.innerHTML = '';
    }
    syncVisibility();
  }, 2000);

  console.log('[HelpChatbot PRO] ✅ المساعد الذكي المتكامل جاهز 🤖💬');
})();
