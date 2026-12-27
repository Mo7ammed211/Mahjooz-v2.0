/**
 * 🚨 وحدة مراقبة الرفض وإدارة الإنذارات الآلية (Rejection & Cancellation Monitor)
 * --------------------------------------------------------------------------
 * تمكن الإدارة من مراقبة المناديب والعملاء الذين يرفضون أو يلغون الطلبات بتكرار،
 * وإصدار إنذارات آلية عند تجاوز الحدود المحددة، مع خيارات التحذير المباشر وتجميد الحسابات.
 */

(function () {
  'use me strict';

  // الإعدادات الافتراضية
  const DEFAULT_SETTINGS = {
    threshold: 3,        // عدد الطلبات المرفوضة/الملغاة
    timeframeHours: 24,  // النافذة الزمنية بالساعات (مثلاً خلال 24 ساعة)
  };

  // جلب الإعدادات من التخزين المحالي
  window.getRejectionMonitorSettings = function () {
    try {
      const saved = localStorage.getItem('mahjooz_rejection_settings');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    return { ...DEFAULT_SETTINGS };
  };

  // حفظ الإعدادات
  window.saveRejectionMonitorSettings = function (newSettings) {
    try {
      localStorage.setItem('mahjooz_rejection_settings', JSON.stringify(newSettings));
      toast('✅ تم حفظ إعدادات رادار الإنذارات بنجاح', 'success');
      if (typeof window.renderAdmin === 'function' && State.adminTab === 'rejection_monitor') {
        window.renderAdmin();
      }
    } catch (e) {
      toast('❌ فشل حفظ الإعدادات', 'error');
    }
  };

  // ── 1. الخوارزمية المركزية لتحليل بيانات الرفض والإلغاء ──
  window.calculateRejectionStats = function () {
    const orders = AppData.orders || [];
    const users = AppData.users || [];
    const settings = window.getRejectionMonitorSettings();
    const cutoffTime = Date.now() - (settings.timeframeHours * 60 * 60 * 1000);

    const driversMap = {};
    const customersMap = {};

    // تصفية وحصر جميع المستخدمين من نوع مندوب أو عميل
    users.forEach(u => {
      if (u.role === 'driver') {
        driversMap[u.uid] = {
          user: u,
          totalAssigned: 0,
          rejectionsTotal: 0,
          rejectionsInTimeframe: 0,
          reasonsMap: {},
          lastRejectionTime: 0,
          orders: []
        };
      } else if (u.role === 'customer') {
        customersMap[u.uid] = {
          user: u,
          totalAssigned: 0,
          rejectionsTotal: 0,
          rejectionsInTimeframe: 0,
          reasonsMap: {},
          lastRejectionTime: 0,
          orders: []
        };
      }
    });

    // مراحلة حساب حالات الطلبات
    orders.forEach(o => {
      const orderTime = o.updatedAt ? (o.updatedAt.toDate ? o.updatedAt.toDate().getTime() : new Date(o.updatedAt).getTime())
                      : o.createdAt ? (o.createdAt.toDate ? o.createdAt.toDate().getTime() : new Date(o.createdAt).getTime())
                      : 0;

      // ── أ) تقييم المندوب ──
      const driverKey = o.driverId || o.driverUid || (o.rejectionRequest?.requestedByRole === 'driver' ? o.rejectionRequest.requestedByUid : null);
      if (driverKey && driversMap[driverKey]) {
        const stats = driversMap[driverKey];
        stats.totalAssigned++;

        const isDriverReq = o.rejectionRequest?.requestedByRole === 'driver' || o.rejectionDecision?.requestedByRole === 'driver';
        const isDriverRejection = isDriverReq ||
                                  ['driver_rejected', 'rejected', 'not_met', 'returned', 'failed_delivery'].includes(o.status) ||
                                  (o.cancelledBy === 'driver');

        if (isDriverRejection) {
          stats.rejectionsTotal++;
          stats.orders.push({ order: o, type: 'driver', time: orderTime });
          
          if (orderTime > stats.lastRejectionTime) {
            stats.lastRejectionTime = orderTime;
          }

          if (orderTime >= cutoffTime) {
            stats.rejectionsInTimeframe++;
          }

          const reason = (isDriverReq ? o.rejectionRequest?.reasonLabel : null) || o.notMetReason || o.rejectionReason || o.cancelReason || 'رفض/إرجاع بدون سبب مخصص';
          stats.reasonsMap[reason] = (stats.reasonsMap[reason] || 0) + 1;
        }
      }

      // ── ب) تقييم العميل ──
      const customerKey = o.customerId || o.userId || (o.rejectionRequest?.requestedByRole === 'customer' ? o.rejectionRequest.requestedByUid : null);
      if (customerKey && customersMap[customerKey]) {
        const stats = customersMap[customerKey];
        stats.totalAssigned++;

        const isCustReq = o.rejectionRequest?.requestedByRole === 'customer' || o.rejectionDecision?.requestedByRole === 'customer';
        const isCustomerCancellation = isCustReq ||
                                      ['cancelled', 'customer_cancelled'].includes(o.status) ||
                                      (o.cancelledBy === 'customer') ||
                                      (o.status === 'not_met' || o.status === 'inspection_not_met');

        if (isCustomerCancellation) {
          stats.rejectionsTotal++;
          stats.orders.push({ order: o, type: 'customer', time: orderTime });

          if (orderTime > stats.lastRejectionTime) {
            stats.lastRejectionTime = orderTime;
          }

          if (orderTime >= cutoffTime) {
            stats.rejectionsInTimeframe++;
          }

          const reason = (isCustReq ? o.rejectionRequest?.reasonLabel : null) || o.cancelReason || o.notMetReason || 'إلغاء الطلب من قبل العميل';
          stats.reasonsMap[reason] = (stats.reasonsMap[reason] || 0) + 1;
        }
      }
    });

    // تحويل المخططات إلى مصفوفات معالجة مع حساب مؤشرات الإنذار
    const processStatsArray = (map) => {
      return Object.values(map)
        .filter(item => item.rejectionsTotal > 0 || item.totalAssigned > 0)
        .map(item => {
          const isWarned = item.rejectionsInTimeframe >= settings.threshold;
          const rate = item.totalAssigned > 0 ? Math.round((item.rejectionsTotal / item.totalAssigned) * 100) : 0;
          
          // تحويل خريطة الأسباب لأبرز الأسباب
          const topReasons = Object.entries(item.reasonsMap)
            .sort((a, b) => b[1] - a[1])
            .map(([reason, count]) => ({ reason, count }));

          return {
            ...item,
            isWarned,
            rate,
            topReasons
          };
        })
        .sort((a, b) => {
          // الترتيب: المتجاوزون أولاً، ثم حسب عدد الرفض بالنافذة الحالية
          if (a.isWarned !== b.isWarned) return a.isWarned ? -1 : 1;
          return b.rejectionsInTimeframe - a.rejectionsInTimeframe;
        });
    };

    const driversStats = processStatsArray(driversMap);
    const customersStats = processStatsArray(customersMap);

    const warnedDrivers = driversStats.filter(s => s.isWarned);
    const warnedCustomers = customersStats.filter(s => s.isWarned);

    const totalRejectionsCount = driversStats.reduce((acc, s) => acc + s.rejectionsTotal, 0) +
                                 customersStats.reduce((acc, s) => acc + s.rejectionsTotal, 0);

    return {
      driversStats,
      customersStats,
      warnedDriversCount: warnedDrivers.length,
      warnedCustomersCount: warnedCustomers.length,
      totalWarnedCount: warnedDrivers.length + warnedCustomers.length,
      totalRejectionsCount,
      settings
    };
  };

  // ── 2. دالة شريط التحذير الفوري العلوي للإدارة ──
  window.renderRejectionGlobalBanner = function () {
    const stats = window.calculateRejectionStats();
    if (!stats || stats.totalWarnedCount === 0) return '';

    return `
      <div class="rejection-global-alert-banner" onclick="setAdminTab('rejection_monitor')">
        <div class="rgab-content">
          <span class="rgab-icon">🚨</span>
          <div class="rgab-text">
            <strong>رادار مراقبة الرفض:</strong> 
            تم كشف <span class="rgab-badge">${stats.totalWarnedCount} مستخدمين</span> 
            (${stats.warnedDriversCount} مندوب / ${stats.warnedCustomersCount} عميل) تجاوزوا سقف إلغاء/رفض الطلبات المسموح خلال 
            (${stats.settings.timeframeHours} ساعة الأخيرة)!
          </div>
        </div>
        <button class="rgab-btn">
          🔍 عرض التفاصيل والإجراءات
        </button>
      </div>
    `;
  };

  // حالة الفلترة الملازمة للوحة
  let currentTabFilter = 'all'; // 'all', 'drivers', 'customers', 'warned'
  let currentSearchQuery = '';

  // ── 3. الواجهة الرئيسية للوحة الرقابة ──
  window.renderRejectionMonitorPanel = function () {
    const statsData = window.calculateRejectionStats();
    const { driversStats, customersStats, warnedDriversCount, warnedCustomersCount, totalWarnedCount, totalRejectionsCount, settings } = statsData;

    // دمج الإحصائيات مع مراعاة الفلاتر
    let allStats = [];
    if (currentTabFilter === 'drivers') {
      allStats = driversStats;
    } else if (currentTabFilter === 'customers') {
      allStats = customersStats;
    } else if (currentTabFilter === 'warned') {
      allStats = [...driversStats, ...customersStats].filter(s => s.isWarned);
    } else {
      allStats = [...driversStats, ...customersStats];
    }

    // تصفية حسب البحث
    if (currentSearchQuery.trim()) {
      const q = currentSearchQuery.trim().toLowerCase();
      allStats = allStats.filter(s => 
        (s.user.name && s.user.name.toLowerCase().includes(q)) ||
        (s.user.phone && s.user.phone.toLowerCase().includes(q)) ||
        (s.user.email && s.user.email.toLowerCase().includes(q))
      );
    }

    // تحديد أكثر الشخصيات تسبباً بالرفض
    const topDriver = [...driversStats].sort((a,b) => b.rejectionsTotal - a.rejectionsTotal)[0];
    const topCustomer = [...customersStats].sort((a,b) => b.rejectionsTotal - a.rejectionsTotal)[0];

    return `
      <div class="rejection-monitor-container">
        <!-- Header -->
        <div class="rm-header">
          <div>
            <h2 class="rm-title">
              <span>🚨</span> رادار مراقبة الرفض والإنذارات الآلية
            </h2>
            <p class="rm-subtitle">
              نظام رقابي لمتابعة حالات العبث وإلغاء/رفض الطلبات المتكررة للمناديب والعملاء وتحسين كفاءة التشغيل.
            </p>
          </div>
          <div class="rm-header-actions">
            <button class="btn btn-outline" onclick="window.openRejectionSettingsModal()">
              <span>⚙️</span> إعدادات سقف الإنذار (${settings.threshold} طلبات / ${settings.timeframeHours}س)
            </button>
          </div>
        </div>

        <!-- Metric Cards -->
        <div class="rm-metrics-grid">
          <div class="rm-card rm-card-danger">
            <div class="rm-card-icon">🚨</div>
            <div class="rm-card-info">
              <span class="rm-card-label">إجمالي المنذَرين بالعبث</span>
              <div class="rm-card-value">${totalWarnedCount} <span class="rm-unit">مستخدم</span></div>
              <span class="rm-card-sub">${warnedDriversCount} مندوب • ${warnedCustomersCount} عميل</span>
            </div>
          </div>

          <div class="rm-card rm-card-warning">
            <div class="rm-card-icon">⚠️</div>
            <div class="rm-card-info">
              <span class="rm-card-label">إجمالي عمليات الرفض/الإلغاء</span>
              <div class="rm-card-value">${totalRejectionsCount} <span class="rm-unit">حالة</span></div>
              <span class="rm-card-sub">خلال الفترة المسجلة بالنظام</span>
            </div>
          </div>

          <div class="rm-card rm-card-purple">
            <div class="rm-card-icon">🚗</div>
            <div class="rm-card-info">
              <span class="rm-card-label">أعلى مندوب رفضاً</span>
              <div class="rm-card-value rm-val-sm">${topDriver ? topDriver.user.name : 'لا يوجد'}</div>
              <span class="rm-card-sub">${topDriver ? `${topDriver.rejectionsTotal} رفض (${topDriver.rate}% من طلباته)` : '—'}</span>
            </div>
          </div>

          <div class="rm-card rm-card-teal">
            <div class="rm-card-icon">👤</div>
            <div class="rm-card-info">
              <span class="rm-card-label">أعلى عميل إلغاءً</span>
              <div class="rm-card-value rm-val-sm">${topCustomer ? topCustomer.user.name : 'لا يوجد'}</div>
              <span class="rm-card-sub">${topCustomer ? `${topCustomer.rejectionsTotal} إلغاء (${topCustomer.rate}% من طلباته)` : '—'}</span>
            </div>
          </div>
        </div>

        <!-- Filter & Search Controls Bar -->
        <div class="rm-controls-bar">
          <div class="rm-tabs">
            <button class="rm-tab ${currentTabFilter==='all'?'active':''}" onclick="window._setRmFilter('all')">
              الكل (${driversStats.length + customersStats.length})
            </button>
            <button class="rm-tab ${currentTabFilter==='drivers'?'active':''}" onclick="window._setRmFilter('drivers')">
              🚗 المناديب (${driversStats.length})
            </button>
            <button class="rm-tab ${currentTabFilter==='customers'?'active':''}" onclick="window._setRmFilter('customers')">
              👤 العملاء (${customersStats.length})
            </button>
            <button class="rm-tab rm-tab-danger ${currentTabFilter==='warned'?'active':''}" onclick="window._setRmFilter('warned')">
              🚨 المنذَرون فقط (${totalWarnedCount})
            </button>
          </div>

          <div class="rm-search-wrap">
            <input type="text" class="rm-search-input" id="rmSearchInput" placeholder="🔍 بحث بالاسم أو الهاتف..." 
                   value="${escHtml(currentSearchQuery)}" oninput="window._handleRmSearch(this.value)">
          </div>
        </div>

        <!-- Analytics Table -->
        <div class="rm-table-card">
          <div class="table-responsive">
            <table class="rm-table">
              <thead>
                <tr>
                  <th>المستخدم / الحساب</th>
                  <th>حالة الرقابة</th>
                  <th>الرفض (${settings.timeframeHours}س)</th>
                  <th>إجمالي الرفض والنسبة</th>
                  <th>أبرز أسباب الإلغاء</th>
                  <th>آخر حادثة</th>
                  <th style="text-align: center;">الإجراءات الإدارية</th>
                </tr>
              </thead>
              <tbody>
                ${allStats.length === 0 ? `
                  <tr>
                    <td colspan="7" class="rm-empty-state">
                      <div style="font-size: 32px; margin-bottom: 8px;">✨</div>
                      <strong>لا توجد سجلات رفض مطابقة للبحث أو الفلتر المالي</strong>
                    </td>
                  </tr>
                ` : allStats.map(s => {
                  const u = s.user;
                  const isDriver = u.role === 'driver';
                  const isSuspended = u.status === 'suspended';

                  return `
                    <tr class="${s.isWarned ? 'tr-warned' : ''} ${isSuspended ? 'tr-suspended' : ''}">
                      <!-- 1. المستخدم -->
                      <td>
                        <div class="rm-user-cell">
                          <div class="rm-avatar ${isDriver ? 'bg-driver' : 'bg-customer'}">
                            ${(u.name || '?').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div class="rm-user-name">${escHtml(u.name || 'بدون اسم')}</div>
                            <div class="rm-user-meta">
                              <span class="badge ${isDriver ? 'badge-rose' : 'badge-purple'}" style="font-size:10px;">
                                ${isDriver ? '🚗 مندوب' : '👤 عميل'}
                              </span>
                              ${u.phone ? `<span dir="ltr" class="rm-phone">📞 ${escHtml(u.phone)}</span>` : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <!-- 2. حالة الرقابة -->
                      <td>
                        ${isSuspended ? `
                          <span class="rm-status-tag tag-suspended">🔒 حساب مجمد</span>
                        ` : s.isWarned ? `
                          <span class="rm-status-tag tag-warned animate-pulse">🚨 تجاوز الحد المسموح</span>
                        ` : `
                          <span class="rm-status-tag tag-normal">✅ ضمن الحد الطبيعي</span>
                        `}
                      </td>

                      <!-- 3. الرفض بالساعات المحددة -->
                      <td>
                        <div class="rm-progress-wrap">
                          <div class="rm-progress-label">
                            <strong>${s.rejectionsInTimeframe}</strong> / ${settings.threshold} طلبات
                          </div>
                          <div class="rm-progress-bar">
                            <div class="rm-progress-fill ${s.isWarned ? 'fill-danger' : 'fill-warning'}"
                                 style="width: ${Math.min(100, (s.rejectionsInTimeframe / settings.threshold) * 100)}%"></div>
                          </div>
                        </div>
                      </td>

                      <!-- 4. إجمالي الرفض والنسبة -->
                      <td>
                        <div>
                          <strong>${s.rejectionsTotal}</strong> رفض من أصل ${s.totalAssigned}
                          <div class="rm-rate-badge ${s.rate > 30 ? 'rate-high' : 'rate-low'}">
                            نسبة عدم الالتزام: ${s.rate}%
                          </div>
                        </div>
                      </td>

                      <!-- 5. أبرز الأسباب -->
                      <td>
                        <div class="rm-reasons-chips">
                          ${s.topReasons.length === 0 ? '—' : s.topReasons.slice(0, 2).map(r => `
                            <span class="rm-reason-chip" title="${escHtml(r.reason)} (${r.count} مرات)">
                              ${escHtml(r.reason.length > 20 ? r.reason.substring(0, 20) + '…' : r.reason)}
                              <span class="chip-count">${r.count}</span>
                            </span>
                          `).join('')}
                        </div>
                      </td>

                      <!-- 6. آخر حادثة -->
                      <td style="font-size: 12px; color: var(--text-muted)">
                        ${s.lastRejectionTime ? fmtDateTime(s.lastRejectionTime) : '—'}
                      </td>

                      <!-- 7. الإجراءات -->
                      <td>
                        <div class="rm-actions-cell">
                          <button class="btn btn-sm btn-outline" title="عرض كافة الطلبات المرفوضة" 
                                  onclick="window.openRejectionHistoryModal('${u.uid}')">
                            📜 التفاصيل (${s.rejectionsTotal})
                          </button>
                          
                          <button class="btn btn-sm btn-warning" title="إرسال تحذير رسمي للمستخدم" 
                                  onclick="window.sendRejectionWarningPrompt('${u.uid}', '${escHtml(u.name)}')">
                            ⚠️ تحذير
                          </button>

                          <button class="btn btn-sm ${isSuspended ? 'btn-success' : 'btn-danger'}" 
                                  title="${isSuspended ? 'فك تجميد الحساب' : 'تجميد الحساب فوراً'}"
                                  onclick="window.toggleUserSuspension('${u.uid}', ${!isSuspended})">
                            ${isSuspended ? '🔓 فك الحظر' : '🔒 تجميد'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  };

  // ── 4. مساعدة الفلترة والبحث ──
  window._setRmFilter = function (filter) {
    currentTabFilter = filter;
    if (typeof window.renderAdmin === 'function') window.renderAdmin();
  };

  let searchTimeout = null;
  window._handleRmSearch = function (val) {
    currentSearchQuery = val;
    if (searchTimeout) clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      if (typeof window.renderAdmin === 'function') window.renderAdmin();
    }, 300);
  };

  // ── 5. مودال ضبط إعدادات سقف الإنذارات ──
  window.openRejectionSettingsModal = function () {
    const settings = window.getRejectionMonitorSettings();
    const html = `
      <div class="modal-header">
        <h3>⚙️ إعدادات سقف رادار الإنذارات الآلية</h3>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body" style="padding: 20px;">
        <p style="font-size: 13px; color: var(--text-muted); margin-bottom: 16px;">
          قم بتحديد الحد الأقصى المسموح به لرفض أو إلغاء الطلبات، وسيومض النظام فوراً بإنذارات عاجلة للإدارة عند تجاوز هذا السقف خلال المدة الزمنية المحددة.
        </p>

        <form id="rejectionSettingsForm" onsubmit="window._saveRmSettingsForm(event)">
          <div class="form-group" style="margin-bottom: 16px;">
            <label style="font-weight: 700; display: block; margin-bottom: 6px;">
              🚨 سقف الطلبات المرفوضة/الملغاة المسموح بها (Threshold):
            </label>
            <input type="number" id="rmThresholdInput" class="form-control" min="1" max="50" required 
                   value="${settings.threshold}" style="width: 100%; padding: 10px; border-radius: 8px;">
            <small style="color: var(--text-muted);">مثال: إذا تم اختيار (3)، فأن أي مستخدم يلغي 3 طلبات أو أكثر سيعتبر حالة عبث في النطاق الزمني.</small>
          </div>

          <div class="form-group" style="margin-bottom: 24px;">
            <label style="font-weight: 700; display: block; margin-bottom: 6px;">
              ⏳ النافذة الزمنية لاحتساب التكرار (بالساعات):
            </label>
            <input type="number" id="rmTimeframeInput" class="form-control" min="1" max="720" required 
                   value="${settings.timeframeHours}" style="width: 100%; padding: 10px; border-radius: 8px;">
            <small style="color: var(--text-muted);">مثال: (24) تعني احتساب الطلبات خلال 24 ساعة الأخيرة فقط. (168 تعني خلال أسبوع).</small>
          </div>

          <div style="display: flex; gap: 10px; justify-content: flex-end;">
            <button type="button" class="btn btn-outline" onclick="closeModal()">إلغاء</button>
            <button type="submit" class="btn btn-primary">حفظ التغييرات وتحديث الرادار</button>
          </div>
        </form>
      </div>
    `;
    openModal(html);
  };

  window._saveRmSettingsForm = function (e) {
    e.preventDefault();
    const threshold = parseInt(document.getElementById('rmThresholdInput').value, 10) || 3;
    const timeframeHours = parseInt(document.getElementById('rmTimeframeInput').value, 10) || 24;
    window.saveRejectionMonitorSettings({ threshold, timeframeHours });
    closeModal();
  };

  // ── 6. مودال عرض السجل التفصيلي لرفض المستخدم ──
  window.openRejectionHistoryModal = function (userUid) {
    const statsData = window.calculateRejectionStats();
    const all = [...statsData.driversStats, ...statsData.customersStats];
    const userStat = all.find(s => s.user.uid === userUid);

    if (!userStat) {
      toast('لم يتم العثور على بيانات المستخدم', 'error');
      return;
    }

    const u = userStat.user;
    const ordersList = userStat.orders;

    const html = `
      <div class="modal-header">
        <h3>📜 سجل الرفض والإلغاء التفصيلي: ${escHtml(u.name)}</h3>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="modal-body" style="padding: 20px; max-height: 80vh; overflow-y: auto;">
        <div class="rm-modal-user-summary" style="display: flex; gap: 16px; background: var(--bg-card); padding: 16px; border-radius: 12px; margin-bottom: 20px; border: 1px solid var(--glass-border);">
          <div>
            <div style="font-size: 16px; font-weight: bold;">${escHtml(u.name)}</div>
            <div style="font-size: 13px; color: var(--text-muted);">
              الدور: ${u.role === 'driver' ? '🚗 مندوب توصيل' : '👤 عميل'} • 📞 ${escHtml(u.phone || '—')}
            </div>
          </div>
          <div style="margin-inline-start: auto; text-align: end;">
            <div style="font-size: 20px; font-weight: 800; color: #ef4444;">${userStat.rejectionsTotal} رفض</div>
            <div style="font-size: 12px; color: var(--text-muted);">نسبة الإلغاء الإجمالية: ${userStat.rate}%</div>
          </div>
        </div>

        <h4 style="margin-bottom: 12px; display: flex; align-items: center; gap: 8px;">
          <span>📦</span> قائمة الطلبات المرفوضة/الملغاة (${ordersList.length}):
        </h4>

        <div class="rm-history-list" style="display: flex; flex-direction: column; gap: 12px;">
          ${ordersList.length === 0 ? `
            <div style="text-align: center; color: var(--text-muted); padding: 20px;">لا توجد تفاصيل طلبات مسجلة</div>
          ` : ordersList.map(item => {
            const o = item.order;
            const statusLabels = {
              driver_rejected: '🚗 رفض المندوب للطلب',
              rejected: '❌ رفض الطلب',
              not_met: '↩️ عدم مقابلة العميل (إرجاع)',
              returned: '🔄 تم إرجاع الطلب للمزود',
              cancelled: '🚫 ملغى',
              customer_cancelled: '🚫 ألغاه العميل'
            };
            const statusLabel = statusLabels[o.status] || o.status;
            const reason = o.notMetReason || o.rejectionReason || o.cancelReason || 'بدون سبب مدوّن';

            return `
              <div class="rm-history-item" style="border: 1px solid var(--glass-border); border-radius: 10px; padding: 14px; background: rgba(0,0,0,0.15);">
                <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                  <span style="font-weight: 700; color: var(--primary);">#${o.id || o.orderId || 'طلب'}</span>
                  <span class="badge badge-rose" style="font-size: 11px;">${statusLabel}</span>
                </div>
                <div style="font-size: 13px; margin-bottom: 6px;">
                  <strong>السبب المسجّل:</strong> <span style="color: #f87171;">"${escHtml(reason)}"</span>
                </div>
                <div style="font-size: 11px; color: var(--text-muted); display: flex; justify-content: space-between;">
                  <span>المزود: ${escHtml(o.storeName || o.providerName || '—')}</span>
                  <span>التاريخ: ${fmtDateTime(item.time)}</span>
                </div>
                ${o.deliveryProofImg ? `
                  <div style="margin-top: 8px;">
                    <span style="font-size: 11px; color: var(--text-muted); display: block; margin-bottom: 4px;">📷 إثبات عدم المقابلة/الموقع:</span>
                    <img src="${o.deliveryProofImg}" alt="إثبات" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px; border: 1px solid var(--glass-border);" 
                         onclick="window.open(this.src, '_blank')">
                  </div>
                ` : ''}
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;
    openModal(html);
  };

  // ── 7. إرسال تحذير إداري مباشر لحساب المستهدف ──
  window.sendRejectionWarningPrompt = function (userUid, userName) {
    const defaultMsg = '⚠️ تنبيه رسمي من الإدارة: تم تسجيل تكرار إلغاء/رفض الطلبات بحسابك. يرجى الالتزام بالتعليمات لتجنب التجميد الدائم للحساب.';
    const msg = prompt(`أدخل نص التنبيه الموجه للـ (${userName}):`, defaultMsg);

    if (!msg || !msg.trim()) return;

    showLoader('جاري إرسال التنبيه الرسمي...');

    // إضافة الإشعار بقاعدة البيانات
    const notifObj = {
      uid: userUid,
      title: '🚨 تنبيه رسمي بخصوص تكرار رفض/إلغاء الطلبات',
      body: msg.trim(),
      type: 'warning',
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      read: false
    };

    fsAdd('notifications', notifObj)
      .then(() => {
        hideLoader();
        toast(`✅ تم إرسال التنبيه الرسمي بنجاح للـ (${userName})`, 'success');
      })
      .catch(err => {
        hideLoader();
        console.error('Error sending warning:', err);
        toast('❌ حدث خطأ أثناء إرسال التنبيه', 'error');
      });
  };

  // ── 8. تجميد / فك تجميد حساب المستخدم ──
  window.toggleUserSuspension = function (userUid, suspend) {
    const actionText = suspend ? 'تجميد حساب' : 'فك تجميد حساب';
    if (!confirm(`هل أنت تأكد من رغبتك في ${actionText} هذا المستخدم؟`)) return;

    showLoader(`جاري ${actionText}...`);

    db.collection('users').doc(userUid).update({
      status: suspend ? 'suspended' : 'active',
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    })
    .then(() => {
      // تحديث الحالة المحلية في AppData
      const u = (AppData.users || []).find(x => x.uid === userUid);
      if (u) u.status = suspend ? 'suspended' : 'active';

      hideLoader();
      toast(`✅ تم ${actionText} بنجاح`, 'success');
      if (typeof window.renderAdmin === 'function') window.renderAdmin();
    })
    .catch(err => {
      hideLoader();
      console.error('Error updating user status:', err);
      toast('❌ فشل تعديل حالة الحساب', 'error');
    });
  };

})();
