// ═══════════════════════════════════════════════════════════════════════
//  محجوز — نظام مواقع وصور مزودي الخدمات حسب المنتج (Vendor Locations)
//  يُطبق على: متاجر محجوز (Stores) ومتاجر التأجير (Rental Stores)
//  الخصوصية: بيانات الموقع التفصيلية والخرائط والصور تظهر فقط للمندوب والإدارة
// ═══════════════════════════════════════════════════════════════════════
(function () {
  'use strict';

  const DEFAULT_LAT = 15.3694;
  const DEFAULT_LNG = 44.1817;
  const MAX_PHOTOS_PER_VENDOR = 6;
  const PRIVILEGED_ROLES = ['admin', 'staff', 'driver'];

  let _state = {
    locations: {},
    cbSelector: '.ph46-store-provider-cb',
    containerId: 'vloc-cards-container',
    requireAddress: true,
    requireCoords: true,
    requirePhoto: true,
    bound: false,
  };

  let _mapInstance = null;
  let _mapMarker = null;
  let _mapSearchTimer = null;

  // ── أدوات مساعدة آمنة ───────────────────────────────────────────
  function _esc(str) {
    if (typeof window.escHtml === 'function') return window.escHtml(String(str ?? ''));
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _toast(msg, type = 'info') {
    if (typeof window.toast === 'function') window.toast(msg, type);
    else console.log(`[VLoc:${type}]`, msg);
  }

  function _findUser(vid) {
    if (!vid) return null;
    const users = window.AppData?.users || [];
    return users.find(u => String(u.uid || '') === String(vid) || String(u.id || '') === String(vid)) || null;
  }

  function _findPdbEntry(vid, vendorUser) {
    const entries = window.AppData?.pdbEntries || [];
    return entries.find(e =>
      (e.userId && String(e.userId) === String(vid)) ||
      (e.uid && String(e.uid) === String(vid)) ||
      (vendorUser?.name && e.name && e.name.trim() === vendorUser.name.trim())
    ) || null;
  }

  function _getGeoLabel(loc) {
    return [loc.govName, loc.zoneName, loc.subzoneName].filter(Boolean).join(' — ');
  }

  function _normalizeEntry(vid, raw = {}) {
    const u = _findUser(vid);
    const govs = window.AppData?.deliveryGovernorates || [];
    const zones = window.AppData?.deliveryZones || [];
    const subs = window.AppData?.deliverySubzones || [];

    const govId = raw.govId || null;
    const zoneId = raw.zoneId || null;
    const subzoneId = raw.subzoneId || null;

    const govObj = govId ? govs.find(g => g.id === govId) : null;
    const zoneObj = zoneId ? zones.find(z => z.id === zoneId) : null;
    const subObj = subzoneId ? subs.find(s => s.id === subzoneId) : null;

    const latNum = raw.lat !== undefined && raw.lat !== null && raw.lat !== '' ? Number(raw.lat) : null;
    const lngNum = raw.lng !== undefined && raw.lng !== null && raw.lng !== '' ? Number(raw.lng) : null;

    return {
      vendorId: String(vid),
      vendorName: raw.vendorName || u?.name || 'مزود خدمة',
      vendorPhone: raw.vendorPhone || u?.phone || '',
      govId,
      govName: govObj?.name || raw.govName || '',
      zoneId,
      zoneName: zoneObj?.name || raw.zoneName || '',
      subzoneId,
      subzoneName: subObj?.name || raw.subzoneName || '',
      address: String(raw.address || ''),
      lat: Number.isFinite(latNum) ? latNum : null,
      lng: Number.isFinite(lngNum) ? lngNum : null,
      images: Array.isArray(raw.images) ? raw.images.filter(Boolean).slice(0, MAX_PHOTOS_PER_VENDOR) : [],
    };
  }

  // ── ضغط الصورة عبر Canvas للحفاظ على حجم مستند Firestore ─────────
  function _compressImageFile(file, maxDim = 760, quality = 0.68) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        reject(new Error('الملف المحدد ليس صورة'));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('تعذرت قراءة الصورة'));
      reader.onload = (e) => {
        const img = new Image();
        img.onerror = () => reject(new Error('تنسيق الصورة غير مدعوم'));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w > h) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            } else {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // ── إدارة حالة النموذج النشط ─────────────────────────────────────
  function _ensureGlobalListener() {
    if (_state.bound) return;
    _state.bound = true;
    document.addEventListener('change', (ev) => {
      if (!_state.cbSelector || !ev.target) return;
      if (ev.target.matches(_state.cbSelector)) {
        window.VLoc.sync();
      }
    });
  }

  function _getCheckedVendorIds() {
    if (!_state.cbSelector) return [];
    const seen = new Set();
    const list = [];
    document.querySelectorAll(`${_state.cbSelector}:checked`).forEach(cb => {
      const id = String(cb.value || '').trim();
      if (id && !seen.has(id)) {
        seen.add(id);
        list.push(id);
      }
    });
    return list;
  }

  function _getCompletionStatus(loc) {
    const hasAddr = Boolean((loc.address || '').trim());
    const hasCoords = Number.isFinite(loc.lat) && Number.isFinite(loc.lng);
    const hasImgs = Array.isArray(loc.images) && loc.images.length > 0;
    const missing = [];
    if (!hasAddr) missing.push('العنوان');
    if (!hasCoords) missing.push('الخريطة');
    if (!hasImgs) missing.push('صور المتجر');
    return {
      complete: hasAddr && hasCoords && hasImgs,
      hasAddr,
      hasCoords,
      hasImgs,
      missing,
    };
  }

  // ── بناء بطاقة مزود واحد داخل نموذج المنتج ───────────────────────
  function _buildVendorCardHtml(vid, idx) {
    const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
    const u = _findUser(vid);
    const pdb = _findPdbEntry(vid, u);
    const status = _getCompletionStatus(loc);

    const govs = window.AppData?.deliveryGovernorates || [];
    const zones = (window.AppData?.deliveryZones || []).filter(z => !loc.govId || z.govId === loc.govId);
    const subs = (window.AppData?.deliverySubzones || []).filter(s => !loc.zoneId || s.zoneId === loc.zoneId);

    const statusBadge = status.complete
      ? `<span class="vloc-badge vloc-badge-ok">✅ مكتمل الموقع والصور</span>`
      : `<span class="vloc-badge vloc-badge-warn">⚠️ متبقي: ${_esc(status.missing.join(' + '))}</span>`;

    const importBtnHtml = pdb
      ? `<button type="button" class="vloc-btn-ghost" onclick="VLoc.importFromPdb('${_esc(vid)}')" title="استيراد العنوان والإحداثيات والصور المسجلة في قاعدة المزودين">📋 استيراد من قاعدة المزودين</button>`
      : '';

    const coordsText = status.hasCoords
      ? `<span class="vloc-coords-pill">📍 ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</span>`
      : `<span class="vloc-coords-empty">لم يتم تحديد الموقع على الخريطة بعد</span>`;

    const previewMapLink = status.hasCoords
      ? `<a href="https://www.google.com/maps?q=${loc.lat},${loc.lng}" target="_blank" rel="noopener" class="vloc-btn-ghost">↗️ معاينة</a>`
      : '';

    const photosHtml = (loc.images || []).map((src, i) => `
      <div class="vloc-thumb">
        <img src="${_esc(src)}" alt="صورة متجر ${_esc(loc.vendorName)}" onclick="VLoc.openLightbox('${_esc(src)}', '${_esc(loc.vendorName)}')" />
        <button type="button" class="vloc-thumb-del" onclick="VLoc.removePhoto('${_esc(vid)}', ${i})" title="حذف الصورة">✕</button>
      </div>
    `).join('');

    return `
      <div class="vloc-card" id="vloc-card-${_esc(vid)}" data-vid="${_esc(vid)}">
        <div class="vloc-card-head">
          <div class="vloc-card-title-wrap">
            <span class="vloc-index">#${idx + 1}</span>
            <div>
              <div class="vloc-vendor-name">${_esc(loc.vendorName)}</div>
              ${loc.vendorPhone ? `<div class="vloc-vendor-sub">${_esc(loc.vendorPhone)}</div>` : ''}
            </div>
          </div>
          <div class="vloc-card-actions">
            ${importBtnHtml}
            <span id="vloc-status-${_esc(vid)}">${statusBadge}</span>
          </div>
        </div>

        <div class="vloc-geo-grid">
          <div class="vloc-field">
            <label>المحافظة (اختياري للتصنيف)</label>
            <select class="form-control vloc-input-sm" onchange="VLoc.onGovChange('${_esc(vid)}', this.value)">
              <option value="">-- المحافظة --</option>
              ${govs.map(g => `<option value="${_esc(g.id)}" ${loc.govId === g.id ? 'selected' : ''}>${_esc(g.name)}</option>`).join('')}
            </select>
          </div>
          <div class="vloc-field">
            <label>المنطقة</label>
            <select class="form-control vloc-input-sm" id="vloc-zone-${_esc(vid)}" onchange="VLoc.onZoneChange('${_esc(vid)}', this.value)">
              <option value="">-- المنطقة --</option>
              ${zones.map(z => `<option value="${_esc(z.id)}" ${loc.zoneId === z.id ? 'selected' : ''}>${_esc(z.name)}</option>`).join('')}
            </select>
          </div>
          <div class="vloc-field">
            <label>المنطقة الفرعية / الحي</label>
            <select class="form-control vloc-input-sm" id="vloc-sub-${_esc(vid)}" onchange="VLoc.onSubzoneChange('${_esc(vid)}', this.value)">
              <option value="">-- الحي --</option>
              ${subs.map(s => `<option value="${_esc(s.id)}" ${loc.subzoneId === s.id ? 'selected' : ''}>${_esc(s.name)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="vloc-field" style="margin-top:10px;">
          <label>📝 موقع المزود كتابياً (العنوان الدقيق للمتجر / المعرض) <span style="color:#f43f5e">*</span></label>
          <input type="text" class="form-control vloc-input-sm" id="vloc-addr-${_esc(vid)}"
                 value="${_esc(loc.address)}"
                 placeholder="مثال: جولة المصباحي - شارع حدة - بجانب مركز النور التجاري"
                 oninput="VLoc.setAddress('${_esc(vid)}', this.value)" />
        </div>

        <div class="vloc-map-row">
          <div class="vloc-map-info" id="vloc-coords-info-${_esc(vid)}">
            ${coordsText}
          </div>
          <div class="vloc-map-btns">
            ${previewMapLink}
            <button type="button" class="vloc-btn-map" onclick="VLoc.openMapPicker('${_esc(vid)}')">
              🗺️ ${status.hasCoords ? 'تعديل الموقع على الخريطة' : 'تحديد الموقع على الخريطة *'}
            </button>
          </div>
        </div>

        <div class="vloc-photos-section">
          <div class="vloc-photos-head">
            <label>📸 صور واجهة/موقع متجر المزود (صورة أو أكثر، بحد أقصى ${MAX_PHOTOS_PER_VENDOR}) <span style="color:#f43f5e">*</span></label>
            <label class="vloc-upload-btn">
              <span>➕ رفع صورة / صور</span>
              <input type="file" accept="image/*" multiple style="display:none"
                     onchange="VLoc.handlePhotos(this, '${_esc(vid)}')" />
            </label>
          </div>
          <div class="vloc-thumbs-grid" id="vloc-thumbs-${_esc(vid)}">
            ${photosHtml || `<div class="vloc-thumbs-empty">لم يتم إرفاق صور للمتجر بعد (تظهر للمندوب والإدارة فقط)</div>`}
          </div>
        </div>
      </div>
    `;
  }

  function _refreshCardHeaderStatus(vid) {
    const loc = _state.locations[vid];
    if (!loc) return;
    const status = _getCompletionStatus(loc);
    const badgeEl = document.getElementById(`vloc-status-${vid}`);
    if (badgeEl) {
      badgeEl.innerHTML = status.complete
        ? `<span class="vloc-badge vloc-badge-ok">✅ مكتمل الموقع والصور</span>`
        : `<span class="vloc-badge vloc-badge-warn">⚠️ متبقي: ${_esc(status.missing.join(' + '))}</span>`;
    }
    const coordsEl = document.getElementById(`vloc-coords-info-${vid}`);
    if (coordsEl) {
      coordsEl.innerHTML = status.hasCoords
        ? `<span class="vloc-coords-pill">📍 ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</span>`
        : `<span class="vloc-coords-empty">لم يتم تحديد الموقع على الخريطة بعد</span>`;
    }
  }

  function _refreshCardSelects(vid) {
    const loc = _state.locations[vid];
    if (!loc) return;
    const zones = (window.AppData?.deliveryZones || []).filter(z => !loc.govId || z.govId === loc.govId);
    const subs = (window.AppData?.deliverySubzones || []).filter(s => !loc.zoneId || s.zoneId === loc.zoneId);

    const zEl = document.getElementById(`vloc-zone-${vid}`);
    if (zEl) {
      zEl.innerHTML = `<option value="">-- المنطقة --</option>` +
        zones.map(z => `<option value="${_esc(z.id)}" ${loc.zoneId === z.id ? 'selected' : ''}>${_esc(z.name)}</option>`).join('');
    }
    const sEl = document.getElementById(`vloc-sub-${vid}`);
    if (sEl) {
      sEl.innerHTML = `<option value="">-- الحي --</option>` +
        subs.map(s => `<option value="${_esc(s.id)}" ${loc.subzoneId === s.id ? 'selected' : ''}>${_esc(s.name)}</option>`).join('');
    }
  }

  function _refreshCardThumbs(vid) {
    const loc = _state.locations[vid];
    if (!loc) return;
    const grid = document.getElementById(`vloc-thumbs-${vid}`);
    if (!grid) return;
    const html = (loc.images || []).map((src, i) => `
      <div class="vloc-thumb">
        <img src="${_esc(src)}" alt="صورة متجر ${_esc(loc.vendorName)}" onclick="VLoc.openLightbox('${_esc(src)}', '${_esc(loc.vendorName)}')" />
        <button type="button" class="vloc-thumb-del" onclick="VLoc.removePhoto('${_esc(vid)}', ${i})" title="حذف الصورة">✕</button>
      </div>
    `).join('');
    grid.innerHTML = html || `<div class="vloc-thumbs-empty">لم يتم إرفاق صور للمتجر بعد (تظهر للمندوب والإدارة فقط)</div>`;
    _refreshCardHeaderStatus(vid);
  }

  // ── واجهة API العامة ─────────────────────────────────────────────
  window.VLoc = {
    isPrivilegedViewer(role) {
      const r = role || window.State?.currentUser?.role || '';
      return PRIVILEGED_ROLES.includes(r);
    },

    renderSectionWrapper(containerId = 'vloc-cards-container') {
      return `
        <div class="vloc-section-box">
          <div class="vloc-section-header">
            <div>
              <div class="vloc-section-title">📍 مواقع وصور متاجر المزودين لهذا المنتج</div>
              <div class="vloc-section-subtitle">
                لكل مزود تحدده بالأعلى يتم إدخال عنوانه كتابياً، موقعه على الخريطة، وصورة أو أكثر لمتجره.
                <strong style="color:#a78bfa;">(تظهر هذه البيانات للمندوب والإدارة فقط ولا تظهر للعميل)</strong>
              </div>
            </div>
          </div>
          <div id="${_esc(containerId)}" class="vloc-cards-list"></div>
        </div>
      `;
    },

    init(existingLocations = {}, opts = {}) {
      _state = {
        ..._state,
        locations: {},
        cbSelector: opts.cbSelector || '.ph46-store-provider-cb',
        containerId: opts.containerId || 'vloc-cards-container',
        requireAddress: opts.requireAddress !== false,
        requireCoords: opts.requireCoords !== false,
        requirePhoto: opts.requirePhoto !== false,
      };
      if (existingLocations && typeof existingLocations === 'object') {
        Object.keys(existingLocations).forEach(vid => {
          _state.locations[String(vid)] = _normalizeEntry(vid, existingLocations[vid]);
        });
      }
      _ensureGlobalListener();
      setTimeout(() => window.VLoc.sync(), 20);
    },

    sync() {
      const container = document.getElementById(_state.containerId);
      if (!container) return;

      const checkedIds = _getCheckedVendorIds();
      if (checkedIds.length === 0) {
        container.innerHTML = `
          <div class="vloc-empty-state">
            <span>👆</span>
            <div>حدد مزود خدمة واحد أو أكثر من القائمة أعلاه لتظهر خانة إدخال الموقع كتابياً والخريطة وصور المتجر لكل مزود.</div>
          </div>
        `;
        return;
      }

      // إزالة حالة الفارغ إن وجدت
      const emptyEl = container.querySelector('.vloc-empty-state');
      if (emptyEl) emptyEl.remove();

      // إزالة بطاقات المزودين غير المحددين مع الاحتفاظ ببياناتهم في الذاكرة إذا أعاد تحديدهم
      container.querySelectorAll('.vloc-card[data-vid]').forEach(el => {
        if (!checkedIds.includes(el.dataset.vid)) el.remove();
      });

      checkedIds.forEach((vid, idx) => {
        if (!_state.locations[vid]) {
          _state.locations[vid] = _normalizeEntry(vid, {});
        }
        const existing = container.querySelector(`.vloc-card[data-vid="${CSS.escape(vid)}"]`);
        if (existing) {
          const numEl = existing.querySelector('.vloc-index');
          if (numEl) numEl.textContent = `#${idx + 1}`;
          container.appendChild(existing);
        } else {
          const temp = document.createElement('div');
          temp.innerHTML = _buildVendorCardHtml(vid, idx).trim();
          container.appendChild(temp.firstElementChild);
        }
      });
    },

    setAddress(vid, value) {
      if (!_state.locations[vid]) _state.locations[vid] = _normalizeEntry(vid, {});
      _state.locations[vid].address = String(value || '');
      _refreshCardHeaderStatus(vid);
    },

    onGovChange(vid, govId) {
      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      const govObj = (window.AppData?.deliveryGovernorates || []).find(g => g.id === govId);
      loc.govId = govId || null;
      loc.govName = govObj?.name || '';
      loc.zoneId = null;
      loc.zoneName = '';
      loc.subzoneId = null;
      loc.subzoneName = '';
      _refreshCardSelects(vid);
    },

    onZoneChange(vid, zoneId) {
      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      const zoneObj = (window.AppData?.deliveryZones || []).find(z => z.id === zoneId);
      loc.zoneId = zoneId || null;
      loc.zoneName = zoneObj?.name || '';
      if (zoneObj?.govId && !loc.govId) {
        loc.govId = zoneObj.govId;
        const govObj = (window.AppData?.deliveryGovernorates || []).find(g => g.id === zoneObj.govId);
        loc.govName = govObj?.name || '';
      }
      loc.subzoneId = null;
      loc.subzoneName = '';
      _refreshCardSelects(vid);
    },

    onSubzoneChange(vid, subId) {
      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      const subObj = (window.AppData?.deliverySubzones || []).find(s => s.id === subId);
      loc.subzoneId = subId || null;
      loc.subzoneName = subObj?.name || '';
    },

    importFromPdb(vid) {
      const u = _findUser(vid);
      const pdb = _findPdbEntry(vid, u);
      if (!pdb) {
        _toast('لا توجد بيانات مسجلة لهذا المزود في قاعدة المزودين', 'warning');
        return;
      }
      const primaryAddr = (Array.isArray(pdb.addresses) && pdb.addresses[0]) || {};
      const existing = _state.locations[vid] || _normalizeEntry(vid, {});

      const merged = _normalizeEntry(vid, {
        ...existing,
        govId: pdb.govId || existing.govId,
        govName: pdb.govName || existing.govName,
        zoneId: pdb.zoneId || existing.zoneId,
        zoneName: pdb.zoneName || existing.zoneName,
        subzoneId: pdb.subzoneId || existing.subzoneId,
        subzoneName: pdb.subzoneName || existing.subzoneName,
        address: primaryAddr.text || pdb.address || existing.address,
        lat: primaryAddr.lat ?? pdb.lat ?? existing.lat,
        lng: primaryAddr.lng ?? pdb.lng ?? existing.lng,
        images: [
          ...(existing.images || []),
          ...(Array.isArray(primaryAddr.images) ? primaryAddr.images : []),
          ...(Array.isArray(pdb.images) ? pdb.images : []),
        ].filter((v, i, arr) => v && arr.indexOf(v) === i).slice(0, MAX_PHOTOS_PER_VENDOR),
      });

      _state.locations[vid] = merged;

      // إعادة بناء البطاقة كاملة لعكس البيانات المستوردة
      const oldCard = document.getElementById(`vloc-card-${vid}`);
      if (oldCard) {
        const checkedIds = _getCheckedVendorIds();
        const idx = Math.max(0, checkedIds.indexOf(String(vid)));
        const temp = document.createElement('div');
        temp.innerHTML = _buildVendorCardHtml(vid, idx).trim();
        oldCard.replaceWith(temp.firstElementChild);
      }
      _toast('تم استيراد بيانات الموقع من قاعدة المزودين بنجاح', 'success');
    },

    async handlePhotos(input, vid) {
      const files = Array.from(input?.files || []);
      if (!files.length) return;

      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      const remainingSlots = MAX_PHOTOS_PER_VENDOR - (loc.images?.length || 0);
      if (remainingSlots <= 0) {
        _toast(`الحد الأقصى للصور لكل مزود هو ${MAX_PHOTOS_PER_VENDOR} صور`, 'warning');
        input.value = '';
        return;
      }

      const toProcess = files.slice(0, remainingSlots);
      let added = 0;
      for (const file of toProcess) {
        try {
          const dataUrl = await _compressImageFile(file);
          loc.images.push(dataUrl);
          added++;
        } catch (err) {
          console.warn('[VLoc] photo compression skipped:', err);
        }
      }
      input.value = '';
      _refreshCardThumbs(vid);
      if (added > 0) _toast(`تم إضافة ${added} صورة لمتجر ${loc.vendorName}`, 'success');
    },

    removePhoto(vid, idx) {
      const loc = _state.locations[vid];
      if (!loc || !Array.isArray(loc.images)) return;
      loc.images.splice(idx, 1);
      _refreshCardThumbs(vid);
    },

    // ── نافذة الخريطة العائمة فوق المودال الرئيسي دون تدمير الحقول ───
    openMapPicker(vid) {
      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      const startLat = Number.isFinite(loc.lat) ? loc.lat : DEFAULT_LAT;
      const startLng = Number.isFinite(loc.lng) ? loc.lng : DEFAULT_LNG;

      this.closeMapPicker();

      const overlay = document.createElement('div');
      overlay.id = 'vloc-map-overlay';
      overlay.className = 'vloc-map-overlay';
      overlay.dataset.vid = vid;
      overlay.innerHTML = `
        <div class="vloc-map-dialog" onclick="event.stopPropagation()">
          <div class="vloc-map-head">
            <div>
              <h3>🗺️ تحديد موقع متجر المزود على الخريطة</h3>
              <div class="vloc-map-sub">${_esc(loc.vendorName)}</div>
            </div>
            <button type="button" class="vloc-map-close" onclick="VLoc.closeMapPicker()">✕</button>
          </div>

          <div class="vloc-map-toolbar">
            <div style="position:relative; flex:1;">
              <input id="vloc-map-search" type="text" class="form-control vloc-input-sm"
                     placeholder="🔍 ابحث عن حي أو شارع أو معلم..." />
              <div id="vloc-map-search-results" class="vloc-search-dropdown"></div>
            </div>
            <button type="button" class="vloc-btn-gps" onclick="VLoc.useCurrentGps()">📍 موقعي GPS</button>
          </div>

          <div id="vloc-mapbox-canvas" class="vloc-mapbox-canvas"></div>

          <div class="vloc-map-coords-grid">
            <div class="vloc-field">
              <label>خط العرض (Latitude)</label>
              <input id="vloc-pick-lat" type="number" step="0.000001" class="form-control vloc-input-sm"
                     value="${startLat}" oninput="VLoc.syncMarkerFromInputs()" />
            </div>
            <div class="vloc-field">
              <label>خط الطول (Longitude)</label>
              <input id="vloc-pick-lng" type="number" step="0.000001" class="form-control vloc-input-sm"
                     value="${startLng}" oninput="VLoc.syncMarkerFromInputs()" />
            </div>
            <div class="vloc-field">
              <label>أو الصق إحداثيات/رابط خرائط</label>
              <input id="vloc-pick-paste" type="text" class="form-control vloc-input-sm"
                     placeholder="15.3694, 44.1817"
                     oninput="VLoc.parsePastedCoords(this.value)" />
            </div>
          </div>

          <div class="vloc-map-footer">
            <button type="button" class="btn btn-outline" onclick="VLoc.closeMapPicker()">إلغاء</button>
            <button type="button" class="btn btn-primary" onclick="VLoc.confirmMapPicker('${_esc(vid)}')">
              ✅ اعتماد موقع هذا المزود
            </button>
          </div>
        </div>
      `;
      overlay.addEventListener('click', () => this.closeMapPicker());
      document.body.appendChild(overlay);

      if (typeof window.mapboxgl === 'undefined' || !window.MAPBOX_TOKEN) {
        const canvas = document.getElementById('vloc-mapbox-canvas');
        if (canvas) {
          canvas.innerHTML = `<div style="padding:40px;text-align:center;color:var(--text-muted)">مكتبة الخريطة غير متاحة حالياً — يمكنك إدخال الإحداثيات يدوياً بالأسفل.</div>`;
        }
        return;
      }

      setTimeout(() => {
        const canvasEl = document.getElementById('vloc-mapbox-canvas');
        if (!canvasEl) return;

        window.mapboxgl.accessToken = window.MAPBOX_TOKEN;
        _mapInstance = new window.mapboxgl.Map({
          container: 'vloc-mapbox-canvas',
          style: 'mapbox://styles/mapbox/streets-v12',
          center: [startLng, startLat],
          zoom: 13.5,
          language: 'ar',
        });
        _mapInstance.addControl(new window.mapboxgl.NavigationControl(), 'top-left');

        const pinEl = document.createElement('div');
        pinEl.className = 'vloc-map-pin';
        _mapMarker = new window.mapboxgl.Marker({ element: pinEl, draggable: true })
          .setLngLat([startLng, startLat])
          .addTo(_mapInstance);

        const setInputs = (lng, lat) => {
          const latEl = document.getElementById('vloc-pick-lat');
          const lngEl = document.getElementById('vloc-pick-lng');
          if (latEl) latEl.value = Number(lat).toFixed(6);
          if (lngEl) lngEl.value = Number(lng).toFixed(6);
        };

        _mapMarker.on('dragend', () => {
          const p = _mapMarker.getLngLat();
          setInputs(p.lng, p.lat);
        });

        _mapInstance.on('click', (e) => {
          _mapMarker.setLngLat([e.lngLat.lng, e.lngLat.lat]);
          setInputs(e.lngLat.lng, e.lngLat.lat);
        });

        _mapInstance.on('load', () => {
          if (_mapInstance) _mapInstance.resize();
        });
        setTimeout(() => { if (_mapInstance) _mapInstance.resize(); }, 220);

        const searchEl = document.getElementById('vloc-map-search');
        if (searchEl) {
          searchEl.addEventListener('input', (ev) => {
            clearTimeout(_mapSearchTimer);
            const q = ev.target.value.trim();
            const resBox = document.getElementById('vloc-map-search-results');
            if (q.length < 2) {
              if (resBox) resBox.style.display = 'none';
              return;
            }
            _mapSearchTimer = setTimeout(async () => {
              try {
                const url = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(q)}.json?access_token=${encodeURIComponent(window.MAPBOX_TOKEN)}&language=ar&limit=5`;
                const r = await fetch(url);
                const d = await r.json();
                const feats = d.features || [];
                if (!resBox) return;
                if (!feats.length) {
                  resBox.style.display = 'none';
                  return;
                }
                resBox.innerHTML = feats.map(f => `
                  <div class="vloc-search-item" onclick="VLoc.jumpMapTo(${f.center[1]}, ${f.center[0]}, '${_esc(f.place_name)}')">
                    📍 ${_esc(f.place_name)}
                  </div>
                `).join('');
                resBox.style.display = 'block';
              } catch (err) {
                console.warn('[VLoc] geocode error:', err);
              }
            }, 320);
          });
        }
      }, 60);
    },

    jumpMapTo(lat, lng, label) {
      const latEl = document.getElementById('vloc-pick-lat');
      const lngEl = document.getElementById('vloc-pick-lng');
      const searchEl = document.getElementById('vloc-map-search');
      const resBox = document.getElementById('vloc-map-search-results');
      if (latEl) latEl.value = Number(lat).toFixed(6);
      if (lngEl) lngEl.value = Number(lng).toFixed(6);
      if (searchEl && label) searchEl.value = label;
      if (resBox) resBox.style.display = 'none';
      if (_mapMarker) _mapMarker.setLngLat([lng, lat]);
      if (_mapInstance) _mapInstance.flyTo({ center: [lng, lat], zoom: 15 });
    },

    syncMarkerFromInputs() {
      const lat = parseFloat(document.getElementById('vloc-pick-lat')?.value);
      const lng = parseFloat(document.getElementById('vloc-pick-lng')?.value);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      if (_mapMarker) _mapMarker.setLngLat([lng, lat]);
      if (_mapInstance) _mapInstance.panTo([lng, lat]);
    },

    parsePastedCoords(text) {
      if (!text) return;
      const m = String(text).match(/(-?\d{1,3}\.\d+)[,\s/+]+(-?\d{1,3}\.\d+)/);
      if (!m) return;
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        this.jumpMapTo(lat, lng, '');
      }
    },

    useCurrentGps() {
      if (!navigator.geolocation) {
        _toast('المتصفح لا يدعم تحديد الموقع التلقائي', 'warning');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => this.jumpMapTo(pos.coords.latitude, pos.coords.longitude, ''),
        () => _toast('تعذر الحصول على موقع GPS، يرجى تحديد الموقع على الخريطة', 'warning'),
        { enableHighAccuracy: true, timeout: 8000 }
      );
    },

    confirmMapPicker(vid) {
      const lat = parseFloat(document.getElementById('vloc-pick-lat')?.value);
      const lng = parseFloat(document.getElementById('vloc-pick-lng')?.value);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
        _toast('يرجى تحديد نقطة صالحة على الخريطة', 'error');
        return;
      }
      const loc = _state.locations[vid] || (_state.locations[vid] = _normalizeEntry(vid, {}));
      loc.lat = Number(lat.toFixed(6));
      loc.lng = Number(lng.toFixed(6));

      this.closeMapPicker();

      // تحديث أزرار المعاينة والشارة في البطاقة
      const btnsWrap = document.querySelector(`#vloc-card-${CSS.escape(vid)} .vloc-map-btns`);
      if (btnsWrap) {
        btnsWrap.innerHTML = `
          <a href="https://www.google.com/maps?q=${loc.lat},${loc.lng}" target="_blank" rel="noopener" class="vloc-btn-ghost">↗️ معاينة</a>
          <button type="button" class="vloc-btn-map" onclick="VLoc.openMapPicker('${_esc(vid)}')">🗺️ تعديل الموقع على الخريطة</button>
        `;
      }
      _refreshCardHeaderStatus(vid);
      _toast(`تم حفظ إحداثيات ${loc.vendorName}`, 'success');
    },

    closeMapPicker() {
      if (_mapInstance) {
        try { _mapInstance.remove(); } catch (_) {}
      }
      _mapInstance = null;
      _mapMarker = null;
      const ov = document.getElementById('vloc-map-overlay');
      if (ov) ov.remove();
    },

    openLightbox(src, title = '') {
      const existing = document.getElementById('vloc-img-lightbox');
      if (existing) existing.remove();
      const el = document.createElement('div');
      el.id = 'vloc-img-lightbox';
      el.className = 'vloc-lightbox';
      el.innerHTML = `
        <div class="vloc-lightbox-inner" onclick="event.stopPropagation()">
          <div class="vloc-lightbox-bar">
            <span>📸 صورة متجر: ${_esc(title || 'المزود')}</span>
            <button type="button" onclick="document.getElementById('vloc-img-lightbox')?.remove()">✕ إغلاق</button>
          </div>
          <img src="${_esc(src)}" alt="صورة متجر المزود" />
        </div>
      `;
      el.addEventListener('click', () => el.remove());
      document.body.appendChild(el);
    },

    // ── التحقق الصارم وتجميع بيانات كل مزود محدد عند الحفظ ───────────
    validateAndCollect(vendorIds = null) {
      const ids = Array.isArray(vendorIds) ? vendorIds.map(String) : _getCheckedVendorIds();
      if (!ids.length) {
        _toast('يرجى تحديد مزود خدمة واحد على الأقل', 'error');
        return null;
      }

      const result = {};
      for (const vid of ids) {
        const loc = _normalizeEntry(vid, _state.locations[vid] || {});
        const status = _getCompletionStatus(loc);
        const card = document.getElementById(`vloc-card-${vid}`);

        const fail = (msg) => {
          if (card) {
            card.scrollIntoView({ behavior: 'smooth', block: 'center' });
            card.classList.add('vloc-card-error');
            setTimeout(() => card.classList.remove('vloc-card-error'), 2200);
          }
          _toast(msg, 'error');
          return null;
        };

        if (_state.requireAddress && !status.hasAddr) {
          return fail(`يرجى إدخال العنوان الكتابي لمتجر المزود "${loc.vendorName}"`);
        }
        if (_state.requireCoords && !status.hasCoords) {
          return fail(`يرجى تحديد موقع متجر المزود "${loc.vendorName}" على الخريطة`);
        }
        if (_state.requirePhoto && !status.hasImgs) {
          return fail(`يرجى إرفاق صورة واحدة على الأقل لمتجر المزود "${loc.vendorName}"`);
        }

        result[vid] = loc;
      }
      return result;
    },

    // ── دمج لقطة مواقع المزودين عند إنشاء الطلب ─────────────────────
    snapshotForOrder(productsList = [], selectedVendorIds = []) {
      const out = {};
      const filterSet = Array.isArray(selectedVendorIds) && selectedVendorIds.length
        ? new Set(selectedVendorIds.map(String))
        : null;

      (productsList || []).forEach(p => {
        const vMap = p?.vendorLocations;
        if (!vMap || typeof vMap !== 'object') return;
        Object.keys(vMap).forEach(vid => {
          if (filterSet && !filterSet.has(String(vid))) return;
          out[vid] = _normalizeEntry(vid, vMap[vid]);
        });
      });
      return out;
    },

    // ── استخراج قائمة مواقع المزودين الخاصة بطلب معيّن ──────────────
    resolveOrderVendorLocations(order) {
      if (!order) return [];
      const found = new Map();
      const acceptedVid = order.acceptedBy || order.vendorId || order.providerUid || null;

      const addEntry = (vid, raw, productLabel = '') => {
        if (!vid) return;
        const key = String(vid);
        const norm = _normalizeEntry(key, raw || {});
        if (!norm.address && !Number.isFinite(norm.lat) && !(norm.images && norm.images.length)) return;
        const existing = found.get(key);
        const isPrimary = Boolean(acceptedVid && String(acceptedVid) === key);
        if (existing) {
          if (productLabel && !existing.products.includes(productLabel)) existing.products.push(productLabel);
          existing.isPrimary = existing.isPrimary || isPrimary;
          return;
        }
        found.set(key, {
          ...norm,
          isPrimary,
          products: productLabel ? [productLabel] : [],
        });
      };

      // 1. اللقطة المحفوظة مباشرة على الطلب
      if (order.vendorLocations && typeof order.vendorLocations === 'object') {
        Object.entries(order.vendorLocations).forEach(([vid, raw]) => addEntry(vid, raw));
      }

      // 2. البحث المباشر في منتجات المتجر أو منتجات التأجير إن لم تكتمل اللقطة
      const storeProducts = window.AppData?.storeProducts || [];
      const rentalProducts = window.AppData?.rentalProducts || [];

      (order.items || []).forEach(it => {
        const sp = storeProducts.find(p => p.id === it.productId);
        if (sp?.vendorLocations) {
          const targetVid = it._bestVendorId || acceptedVid;
          Object.entries(sp.vendorLocations).forEach(([vid, raw]) => {
            if (!targetVid || String(vid) === String(targetVid) || !found.size) {
              addEntry(vid, raw, it.name || sp.name);
            }
          });
        }
      });

      if (order.productId) {
        const sp = storeProducts.find(p => p.id === order.productId);
        if (sp?.vendorLocations) {
          Object.entries(sp.vendorLocations).forEach(([vid, raw]) => addEntry(vid, raw, sp.name));
        }
      }

      if (order.rentalProductId) {
        const rp = rentalProducts.find(p => p.id === order.rentalProductId);
        if (rp?.vendorLocations) {
          Object.entries(rp.vendorLocations).forEach(([vid, raw]) => addEntry(vid, raw, rp.name));
        }
      }

      // 3. احتياطياً للمنتجات القديمة: محاولة إيجاد المزود في قاعدة بيانات المزودين
      if (!found.size && acceptedVid) {
        const u = _findUser(acceptedVid);
        const pdb = _findPdbEntry(acceptedVid, u);
        if (pdb) {
          const firstAddr = (Array.isArray(pdb.addresses) && pdb.addresses[0]) || {};
          addEntry(acceptedVid, {
            vendorName: u?.name || pdb.name,
            vendorPhone: u?.phone || pdb.phone,
            govName: pdb.govName,
            zoneName: pdb.zoneName,
            subzoneName: pdb.subzoneName,
            address: firstAddr.text || pdb.address || '',
            lat: firstAddr.lat ?? pdb.lat,
            lng: firstAddr.lng ?? pdb.lng,
            images: firstAddr.images || pdb.images || [],
          });
        }
      }

      // ترتيب بحيث يظهر المزود المعتمد أولاً
      return Array.from(found.values()).sort((a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0));
    },

    getPrimaryPickupCoords(order) {
      const list = this.resolveOrderVendorLocations(order);
      const hit = list.find(l => Number.isFinite(l.lat) && Number.isFinite(l.lng));
      if (!hit) return null;
      return {
        lat: hit.lat,
        lng: hit.lng,
        label: hit.vendorName || 'موقع المزود',
        address: hit.address || _getGeoLabel(hit),
      };
    },

    // ── بوابة الخصوصية الصارمة: يظهر هذا المحتوى للإدارة والمندوب فقط ───
    renderOrderPickupCards(order, opts = {}) {
      const role = opts.viewerRole || window.State?.currentUser?.role || '';
      if (!this.isPrivilegedViewer(role)) return '';

      const list = this.resolveOrderVendorLocations(order);
      if (!list.length) return '';

      return `
        <div class="vloc-order-panel">
          <div class="vloc-order-panel-head">
            <span>🏪 مواقع استلام الطلب من المزودين (${list.length})</span>
            <span class="vloc-priv-tag">🔒 للإدارة والمندوب فقط</span>
          </div>
          <div class="vloc-order-cards">
            ${list.map((loc, idx) => {
              const geo = _getGeoLabel(loc);
              const hasCoords = Number.isFinite(loc.lat) && Number.isFinite(loc.lng);
              const gmaps = hasCoords ? `https://www.google.com/maps?q=${loc.lat},${loc.lng}` : '';
              const waze = hasCoords ? `https://waze.com/ul?ll=${loc.lat},${loc.lng}&navigate=yes` : '';
              const imgs = loc.images || [];
              return `
                <div class="vloc-order-card ${loc.isPrimary ? 'is-primary' : ''}">
                  <div class="vloc-order-card-top">
                    <div class="vloc-order-vendor">
                      <strong>${list.length > 1 ? `#${idx + 1} ` : ''}${_esc(loc.vendorName)}</strong>
                      ${loc.isPrimary ? `<span class="vloc-primary-pill">✅ المزود المعتمد</span>` : ''}
                    </div>
                    ${loc.vendorPhone ? `<a href="tel:${_esc(loc.vendorPhone)}" class="vloc-phone-link">📞 ${_esc(loc.vendorPhone)}</a>` : ''}
                  </div>
                  ${loc.products.length ? `<div class="vloc-order-prods">📦 المنتجات: ${_esc(loc.products.join('، '))}</div>` : ''}
                  ${geo ? `<div class="vloc-order-geo">🗺️ النطاق: ${_esc(geo)}</div>` : ''}
                  ${loc.address ? `<div class="vloc-order-addr">📍 العنوان: ${_esc(loc.address)}</div>` : ''}
                  ${hasCoords ? `
                    <div class="vloc-order-nav-row">
                      <span class="vloc-coords-pill">GPS: ${loc.lat.toFixed(5)}, ${loc.lng.toFixed(5)}</span>
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        <a href="${gmaps}" target="_blank" rel="noopener" class="vloc-nav-btn vloc-nav-google">🗺️ خرائط جوجل</a>
                        <a href="${waze}" target="_blank" rel="noopener" class="vloc-nav-btn vloc-nav-waze">🧭 Waze</a>
                      </div>
                    </div>
                  ` : ''}
                  ${imgs.length ? `
                    <div class="vloc-order-photos">
                      <div class="vloc-order-photos-label">📸 صور واجهة المتجر (${imgs.length}):</div>
                      <div class="vloc-order-photos-strip">
                        ${imgs.map(src => `
                          <img src="${_esc(src)}" alt="صورة ${_esc(loc.vendorName)}"
                               onclick="VLoc.openLightbox('${_esc(src)}', '${_esc(loc.vendorName)}')" />
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    },
  };
})();
