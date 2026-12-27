/* ═══════════════════════════════════════════════════════════════
   FEATURE #55 — UNIFIED VARIANTS & TIERS ENGINE (VariantsEngine)
   Multi-attribute (Sizes × Colors, Storage × Colors) & 1D Tiers/Weights
   Backward-compatible with existing `item.tiers` & `item.internalCats`
   Applies across: Stores, Rentals, Bookings/Services/Professions,
                   Product Catalog, Digital Stores & Inspection
   ═══════════════════════════════════════════════════════════════ */
'use strict';

(function (global) {
  // Pure helpers for escaping when core helpers aren't in unit-test globals
  function _escHtml(s) {
    if (typeof global.escHtml === 'function') return global.escHtml(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function _escAttr(s) {
    if (typeof global.escAttr === 'function') return global.escAttr(s);
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function _fmtNum(n) {
    const num = Number(n || 0);
    return Number.isFinite(num) ? num.toLocaleString('ar-YE') : '0';
  }

  function _toast(msg, type) {
    if (typeof global.toast === 'function') global.toast(msg, type);
  }

  function _genId(prefix) {
    return (prefix || 'v_') + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function _parseStockQty(val) {
    if (val === null || val === undefined || val === '') return null;
    const n = Number(val);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
  }

  function _resizeImageFile(file, maxW = 640, quality = 0.78) {
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      const reader = new FileReader();
      reader.onload = e => {
        if (typeof Image === 'undefined' || typeof document === 'undefined') {
          return resolve(e.target.result);
        }
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(1, maxW / (img.width || maxW));
          const w = Math.max(1, Math.round((img.width || maxW) * ratio));
          const h = Math.max(1, Math.round((img.height || maxW) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => resolve(e.target.result);
        img.src = e.target.result;
      };
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  // Build deterministic key for attrs map so combinations stay matched during sync
  function _attrsKey(attrs) {
    if (!attrs || typeof attrs !== 'object') return '';
    return Object.keys(attrs).sort().map(k => `${k}=${attrs[k]}`).join('|');
  }

  function _buildVariantLabel(attrs, groups) {
    if (!attrs || typeof attrs !== 'object') return '';
    const ordered = [];
    if (Array.isArray(groups) && groups.length) {
      groups.forEach(g => {
        const val = attrs[g.name];
        if (val) ordered.push(val);
      });
    }
    Object.keys(attrs).forEach(k => {
      if (!groups || !groups.some(g => g.name === k)) {
        if (attrs[k]) ordered.push(attrs[k]);
      }
    });
    return ordered.join(' · ');
  }

  // Auto-guess reasonable color hex if Arabic/English color name typed without picking color
  const _COLOR_NAME_HINTS = {
    'أسود': '#111827', 'اسود': '#111827', 'black': '#111827',
    'أبيض': '#f8fafc', 'ابيض': '#f8fafc', 'white': '#f8fafc',
    'أحمر': '#ef4444', 'احمر': '#ef4444', 'red': '#ef4444',
    'أزرق': '#3b82f6', 'ازرق': '#3b82f6', 'blue': '#3b82f6',
    'كحلي': '#1e3a8a', 'navy': '#1e3a8a',
    'سماوي': '#38bdf8', 'cyan': '#06b6d4',
    'أخضر': '#10b981', 'اخضر': '#10b981', 'green': '#10b981',
    'أصفر': '#facc15', 'اصفر': '#facc15', 'yellow': '#facc15',
    'برتقالي': '#f97316', 'orange': '#f97316',
    'بنفسجي': '#8b5cf6', 'purple': '#8b5cf6',
    'وردي': '#ec4899', 'pink': '#ec4899',
    'رمادي': '#6b7280', 'رصاصي': '#64748b', 'gray': '#6b7280',
    'بني': '#78350f', 'brown': '#78350f',
    'بيج': '#d6c6a5', 'beige': '#d6c6a5',
    'ذهبي': '#d97706', 'gold': '#d97706',
    'فضي': '#cbd5e1', 'silver': '#cbd5e1',
    'تيتانيوم': '#64748b', 'عنابي': '#7f1d1d', 'زيتي': '#3f6212'
  };

  function _guessColorHex(name) {
    const clean = String(name || '').trim().toLowerCase();
    for (const k of Object.keys(_COLOR_NAME_HINTS)) {
      if (clean === k || clean.includes(k)) return _COLOR_NAME_HINTS[k];
    }
    return '#8b5cf6';
  }

  // ═══════════════════════════════════════════════════════════════
  // 1. CORE SCHEMA & NORMALIZATION (100% backward-compatible)
  // ═══════════════════════════════════════════════════════════════

  function getNormalizedVariants(item) {
    if (!item || typeof item !== 'object') return [];
    const groups = Array.isArray(item.optionGroups) ? item.optionGroups : [];

    if (Array.isArray(item.variants) && item.variants.length > 0) {
      return item.variants.map((v, idx) => {
        const attrs = (v.attrs && typeof v.attrs === 'object')
          ? { ...v.attrs }
          : (v.name || v.label ? { 'الفئة': v.name || v.label } : {});
        const label = String(v.label || v.name || _buildVariantLabel(attrs, groups) || `فئة ${idx + 1}`).trim();
        const stockQty = _parseStockQty(v.stockQty !== undefined ? v.stockQty : v.stock);
        let stockStatus = v.stockStatus || 'available';
        if (stockQty === 0) stockStatus = 'out_of_stock';
        return {
          id: v.id || _genId('var_'),
          idx,
          label,
          name: label,
          attrs,
          price: Number(v.price || 0),
          stockQty,
          stockStatus,
          active: v.active !== false,
          sku: v.sku || '',
          imageBase64: v.imageBase64 || null,
          icon: v.icon || '🏷️',
          desc: v.desc || '',
          features: Array.isArray(v.features) ? [...v.features] : [],
          internalCatId: v.internalCatId || '',
          vendorId: v.vendorId || '',
        };
      });
    }

    // Legacy 1D tiers fallback
    if (Array.isArray(item.tiers) && item.tiers.length > 0) {
      const groupName = groups[0]?.name || 'الفئة';
      return item.tiers.map((t, idx) => {
        const label = String(t.name || t.label || `فئة ${idx + 1}`).trim();
        const attrs = (t.attrs && typeof t.attrs === 'object') ? { ...t.attrs } : { [groupName]: label };
        const stockQty = _parseStockQty(t.stockQty !== undefined ? t.stockQty : t.stock);
        let stockStatus = t.stockStatus || 'available';
        if (stockQty === 0) stockStatus = 'out_of_stock';
        return {
          id: t.variantId || t.id || `tier_${idx}`,
          idx,
          label,
          name: label,
          attrs,
          price: Number(t.price || 0),
          stockQty,
          stockStatus,
          active: t.active !== false,
          sku: t.sku || '',
          imageBase64: t.imageBase64 || null,
          icon: t.icon || '🏷️',
          desc: t.desc || '',
          features: Array.isArray(t.features) ? [...t.features] : [],
          internalCatId: t.internalCatId || '',
          vendorId: t.vendorId || '',
        };
      });
    }

    return [];
  }

  function getOptionGroups(item) {
    if (!item || typeof item !== 'object') return [];
    const variants = getNormalizedVariants(item);
    if (!variants.length) return [];

    if (Array.isArray(item.optionGroups) && item.optionGroups.length > 0) {
      return item.optionGroups
        .filter(g => g && g.name)
        .map(g => {
          const vals = Array.isArray(g.values) && g.values.length
            ? g.values.map(val => typeof val === 'string'
                ? { label: val, colorHex: g.type === 'color' ? _guessColorHex(val) : null, imageBase64: null }
                : { label: String(val.label || val.name || '').trim(), colorHex: val.colorHex || (g.type === 'color' ? _guessColorHex(val.label || val.name) : null), imageBase64: val.imageBase64 || null })
            : [];
          // Include any value present in variants but missing in group.values
          const seen = new Set(vals.map(v => v.label));
          variants.forEach(v => {
            const valLabel = v.attrs?.[g.name];
            if (valLabel && !seen.has(valLabel)) {
              seen.add(valLabel);
              vals.push({ label: valLabel, colorHex: g.type === 'color' ? _guessColorHex(valLabel) : null, imageBase64: null });
            }
          });
          return {
            id: g.id || _genId('grp_'),
            name: String(g.name).trim(),
            type: g.type || (g.name.includes('لون') || g.name.toLowerCase().includes('color') ? 'color' : 'chips'),
            values: vals.filter(v => v.label)
          };
        })
        .filter(g => g.values.length > 0);
    }

    // Derive single packages group from legacy tiers
    return [{
      id: 'g_tiers',
      name: 'الفئة',
      type: 'packages',
      values: variants.map(v => ({
        label: v.label,
        colorHex: null,
        imageBase64: v.imageBase64 || null
      }))
    }];
  }

  function hasVariants(item) {
    return getNormalizedVariants(item).filter(v => v.active !== false).length > 0;
  }

  function isVariantInStock(v) {
    if (!v || v.active === false) return false;
    if (v.stockStatus === 'out_of_stock') return false;
    if (v.stockQty !== null && v.stockQty !== undefined && v.stockQty <= 0) return false;
    return true;
  }

  function requiresSelection(item) {
    const groups = getOptionGroups(item);
    const activeVariants = getNormalizedVariants(item).filter(v => v.active !== false);
    if (!activeVariants.length) return false;
    if (activeVariants.length === 1 && groups.every(g => g.values.length <= 1)) return false;
    return true;
  }

  function findMatchingVariant(item, selections) {
    const groups = getOptionGroups(item);
    const variants = getNormalizedVariants(item).filter(v => v.active !== false);
    if (!variants.length) return null;
    if (!selections || typeof selections !== 'object') return null;

    for (const g of groups) {
      if (!selections[g.name]) return null;
    }

    return variants.find(v =>
      groups.every(g => String(v.attrs?.[g.name] || '').trim() === String(selections[g.name] || '').trim())
    ) || null;
  }

  function _resolveImageForState(item, groups, selections, matchedVariant) {
    if (matchedVariant?.imageBase64) return matchedVariant.imageBase64;
    if (selections && Array.isArray(groups)) {
      for (const g of groups) {
        const picked = selections[g.name];
        if (!picked) continue;
        const valObj = (g.values || []).find(val => val.label === picked);
        if (valObj?.imageBase64) return valObj.imageBase64;
      }
      // Also check any variant matching the partial color selection for image hint
      for (const g of groups) {
        if (g.type !== 'color') continue;
        const picked = selections[g.name];
        if (!picked) continue;
        const anyMatch = getNormalizedVariants(item).find(v => v.attrs?.[g.name] === picked && v.imageBase64);
        if (anyMatch?.imageBase64) return anyMatch.imageBase64;
      }
    }
    return item.imageBase64 || item.mainImage || (Array.isArray(item.images) && item.images[0]) || null;
  }

  // Computes lowest price, price range, uniform price check, and axis summary
  function getPriceSummary(item) {
    const variants = getNormalizedVariants(item).filter(v => v.active !== false);
    const groups = getOptionGroups(item);
    const basePrice = Number(item?.finalPrice || item?.price || 0);

    if (!variants.length) {
      return {
        hasVariants: false,
        variantCount: 0,
        minPrice: basePrice,
        maxPrice: basePrice,
        hasUniformPrice: true,
        allOutOfStock: item?.stockStatus === 'out_of_stock',
        groups: [],
        axisBadges: []
      };
    }

    const availableVariants = variants.filter(isVariantInStock);
    const pricePool = availableVariants.length ? availableVariants : variants;
    const prices = pricePool.map(v => Number(v.price || 0));
    const minPrice = Math.min(...prices);
    const maxPrice = Math.max(...prices);

    const axisBadges = groups.map(g => ({
      name: g.name,
      type: g.type,
      count: g.values.length,
      colors: g.type === 'color' ? g.values.map(val => val.colorHex || _guessColorHex(val.label)) : []
    }));

    return {
      hasVariants: true,
      variantCount: variants.length,
      availableCount: availableVariants.length,
      minPrice,
      maxPrice,
      hasUniformPrice: minPrice === maxPrice,
      allOutOfStock: availableVariants.length === 0,
      groups,
      axisBadges
    };
  }

  function resolveEffectivePrice(item) {
    const sum = getPriceSummary(item);
    return sum.hasVariants ? sum.minPrice : Number(item?.finalPrice || item?.price || 0);
  }

  // Renders card price: if prices differ -> "يبدأ من X ريال", else direct "X ريال"
  function renderCardPriceHtml(item, opts = {}) {
    const sum = getPriceSummary(item);
    const cur = opts.currency || 'ريال';
    const extraCls = opts.blockClass ? ` ${opts.blockClass}` : '';
    const colorStyle = opts.color ? ` style="color:${opts.color}"` : '';

    if (sum.hasVariants) {
      if (!sum.hasUniformPrice) {
        return `<div class="ph-price-block${extraCls}"><span class="ph-price-label">يبدأ من</span><span class="ph-price-num"${colorStyle}>${_fmtNum(sum.minPrice)}</span><span class="ph-price-cur">${cur}</span></div>`;
      }
      return `<div class="ph-price-block${extraCls}"><span class="ph-price-num"${colorStyle}>${_fmtNum(sum.minPrice)}</span><span class="ph-price-cur">${cur}</span></div>`;
    }

    const basePrice = Number(item?.finalPrice || item?.price || 0);
    if (basePrice > 0) {
      return `<div class="ph-price-block${extraCls}"><span class="ph-price-num"${colorStyle}>${_fmtNum(basePrice)}</span><span class="ph-price-cur">${cur}</span></div>`;
    }

    const emptyLabel = opts.emptyLabel || 'السعر عند التواصل';
    return `<div class="ph-price-block ph-price-on-contact">${emptyLabel}</div>`;
  }

  // Renders compact visual pills on customer cards (color dots + axis count)
  function _formatAxisCountPill(name, count) {
    const n = String(name || '').trim();
    if (n.includes('مقاس')) return { icon: '📏', label: `${count} مقاسات` };
    if (n.includes('تخزين') || n.includes('سعة') || n.includes('ذاكرة')) return { icon: '💾', label: `${count} سعات` };
    if (n.includes('وزن') || n.includes('حصة') || n.includes('كيلو')) return { icon: '⚖️', label: `${count} أوزان` };
    if (n.includes('غرفة') || n.includes('باقة') || n.includes('فئة')) return { icon: '🏷️', label: `${count} خيارات` };
    return { icon: '🏷️', label: `${_escHtml(n)} (${count})` };
  }

  function renderCardBadgesHtml(item) {
    const sum = getPriceSummary(item);
    if (!sum.hasVariants) return '';

    const parts = [];
    sum.axisBadges.forEach(ax => {
      if (ax.type === 'color' && ax.colors.length) {
        const dots = ax.colors.slice(0, 4).map(c =>
          `<span class="ve-card-swatch-dot" style="background:${_escAttr(c)}"></span>`
        ).join('');
        const extra = ax.colors.length > 4 ? `<span class="ve-card-swatch-more">+${ax.colors.length - 4}</span>` : '';
        parts.push(`<span class="ve-card-swatch-group" title="${_escAttr(ax.name)}">${dots}${extra}</span>`);
      } else if (sum.groups.length === 1 && ax.type === 'packages') {
        parts.push(`<span class="ve-card-pill">🏷️ ${ax.count} خيارات</span>`);
      } else {
        const pill = _formatAxisCountPill(ax.name, ax.count);
        parts.push(`<span class="ve-card-pill">${pill.icon} ${pill.label}</span>`);
      }
    });

    if (!parts.length) return '';
    return `<div class="ve-card-badges">${parts.join('')}</div>`;
  }

  // Helper to sync legacy `tiers` array from normalized variants for compatibility
  function variantsToLegacyTiers(variants) {
    return (variants || []).map(v => {
      const obj = {
        variantId: v.id,
        name: v.label || v.name,
        price: Number(v.price || 0),
        icon: v.icon || '🏷️',
        desc: v.desc || '',
        features: Array.isArray(v.features) ? [...v.features] : [],
        active: v.active !== false
      };
      if (v.attrs && Object.keys(v.attrs).length) obj.attrs = { ...v.attrs };
      if (v.stockQty !== null && v.stockQty !== undefined && v.stockQty !== '') obj.stockQty = Number(v.stockQty);
      if (v.stockStatus && v.stockStatus !== 'available') obj.stockStatus = v.stockStatus;
      if (v.sku) obj.sku = v.sku;
      if (v.imageBase64) obj.imageBase64 = v.imageBase64;
      if (v.internalCatId) obj.internalCatId = v.internalCatId;
      if (v.vendorId) obj.vendorId = v.vendorId;
      return obj;
    });
  }

  // Clean object sanitizer so Firestore doesn't reject undefined properties
  function _cleanVariantForStorage(v) {
    const out = {
      id: v.id || _genId('var_'),
      label: String(v.label || v.name || '').trim(),
      attrs: (v.attrs && typeof v.attrs === 'object') ? { ...v.attrs } : {},
      price: Number(v.price || 0),
      stockStatus: v.stockStatus || 'available',
      active: v.active !== false
    };
    const sq = _parseStockQty(v.stockQty);
    if (sq !== null) {
      out.stockQty = sq;
      if (sq === 0) out.stockStatus = 'out_of_stock';
    }
    if (v.sku) out.sku = String(v.sku).trim();
    if (v.imageBase64) out.imageBase64 = v.imageBase64;
    if (v.icon && v.icon !== '🏷️') out.icon = v.icon;
    if (v.desc) out.desc = v.desc;
    if (Array.isArray(v.features) && v.features.length) out.features = v.features;
    if (v.internalCatId) out.internalCatId = v.internalCatId;
    if (v.vendorId) out.vendorId = v.vendorId;
    return out;
  }

  function _cleanGroupForStorage(g) {
    return {
      id: g.id || _genId('grp_'),
      name: String(g.name || '').trim(),
      type: g.type || 'chips',
      values: (g.values || []).filter(val => val && val.label).map(val => {
        const o = { label: String(val.label).trim() };
        if (g.type === 'color') o.colorHex = val.colorHex || _guessColorHex(o.label);
        if (val.imageBase64) o.imageBase64 = val.imageBase64;
        return o;
      })
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // 2. CUSTOMER MULTI-ATTRIBUTE & 1D SELECTOR ENGINE
  // ═══════════════════════════════════════════════════════════════

  const _selectors = {};

  function _isCombinationValid(item, candidateAttrs, targetGroupName) {
    const variants = getNormalizedVariants(item).filter(v => v.active !== false);
    // Find any variant matching targetGroupName + any OTHER already-selected attributes
    const matching = variants.filter(v =>
      Object.keys(candidateAttrs).every(gName => !candidateAttrs[gName] || v.attrs?.[gName] === candidateAttrs[gName])
    );
    if (!matching.length) return { exists: false, inStock: false, minPrice: null };
    const inStockMatches = matching.filter(isVariantInStock);
    const pool = inStockMatches.length ? inStockMatches : matching;
    const minPrice = Math.min(...pool.map(v => Number(v.price || 0)));
    return { exists: true, inStock: inStockMatches.length > 0, minPrice, variants: matching };
  }

  function createSelector(scopeKey, item, opts = {}) {
    const variants = getNormalizedVariants(item).filter(v => v.active !== false);
    const groups = getOptionGroups(item);
    const sum = getPriceSummary(item);

    // Pre-fill ONLY if preselected passed, OR if there's strictly 1 variant & 1 option per group
    const selections = {};
    let preMatched = null;

    if (opts.preselected && typeof opts.preselected === 'object') {
      if (opts.preselected.attrs && typeof opts.preselected.attrs === 'object') {
        Object.assign(selections, opts.preselected.attrs);
      } else if (opts.preselected.name || opts.preselected.label) {
        const lbl = opts.preselected.name || opts.preselected.label;
        const m = variants.find(v => v.id === opts.preselected.id || v.label === lbl);
        if (m && m.attrs) Object.assign(selections, m.attrs);
      }
      preMatched = findMatchingVariant(item, selections);
    } else if (variants.length === 1 && groups.every(g => g.values.length <= 1)) {
      groups.forEach(g => {
        if (g.values[0]) selections[g.name] = g.values[0].label;
      });
      preMatched = findMatchingVariant(item, selections);
    }

    _selectors[scopeKey] = {
      scopeKey,
      item,
      groups,
      variants,
      summary: sum,
      selections,
      activeIntCat: 'all',
      matchedVariant: preMatched,
      heroImgId: opts.heroImgId || null,
      containerId: opts.containerId || `ve-sel-${scopeKey}`,
      onChange: typeof opts.onChange === 'function' ? opts.onChange : null,
      currency: opts.currency || 'ريال',
      offer: opts.offer || null,
    };

    return _selectors[scopeKey];
  }

  function getSelectorState(scopeKey) {
    return _selectors[scopeKey] || null;
  }

  function _renderSelectorBody(st) {
    const { item, groups, variants, summary, selections, activeIntCat, matchedVariant, currency } = st;
    if (!variants.length) return '';

    const is1DPackages = groups.length === 1 && groups[0].type === 'packages';
    const internalCats = Array.isArray(item.internalCats) ? item.internalCats : [];
    const allChosen = groups.every(g => Boolean(selections[g.name]));

    const reqPill = allChosen
      ? `<span class="ve-req-pill ve-done">✅ تم تحديد الخيار</span>`
      : `<span class="ve-req-pill">⚠️ اختيار إلزامي قبل الإتمام</span>`;

    // Category filter tabs if 1D packages has internalCats
    let intTabsHtml = '';
    if (is1DPackages && internalCats.length > 0) {
      intTabsHtml = `
        <div class="ve-int-tabs">
          <button type="button" class="ve-int-tab${activeIntCat === 'all' ? ' active' : ''}"
            onclick="VariantsEngine.filterIntCat('${_escAttr(st.scopeKey)}', 'all')">الكل</button>
          ${internalCats.map(c => `
            <button type="button" class="ve-int-tab${activeIntCat === c.id ? ' active' : ''}"
              onclick="VariantsEngine.filterIntCat('${_escAttr(st.scopeKey)}', '${_escAttr(c.id)}')">
              <span>${c.icon || '📂'}</span> ${_escHtml(c.name)}
            </button>`).join('')}
        </div>`;
    }

    let groupsHtml = '';
    if (is1DPackages) {
      const g = groups[0];
      const filteredVars = variants.filter(v => activeIntCat === 'all' || v.internalCatId === activeIntCat);
      const isPicked = Boolean(selections[g.name]);

      groupsHtml = `
        <div class="ve-group" id="ve-grp-${_escAttr(st.scopeKey)}-0" data-group-name="${_escAttr(g.name)}">
          <div class="ve-group-header">
            <span class="ve-group-title">🏷️ ${_escHtml(g.name)}</span>
            ${isPicked
              ? `<span class="ve-group-picked">${_escHtml(selections[g.name])}</span>`
              : `<span class="ve-group-missing-hint">اختر خياراً واحداً</span>`}
          </div>
          ${intTabsHtml}
          <div class="ve-packages-grid">
            ${filteredVars.map(v => {
              const inStock = isVariantInStock(v);
              const isSelected = selections[g.name] === v.label;
              const stockNote = !inStock
                ? `<span class="ve-pkg-stock out">نفذت الكمية</span>`
                : (v.stockQty !== null && v.stockQty <= 5
                    ? `<span class="ve-pkg-stock low">متبقي ${v.stockQty}</span>`
                    : '');
              return `
                <div class="ve-pkg-card${isSelected ? ' selected' : ''}${!inStock ? ' disabled' : ''}"
                  onclick="${inStock ? `VariantsEngine.selectValue('${_escAttr(st.scopeKey)}', '${_escAttr(g.name)}', '${_escAttr(v.label)}')` : `typeof toast==='function'&&toast('🚫 هذا الخيار غير متوفر في المخزون حالياً','warning')`}">
                  <div class="ve-pkg-check">${isSelected ? '✓' : ''}</div>
                  ${v.imageBase64
                    ? `<img src="${v.imageBase64}" style="width:48px;height:48px;border-radius:10px;object-fit:cover;margin-top:2px" alt="">`
                    : `<div class="ve-pkg-icon">${v.icon || '🏷️'}</div>`}
                  <div class="ve-pkg-name">${_escHtml(v.label)}</div>
                  ${v.desc ? `<div class="ve-pkg-desc">${_escHtml(v.desc)}</div>` : ''}
                  <div class="ve-pkg-price">${_fmtNum(v.price)} <span>${currency}</span></div>
                  ${stockNote}
                  ${v.features && v.features.length ? `
                    <div class="ve-pkg-features">
                      ${v.features.slice(0, 3).map(f => `<span class="ve-pkg-feat">✓ ${_escHtml(f)}</span>`).join('')}
                      ${v.features.length > 3 ? `<span class="ve-pkg-feat">+${v.features.length - 3}</span>` : ''}
                    </div>` : ''}
                </div>`;
            }).join('')}
          </div>
        </div>`;
    } else {
      groupsHtml = groups.map((g, gi) => {
        const picked = selections[g.name] || null;
        const icon = g.type === 'color' ? '🎨'
          : (g.name.includes('مقاس') ? '📏' : (g.name.includes('تخزين') || g.name.includes('سعة')) ? '💾' : '🏷️');

        const valuesHtml = g.type === 'color'
          ? `<div class="ve-swatches-row">
              ${g.values.map(val => {
                const probe = { ...selections, [g.name]: val.label };
                const comb = _isCombinationValid(item, probe, g.name);
                const disabled = !comb.exists || !comb.inStock;
                const isSel = picked === val.label;
                const hex = val.colorHex || _guessColorHex(val.label);
                return `
                  <button type="button"
                    class="ve-swatch-btn${isSel ? ' selected' : ''}${disabled ? ' disabled' : ''}"
                    onclick="${disabled
                      ? `typeof toast==='function'&&toast('🚫 هذا اللون غير متاح للتشكيلة المختارة','warning')`
                      : `VariantsEngine.selectValue('${_escAttr(st.scopeKey)}', '${_escAttr(g.name)}', '${_escAttr(val.label)}')`}">
                    <span class="ve-swatch-circle" style="background:${_escAttr(hex)}">${isSel ? '✓' : ''}</span>
                    <span>${_escHtml(val.label)}</span>
                    ${!summary.hasUniformPrice && comb.exists && comb.minPrice !== null && groups.length === 1
                      ? `<span class="ve-chip-sub">${_fmtNum(comb.minPrice)} ${currency}</span>`
                      : ''}
                  </button>`;
              }).join('')}
            </div>`
          : `<div class="ve-chips-row">
              ${g.values.map(val => {
                const probe = { ...selections, [g.name]: val.label };
                const comb = _isCombinationValid(item, probe, g.name);
                const disabled = !comb.exists || !comb.inStock;
                const isSel = picked === val.label;
                // Show chip price hint when prices vary cleanly per this value or only 1 remaining group
                let showSubPrice = false;
                if (!summary.hasUniformPrice && comb.exists && comb.minPrice !== null) {
                  const uniquePrices = new Set((comb.variants || []).filter(isVariantInStock).map(v => Number(v.price || 0)));
                  if (uniquePrices.size === 1) showSubPrice = true;
                }
                return `
                  <button type="button"
                    class="ve-chip${isSel ? ' selected' : ''}${disabled ? ' disabled' : ''}"
                    onclick="${disabled
                      ? `typeof toast==='function'&&toast('🚫 هذا الخيار نفذ أو غير متاح للتشكيلة الحالية','warning')`
                      : `VariantsEngine.selectValue('${_escAttr(st.scopeKey)}', '${_escAttr(g.name)}', '${_escAttr(val.label)}')`}">
                    <span>${_escHtml(val.label)}</span>
                    ${showSubPrice ? `<span class="ve-chip-sub">${_fmtNum(comb.minPrice)} ${currency}</span>` : ''}
                  </button>`;
              }).join('')}
            </div>`;

        return `
          <div class="ve-group" id="ve-grp-${_escAttr(st.scopeKey)}-${gi}" data-group-name="${_escAttr(g.name)}">
            <div class="ve-group-header">
              <span class="ve-group-title">${icon} ${_escHtml(g.name)} <span style="color:#f43f5e">*</span></span>
              ${picked
                ? `<span class="ve-group-picked">${_escHtml(picked)}</span>`
                : `<span class="ve-group-missing-hint">اختر ${_escHtml(g.name)}</span>`}
            </div>
            ${valuesHtml}
          </div>`;
      }).join('');
    }

    // Live Summary Banner
    let summaryBannerHtml = '';
    if (!allChosen) {
      const missingNames = groups.filter(g => !selections[g.name]).map(g => g.name).join(' و ');
      const priceText = summary.hasUniformPrice
        ? `${_fmtNum(summary.minPrice)} ${currency}`
        : `من ${_fmtNum(summary.minPrice)} ${currency}`;
      summaryBannerHtml = `
        <div class="ve-summary-bar ve-pending">
          <div class="ve-summary-info">
            <div class="ve-summary-label">👆 يرجى تحديد: ${_escHtml(missingNames)}</div>
            <div class="ve-summary-meta"><span>لتظهر التسعيرة النهائية والتوفر الدقيق</span></div>
          </div>
          <div class="ve-summary-price">${priceText}</div>
        </div>`;
    } else if (!matchedVariant || !isVariantInStock(matchedVariant)) {
      summaryBannerHtml = `
        <div class="ve-summary-bar ve-oos">
          <div class="ve-summary-info">
            <div class="ve-summary-label" style="color:#f43f5e">🚫 التشكيلة المختارة غير متوفرة حالياً</div>
            <div class="ve-summary-meta"><span>جرب اختيار لون أو مقاس آخر متاح</span></div>
          </div>
          <span class="ve-stock-badge out">غير متاح</span>
        </div>`;
    } else {
      const stockTag = matchedVariant.stockQty !== null && matchedVariant.stockQty !== undefined
        ? `<span class="ve-stock-badge in">✅ متاح (${matchedVariant.stockQty})</span>`
        : `<span class="ve-stock-badge in">✅ متوفر</span>`;
      const skuTag = matchedVariant.sku ? `<span style="font-family:monospace">#${_escHtml(matchedVariant.sku)}</span>` : '';
      summaryBannerHtml = `
        <div class="ve-summary-bar">
          <div class="ve-summary-info">
            <div class="ve-summary-label">🏷️ الاختيار: ${_escHtml(matchedVariant.label)}</div>
            <div class="ve-summary-meta">${stockTag}${skuTag}</div>
          </div>
          <div class="ve-summary-price">${_fmtNum(matchedVariant.price)} ${currency}</div>
        </div>`;
    }

    return `
      <div class="ve-selector-top">
        <div class="ve-selector-heading"><span>🎛️</span><span>تحديد الخيارات والفئات</span></div>
        ${reqPill}
      </div>
      ${groupsHtml}
      ${summaryBannerHtml}`;
  }

  function renderSelectorHTML(scopeKey, item, opts = {}) {
    const st = createSelector(scopeKey, item, opts);
    if (!st.variants.length) return '';
    return `<div class="ve-selector-wrap" id="${_escAttr(st.containerId)}">${_renderSelectorBody(st)}</div>`;
  }

  function selectValue(scopeKey, groupName, valueLabel) {
    const st = _selectors[scopeKey];
    if (!st) return;

    // Toggle off ONLY if already picked on optional case? Wait — switching value replaces selection cleanly.
    st.selections[groupName] = valueLabel;
    st.matchedVariant = findMatchingVariant(st.item, st.selections);

    // If matched variant happens to be non-existent for full combo, clear conflicting axes? Keep user's explicit pick and allow swapping other axis cleanly.
    const el = document.getElementById(st.containerId);
    if (el) el.innerHTML = _renderSelectorBody(st);

    // Smooth hero image sync when color/variant has an image
    if (st.heroImgId) {
      const heroEl = document.getElementById(st.heroImgId);
      const nextImg = _resolveImageForState(st.item, st.groups, st.selections, st.matchedVariant);
      if (heroEl && heroEl.tagName === 'IMG' && nextImg) {
        heroEl.src = nextImg;
      }
    }

    if (st.onChange) {
      const isComplete = st.groups.every(g => Boolean(st.selections[g.name])) &&
        Boolean(st.matchedVariant) && isVariantInStock(st.matchedVariant);
      st.onChange(st.matchedVariant, { ...st.selections }, isComplete, st);
    }
  }

  function filterIntCat(scopeKey, catId) {
    const st = _selectors[scopeKey];
    if (!st) return;
    st.activeIntCat = catId || 'all';
    const el = document.getElementById(st.containerId);
    if (el) el.innerHTML = _renderSelectorBody(st);
  }

  // Validates mandatory selection before Purchase / Cart Add / Rental / Booking / Inspection
  function validate(scopeKey, opts = {}) {
    const st = _selectors[scopeKey];
    if (!st || !st.variants.length) return { ok: true, variant: null, selections: {} };

    const missing = [];
    st.groups.forEach((g, gi) => {
      if (!st.selections[g.name]) {
        missing.push({ group: g, idx: gi });
      }
    });

    if (missing.length > 0) {
      if (!opts.silent) {
        missing.forEach(m => {
          const grpEl = document.getElementById(`ve-grp-${st.scopeKey}-${m.idx}`);
          if (grpEl) {
            grpEl.classList.remove('ve-group-error');
            void grpEl.offsetWidth;
            grpEl.classList.add('ve-group-error');
            if (m === missing[0] && typeof grpEl.scrollIntoView === 'function') {
              grpEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }
          }
        });
        const names = missing.map(m => m.group.name).join(' و ');
        _toast(`⚠️ يرجى اختيار ${names} أولاً قبل المتابعة`, 'warning');
      }
      return { ok: false, reason: 'missing_selection', missingGroups: missing.map(m => m.group.name), variant: null };
    }

    const variant = findMatchingVariant(st.item, st.selections);
    if (!variant) {
      if (!opts.silent) _toast('⚠️ التشكيلة المختارة غير موجودة لهذا المنتج', 'error');
      return { ok: false, reason: 'invalid_combination', variant: null };
    }

    if (!isVariantInStock(variant)) {
      if (!opts.silent) _toast('🚫 نفذت كمية الخيار المحدد، يرجى اختيار خيار آخر متاح', 'error');
      return { ok: false, reason: 'out_of_stock', variant };
    }

    return {
      ok: true,
      variant,
      selections: { ...st.selections },
      resolvedImage: _resolveImageForState(st.item, st.groups, st.selections, variant)
    };
  }

  // Builds standardized tier/variant payload compatible with legacy `selectedTier` AND extended Cart/Order metadata
  function buildSelectionPayload(variant, resolvedImage) {
    if (!variant) return null;
    return {
      id: variant.id,
      variantId: variant.id,
      idx: variant.idx,
      name: variant.label,
      label: variant.label,
      attrs: variant.attrs ? { ...variant.attrs } : {},
      price: Number(variant.price || 0),
      stockQty: variant.stockQty,
      sku: variant.sku || '',
      vendorId: variant.vendorId || '',
      imageBase64: resolvedImage || variant.imageBase64 || null
    };
  }

  // ═══════════════════════════════════════════════════════════════
  // 3. ADMIN VARIANTS MATRIX BUILDER (Modal & Inline Embedded)
  // ═══════════════════════════════════════════════════════════════

  const _adminEditors = {};

  function _cartesianCombos(groups) {
    const valid = (groups || []).filter(g => g.name && Array.isArray(g.values) && g.values.length > 0);
    if (!valid.length) return [];
    let acc = [{}];
    for (const g of valid) {
      const next = [];
      for (const base of acc) {
        for (const val of g.values) {
          next.push({ ...base, [g.name]: val.label });
        }
      }
      acc = next;
    }
    return acc;
  }

  function createAdminEditor(editorKey, initialItem = {}, opts = {}) {
    const initGroups = getOptionGroups(initialItem);
    const initVars = getNormalizedVariants(initialItem);

    // Clone deeply so edits don't mutate live AppData until Save
    const groups = initGroups.map(g => ({
      id: g.id,
      name: g.name,
      type: g.type,
      values: g.values.map(v => ({ ...v }))
    }));

    const variants = initVars.map((v, i) => ({
      ...v,
      idx: i,
      attrs: { ...(v.attrs || {}) },
      features: [...(v.features || [])],
      _expanded: false
    }));

    _adminEditors[editorKey] = {
      editorKey,
      containerId: opts.containerId || `ve-admin-${editorKey}`,
      mode: opts.mode || 'standalone', // 'standalone' | 'inline'
      section: opts.section || 'stores',
      collection: opts.collection || null,
      itemId: opts.itemId || initialItem?.id || null,
      storeId: opts.storeId || null,
      basePrice: Number(initialItem?.price || 0),
      internalCats: Array.isArray(initialItem?.internalCats) ? initialItem.internalCats : [],
      onSaved: typeof opts.onSaved === 'function' ? opts.onSaved : null,
      groups,
      variants,
      enabled: variants.length > 0 || Boolean(opts.forceOpen)
    };

    return _adminEditors[editorKey];
  }

  function applyPreset(editorKey, presetKey) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    const baseP = Number(ed.basePrice || 0);

    if (presetKey === 'shoes') {
      ed.groups = [
        { id: 'g_size', name: 'المقاس', type: 'chips', values: ['40', '41', '42', '43', '44'].map(l => ({ label: l })) },
        { id: 'g_color', name: 'اللون', type: 'color', values: [
          { label: 'أسود', colorHex: '#111827' },
          { label: 'أبيض', colorHex: '#f8fafc' },
          { label: 'كحلي', colorHex: '#1e3a8a' }
        ] }
      ];
    } else if (presetKey === 'phone') {
      ed.groups = [
        { id: 'g_storage', name: 'حجم التخزين', type: 'chips', values: ['128GB', '256GB', '512GB'].map(l => ({ label: l })) },
        { id: 'g_color', name: 'اللون', type: 'color', values: [
          { label: 'أسود', colorHex: '#111827' },
          { label: 'أزرق', colorHex: '#3b82f6' },
          { label: 'رمادي تيتانيوم', colorHex: '#64748b' }
        ] }
      ];
    } else if (presetKey === 'meat') {
      ed.groups = [
        { id: 'g_weight', name: 'الوزن / الحصة', type: 'packages', values: ['1 كيلو', 'ربع خروف', 'نصف خروف', 'خروف كامل'].map(l => ({ label: l })) }
      ];
    } else if (presetKey === 'booking') {
      ed.groups = [
        { id: 'g_tier', name: 'الفئة', type: 'packages', values: ['فئة أساسية', 'فئة متوسطة', 'فئة VIP'].map(l => ({ label: l })) }
      ];
    }

    ed.enabled = true;
    generateMatrix(editorKey, { silent: true, defaultPrice: baseP });
    _refreshAdminEditor(editorKey);
    _toast('✅ تم تطبيق القالب وتوليد التشكيلات', 'success');
  }

  function toggleInlineEnabled(editorKey, checked) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    ed.enabled = Boolean(checked);
    const bodyEl = document.getElementById(`ve-inline-body-${editorKey}`);
    if (bodyEl) bodyEl.style.display = ed.enabled ? 'block' : 'none';
    if (ed.enabled && !ed.groups.length && !ed.variants.length) {
      addGroup(editorKey, 'الفئة', 'packages');
    }
  }

  function addGroup(editorKey, name, type) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    const gName = String(name || '').trim() || `خاصية ${ed.groups.length + 1}`;
    if (ed.groups.some(g => g.name === gName)) {
      _toast('يوجد خاصية بهذا الاسم بالفعل', 'warning');
      return;
    }
    ed.groups.push({ id: _genId('grp_'), name: gName, type: type || 'chips', values: [] });
    ed.enabled = true;
    _refreshAdminEditor(editorKey);
  }

  function updateGroupMeta(editorKey, gi, field, val) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi]) return;
    const grp = ed.groups[gi];
    const oldName = grp.name;
    if (field === 'name') {
      const nextName = String(val || '').trim();
      if (!nextName) return;
      grp.name = nextName;
      ed.variants.forEach(v => {
        if (v.attrs && Object.prototype.hasOwnProperty.call(v.attrs, oldName) && oldName !== nextName) {
          v.attrs[nextName] = v.attrs[oldName];
          delete v.attrs[oldName];
        }
        v.label = _buildVariantLabel(v.attrs, ed.groups);
      });
    } else if (field === 'type') {
      grp.type = val;
      if (val === 'color') {
        grp.values.forEach(v => {
          if (!v.colorHex) v.colorHex = _guessColorHex(v.label);
        });
      }
    }
    _refreshAdminEditor(editorKey);
  }

  function removeGroup(editorKey, gi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi]) return;
    const removedName = ed.groups[gi].name;
    ed.groups.splice(gi, 1);
    ed.variants.forEach(v => {
      if (v.attrs) delete v.attrs[removedName];
    });
    generateMatrix(editorKey, { silent: true });
    _refreshAdminEditor(editorKey);
  }

  function addGroupValuesFromInput(editorKey, gi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi]) return;
    const grp = ed.groups[gi];
    const inp = document.getElementById(`ve-val-inp-${editorKey}-${gi}`);
    const hexInp = document.getElementById(`ve-val-hex-${editorKey}-${gi}`);
    const raw = (inp?.value || '').trim();
    if (!raw) { _toast('أدخل قيمة أو عدة قيم مفصولة بفاصلة', 'warning'); return; }

    const labels = raw.split(/[,،\n]/).map(s => s.trim()).filter(Boolean);
    const chosenHex = hexInp?.value || null;

    let added = 0;
    labels.forEach((lbl, idx) => {
      if (!grp.values.some(v => v.label === lbl)) {
        const hex = grp.type === 'color'
          ? (labels.length === 1 && chosenHex && chosenHex !== '#8b5cf6' ? chosenHex : _guessColorHex(lbl))
          : null;
        grp.values.push({ label: lbl, colorHex: hex, imageBase64: null });
        added++;
      }
    });

    if (inp) inp.value = '';
    if (added > 0) {
      generateMatrix(editorKey, { silent: true });
      _refreshAdminEditor(editorKey);
    }
  }

  function removeGroupValue(editorKey, gi, vi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi] || !ed.groups[gi].values[vi]) return;
    const grp = ed.groups[gi];
    const remLabel = grp.values[vi].label;
    grp.values.splice(vi, 1);
    ed.variants = ed.variants.filter(v => v.attrs?.[grp.name] !== remLabel);
    _refreshAdminEditor(editorKey);
  }

  function updateValueColorHex(editorKey, gi, vi, hex) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi] || !ed.groups[gi].values[vi]) return;
    ed.groups[gi].values[vi].colorHex = hex;
  }

  async function uploadValueImage(editorKey, gi, vi, inputEl) {
    const ed = _adminEditors[editorKey];
    const file = inputEl?.files?.[0];
    if (!ed || !ed.groups[gi] || !ed.groups[gi].values[vi] || !file) return;
    const b64 = await _resizeImageFile(file, 640, 0.78);
    ed.groups[gi].values[vi].imageBase64 = b64;
    _refreshAdminEditor(editorKey);
    _toast('✅ تم حفظ صورة الخيار', 'success');
  }

  function clearValueImage(editorKey, gi, vi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.groups[gi] || !ed.groups[gi].values[vi]) return;
    ed.groups[gi].values[vi].imageBase64 = null;
    _refreshAdminEditor(editorKey);
  }

  function generateMatrix(editorKey, opts = {}) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    const combos = _cartesianCombos(ed.groups);
    if (!combos.length) {
      if (!ed.groups.length) ed.variants = [];
      if (!opts.silent) _toast('أضف قيماً للخصائص أولاً لتوليد التشكيلات', 'warning');
      _refreshAdminEditor(editorKey);
      return;
    }

    const oldMap = new Map();
    ed.variants.forEach(v => {
      oldMap.set(_attrsKey(v.attrs), v);
      if (v.label) oldMap.set('lbl:' + v.label, v);
    });

    const fallbackPrice = opts.defaultPrice !== undefined ? Number(opts.defaultPrice) : Number(ed.basePrice || 0);
    ed.variants = combos.map((attrs, idx) => {
      const label = _buildVariantLabel(attrs, ed.groups);
      const existing = oldMap.get(_attrsKey(attrs)) || oldMap.get('lbl:' + label);
      if (existing) {
        return { ...existing, idx, attrs, label, name: label };
      }
      return {
        id: _genId('var_'),
        idx,
        label,
        name: label,
        attrs,
        price: fallbackPrice,
        stockQty: null,
        stockStatus: 'available',
        active: true,
        sku: '',
        imageBase64: null,
        icon: '🏷️',
        desc: '',
        features: [],
        internalCatId: '',
        vendorId: '',
        _expanded: false
      };
    });

    if (!opts.silent) {
      _refreshAdminEditor(editorKey);
      _toast(`⚡ تم تحديث ${ed.variants.length} تشكيلة بنجاح`, 'success');
    }
  }

  function addManualVariant(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    if (!ed.groups.length) {
      ed.groups.push({ id: 'g_tiers', name: 'الفئة', type: 'packages', values: [] });
    }
    const label = `فئة ${ed.variants.length + 1}`;
    const g = ed.groups[0];
    if (!g.values.some(v => v.label === label)) g.values.push({ label });
    const attrs = {};
    ed.groups.forEach((grp, idx) => {
      attrs[grp.name] = idx === 0 ? label : (grp.values[0]?.label || label);
    });
    ed.variants.push({
      id: _genId('var_'),
      idx: ed.variants.length,
      label: _buildVariantLabel(attrs, ed.groups),
      name: _buildVariantLabel(attrs, ed.groups),
      attrs,
      price: Number(ed.basePrice || 0),
      stockQty: null,
      stockStatus: 'available',
      active: true,
      sku: '',
      imageBase64: null,
      icon: '🏷️',
      desc: '',
      features: [],
      internalCatId: '',
      vendorId: '',
      _expanded: true
    });
    _refreshAdminEditor(editorKey);
  }

  function updateVariantField(editorKey, vi, field, rawVal) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants[vi]) return;
    const v = ed.variants[vi];
    if (field === 'price') {
      v.price = parseFloat(rawVal) || 0;
    } else if (field === 'stockQty') {
      v.stockQty = _parseStockQty(rawVal);
      if (v.stockQty === 0) v.stockStatus = 'out_of_stock';
      else if (v.stockStatus === 'out_of_stock' && (v.stockQty === null || v.stockQty > 0)) v.stockStatus = 'available';
    } else if (field === 'sku') {
      v.sku = String(rawVal || '').trim();
    } else if (field === 'icon') {
      v.icon = String(rawVal || '').trim() || '🏷️';
    } else if (field === 'desc') {
      v.desc = String(rawVal || '');
    } else if (field === 'features') {
      v.features = String(rawVal || '').split(/[,،]/).map(s => s.trim()).filter(Boolean);
    } else if (field === 'internalCatId') {
      v.internalCatId = String(rawVal || '');
    } else if (field === 'vendorId') {
      v.vendorId = String(rawVal || '');
    } else if (field === 'active') {
      v.active = Boolean(rawVal);
    } else if (field === 'label') {
      const nextLbl = String(rawVal || '').trim();
      if (!nextLbl) return;
      const oldLbl = v.label;
      v.label = nextLbl;
      v.name = nextLbl;
      if (ed.groups.length === 1) {
        const g = ed.groups[0];
        v.attrs[g.name] = nextLbl;
        const gVal = g.values.find(x => x.label === oldLbl);
        if (gVal) gVal.label = nextLbl;
      }
    }
  }

  function toggleVariantExpand(editorKey, vi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants[vi]) return;
    ed.variants[vi]._expanded = !ed.variants[vi]._expanded;
    _refreshAdminEditor(editorKey);
  }

  function removeVariant(editorKey, vi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants[vi]) return;
    ed.variants.splice(vi, 1);
    _refreshAdminEditor(editorKey);
  }

  async function uploadVariantImage(editorKey, vi, inputEl) {
    const ed = _adminEditors[editorKey];
    const file = inputEl?.files?.[0];
    if (!ed || !ed.variants[vi] || !file) return;
    ed.variants[vi].imageBase64 = await _resizeImageFile(file, 640, 0.78);
    _refreshAdminEditor(editorKey);
    _toast('✅ تم تعيين صورة الفئة', 'success');
  }

  function clearVariantImage(editorKey, vi) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants[vi]) return;
    ed.variants[vi].imageBase64 = null;
    _refreshAdminEditor(editorKey);
  }

  // Bulk helpers: apply uniform price OR price by an axis value OR uniform stock
  function applyBulkUniformPrice(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants.length) return;
    const pVal = parseFloat(document.getElementById(`ve-bulk-price-${editorKey}`)?.value);
    if (isNaN(pVal) || pVal < 0) { _toast('أدخل سعراً صحيحاً لتطبيقه على الكل', 'warning'); return; }
    ed.variants.forEach(v => { v.price = pVal; });
    _refreshAdminEditor(editorKey);
    _toast(`💰 تم تطبيق السعر ${_fmtNum(pVal)} ريال على جميع التشكيلات`, 'success');
  }

  function applyBulkUniformStock(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants.length) return;
    const raw = document.getElementById(`ve-bulk-stock-${editorKey}`)?.value;
    const sq = _parseStockQty(raw);
    ed.variants.forEach(v => {
      v.stockQty = sq;
      v.stockStatus = sq === 0 ? 'out_of_stock' : 'available';
    });
    _refreshAdminEditor(editorKey);
    _toast(sq === null ? '📦 تم تعيين الكمية غير محدودة للكل' : `📦 تم تعيين الكمية (${sq}) لكل التشكيلات`, 'success');
  }

  function applyBulkByAxisValue(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.variants.length) return;
    const selVal = document.getElementById(`ve-bulk-axis-val-${editorKey}`)?.value || '';
    const pVal = parseFloat(document.getElementById(`ve-bulk-axis-price-${editorKey}`)?.value);
    if (!selVal || isNaN(pVal) || pVal < 0) {
      _toast('اختر الخاصية والقيمة وأدخل السعر', 'warning');
      return;
    }
    const [gName, valLabel] = selVal.split('::');
    let count = 0;
    ed.variants.forEach(v => {
      if (v.attrs?.[gName] === valLabel) {
        v.price = pVal;
        count++;
      }
    });
    _refreshAdminEditor(editorKey);
    _toast(`✅ تم تحديث سعر ${count} تشكيلة تطابق "${valLabel}" إلى ${_fmtNum(pVal)} ريال`, 'success');
  }

  function _renderAdminEditorBody(ed) {
    const ek = _escAttr(ed.editorKey);
    const vendors = (global.AppData?.users || []).filter(u => u.role === 'vendor' || u.role === 'provider');
    const prices = ed.variants.filter(v => v.active !== false).map(v => Number(v.price || 0));
    const minP = prices.length ? Math.min(...prices) : 0;
    const maxP = prices.length ? Math.max(...prices) : 0;

    // Axis options for quick "price by axis" dropdown
    const axisOptList = [];
    ed.groups.forEach(g => {
      g.values.forEach(v => {
        axisOptList.push({ key: `${g.name}::${v.label}`, label: `${g.name}: ${v.label}` });
      });
    });

    return `
      <!-- Quick Presets Bar -->
      <div class="ve-presets-bar">
        <span style="font-size:12px;font-weight:800;color:var(--text-main)">⚡ قوالب جاهزة:</span>
        <button type="button" class="ve-preset-btn" onclick="VariantsEngine.applyPreset('${ek}','shoes')">👟 حذاء / ملابس (مقاس + لون)</button>
        <button type="button" class="ve-preset-btn" onclick="VariantsEngine.applyPreset('${ek}','phone')">📱 جوالات (تخزين + لون)</button>
        <button type="button" class="ve-preset-btn" onclick="VariantsEngine.applyPreset('${ek}','meat')">🥩 أوزان وكميات</button>
        <button type="button" class="ve-preset-btn" onclick="VariantsEngine.applyPreset('${ek}','booking')">🏨 فئات / باقات</button>
      </div>

      <!-- Step 1: Attribute Axes -->
      <div class="ve-panel">
        <div class="ve-panel-head">
          <div class="ve-panel-title"><span>1️⃣</span><span>خصائص المنتج / الفئات (الأبعاد)</span></div>
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="btn btn-sm btn-secondary" onclick="VariantsEngine.addGroup('${ek}', '', 'chips')">➕ إضافة خاصية</button>
            <button type="button" class="btn btn-sm btn-primary" onclick="VariantsEngine.generateMatrix('${ek}')">⚡ توليد التشكيلات (${_cartesianCombos(ed.groups).length})</button>
          </div>
        </div>

        ${ed.groups.length === 0 ? `
          <div style="text-align:center;padding:18px;color:var(--text-muted);font-size:12.5px">
            اختر قالباً جاهزاً أعلاه أو اضغط "➕ إضافة خاصية" (مثل المقاس، اللون، التخزين، الوزن)
          </div>
        ` : ed.groups.map((g, gi) => `
          <div class="ve-axis-card">
            <div class="ve-axis-top">
              <div>
                <label style="font-size:10.5px;color:var(--text-muted);font-weight:700;display:block;margin-bottom:3px">اسم الخاصية *</label>
                <input class="form-control" value="${_escAttr(g.name)}" placeholder="مثال: المقاس أو اللون أو التخزين"
                  onchange="VariantsEngine.updateGroupMeta('${ek}', ${gi}, 'name', this.value)">
              </div>
              <div>
                <label style="font-size:10.5px;color:var(--text-muted);font-weight:700;display:block;margin-bottom:3px">نمط العرض للعميل</label>
                <select class="form-control" onchange="VariantsEngine.updateGroupMeta('${ek}', ${gi}, 'type', this.value)">
                  <option value="chips"${g.type === 'chips' ? ' selected' : ''}>📏 أزرار (مقاس/حجم)</option>
                  <option value="color"${g.type === 'color' ? ' selected' : ''}>🎨 ألوان (+ صور)</option>
                  <option value="packages"${g.type === 'packages' ? ' selected' : ''}>🏷️ بطاقات باقات/أوزان</option>
                </select>
              </div>
              <button type="button" class="btn btn-sm btn-danger" style="align-self:end" onclick="VariantsEngine.removeGroup('${ek}', ${gi})" title="حذف الخاصية">🗑️</button>
            </div>

            <div class="ve-val-chips">
              ${g.values.map((val, vi) => `
                <div class="ve-val-tag">
                  ${g.type === 'color' ? `
                    <input type="color" value="${_escAttr(val.colorHex || _guessColorHex(val.label))}"
                      title="تغيير درجة اللون"
                      style="width:20px;height:20px;border:none;padding:0;background:transparent;cursor:pointer;border-radius:50%"
                      onchange="VariantsEngine.updateValueColorHex('${ek}', ${gi}, ${vi}, this.value)">
                  ` : ''}
                  <span>${_escHtml(val.label)}</span>
                  ${g.type === 'color' ? `
                    <label style="cursor:pointer;font-size:12px;display:inline-flex;align-items:center" title="إرفاق صورة خاصة لهذا اللون">
                      ${val.imageBase64 ? `<img src="${val.imageBase64}" style="width:18px;height:18px;border-radius:4px;object-fit:cover;vertical-align:middle">` : '🖼️'}
                      <input type="file" accept="image/*" hidden onchange="VariantsEngine.uploadValueImage('${ek}', ${gi}, ${vi}, this)">
                    </label>
                    ${val.imageBase64 ? `<span class="ve-val-del" style="background:rgba(100,116,139,0.22);color:var(--ve-secondary,var(--text-muted));font-size:10px;line-height:1" onclick="VariantsEngine.clearValueImage('${ek}', ${gi}, ${vi})" title="إزالة الصورة">✕</span>` : ''}
                  ` : ''}
                  <span class="ve-val-del" onclick="VariantsEngine.removeGroupValue('${ek}', ${gi}, ${vi})" title="إزالة">✕</span>
                </div>
              `).join('') || `<span style="font-size:11.5px;color:var(--text-muted)">لا توجد قيم بعد — أضف أدناه</span>`}
            </div>

            <div class="ve-val-add-row">
              <input class="form-control" id="ve-val-inp-${ek}-${gi}" style="flex:1;min-width:160px"
                placeholder="${g.type === 'color' ? 'أدخل ألواناً مفصولة بفاصلة: أسود، أبيض، أزرق' : 'أدخل قيماً مفصولة بفاصلة: 40، 41، 42'}"
                onkeydown="if(event.key==='Enter'){event.preventDefault();event.stopPropagation();VariantsEngine.addGroupValuesFromInput('${ek}',${gi})}">
              ${g.type === 'color' ? `<input type="color" id="ve-val-hex-${ek}-${gi}" value="#8b5cf6" style="width:38px;height:36px;border-radius:8px;border:1px solid var(--border);background:var(--bg-secondary);cursor:pointer">` : ''}
              <button type="button" class="btn btn-sm btn-primary" onclick="VariantsEngine.addGroupValuesFromInput('${ek}', ${gi})">➕ إضافة</button>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Step 2: Bulk Pricing & Stock Helpers -->
      ${ed.variants.length > 0 ? `
      <div class="ve-panel">
        <div class="ve-panel-head" style="margin-bottom:8px">
          <div class="ve-panel-title"><span>⚡</span><span>تسعير سريع ومخزون جماعي</span></div>
          <span style="font-size:11.5px;color:var(--primary);font-weight:800">
            ${minP === maxP ? `سعر موحد: ${_fmtNum(minP)} ريال` : `البطاقة ستعرض: يبدأ من ${_fmtNum(minP)} ريال (حتى ${_fmtNum(maxP)})`}
          </span>
        </div>
        <div class="ve-bulk-grid">
          <div class="ve-bulk-box">
            <div style="font-size:11.5px;font-weight:800;color:var(--text-main)">💵 سعر موحد لجميع التشكيلات</div>
            <div class="ve-bulk-row">
              <input class="form-control" id="ve-bulk-price-${ek}" type="number" min="0" placeholder="مثال: 15000" style="flex:1">
              <button type="button" class="btn btn-sm btn-secondary" onclick="VariantsEngine.applyBulkUniformPrice('${ek}')">تطبيق على الكل</button>
            </div>
            <div class="ve-bulk-row">
              <input class="form-control" id="ve-bulk-stock-${ek}" type="number" min="0" placeholder="المخزون (فارغ = مفتوح)" style="flex:1">
              <button type="button" class="btn btn-sm btn-secondary" onclick="VariantsEngine.applyBulkUniformStock('${ek}')">تطبيق المخزون</button>
            </div>
          </div>
          ${axisOptList.length > 0 ? `
          <div class="ve-bulk-box">
            <div style="font-size:11.5px;font-weight:800;color:var(--text-main)">🎯 تسعير حسب قيمة خاصية (مثال: تخزين 256GB)</div>
            <div class="ve-bulk-row">
              <select class="form-control" id="ve-bulk-axis-val-${ek}" style="flex:1">
                ${axisOptList.map(o => `<option value="${_escAttr(o.key)}">${_escHtml(o.label)}</option>`).join('')}
              </select>
              <input class="form-control" id="ve-bulk-axis-price-${ek}" type="number" min="0" placeholder="السعر" style="width:105px">
              <button type="button" class="btn btn-sm btn-primary" onclick="VariantsEngine.applyBulkByAxisValue('${ek}')">تطبيق</button>
            </div>
          </div>` : ''}
        </div>
      </div>` : ''}

      <!-- Step 3: Matrix Rows -->
      <div class="ve-panel">
        <div class="ve-panel-head">
          <div class="ve-panel-title"><span>2️⃣</span><span>جدول الأسعار والمخزون لكل تشكيلة (${ed.variants.length})</span></div>
          <button type="button" class="btn btn-sm btn-secondary" onclick="VariantsEngine.addManualVariant('${ek}')">➕ إضافة صف يدوياً</button>
        </div>

        ${ed.variants.length === 0 ? `
          <div style="text-align:center;padding:20px;color:var(--text-muted);font-size:12.5px">
            لا توجد تشكيلات بعد — أضف قيماً للخصائص أعلاه وسيتم التوليد تلقائياً
          </div>
        ` : `
          <div class="ve-matrix-list">
            ${ed.variants.map((v, vi) => `
              <div class="ve-var-row" style="${v.active === false ? 'opacity:0.55' : ''}">
                <div class="ve-var-main">
                  <div class="ve-var-field">
                    <label>التشكيلة / الفئة</label>
                    ${ed.groups.length <= 1 ? `
                      <input class="form-control" value="${_escAttr(v.label)}"
                        onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'label', this.value)">
                    ` : `
                      <div style="font-weight:800;font-size:13px;padding:7px 10px;background:var(--ve-input,rgba(255,255,255,0.06));border-radius:9px;border:1px solid var(--ve-border,var(--glass-border,var(--border)));display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                        ${Object.entries(v.attrs || {}).map(([k, val]) => {
                          const gObj = ed.groups.find(g => g.name === k);
                          const valObj = gObj?.values?.find(x => x.label === val);
                          const dot = gObj?.type === 'color' ? `<span class="ve-card-swatch-dot" style="background:${_escAttr(valObj?.colorHex || _guessColorHex(val))}"></span>` : '';
                          return `<span style="display:inline-flex;align-items:center;gap:4px">${dot}<span>${_escHtml(val)}</span></span>`;
                        }).join('<span style="color:var(--text-muted)">·</span>')}
                      </div>
                    `}
                  </div>
                  <div class="ve-var-field">
                    <label>السعر (ريال) *</label>
                    <input class="form-control" type="number" min="0" value="${v.price ?? 0}"
                      onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'price', this.value)">
                  </div>
                  <div class="ve-var-field">
                    <label>المخزون</label>
                    <input class="form-control" type="number" min="0" placeholder="مفتوح" value="${v.stockQty !== null && v.stockQty !== undefined ? v.stockQty : ''}"
                      onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'stockQty', this.value)">
                  </div>
                  <div class="ve-var-field">
                    <label>كود الصنف (SKU)</label>
                    <input class="form-control" placeholder="اختياري" value="${_escAttr(v.sku || '')}"
                      onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'sku', this.value)">
                  </div>
                  <div style="display:flex;gap:5px;align-items:center">
                    <button type="button" class="btn btn-sm btn-secondary" onclick="VariantsEngine.toggleVariantExpand('${ek}', ${vi})" title="تفاصيل وصورة ومميزات">
                      ${v._expanded ? '🔼' : '⚙️'}
                    </button>
                    <button type="button" class="btn btn-sm btn-danger" onclick="VariantsEngine.removeVariant('${ek}', ${vi})" title="حذف">🗑️</button>
                  </div>
                </div>

                ${v._expanded ? `
                  <div class="ve-var-extra">
                    <div class="ve-var-field">
                      <label>أيقونة الفئة</label>
                      <input class="form-control" value="${_escAttr(v.icon || '🏷️')}" placeholder="🏷️"
                        onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'icon', this.value)">
                    </div>
                    <div class="ve-var-field">
                      <label>وصف مختصر</label>
                      <input class="form-control" value="${_escAttr(v.desc || '')}" placeholder="مواصفات إضافية..."
                        onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'desc', this.value)">
                    </div>
                    <div class="ve-var-field" style="grid-column:1/-1">
                      <label>مميزات الفئة (افصل بفاصلة)</label>
                      <input class="form-control" value="${_escAttr((v.features || []).join(', '))}" placeholder="مثال: ضمان سنة، شحن سريع"
                        onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'features', this.value)">
                    </div>
                    ${ed.internalCats.length > 0 ? `
                      <div class="ve-var-field">
                        <label>القسم الداخلي</label>
                        <select class="form-control" onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'internalCatId', this.value)">
                          <option value="">-- بدون قسم داخلي --</option>
                          ${ed.internalCats.map(c => `<option value="${_escAttr(c.id)}"${v.internalCatId === c.id ? ' selected' : ''}>${_escHtml(c.icon || '📂')} ${_escHtml(c.name)}</option>`).join('')}
                        </select>
                      </div>
                    ` : ''}
                    ${vendors.length > 0 ? `
                      <div class="ve-var-field">
                        <label>تخصيص لمزود (اختياري)</label>
                        <select class="form-control" onchange="VariantsEngine.updateVariantField('${ek}', ${vi}, 'vendorId', this.value)">
                          <option value="">-- التوجيه التلقائي --</option>
                          ${vendors.map(u => `<option value="${_escAttr(u.uid || u.id)}"${v.vendorId === (u.uid || u.id) ? ' selected' : ''}>${_escHtml(u.name)}</option>`).join('')}
                        </select>
                      </div>
                    ` : ''}
                    <div class="ve-var-field" style="grid-column:1/-1;display:flex;align-items:center;gap:10px;flex-wrap:wrap">
                      <label style="margin:0">صورة مخصصة لهذه التشكيلة:</label>
                      <label class="btn btn-sm btn-secondary" style="cursor:pointer;display:inline-flex;align-items:center;gap:6px;margin:0">
                        <span>📷 ${v.imageBase64 ? 'تغيير الصورة' : 'رفع صورة'}</span>
                        <input type="file" accept="image/*" hidden onchange="VariantsEngine.uploadVariantImage('${ek}', ${vi}, this)">
                      </label>
                      ${v.imageBase64 ? `
                        <img src="${v.imageBase64}" style="width:42px;height:42px;border-radius:8px;object-fit:cover;border:1px solid var(--primary)">
                        <button type="button" class="btn btn-sm btn-danger" onclick="VariantsEngine.clearVariantImage('${ek}', ${vi})">إزالة</button>
                      ` : ''}
                    </div>
                  </div>
                ` : ''}
              </div>
            `).join('')}
          </div>
        `}
      </div>`;
  }

  function _refreshAdminEditor(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed) return;
    const targetId = ed.mode === 'inline' ? `ve-inline-body-${editorKey}` : ed.containerId;
    const el = document.getElementById(targetId);
    if (el) el.innerHTML = _renderAdminEditorBody(ed);
    const badgeEl = document.getElementById(`ve-inline-count-${editorKey}`);
    if (badgeEl) badgeEl.textContent = ed.variants.length ? `${ed.variants.length} تشكيلة` : 'غير مفعّل';
  }

  // Returns clean { optionGroups, variants, tiers } ready for Firestore persistence
  function collectAdminPayload(editorKey, opts = {}) {
    const ed = _adminEditors[editorKey];
    if (!ed) return { optionGroups: [], variants: [], tiers: [] };
    if (ed.mode === 'inline' && !ed.enabled) {
      return opts.keepDisabledEmpty ? { optionGroups: [], variants: [], tiers: [] } : null;
    }

    const validGroups = ed.groups.map(_cleanGroupForStorage).filter(g => g.name && g.values.length > 0);
    const cleanVars = ed.variants.map(_cleanVariantForStorage).filter(v => v.label);
    const legacyTiers = variantsToLegacyTiers(cleanVars);

    return {
      optionGroups: validGroups,
      variants: cleanVars,
      tiers: legacyTiers
    };
  }

  // Validates admin payload before saving (every active variant must have valid price >= 0 and non-empty if variants exist)
  function validateAdminPayload(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed) return { ok: true };
    if (ed.mode === 'inline' && !ed.enabled) return { ok: true };
    if (ed.groups.some(g => g.values.length > 0) && ed.variants.length === 0) {
      return { ok: false, message: '⚠️ اضغط "⚡ توليد التشكيلات" لتوليد صفوف الأسعار أولاً' };
    }
    const invalidPrice = ed.variants.find(v => Number(v.price) < 0 || Number.isNaN(Number(v.price)));
    if (invalidPrice) {
      return { ok: false, message: `⚠️ تأكد من صحة السعر للفئة: ${invalidPrice.label}` };
    }
    return { ok: true };
  }

  // Renders inline collapsible section inside existing Catalog / Product / Service Add & Edit modals
  function renderInlineSection(editorKey, initialItem = {}, opts = {}) {
    const ed = createAdminEditor(editorKey, initialItem, { ...opts, mode: 'inline' });
    const ek = _escAttr(editorKey);
    const countLabel = ed.variants.length ? `${ed.variants.length} تشكيلة` : 'اختياري';
    return `
      <div class="ve-inline-box" id="${_escAttr(ed.containerId)}">
        <div class="ve-inline-header">
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;font-weight:800;font-size:14px;color:var(--text-main)">
            <input type="checkbox" id="ve-inline-toggle-${ek}" ${ed.enabled ? 'checked' : ''}
              style="width:18px;height:18px;accent-color:var(--primary)"
              onchange="VariantsEngine.toggleInlineEnabled('${ek}', this.checked)">
            <span>🎛️ الفئات والمواصفات المتعددة (مقاسات / ألوان / سعات / أوزان)</span>
          </label>
          <span class="ve-card-pill" id="ve-inline-count-${ek}">${countLabel}</span>
        </div>
        <div id="ve-inline-body-${ek}" style="display:${ed.enabled ? 'block' : 'none'};margin-top:12px">
          ${_renderAdminEditorBody(ed)}
        </div>
      </div>`;
  }

  // Opens standalone full-featured Variants & Tiers Modal for an existing doc in any collection
  function openBuilderModal(collection, itemId, opts = {}) {
    const appMap = {
      store_products: 'storeProducts',
      rentalProducts: 'rentalProducts',
      services: 'services',
      product_catalog: 'catalogItems',
      digital_products: 'digitalProducts'
    };
    const arrName = appMap[collection];
    const item = arrName ? (global.AppData?.[arrName] || []).find(x => x.id === itemId) : opts.item;
    if (!item) { _toast('العنصر غير موجود', 'error'); return; }

    const editorKey = `modal_${collection}_${itemId}`;
    const ed = createAdminEditor(editorKey, item, {
      ...opts,
      mode: 'standalone',
      collection,
      itemId,
      forceOpen: true
    });

    const isService = collection === 'services';
    const ek = _escAttr(editorKey);

    const html = `
      <div class="modal-header">
        <h2 class="modal-title">🎛️ إدارة الفئات والمقاسات والألوان — ${_escHtml(item.name || '')}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      <div class="ve-admin-wrap">
        ${isService ? `
          <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(139,92,246,0.08);border:1px solid rgba(139,92,246,0.2);border-radius:12px;padding:10px 14px">
            <div style="font-size:12.5px;font-weight:700;color:var(--text-main)">📂 الأقسام الداخلية للمزود (${ed.internalCats.length})</div>
            <button type="button" class="btn btn-sm btn-secondary" onclick="typeof ph40_showInternalCatsModal==='function'&&ph40_showInternalCatsModal('${_escAttr(itemId)}')">⚙️ إدارة الأقسام الداخلية</button>
          </div>
        ` : ''}
        <div class="ve-admin-scroll" id="${_escAttr(ed.containerId)}">
          ${_renderAdminEditorBody(ed)}
        </div>
        <div style="display:flex;gap:10px;justify-content:flex-end;border-top:1px solid var(--glass-border,var(--border));padding-top:12px">
          <button type="button" class="btn btn-secondary" onclick="closeModal()">إلغاء</button>
          <button type="button" class="btn btn-primary" onclick="VariantsEngine.saveBuilderModal('${ek}')">💾 حفظ جميع الفئات والتشكيلات</button>
        </div>
      </div>`;

    if (typeof global.openModal === 'function') global.openModal(html);
  }

  async function saveBuilderModal(editorKey) {
    const ed = _adminEditors[editorKey];
    if (!ed || !ed.collection || !ed.itemId) return;

    const check = validateAdminPayload(editorKey);
    if (!check.ok) { _toast(check.message, 'warning'); return; }

    const payload = collectAdminPayload(editorKey, { keepDisabledEmpty: true });
    if (!payload) return;

    if (typeof global.showLoader === 'function') global.showLoader('جاري حفظ الفئات والتشكيلات...');
    try {
      await global.fsUpdate(ed.collection, ed.itemId, payload);

      const appMap = {
        store_products: 'storeProducts',
        rentalProducts: 'rentalProducts',
        services: 'services',
        product_catalog: 'catalogItems',
        digital_products: 'digitalProducts'
      };
      const arr = global.AppData?.[appMap[ed.collection]];
      const item = Array.isArray(arr) ? arr.find(x => x.id === ed.itemId) : null;
      if (item) Object.assign(item, payload);

      if (ed.collection === 'store_products' && typeof global.ph43_reloadStoreData === 'function') {
        await global.ph43_reloadStoreData().catch(() => {});
      } else if (ed.collection === 'digital_products' && typeof global.ph45_reloadDigitalData === 'function') {
        await global.ph45_reloadDigitalData().catch(() => {});
      } else if (ed.collection === 'product_catalog' && typeof global.ph46_reloadData === 'function') {
        await global.ph46_reloadData().catch(() => {});
      }

      if (typeof global.hideLoader === 'function') global.hideLoader();
      if (typeof global.closeModal === 'function') global.closeModal();
      _toast(`✅ تم حفظ ${payload.variants.length} فئة/تشكيلة بنجاح`, 'success');
      if (ed.onSaved) ed.onSaved(payload);
      if (typeof global.render === 'function') await global.render();
    } catch (e) {
      if (typeof global.hideLoader === 'function') global.hideLoader();
      _toast('تعذّر الحفظ: ' + (e.message || e), 'error');
    }
  }

  // Export clean API
  const VariantsEngine = {
    getNormalizedVariants,
    getOptionGroups,
    hasVariants,
    isVariantInStock,
    requiresSelection,
    findMatchingVariant,
    getPriceSummary,
    resolveEffectivePrice,
    renderCardPriceHtml,
    renderCardBadgesHtml,
    variantsToLegacyTiers,

    // Customer selector
    createSelector,
    getSelectorState,
    renderSelectorHTML,
    selectValue,
    filterIntCat,
    validate,
    buildSelectionPayload,

    // Admin builder
    createAdminEditor,
    applyPreset,
    toggleInlineEnabled,
    addGroup,
    updateGroupMeta,
    removeGroup,
    addGroupValuesFromInput,
    removeGroupValue,
    updateValueColorHex,
    uploadValueImage,
    clearValueImage,
    generateMatrix,
    addManualVariant,
    updateVariantField,
    toggleVariantExpand,
    removeVariant,
    uploadVariantImage,
    clearVariantImage,
    applyBulkUniformPrice,
    applyBulkUniformStock,
    applyBulkByAxisValue,
    renderInlineSection,
    collectAdminPayload,
    validateAdminPayload,
    openBuilderModal,
    saveBuilderModal,

    // Internal/test helpers
    _guessColorHex,
    _attrsKey
  };

  global.VariantsEngine = VariantsEngine;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = VariantsEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
