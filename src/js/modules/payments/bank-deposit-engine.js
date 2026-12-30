/* ═══════════════════════════════════════════════════════════════════════
   MAHJOOZ — BANK DEPOSIT & ANTI-FRAUD ENGINE (نظام الإيداعات وكشف التزوير)
   - توحيد واجهة التحويل البنكي مع تنبيه تصوير الإيصال ورفع السند من نفس الصفحة
   - فحص جنائي للإيصالات (Magic Bytes، بصمة SHA-256، مرجع الحوالة، برامج التعديل)
   - تسجيل المخاطر، التوثيق المزدوج المتزامن، والحماية من الاعتماد المتكرر والاحتيال
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  if (typeof registerI18N === 'function') {
    registerI18N({
      ar: {
        bde_default_title: 'بيانات التحويل البنكي ورفع الإيصال',
        bde_default_note: 'اسم المحول أو ملاحظات إضافية (اختياري)',
        bde_required_badge: 'المطلوب:',
        bde_warn_title: 'تنبيه هام قبل إتمام الطلب:',
        bde_warn_body: 'بعد التحويل لحساب المنصة أدناه، يرجى أخذ لقطة شاشة واضحة للإيصال البنكي (تُظهر رقم الحوالة والمبلغ والتاريخ) وإرفاقها مباشرة في حقل رفع الإيصال أدناه.',
        bde_warn_shield: '🛡️ يتم فحص الإيصالات وأرقام المراجع آلياً لمنع التكرار أو التلاعب.',
        bde_step1_bank: '1️⃣ اختر الحساب البنكي المحوّل إليه *',
        bde_beneficiary: 'المستفيد:',
        bde_copy_num: '📋 نسخ الرقم',
        bde_no_banks_cur: '⚠️ لا توجد حسابات بنكية مفعّلة بعملة {cur} حالياً — يمكنك إضافة حساب مخصص لهذه العملة من لوحة الإدارة أو التواصل مع الدعم.',
        bde_step2_ref: '2️⃣ رقم الحوالة / المرجع البنكي *',
        bde_mandatory: '(إلزامي)',
        bde_ref_ph: 'مثال: 98451230',
        bde_step3_note: '3️⃣ اسم المحوّل / ملاحظة التحويل',
        bde_step4_receipt: '4️⃣ رفع صورة الإيصال البنكي (لقطة شاشة) *',
        bde_preview_alt: 'معاينة الإيصال',
        bde_reup_title: '📤 رفع / إعادة رفع إيصال التحويل البنكي',
        bde_reup_reason: 'سبب رفض الإيصال السابق:',
        bde_reup_default_purpose: 'رفع الإيصال البنكي للطلب',
        bde_reup_btn: '✅ إرسال الإيصال للمراجعة الفورية',
        bde_reup_ok: '✅ تم رفع الإيصال بنجاح وإرساله للإدارة للمراجعة',
        bde_reup_err: 'حدث خطأ أثناء رفع الإيصال',
      },
      en: {
        bde_default_title: 'Bank Transfer Details & Receipt Upload',
        bde_default_note: 'Sender name or additional notes (optional)',
        bde_required_badge: 'Amount Due:',
        bde_warn_title: 'Important notice before completing your order:',
        bde_warn_body: 'After transferring to the platform account below, please take a clear screenshot of the bank receipt (showing reference number, amount, and date) and attach it below.',
        bde_warn_shield: '🛡️ Receipts and reference numbers are automatically verified to prevent duplicates or tampering.',
        bde_step1_bank: '1️⃣ Select destination bank account *',
        bde_beneficiary: 'Beneficiary:',
        bde_copy_num: '📋 Copy Number',
        bde_no_banks_cur: '⚠️ No active bank accounts in {cur} right now — please contact support or add one from the admin panel.',
        bde_step2_ref: '2️⃣ Transfer / Reference Number *',
        bde_mandatory: '(Required)',
        bde_ref_ph: 'e.g. 98451230',
        bde_step3_note: '3️⃣ Sender Name / Transfer Note',
        bde_step4_receipt: '4️⃣ Upload Bank Receipt Image (Screenshot) *',
        bde_preview_alt: 'Receipt preview',
        bde_reup_title: '📤 Upload / Re-upload Bank Transfer Receipt',
        bde_reup_reason: 'Previous rejection reason:',
        bde_reup_default_purpose: 'Upload bank receipt for order',
        bde_reup_btn: '✅ Submit Receipt for Instant Review',
        bde_reup_ok: '✅ Receipt uploaded and sent for admin review',
        bde_reup_err: 'An error occurred while uploading the receipt',
      },
    });
  }
  const _bt = (k, vars) => (typeof t === 'function' ? t(k, vars) : k);
  'use strict';

  const _pendingUploads = Object.create(null);

  const PRO_EDITORS = [
    'photoshop', 'adobe photoshop', 'adobe illustrator', 'photopea',
    'gimp', 'canva', 'coreldraw', 'affinity photo', 'paint.net',
    'adobe express', 'figma', 'pixellab', 'pixelmator'
  ];

  const LIGHT_EDITORS = [
    'picsart', 'snapseed', 'pixlr', 'lightroom', 'inshot', 'photoroom', 'remini'
  ];

  const TRIVIAL_REFS = new Set([
    '0000', '1111', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999',
    '1234', '12345', '123456', '1234567', '12345678', '000000', '111111', '999999',
    'test', 'TEST', 'none', 'NONE'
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

  /** تحويل الأرقام العربية/الفارسية إلى لاتينية */
  function normalizeDigits(str) {
    return String(str == null ? '' : str)
      .replace(/[\u0660-\u0669]/g, ch => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, ch => String(ch.charCodeAt(0) - 0x06F0));
  }

  /** توحيد صيغة رقم الحوالة / المرجع البنكي للمقارنة ومنع التكرار */
  function normalizeRefNo(str) {
    return normalizeDigits(str)
      .trim()
      .replace(/[\s_.,/\\]+/g, '')
      .replace(/[^0-9A-Za-z-]/g, '')
      .toUpperCase();
  }

  /** SHA-256 حتمي بلغة JS خالصة كبديل عند غياب WebCrypto */
  function _sha256PureJS(bytes) {
    const K = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);
    let H0 = 0x6a09e667, H1 = 0xbb67ae85, H2 = 0x3c6ef372, H3 = 0xa54ff53a;
    let H4 = 0x510e527f, H5 = 0x9b05688c, H6 = 0x1f83d9ab, H7 = 0x5be0cd19;

    const len = bytes.length;
    const bitLen = len * 8;
    const paddedLen = Math.ceil((len + 9) / 64) * 64;
    const padded = new Uint8Array(paddedLen);
    padded.set(bytes);
    padded[len] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    const w = new Uint32Array(64);
    const rotr = (n, x) => (x >>> n) | (x << (32 - n));

    for (let i = 0; i < paddedLen; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(7, w[t - 15]) ^ rotr(18, w[t - 15]) ^ (w[t - 15] >>> 3);
        const s1 = rotr(17, w[t - 2]) ^ rotr(19, w[t - 2]) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
      }
      let a = H0, b = H1, c = H2, d = H3, e = H4, f = H5, g = H6, h = H7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ ((~e) & g);
        const t1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H0 = (H0 + a) >>> 0; H1 = (H1 + b) >>> 0; H2 = (H2 + c) >>> 0; H3 = (H3 + d) >>> 0;
      H4 = (H4 + e) >>> 0; H5 = (H5 + f) >>> 0; H6 = (H6 + g) >>> 0; H7 = (H7 + h) >>> 0;
    }
    return [H0, H1, H2, H3, H4, H5, H6, H7]
      .map(v => v.toString(16).padStart(8, '0')).join('');
  }

  /** حساب بصمة SHA-256 لمصفوفة بايتات */
  async function sha256Hex(uint8) {
    try {
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const digest = await crypto.subtle.digest('SHA-256', uint8.buffer.slice(uint8.byteOffset, uint8.byteOffset + uint8.byteLength));
        return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
      }
    } catch (_) { /* Fallback below */ }
    return _sha256PureJS(uint8);
  }

  /** تحويل DataURL (base64) إلى Uint8Array */
  function dataUrlToUint8(dataUrl) {
    const str = String(dataUrl || '');
    const comma = str.indexOf(',');
    const b64 = comma >= 0 ? str.slice(comma + 1) : str;
    const bin = typeof atob === 'function'
      ? atob(b64)
      : Buffer.from(b64, 'base64').toString('binary');
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  /** قراءة ملف إلى ArrayBuffer مع توافق تام مع المتصفح وبيئات الاختبار */
  function readFileBytes(file) {
    if (!file) return Promise.resolve(new Uint8Array(0));
    if (file instanceof Uint8Array) return Promise.resolve(file);
    if (typeof file.arrayBuffer === 'function') {
      return file.arrayBuffer().then(buf => new Uint8Array(buf));
    }
    return new Promise((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        reject(new Error('FileReader unavailable'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(new Uint8Array(reader.result));
      reader.onerror = () => reject(reader.error || new Error('Failed reading file'));
      reader.readAsArrayBuffer(file);
    });
  }

  /** قراءة DataURL من الملف كبديل عند غياب الضغط */
  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      if (typeof FileReader === 'undefined') {
        reject(new Error('FileReader unavailable'));
        return;
      }
      const reader = new FileReader();
      reader.onload = e => resolve(e.target.result);
      reader.onerror = () => reject(reader.error || new Error('Failed reading DataURL'));
      reader.readAsDataURL(file);
    });
  }

  /** التحقق من Magic Bytes وفحص ترويسة الصورة بحثاً عن برامج التعديل */
  function inspectBinaryForensics(uint8, fileMeta) {
    const byteLength = uint8 ? uint8.length : 0;
    let detectedFormat = 'unknown';

    if (byteLength >= 4) {
      if (uint8[0] === 0xFF && uint8[1] === 0xD8 && uint8[2] === 0xFF) {
        detectedFormat = 'jpeg';
      } else if (uint8[0] === 0x89 && uint8[1] === 0x50 && uint8[2] === 0x4E && uint8[3] === 0x47) {
        detectedFormat = 'png';
      } else if (byteLength >= 12 &&
        uint8[0] === 0x52 && uint8[1] === 0x49 && uint8[2] === 0x46 && uint8[3] === 0x46 &&
        uint8[8] === 0x57 && uint8[9] === 0x45 && uint8[10] === 0x42 && uint8[11] === 0x50) {
        detectedFormat = 'webp';
      } else if (uint8[0] === 0x47 && uint8[1] === 0x49 && uint8[2] === 0x46 && uint8[3] === 0x38) {
        detectedFormat = 'gif';
      }
    }

    // فحص أول 96 كيلوبايت وآخر 32 كيلوبايت للبحث عن توقيعات EXIF/XMP/Software لبرامج التحرير
    const scanHeadLen = Math.min(byteLength, 98304);
    const tailStart = Math.max(scanHeadLen, byteLength - 32768);
    let ascii = '';
    for (let i = 0; i < scanHeadLen; i++) {
      const c = uint8[i];
      ascii += (c >= 32 && c <= 126) ? String.fromCharCode(c) : ' ';
    }
    if (tailStart < byteLength) {
      ascii += ' ';
      for (let i = tailStart; i < byteLength; i++) {
        const c = uint8[i];
        ascii += (c >= 32 && c <= 126) ? String.fromCharCode(c) : ' ';
      }
    }
    const lower = ascii.toLowerCase();

    const proSoftwareHits = PRO_EDITORS.filter(sig => lower.includes(sig));
    const lightSoftwareHits = LIGHT_EDITORS.filter(sig => lower.includes(sig));

    return {
      isValidImage: detectedFormat !== 'unknown',
      detectedFormat,
      byteLength,
      fileName: fileMeta?.name || 'receipt',
      mimeType: fileMeta?.type || '',
      proSoftwareHits: Array.from(new Set(proSoftwareHits)),
      lightSoftwareHits: Array.from(new Set(lightSoftwareHits)),
    };
  }

  /** قياس أبعاد الصورة في المتصفح (أو إرجاع null في بيئة بدون DOM) */
  function probeImageDimensions(dataUrl) {
    return new Promise(resolve => {
      if (typeof Image === 'undefined') { resolve({ width: 0, height: 0 }); return; }
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || img.width || 0, height: img.naturalHeight || img.height || 0 });
      img.onerror = () => resolve({ width: 0, height: 0 });
      img.src = dataUrl;
    });
  }

  /** ضغط الصورة لضمان حفظها بأمان داخل Firestore مع الحفاظ على وضوح النصوص */
  async function compressReceiptFile(file, fallbackDataUrl) {
    if (typeof window.mUpload_compressImage === 'function' && file && typeof document !== 'undefined') {
      try {
        const res = await window.mUpload_compressImage(file, {
          maxWidthHeight: 1280,
          quality: 0.78,
          maxSizeKB: 300,
          format: 'image/jpeg'
        });
        if (res && res.url) return res.url;
      } catch (e) {
        console.warn('[BankDepositEngine] mUpload_compressImage fallback:', e.message);
      }
    }
    if (fallbackDataUrl) return fallbackDataUrl;
    return await readFileAsDataUrl(file);
  }

  /** فحص تكرار الصورة أو رقم الحوالة عبر receipt_hashes والسجلات المحلية */
  async function checkReceiptAndRefUniqueness({ rawHash, compressedHash, refNoNormalized, currentOrderId }) {
    const activeStatuses = new Set(['pending', 'approved', 'fraud', 'verifying']);
    const curOrder = String(currentOrderId || '').trim();

    const isSameOrder = (existingOrderId) => {
      if (!curOrder || !existingOrderId) return false;
      return String(existingOrderId).trim() === curOrder;
    };

    // 1. فحص الذاكرة المحلية أولاً لسرعة الاستجابة
    const localDeposits = Array.isArray(window.AppData?.bankDeposits) ? window.AppData.bankDeposits : [];
    const localDocs = Array.isArray(window.AppData?.depositDocs) ? window.AppData.depositDocs : [];

    for (const d of [...localDeposits, ...localDocs]) {
      const st = String(d.status || 'pending').toLowerCase();
      const dOrder = d.orderId || d.referenceId || '';
      if (st === 'rejected' && isSameOrder(dOrder)) continue;
      if (st === 'rejected') continue; // الإيداع المرفوض العادي مسموح تصحيحه، إلا إذا كان مزوراً (fraud)

      if (rawHash && d.rawHash && d.rawHash === rawHash && !isSameOrder(dOrder)) {
        return {
          duplicate: true,
          reason: st === 'fraud' ? 'fraud_image_reused' : 'duplicate_receipt_image',
          message: '🚨 تحذير أمني: صورة الإيصال هذه تم استخدامها مسبقاً في عملية أخرى! لا يمكن تكرار نفس الإيصال.',
          existingOrderId: dOrder
        };
      }
      if (compressedHash && d.compressedHash && d.compressedHash === compressedHash && !isSameOrder(dOrder)) {
        return {
          duplicate: true,
          reason: 'duplicate_compressed_image',
          message: '🚨 تحذير أمني: تم رصد تطابق تام لصورة الإيصال مع عملية مسجلة مسبقاً.',
          existingOrderId: dOrder
        };
      }
      const existingRef = normalizeRefNo(d.refNoNormalized || d.refNo || d.referenceNumber || '');
      if (refNoNormalized && existingRef && existingRef === refNoNormalized && activeStatuses.has(st) && !isSameOrder(dOrder)) {
        return {
          duplicate: true,
          reason: st === 'fraud' ? 'fraud_ref_reused' : 'duplicate_ref_number',
          message: `🚨 رقم الحوالة / المرجع (${refNoNormalized}) مستخدم مسبقاً في عملية أخرى! يرجى التحقق من الرقم الصحيح.`,
          existingOrderId: dOrder
        };
      }
    }

    // 2. فحص قاعدة البيانات العالمية receipt_hashes (تغطي كافة العملاء وليس العميل الحالي فقط)
    if (typeof window.fsGet === 'function') {
      const checks = [];
      if (rawHash) checks.push({ key: 'raw_' + rawHash, type: 'image' });
      if (compressedHash && compressedHash !== rawHash) checks.push({ key: 'cmp_' + compressedHash, type: 'image' });
      if (refNoNormalized) checks.push({ key: 'ref_' + refNoNormalized, type: 'ref' });

      for (const chk of checks) {
        try {
          const hit = await window.fsGet('receipt_hashes', chk.key);
          if (!hit) continue;
          const hitStatus = String(hit.status || 'pending').toLowerCase();
          if (hit.flagged || hitStatus === 'fraud') {
            return {
              duplicate: true,
              reason: chk.type === 'image' ? 'blacklisted_fraud_image' : 'blacklisted_fraud_ref',
              message: '🚨 تم حظر هذا الإيصال أو رقم المرجع مسبقاً بسبب بلاغ تلاعب/تزوير!',
              existingOrderId: hit.orderId || ''
            };
          }
          if (hitStatus !== 'rejected' && !isSameOrder(hit.orderId)) {
            return {
              duplicate: true,
              reason: chk.type === 'image' ? 'global_duplicate_image' : 'global_duplicate_ref',
              message: chk.type === 'image'
                ? '🚨 تم استخدام صورة الإيصال هذه مسبقاً في النظام! لا يمكن إرفاق نفس الإيصال لأكثر من طلب.'
                : `🚨 رقم المرجع البنكي (${refNoNormalized}) مسجل مسبقاً لعملية أخرى في النظام!`,
              existingOrderId: hit.orderId || ''
            };
          }
        } catch (e) {
          console.warn('[BankDepositEngine] hash lookup warning:', e.message);
        }
      }
    }

    return { duplicate: false };
  }

  /** احتساب درجة المخاطر السلوكية والجنائية للإيداع (0 - 100) */
  function computeRiskAssessment({ binaryForensics, dimensions, refNoNormalized, amount, user }) {
    let score = 0;
    const flags = [];

    if (binaryForensics.proSoftwareHits.length > 0) {
      score += 55;
      flags.push(`رصد توقيع برنامج تصميم/تعديل احترافي في بيانات الصورة (${binaryForensics.proSoftwareHits.join(', ')})`);
    } else if (binaryForensics.lightSoftwareHits.length > 0) {
      score += 25;
      flags.push(`رصد برنامج معالجة صور على الإيصال (${binaryForensics.lightSoftwareHits.join(', ')})`);
    }

    if (binaryForensics.byteLength > 0 && binaryForensics.byteLength < 6144) {
      score += 30;
      flags.push('حجم ملف الصورة صغير جداً بشكل غير معتاد للقطة شاشة');
    }

    if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
      if (dimensions.width < 180 || dimensions.height < 180) {
        score += 30;
        flags.push(`دقة الصورة منخفضة جداً (${dimensions.width}x${dimensions.height})`);
      }
      const ratio = dimensions.width / dimensions.height;
      if (ratio > 4.5 || ratio < 0.2) {
        score += 10;
        flags.push('نسبة أبعاد الصورة غير اعتيادية لإيصال بنكي');
      }
    }

    if (refNoNormalized && TRIVIAL_REFS.has(refNoNormalized)) {
      score += 25;
      flags.push(`رقم مرجعي نمطي/افتراضي (${refNoNormalized})`);
    }

    const strikes = Number(user?.fraudStrikes || 0);
    if (strikes > 0) {
      score += Math.min(80, strikes * 40);
      flags.push(`العميل لديه ${strikes} مخالفة تزوير/تلاعب مسجلة مسبقاً`);
    }

    const uid = user?.uid;
    if (uid && Array.isArray(window.AppData?.bankDeposits)) {
      const recentRejected = window.AppData.bankDeposits.filter(d =>
        d.customerId === uid && (d.status === 'rejected' || d.status === 'fraud')
      ).length;
      if (recentRejected >= 2) {
        score += 25;
        flags.push(`تكرار الإيداعات المرفوضة للعميل (${recentRejected} مرات)`);
      }
    }

    const highThreshold = Number(window.AppData?.platformSettings?.purchaseAlertThreshold || 100000);
    if (Number(amount || 0) >= highThreshold && highThreshold > 0) {
      score += 10;
      flags.push('عملية بمبلغ مرتفع يستوجب مطابقة دقيقة');
    }

    score = Math.max(0, Math.min(100, score));
    let level = 'low';
    let label = 'منخفض — طبيعي';
    if (score >= 75) { level = 'critical'; label = 'حرج — اشتباه تزوير قوي'; }
    else if (score >= 50) { level = 'high'; label = 'مرتفع — يحتاج تدقيق عاجل'; }
    else if (score >= 25) { level = 'medium'; label = 'متوسط — يتطلب مراجعة'; }

    return { score, level, label, flags };
  }

  /**
   * التحليل الكامل وتجهيز الإيصال قبل حفظ الطلب أو الإيداع
   * يعيد: { ok, error, receiptBase64, bankName, refNo, refNoNormalized, senderNote, rawHash, compressedHash, forensics, riskAssessment }
   */
  async function analyzeAndPrepareReceipt({ file, refNo, bankName, senderNote, amount, currentOrderId, user }) {
    const cleanBank = String(bankName || '').trim();
    const rawRef = String(refNo || '').trim();
    const refNoNormalized = normalizeRefNo(rawRef);

    if (!file) {
      return { ok: false, error: '📸 يرجى أخذ لقطة شاشة لإيصال التحويل البنكي ورفعه في الحقل المخصص أولاً.' };
    }
    if (refNoNormalized.length < 4) {
      return { ok: false, error: '🔢 يرجى إدخال رقم الحوالة / المرجع البنكي الصحيح (4 أحرف أو أرقام على الأقل).' };
    }

    const rawBytes = await readFileBytes(file);
    const binaryForensics = inspectBinaryForensics(rawBytes, file);
    if (!binaryForensics.isValidImage) {
      return { ok: false, error: '🚫 الملف المرفوع ليس صورة صالحة (يدعم JPG / PNG / WEBP فقط). يرجى رفع لقطة شاشة حقيقية للإيصال.' };
    }

    const rawHash = await sha256Hex(rawBytes);

    let fallbackDataUrl = '';
    if (file.dataUrl) fallbackDataUrl = file.dataUrl;
    const receiptBase64 = await compressReceiptFile(file, fallbackDataUrl);
    if (!receiptBase64 || receiptBase64.length < 40) {
      return { ok: false, error: '⚠️ تعذر قراءة صورة الإيصال، يرجى اختيار صورة أخرى واضحة.' };
    }
    if (receiptBase64.length > 900000) {
      return { ok: false, error: '⚠️ حجم صورة الإيصال كبير جداً بعد الضغط، يرجى رفع صورة أصغر أو لقطة شاشة.' };
    }

    const compressedBytes = dataUrlToUint8(receiptBase64);
    const compressedHash = await sha256Hex(compressedBytes);
    const dimensions = await probeImageDimensions(receiptBase64);

    // فحص التكرار (الصورة الأصلية + المضغوطة + رقم الحوالة)
    const dupCheck = await checkReceiptAndRefUniqueness({
      rawHash,
      compressedHash,
      refNoNormalized,
      currentOrderId
    });
    if (dupCheck.duplicate) {
      await _notifyAdminFraudAttempt({
        user: user || window.State?.currentUser,
        amount,
        refNoNormalized,
        reason: dupCheck.reason,
        existingOrderId: dupCheck.existingOrderId,
        rawHash
      });
      return { ok: false, error: dupCheck.message, duplicateHit: dupCheck };
    }

    const activeUser = user || window.State?.currentUser || {};
    const risk = computeRiskAssessment({
      binaryForensics,
      dimensions,
      refNoNormalized,
      amount,
      user: activeUser
    });

    const forensics = {
      format: binaryForensics.detectedFormat,
      originalBytes: binaryForensics.byteLength,
      compressedChars: receiptBase64.length,
      width: dimensions.width || 0,
      height: dimensions.height || 0,
      proSoftwareHits: binaryForensics.proSoftwareHits,
      lightSoftwareHits: binaryForensics.lightSoftwareHits,
      analyzedAt: new Date().toISOString()
    };

    return {
      ok: true,
      receiptBase64,
      bankName: cleanBank || 'حساب المنصة البنكي',
      refNo: normalizeDigits(rawRef),
      refNoNormalized,
      senderNote: String(senderNote || '').trim(),
      rawHash,
      compressedHash,
      forensics,
      riskScore: risk.score,
      riskLevel: risk.level,
      riskLabel: risk.label,
      riskFlags: risk.flags
    };
  }

  /** إشعار فوري للإدارة عند رصد محاولة تكرار إيصال أو تلاعب عالي الخطورة */
  async function _notifyAdminFraudAttempt({ user, amount, refNoNormalized, reason, existingOrderId, rawHash }) {
    if (typeof window.saveNotificationToFirestore !== 'function') return;
    try {
      const name = user?.name || user?.displayName || 'عميل';
      await window.saveNotificationToFirestore('ADMIN_BROADCAST', {
        targetRole: 'admin',
        title: '🚨 تنبيه أمني: محاولة تكرار أو تلاعب بإيصال بنكي',
        body: `العميل "${name}" حاول استخدام إيصال/مرجع مكرر (${refNoNormalized || '—'}) بمبلغ ${Number(amount || 0).toLocaleString('ar-YE')} ر.ي — السبب: ${reason}${existingOrderId ? ' (مرتبط بالطلب ' + existingOrderId + ')' : ''}`,
        type: 'fraud_alert',
        icon: '🚨',
        data: { uid: user?.uid || '', refNoNormalized, existingOrderId: existingOrderId || '', rawHashPrefix: (rawHash || '').slice(0, 12) }
      });
    } catch (_) { /* non-blocking */ }
  }

  /** توليد واجهة التحويل البنكي الموحدة مع حقل رفع الإيصال وتصفية الحسابات حسب العملة */
  function renderInlineBankBox(prefix, opts = {}) {
    const _ce = window.CurrencyEngine;
    const normCur = _ce ? _ce.normalizeCurrencyCode(opts.currency || _ce.BASE_CODE) : 'YER_NEW';
    const allActiveBanks = (window.AppData?.bankAccounts || []).filter(b => b.active !== false);
    const banks = opts.currency
      ? allActiveBanks.filter(b => {
          const bCur = _ce ? _ce.normalizeCurrencyCode(b.currency || _ce.BASE_CODE) : (b.currency || 'YER_NEW');
          return bCur === normCur;
        })
      : allActiveBanks;
    const fmtAmt = (val) => _ce ? _ce.formatAmount(val, normCur) : `${Number(val || 0).toLocaleString('ar-YE')} ر.ي`;
    const _isLtr = (typeof isRTL === 'function') ? !isRTL() : false;
    const title = opts.title || _bt('bde_default_title');
    const amount = Number(opts.amount || 0);
    const defaultNote = opts.notePlaceholder || _bt('bde_default_note');
    const firstBank = banks[0] || null;
    const initialBankValue = firstBank ? `${firstBank.bankName} — ${firstBank.accountNumber}` : 'Platform Bank Account';

    return `
      <div class="bde-box" id="${_escAttr(prefix)}-bde-container" data-currency="${_escAttr(normCur)}" style="background:var(--surface2,rgba(255,255,255,0.03));border:1.5px solid rgba(59,130,246,0.32);border-radius:14px;padding:14px;margin-top:10px;text-align:${_isLtr?'left':'right'}">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:10px;flex-wrap:wrap">
          <div style="font-weight:800;font-size:14px;color:var(--text)">🏦 ${_esc(title)}</div>
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            ${_ce ? _ce.badgeHtml(normCur) : ''}
            ${amount > 0 ? `<span style="background:rgba(16,185,129,0.14);color:#10b981;padding:3px 10px;border-radius:99px;font-size:12px;font-weight:800">${_esc(_bt('bde_required_badge'))} ${_esc(fmtAmt(amount))}</span>` : ''}
          </div>
        </div>

        <!-- رسالة تنبيهية بارزة للعميل بأخذ لقطة شاشة ورفع الإيصال -->
        <div style="background:linear-gradient(135deg,rgba(245,158,11,0.16),rgba(234,88,12,0.08));border:1.5px solid rgba(245,158,11,0.45);border-radius:10px;padding:10px 12px;margin-bottom:12px;display:flex;gap:10px;align-items:flex-start">
          <span style="font-size:20px;line-height:1.2">📸</span>
          <div style="font-size:12.5px;line-height:1.65;color:var(--text)">
            <strong style="color:#d97706;display:block;margin-bottom:2px">${_esc(_bt('bde_warn_title'))}</strong>
            ${_esc(_bt('bde_warn_body'))}
            <span style="display:block;font-size:11.5px;color:var(--text-muted);margin-top:2px">${_esc(_bt('bde_warn_shield'))}</span>
          </div>
        </div>

        ${banks.length > 0 ? `
          <div class="form-group" style="margin-bottom:10px">
            <label class="form-label" style="font-size:12.5px">${_esc(_bt('bde_step1_bank'))}</label>
            <select class="form-control" id="${_escAttr(prefix)}-bank-select" onchange="BankDepositEngine.onBankSelect('${_escAttr(prefix)}')">
              ${banks.map((b, i) => `
                <option value="${_escAttr(b.bankName + ' — ' + b.accountNumber)}"
                  data-bank="${_escAttr(b.bankName)}"
                  data-acc="${_escAttr(b.accountNumber)}"
                  data-owner="${_escAttr(b.ownerName || 'MAHJOOZ')}"
                  ${i === 0 ? 'selected' : ''}>
                  🏦 ${_esc(b.bankName)} (${_esc(b.accountNumber)}) — ${_esc(b.ownerName || 'MAHJOOZ')}
                </option>
              `).join('')}
            </select>
            <div id="${_escAttr(prefix)}-bank-card" style="margin-top:8px;padding:10px 12px;border-radius:10px;background:rgba(16,185,129,0.07);border:1px solid rgba(16,185,129,0.28);display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
              <div>
                <div style="font-size:12px;color:var(--text-muted)">${_esc(_bt('bde_beneficiary'))} <strong id="${_escAttr(prefix)}-card-owner">${_esc(firstBank.ownerName || 'MAHJOOZ')}</strong></div>
                <div style="font-family:monospace;font-size:15px;font-weight:800;letter-spacing:0.6px;color:var(--text);direction:ltr;text-align:${_isLtr?'left':'right'}" id="${_escAttr(prefix)}-card-acc">${_esc(firstBank.accountNumber)}</div>
              </div>
              <button type="button" class="btn btn-sm btn-secondary" onclick="BankDepositEngine.copyAccount('${_escAttr(prefix)}')">${_esc(_bt('bde_copy_num'))}</button>
            </div>
          </div>
        ` : `
          <input type="hidden" id="${_escAttr(prefix)}-bank-select" value="${_escAttr(initialBankValue)}">
          <div style="padding:10px;border-radius:8px;background:rgba(245,158,11,0.12);border:1px solid rgba(245,158,11,0.35);font-size:12px;color:#d97706;margin-bottom:10px">
            ${_esc(_bt('bde_no_banks_cur', { cur: _ce ? _ce.getCurrency(normCur).name : normCur }))}
          </div>
        `}

        <div class="form-group" style="margin-bottom:10px">
          <label class="form-label" style="font-size:12.5px">${_esc(_bt('bde_step2_ref'))} <span style="color:var(--rose);font-size:11px">${_esc(_bt('bde_mandatory'))}</span></label>
          <input class="form-control" id="${_escAttr(prefix)}-bank-ref" type="text" dir="ltr"
            placeholder="${_escAttr(_bt('bde_ref_ph'))}" autocomplete="off"
            style="text-align:left;font-family:monospace;font-weight:700">
        </div>

        <div class="form-group" style="margin-bottom:10px">
          <label class="form-label" style="font-size:12.5px">${_esc(_bt('bde_step3_note'))}</label>
          <input class="form-control" id="${_escAttr(prefix)}-bank-note" type="text" placeholder="${_escAttr(defaultNote)}">
        </div>

        <div class="form-group" style="margin-bottom:4px">
          <label class="form-label" style="font-size:12.5px">${_esc(_bt('bde_step4_receipt'))} <span style="color:var(--rose);font-size:11px">${_esc(_bt('bde_mandatory'))}</span></label>
          <input type="file" id="${_escAttr(prefix)}-bank-receipt" accept="image/*"
            onchange="BankDepositEngine.onReceiptSelected('${_escAttr(prefix)}', this)"
            class="form-control" style="padding:8px">
          <div id="${_escAttr(prefix)}-receipt-status" style="display:none;margin-top:6px;padding:7px 10px;border-radius:8px;font-size:12px"></div>
          <div id="${_escAttr(prefix)}-receipt-preview-wrap" style="display:none;margin-top:8px;text-align:center">
            <img id="${_escAttr(prefix)}-receipt-preview" alt="${_escAttr(_bt('bde_preview_alt'))}"
              style="max-height:170px;max-width:100%;border-radius:10px;border:1.5px solid var(--border);object-fit:contain">
          </div>
        </div>
      </div>
    `;
  }

  function onBankSelect(prefix) {
    const sel = document.getElementById(prefix + '-bank-select');
    if (!sel || !sel.options) return;
    const opt = sel.options[sel.selectedIndex];
    if (!opt) return;
    const accEl = document.getElementById(prefix + '-card-acc');
    const ownEl = document.getElementById(prefix + '-card-owner');
    if (accEl) accEl.textContent = opt.getAttribute('data-acc') || '';
    if (ownEl) ownEl.textContent = opt.getAttribute('data-owner') || 'إدارة محجوز';
  }

  async function copyAccount(prefix) {
    const acc = document.getElementById(prefix + '-card-acc')?.textContent?.trim();
    if (!acc) return;
    try {
      await navigator.clipboard.writeText(acc);
      _toast('✅ تم نسخ رقم الحساب: ' + acc, 'success');
    } catch (_) {
      _toast('رقم الحساب: ' + acc, 'info');
    }
  }

  async function onReceiptSelected(prefix, inputEl) {
    const file = inputEl?.files?.[0];
    const statusEl = document.getElementById(prefix + '-receipt-status');
    const wrapEl = document.getElementById(prefix + '-receipt-preview-wrap');
    const imgEl = document.getElementById(prefix + '-receipt-preview');

    delete _pendingUploads[prefix];
    if (!file) {
      if (statusEl) statusEl.style.display = 'none';
      if (wrapEl) wrapEl.style.display = 'none';
      return;
    }

    if (statusEl) {
      statusEl.style.display = 'block';
      statusEl.style.background = 'rgba(59,130,246,0.1)';
      statusEl.style.color = '#3b82f6';
      statusEl.textContent = '⏳ جاري فحص الإيصال وضغط الصورة...';
    }

    try {
      const rawBytes = await readFileBytes(file);
      const bin = inspectBinaryForensics(rawBytes, file);
      if (!bin.isValidImage) {
        if (statusEl) {
          statusEl.style.background = 'rgba(239,68,68,0.12)';
          statusEl.style.color = '#dc2626';
          statusEl.textContent = '🚫 الملف غير صالح — يرجى اختيار صورة حقيقية (JPG / PNG / WEBP).';
        }
        if (wrapEl) wrapEl.style.display = 'none';
        inputEl.value = '';
        return;
      }

      const dataUrl = await compressReceiptFile(file);
      if (imgEl && wrapEl) {
        imgEl.src = dataUrl;
        wrapEl.style.display = 'block';
      }

      _pendingUploads[prefix] = { file, dataUrl };

      if (statusEl) {
        if (bin.proSoftwareHits.length > 0) {
          statusEl.style.background = 'rgba(245,158,11,0.14)';
          statusEl.style.color = '#b45309';
          statusEl.textContent = `⚠️ تنبيه: تم التقاط بيانات برنامج تحرير (${bin.proSoftwareHits.join(', ')}) — سيخضع الإيصال لمراجعة إدارية مشددة.`;
        } else {
          const kb = Math.round((dataUrl.length * 0.75) / 1024);
          statusEl.style.background = 'rgba(16,185,129,0.12)';
          statusEl.style.color = '#059669';
          statusEl.textContent = `✅ تم تجهيز الإيصال بنجاح (~${kb} كيلوبايت) وجاهز للتحقق عند التأكيد.`;
        }
      }
    } catch (e) {
      if (statusEl) {
        statusEl.style.background = 'rgba(239,68,68,0.12)';
        statusEl.style.color = '#dc2626';
        statusEl.textContent = '⚠️ تعذر معالجة الصورة: ' + (e.message || 'خطأ غير معروف');
      }
    }
  }

  /** قراءة وتحليل حقول الإيصال من واجهة الإيداع الموحدة */
  async function collectAndValidateFromUI(prefix, amount, opts = {}) {
    const fileInput = document.getElementById(prefix + '-bank-receipt');
    const cached = _pendingUploads[prefix];
    const file = fileInput?.files?.[0] || cached?.file || null;
    if (file && cached?.dataUrl && !file.dataUrl) {
      file.dataUrl = cached.dataUrl;
    }

    const bankName = document.getElementById(prefix + '-bank-select')?.value || '';
    const refNo = document.getElementById(prefix + '-bank-ref')?.value || '';
    const senderNote = document.getElementById(prefix + '-bank-note')?.value || '';

    const result = await analyzeAndPrepareReceipt({
      file,
      refNo,
      bankName,
      senderNote,
      amount,
      currentOrderId: opts.currentOrderId || '',
      user: opts.user || window.State?.currentUser
    });

    if (!result.ok) {
      _toast(result.error, 'error');
      return result;
    }
    delete _pendingUploads[prefix];
    return result;
  }

  /** تسجيل الإيداع بشكل متزامن في bank_deposits + depositDocs + receipt_hashes (+ recharge_requests للشحن) */
  async function recordDepositSubmission(params) {
    const u = params.user || window.State?.currentUser || {};
    const uid = params.customerId || u.uid || '';
    const customerName = params.customerName || u.name || u.displayName || 'عميل';
    const customerPhone = params.customerPhone || u.phone || '';
    const amount = Number(params.amount || 0);
    const _ce = window.CurrencyEngine;
    const currency = _ce ? _ce.normalizeCurrencyCode(params.currency || _ce.BASE_CODE) : (params.currency || 'YER_NEW');
    const depositType = params.depositType || 'order_payment';
    const orderId = String(params.orderId || params.referenceId || '').trim();
    const dbOrderId = String(params.dbOrderId || orderId).trim();
    const nowDate = new Date();
    const dateStr = nowDate.toISOString().split('T')[0];

    const sharedForensics = {
      currency,
      refNo: params.refNo || '',
      refNoNormalized: params.refNoNormalized || normalizeRefNo(params.refNo || ''),
      rawHash: params.rawHash || '',
      compressedHash: params.compressedHash || '',
      forensics: params.forensics || {},
      riskScore: Number(params.riskScore || 0),
      riskLevel: params.riskLevel || 'low',
      riskFlags: Array.isArray(params.riskFlags) ? params.riskFlags : [],
    };

    let rechargeReqId = params.rechargeReqId || '';
    if (depositType === 'wallet_recharge' && !rechargeReqId && typeof window.fsAdd === 'function') {
      rechargeReqId = await window.fsAdd('recharge_requests', {
        userId: uid,
        userName: customerName,
        userPhone: customerPhone,
        amount,
        bankName: params.bankName || '',
        note: params.senderNote || params.bankName || '',
        proofBase64: params.receiptBase64 || '',
        ...sharedForensics,
        status: 'pending'
      });
    }

    const effectiveRefId = depositType === 'wallet_recharge' ? (rechargeReqId || orderId) : (dbOrderId || orderId);
    const depositPurpose = params.depositPurpose ||
      (depositType === 'wallet_recharge' ? 'شحن محفظة'
        : depositType === 'inspection_order' ? 'رسوم توصيل المعاينة (ذهاب وإياب)'
        : depositType === 'inspection_remaining' ? 'استكمال دفع طلب المعاينة'
        : 'دفع طلب / خدمة');

    // إنشاء أو تحديث سجل bank_deposits
    let bankDepositId = params.existingBankDepositId || '';
    const bankPayload = {
      customerId: uid,
      customerName,
      customerPhone,
      orderId: effectiveRefId,
      orderNum: orderId,
      dbOrderId,
      rechargeReqId: rechargeReqId || '',
      depositType,
      depositPurpose,
      amount,
      bankName: params.bankName || '',
      linkedOrderIds: Array.isArray(params.linkedOrderIds) ? params.linkedOrderIds : [],
      referenceNumber: params.refNo || '',
      senderName: params.senderNote || customerName,
      notes: params.senderNote || '',
      receiptBase64: params.receiptBase64 || '',
      receiptUrl: params.receiptBase64 || '',
      ...sharedForensics,
      isReupload: !!params.isReupload,
      status: 'pending',
      rejectReason: ''
    };

    if (bankDepositId && typeof window.fsUpdate === 'function') {
      await window.fsUpdate('bank_deposits', bankDepositId, {
        ...bankPayload,
        reuploadAt: nowDate.toISOString()
      });
    } else if (typeof window.fsAdd === 'function') {
      bankDepositId = await window.fsAdd('bank_deposits', bankPayload);
    }

    // إنشاء أو تحديث سجل depositDocs المترابط
    let depositDocId = params.existingDepositDocId || '';
    const docPayload = {
      userId: uid,
      userName: customerName,
      userPhone: customerPhone,
      userRole: u.role || 'customer',
      depositType,
      referenceId: effectiveRefId,
      orderNum: orderId,
      bankDepositId: bankDepositId || '',
      rechargeReqId: rechargeReqId || '',
      amount,
      bankName: params.bankName || '',
      linkedOrderIds: Array.isArray(params.linkedOrderIds) ? params.linkedOrderIds : [],
      transferDate: dateStr,
      receiptUrl: params.receiptBase64 || '',
      ...sharedForensics,
      isReupload: !!params.isReupload,
      status: 'pending',
      rejectReason: ''
    };

    if (depositDocId && typeof window.fsUpdate === 'function') {
      await window.fsUpdate('depositDocs', depositDocId, {
        ...docPayload,
        reuploadAt: nowDate.toISOString()
      });
    } else if (typeof window.fsAdd === 'function') {
      depositDocId = await window.fsAdd('depositDocs', docPayload);
      if (bankDepositId && typeof window.fsUpdate === 'function') {
        try { await window.fsUpdate('bank_deposits', bankDepositId, { depositDocId }); } catch (_) {}
      }
      if (rechargeReqId && typeof window.fsUpdate === 'function') {
        try { await window.fsUpdate('recharge_requests', rechargeReqId, { bankDepositId, depositDocId }); } catch (_) {}
      }
    }

    // تسجيل البصمات غير الشخصية في receipt_hashes لمنع استخدام نفس الإيصال أو المرجع لاحقاً
    if (typeof window.fsSet === 'function') {
      const hashMeta = {
        kind: depositType,
        orderId: effectiveRefId,
        bankDepositId: bankDepositId || '',
        depositDocId: depositDocId || '',
        status: 'pending',
        flagged: false,
        createdAt: nowDate.toISOString()
      };
      if (sharedForensics.rawHash) {
        try { await window.fsSet('receipt_hashes', 'raw_' + sharedForensics.rawHash, hashMeta); } catch (_) {}
      }
      if (sharedForensics.compressedHash && sharedForensics.compressedHash !== sharedForensics.rawHash) {
        try { await window.fsSet('receipt_hashes', 'cmp_' + sharedForensics.compressedHash, hashMeta); } catch (_) {}
      }
      if (sharedForensics.refNoNormalized) {
        try { await window.fsSet('receipt_hashes', 'ref_' + sharedForensics.refNoNormalized, hashMeta); } catch (_) {}
      }
    }

    // إشعار الإدارة (بأولوية عالية عند وجود مؤشرات تلاعب/مخاطر)
    if (typeof window.saveNotificationToFirestore === 'function') {
      const isHighRisk = sharedForensics.riskScore >= 50;
      const title = isHighRisk
        ? `🚨 إيداع بمخاطر ${sharedForensics.riskScore}% — يتطلب تدقيقاً عاجلاً`
        : `🏦 إيداع بنكي جديد (${depositPurpose})`;
      const riskNote = isHighRisk && sharedForensics.riskFlags.length
        ? ` | تنبيهات: ${sharedForensics.riskFlags.join(' • ')}`
        : '';
      try {
        await window.saveNotificationToFirestore('ADMIN_BROADCAST', {
          targetRole: 'admin',
          title,
          body: `${customerName} أرفق إيصال تحويل بمبلغ ${amount.toLocaleString('ar-YE')} ر.ي (مرجع: ${sharedForensics.refNo || '—'})${riskNote}`,
          type: isHighRisk ? 'fraud_alert' : 'deposit_submitted',
          icon: isHighRisk ? '🚨' : '🏦',
          data: { bankDepositId, depositDocId, orderId: effectiveRefId, riskScore: sharedForensics.riskScore }
        });
      } catch (_) {}
    }

    return { bankDepositId, depositDocId, rechargeReqId, effectiveRefId, riskScore: sharedForensics.riskScore };
  }

  /** البحث عن كافة السجلات المرتبطة بالإيداع وتوحيد مراجعها */
  async function _resolveLinkedRecords({ depositDocId, bankDepositId, rechargeReqId, orderId }) {
    let depDoc = depositDocId
      ? ((window.AppData?.depositDocs || []).find(x => x.id === depositDocId) || await window.fsGet?.('depositDocs', depositDocId))
      : null;
    let bankDep = bankDepositId
      ? ((window.AppData?.bankDeposits || []).find(x => x.id === bankDepositId) || await window.fsGet?.('bank_deposits', bankDepositId))
      : null;

    const effBankId = bankDepositId || depDoc?.bankDepositId || '';
    if (!bankDep && effBankId && typeof window.fsGet === 'function') {
      bankDep = (window.AppData?.bankDeposits || []).find(x => x.id === effBankId) || await window.fsGet('bank_deposits', effBankId);
    }

    const effDocId = depositDocId || bankDep?.depositDocId || '';
    if (!depDoc && effDocId && typeof window.fsGet === 'function') {
      depDoc = (window.AppData?.depositDocs || []).find(x => x.id === effDocId) || await window.fsGet('depositDocs', effDocId);
    }

    const refOrderId = orderId || depDoc?.referenceId || bankDep?.dbOrderId || bankDep?.orderId || '';
    if (!depDoc && refOrderId && Array.isArray(window.AppData?.depositDocs)) {
      depDoc = window.AppData.depositDocs.find(x => x.referenceId === refOrderId || x.id === rechargeReqId);
    }
    if (!bankDep && refOrderId && Array.isArray(window.AppData?.bankDeposits)) {
      bankDep = window.AppData.bankDeposits.find(x => x.dbOrderId === refOrderId || x.orderId === refOrderId || x.rechargeReqId === rechargeReqId);
    }

    let reqId = rechargeReqId || depDoc?.rechargeReqId || bankDep?.rechargeReqId || '';
    if (!reqId && (depDoc?.depositType === 'wallet_recharge' || bankDep?.depositType === 'wallet_recharge')) {
      reqId = refOrderId;
    }
    const rechReq = reqId
      ? ((window.AppData?.rechargeReqs || []).find(x => x.id === reqId) || await window.fsGet?.('recharge_requests', reqId))
      : null;

    return { depDoc, bankDep, rechReq, refOrderId, reqId };
  }

  async function _syncHashesStatus(records, status, flagged) {
    if (typeof window.fsUpdate !== 'function') return;
    const rawHash = records.bankDep?.rawHash || records.depDoc?.rawHash || records.rechReq?.rawHash;
    const cmpHash = records.bankDep?.compressedHash || records.depDoc?.compressedHash || records.rechReq?.compressedHash;
    const refNorm = records.bankDep?.refNoNormalized || records.depDoc?.refNoNormalized ||
      normalizeRefNo(records.bankDep?.refNo || records.depDoc?.refNo || '');

    const patch = { status, flagged: !!flagged, updatedAt: new Date().toISOString() };
    const keys = [];
    if (rawHash) keys.push('raw_' + rawHash);
    if (cmpHash && cmpHash !== rawHash) keys.push('cmp_' + cmpHash);
    if (refNorm) keys.push('ref_' + refNorm);
    for (const k of keys) {
      try { await window.fsUpdate('receipt_hashes', k, patch); } catch (_) {}
    }
  }

  /** اعتماد إيداع بشكل موحد وآمن (Idempotent — يمنع إضافة الرصيد مرتين) */
  async function approveDepositUnified(refIds, opts = {}) {
    const records = await _resolveLinkedRecords(refIds || {});
    const { depDoc, bankDep, rechReq, refOrderId, reqId } = records;
    const primary = depDoc || bankDep || rechReq;
    if (!primary) {
      _toast('لم يتم العثور على سجل الإيداع', 'error');
      return false;
    }

    // حماية التطابق (Idempotency): منع إعادة اعتماد إيداع سبق اعتماده أو حظره
    const statuses = [depDoc?.status, bankDep?.status, rechReq?.status].filter(Boolean);
    if (statuses.includes('approved')) {
      _toast('⚠️ تم اعتماد هذا الإيداع مسبقاً — لا يمكن تكرار العملية', 'warning');
      return false;
    }
    if (statuses.includes('fraud') && !opts.force) {
      _toast('🚨 هذا الإيداع مصنف كمزور! لا يمكن اعتماده.', 'error');
      return false;
    }

    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.displayName || 'الإدارة';
    const depositType = depDoc?.depositType || bankDep?.depositType || (rechReq ? 'wallet_recharge' : 'order_payment');
    const amount = Number(depDoc?.amount || bankDep?.amount || rechReq?.amount || 0);
    const _ce = window.CurrencyEngine;
    const baseCode = _ce ? _ce.BASE_CODE : 'YER_NEW';
    const currency = _ce
      ? _ce.normalizeCurrencyCode(depDoc?.currency || bankDep?.currency || rechReq?.currency || baseCode)
      : 'YER_NEW';
    const fmtAmt = (val) => _ce ? _ce.formatAmount(val, currency) : `${Number(val || 0).toLocaleString('ar-YE')} ر.ي`;
    const userId = depDoc?.userId || bankDep?.customerId || rechReq?.userId || '';
    const orderTargetId = (depositType !== 'wallet_recharge') ? (bankDep?.dbOrderId || depDoc?.referenceId || refOrderId) : '';

    if (typeof window.showLoader === 'function') window.showLoader();
    try {
      // 1. حالة شحن المحفظة: قفل ذري عبر Transaction على wallets.balances[currency] + transactions لمنع الإيداع المزدوج
      if (depositType === 'wallet_recharge') {
        const lockCol = depDoc ? 'depositDocs' : (rechReq ? 'recharge_requests' : 'bank_deposits');
        const lockId = depDoc?.id || rechReq?.id || bankDep?.id;

        if (window.db && typeof window.db.runTransaction === 'function' && lockId && userId && amount > 0) {
          let creditedNewBal = null;
          await window.db.runTransaction(async tx => {
            const lockRef = window.db.collection(lockCol).doc(lockId);
            const lockSnap = await tx.get(lockRef);
            if (lockSnap.exists && lockSnap.data().status === 'approved') {
              throw new Error('ALREADY_APPROVED');
            }
            const walletRef = window.db.collection('wallets').doc(userId);
            const walletSnap = await tx.get(walletRef);
            const userRef = window.db.collection('users').doc(userId);
            const userSnap = await tx.get(userRef);

            const wData = walletSnap.exists ? walletSnap.data() : {};
            const balances = { ...(wData.balances || {}) };
            if (balances[baseCode] === undefined) {
              const legacyRaw = walletSnap.exists
                ? Number(wData.balance || 0)
                : (userSnap.exists ? Number(userSnap.data().walletBalance || 0) : 0);
              balances[baseCode] = Number.isFinite(legacyRaw) ? Math.round(legacyRaw * 100) / 100 : 0;
            }
            const curBalRaw = Number(balances[currency] ?? 0);
            const curBal = Number.isFinite(curBalRaw) ? curBalRaw : 0;
            const newBal = Math.round((curBal + amount) * 100) / 100;
            balances[currency] = newBal;
            creditedNewBal = newBal;

            tx.set(walletRef, {
              balance: Number(balances[baseCode] || 0),
              balances,
              uid: userId,
              updatedAt: new Date().toISOString()
            }, { merge: true });
            if (userSnap.exists && currency === baseCode) {
              tx.update(userRef, { walletBalance: newBal });
            }
            tx.update(lockRef, {
              status: 'approved',
              reviewedBy: adminName,
              reviewedAt: new Date().toISOString()
            });
            const txLogRef = window.db.collection('transactions').doc();
            tx.set(txLogRef, {
              uid: userId,
              userId,
              type: 'credit',
              currency,
              amount,
              balanceBefore: curBal,
              balanceAfter: newBal,
              note: `شحن محفظة (${fmtAmt(amount)}) — اعتماد إيداع بنكي (${bankDep?.refNo || depDoc?.refNo || lockId})`,
              orderId: lockId,
              createdAt: new Date().toISOString()
            });
          });
          if (creditedNewBal !== null && _ce) {
            _ce.syncLocalWallet(userId, currency, creditedNewBal);
          } else if (creditedNewBal !== null && window.AppData?.wallets) {
            if (!window.AppData.wallets[userId]) window.AppData.wallets[userId] = { uid: userId };
            window.AppData.wallets[userId].balance = creditedNewBal;
          }
          window._forceDataReload = true;
        } else if (userId && amount > 0 && typeof window.creditWallet === 'function') {
          await window.creditWallet(userId, amount, 'شحن محفظة — اعتماد إيداع بنكي', lockId || null, currency);
        }
      }

      const approvalPatch = {
        status: 'approved',
        reviewedBy: adminName,
        approvedBy: adminName,
        reviewedAt: new Date().toISOString()
      };

      if (depDoc?.id) await window.fsUpdate('depositDocs', depDoc.id, approvalPatch);
      if (bankDep?.id) await window.fsUpdate('bank_deposits', bankDep.id, approvalPatch);
      if (reqId && rechReq) await window.fsUpdate('recharge_requests', reqId, approvalPatch);

      // 2. تحديث الطلب (أو الطلبات المتعددة المرتبطة بسلة واحدة) حسب نوع الدفع
      const linkedList = Array.isArray(bankDep?.linkedOrderIds) && bankDep.linkedOrderIds.length
        ? bankDep.linkedOrderIds
        : (Array.isArray(depDoc?.linkedOrderIds) && depDoc.linkedOrderIds.length ? depDoc.linkedOrderIds : []);
      const allOrderTargets = Array.from(new Set([orderTargetId, ...linkedList].filter(Boolean)));

      if (allOrderTargets.length && typeof window.fsGet === 'function') {
        for (const tId of allOrderTargets) {
          const ord = (window.AppData?.orders || []).find(o => o.id === tId || o.orderId === tId)
            || await window.fsGet('orders', tId);
          if (!ord) continue;
          const targetDocId = ord.id || tId;
          if (depositType === 'inspection_order' || depositType === 'inspection_initial') {
            await window.fsUpdate('orders', targetDocId, {
              paymentStatus: 'inspection_fee_paid',
              depositVerified: true,
              paidAmount: Number(ord.inspectionInitialPaid || amount),
              status: ord.status === 'pending_payment' ? 'pending_admin' : (ord.status || 'pending_admin')
            });
          } else if (depositType === 'inspection_remaining') {
            await window.fsUpdate('orders', targetDocId, {
              paymentStatus: 'paid',
              remainingPaymentMethod: 'bank_transfer',
              remainingDepositVerified: true,
              remainingPaidAmount: Number(ord.remainingPaidAmount || amount),
              depositVerified: true,
              status: ord.inspectionStatus === 'customer_accepted' ? 'inspection_accepted_paid' : ord.status
            });
          } else {
            const nextStatus = (ord.status === 'pending_payment') ? 'pending_admin' : (ord.status || 'pending_admin');
            await window.fsUpdate('orders', targetDocId, {
              paymentStatus: 'paid',
              depositVerified: true,
              paidAmount: Number(ord.paidAmount || ord.total || amount),
              status: nextStatus
            });
          }
        }
      }

      await _syncHashesStatus(records, 'approved', false);

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('approve_deposit', 'depositDocs', primary.id,
          `اعتماد إيداع (${depositType}) بمبلغ ${amount} ر.ي للعميل ${primary.userName || primary.customerName || userId}`);
      }

      if (userId && typeof window.saveNotificationToFirestore === 'function') {
        const msgBody = depositType === 'wallet_recharge'
          ? `تم اعتماد إيداعك وإضافة ${amount.toLocaleString('ar-YE')} ر.ي إلى محفظتك بنجاح ✅`
          : `تم التحقق من إيصال التحويل بمبلغ ${amount.toLocaleString('ar-YE')} ر.ي وتأكيد الدفع لطلبك ✅`;
        await window.saveNotificationToFirestore(userId, {
          title: '✅ تم اعتماد الإيداع البنكي',
          body: msgBody,
          type: 'deposit_approved',
          icon: '✅',
          data: { depositDocId: depDoc?.id || '', bankDepositId: bankDep?.id || '', orderId: orderTargetId, amount }
        });
      }

      _toast(`✅ تم اعتماد الإيداع (${amount.toLocaleString('ar-YE')} ر.ي) بنجاح`, 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      if (e && e.message === 'ALREADY_APPROVED') {
        _toast('⚠️ تم اعتماد هذا الإيداع مسبقاً', 'warning');
      } else {
        console.error('[BankDepositEngine.approveDepositUnified]', e);
        _toast('حدث خطأ أثناء اعتماد الإيداع: ' + (e?.message || ''), 'error');
      }
      return false;
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  /** رفض إيداع مع مزامنة جميع الوثائق وتمكين العميل من إعادة رفع إيصال صحيح */
  async function rejectDepositUnified(refIds, reason) {
    const cleanReason = String(reason || '').trim();
    if (!cleanReason) {
      _toast('يرجى تحديد سبب رفض الإيداع', 'error');
      return false;
    }
    const records = await _resolveLinkedRecords(refIds || {});
    const { depDoc, bankDep, rechReq, refOrderId, reqId } = records;
    const primary = depDoc || bankDep || rechReq;
    if (!primary) { _toast('لم يتم العثور على سجل الإيداع', 'error'); return false; }

    const statuses = [depDoc?.status, bankDep?.status, rechReq?.status].filter(Boolean);
    if (statuses.includes('approved')) {
      _toast('⚠️ لا يمكن رفض إيداع سبق اعتماده وإضافة رصيده', 'warning');
      return false;
    }

    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.displayName || 'الإدارة';
    const userId = depDoc?.userId || bankDep?.customerId || rechReq?.userId || '';
    const amount = Number(depDoc?.amount || bankDep?.amount || rechReq?.amount || 0);
    const depositType = depDoc?.depositType || bankDep?.depositType || (rechReq ? 'wallet_recharge' : 'order_payment');
    const orderTargetId = (depositType !== 'wallet_recharge') ? (bankDep?.dbOrderId || depDoc?.referenceId || refOrderId) : '';

    if (typeof window.showLoader === 'function') window.showLoader();
    try {
      const rejectPatch = {
        status: 'rejected',
        rejectReason: cleanReason,
        reviewedBy: adminName,
        rejectedBy: adminName,
        reviewedAt: new Date().toISOString()
      };
      if (depDoc?.id) await window.fsUpdate('depositDocs', depDoc.id, rejectPatch);
      if (bankDep?.id) await window.fsUpdate('bank_deposits', bankDep.id, rejectPatch);
      if (reqId && rechReq) await window.fsUpdate('recharge_requests', reqId, rejectPatch);

      const rejLinked = Array.isArray(bankDep?.linkedOrderIds) && bankDep.linkedOrderIds.length
        ? bankDep.linkedOrderIds
        : (Array.isArray(depDoc?.linkedOrderIds) && depDoc.linkedOrderIds.length ? depDoc.linkedOrderIds : []);
      const rejTargets = Array.from(new Set([orderTargetId, ...rejLinked].filter(Boolean)));
      if (rejTargets.length && typeof window.fsGet === 'function') {
        for (const tId of rejTargets) {
          const ord = (window.AppData?.orders || []).find(o => o.id === tId || o.orderId === tId)
            || await window.fsGet('orders', tId);
          if (ord) {
            await window.fsUpdate('orders', ord.id || tId, {
              paymentStatus: 'rejected',
              depositVerified: false,
              remainingDepositVerified: false,
              depositRejectReason: cleanReason
            });
          }
        }
      }

      await _syncHashesStatus(records, 'rejected', false);

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('reject_deposit', 'depositDocs', primary.id,
          `رفض إيداع بمبلغ ${amount} ر.ي — السبب: ${cleanReason}`);
      }

      if (userId && typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore(userId, {
          title: '❌ تم رفض الإيداع البنكي — يرجى إعادة الرفع',
          body: `تم رفض إيداعك بمبلغ ${amount.toLocaleString('ar-YE')} ر.ي. السبب: ${cleanReason}. يمكنك رفع إيصال صحيح من صفحة طلباتي أو إيداعاتي.`,
          type: 'deposit_rejected',
          icon: '❌',
          data: { depositDocId: depDoc?.id || '', bankDepositId: bankDep?.id || '', orderId: orderTargetId, amount, rejectReason: cleanReason }
        });
      }

      _toast('تم رفض الإيداع وإشعار العميل لإعادة رفع الإيصال', 'info');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      console.error('[BankDepositEngine.rejectDepositUnified]', e);
      _toast('حدث خطأ أثناء رفض الإيداع', 'error');
      return false;
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  /** تصنيف الإيصال كإيصال مزور / تلاعب وحظره نهائياً + تسجيل مخالفة على العميل */
  async function markDepositAsFraud(refIds, { reason, suspendUser = false } = {}) {
    const cleanReason = String(reason || '').trim() || 'إيصال بنكي مزور أو متلاعب ببياناته';
    const records = await _resolveLinkedRecords(refIds || {});
    const { depDoc, bankDep, rechReq, refOrderId, reqId } = records;
    const primary = depDoc || bankDep || rechReq;
    if (!primary) { _toast('لم يتم العثور على سجل الإيداع', 'error'); return false; }

    const statuses = [depDoc?.status, bankDep?.status, rechReq?.status].filter(Boolean);
    if (statuses.includes('approved')) {
      _toast('⚠️ هذا الإيداع معتمد بالفعل؛ تعامل معه محاسبياً عبر تسوية المحفظة أولاً.', 'warning');
      return false;
    }

    const adminName = window.State?.currentUser?.name || window.State?.currentUser?.displayName || 'الإدارة';
    const userId = depDoc?.userId || bankDep?.customerId || rechReq?.userId || '';
    const amount = Number(depDoc?.amount || bankDep?.amount || rechReq?.amount || 0);
    const depositType = depDoc?.depositType || bankDep?.depositType || (rechReq ? 'wallet_recharge' : 'order_payment');
    const orderTargetId = (depositType !== 'wallet_recharge') ? (bankDep?.dbOrderId || depDoc?.referenceId || refOrderId) : '';

    if (typeof window.showLoader === 'function') window.showLoader();
    try {
      const fraudPatch = {
        status: 'fraud',
        fraudFlagged: true,
        rejectReason: '🚨 اشتباه تزوير: ' + cleanReason,
        reviewedBy: adminName,
        reviewedAt: new Date().toISOString()
      };
      if (depDoc?.id) await window.fsUpdate('depositDocs', depDoc.id, fraudPatch);
      if (bankDep?.id) await window.fsUpdate('bank_deposits', bankDep.id, fraudPatch);
      if (reqId && rechReq) await window.fsUpdate('recharge_requests', reqId, fraudPatch);

      const fraudLinked = Array.isArray(bankDep?.linkedOrderIds) && bankDep.linkedOrderIds.length
        ? bankDep.linkedOrderIds
        : (Array.isArray(depDoc?.linkedOrderIds) && depDoc.linkedOrderIds.length ? depDoc.linkedOrderIds : []);
      const fraudTargets = Array.from(new Set([orderTargetId, ...fraudLinked].filter(Boolean)));
      if (fraudTargets.length && typeof window.fsGet === 'function') {
        for (const tId of fraudTargets) {
          const ord = (window.AppData?.orders || []).find(o => o.id === tId || o.orderId === tId)
            || await window.fsGet('orders', tId);
          if (ord) {
            await window.fsUpdate('orders', ord.id || tId, {
              paymentStatus: 'fraud_rejected',
              fraudFlagged: true,
              depositVerified: false,
              remainingDepositVerified: false,
              status: 'rejected',
              rejectReason: 'تم رفض الطلب بسبب إرفاق إيصال بنكي غير صحيح / مزور: ' + cleanReason
            });
          }
        }
      }

      // حظر بصمة الصورة ورقم المرجع في القائمة السوداء العالمية receipt_hashes
      await _syncHashesStatus(records, 'fraud', true);

      // تسجيل المخالفة على حساب العميل وتعليقه عند الطلب أو تكرار المخالفات
      if (userId && typeof window.fsGet === 'function') {
        const userDoc = await window.fsGet('users', userId);
        if (userDoc) {
          const prevStrikes = Number(userDoc.fraudStrikes || 0);
          const nextStrikes = prevStrikes + 1;
          const prevHist = Array.isArray(userDoc.fraudHistory) ? userDoc.fraudHistory : [];
          const userUpdate = {
            fraudStrikes: nextStrikes,
            fraudHistory: [...prevHist, {
              at: new Date().toISOString(),
              by: adminName,
              amount,
              orderId: orderTargetId || '',
              reason: cleanReason
            }].slice(-10)
          };
          if (suspendUser || nextStrikes >= 2) {
            userUpdate.suspended = true;
            userUpdate.suspendReason = 'تقييد تلقائي: محاولة تمرير إيصال بنكي مزور أو متلاعب به — ' + cleanReason;
          }
          await window.fsUpdate('users', userId, userUpdate);
        }
      }

      if (typeof window.ph53_logAdminAction === 'function') {
        await window.ph53_logAdminAction('mark_deposit_fraud', 'depositDocs', primary.id,
          `🚨 تصنيف إيصال كمزور (العميل: ${userId}) بمبلغ ${amount} — ${cleanReason}${suspendUser ? ' [مع إيقاف الحساب]' : ''}`);
      }

      if (userId && typeof window.saveNotificationToFirestore === 'function') {
        await window.saveNotificationToFirestore(userId, {
          title: '🚨 تنبيه أمني حرج بشأن الإيصال البنكي',
          body: `تم رفض الإيصال المرفق بمبلغ ${amount.toLocaleString('ar-YE')} ر.ي وتصنيفه كإيصال مخالف (${cleanReason}). تم توثيق المخالفة على حسابك.`,
          type: 'deposit_fraud',
          icon: '🚨',
          data: { orderId: orderTargetId, amount, reason: cleanReason }
        });
      }

      _toast('🚨 تم تصنيف الإيصال كمزور وحظر بصمته وتوثيق المخالفة', 'warning');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
      return true;
    } catch (e) {
      console.error('[BankDepositEngine.markDepositAsFraud]', e);
      _toast('حدث خطأ أثناء توثيق التزوير', 'error');
      return false;
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  /** نافذة الفحص الجنائي للإيصال للأدمن والموظفين (تكبير + تباين + مؤشرات المخاطر + إجراءات) */
  async function openForensicInspectorModal(refIds) {
    const records = await _resolveLinkedRecords(refIds || {});
    const { depDoc, bankDep, rechReq, refOrderId } = records;
    const item = depDoc || bankDep || rechReq;
    if (!item) { _toast('لم يتم العثور على تفاصيل الإيداع', 'error'); return; }

    const receiptImg = depDoc?.receiptUrl || bankDep?.receiptBase64 || bankDep?.receiptUrl || rechReq?.proofBase64 || '';
    const riskScore = Number(depDoc?.riskScore ?? bankDep?.riskScore ?? rechReq?.riskScore ?? 0);
    const riskFlags = depDoc?.riskFlags || bankDep?.riskFlags || [];
    const forensics = depDoc?.forensics || bankDep?.forensics || {};
    const refNo = depDoc?.refNo || bankDep?.refNo || bankDep?.referenceNumber || '—';
    const rawHash = depDoc?.rawHash || bankDep?.rawHash || '';
    const amount = Number(depDoc?.amount || bankDep?.amount || rechReq?.amount || 0);
    const status = depDoc?.status || bankDep?.status || rechReq?.status || 'pending';
    const customerName = depDoc?.userName || bankDep?.customerName || rechReq?.userName || '—';
    const customerPhone = depDoc?.userPhone || bankDep?.customerPhone || '—';

    const riskBadgeColor = riskScore >= 75 ? '#dc2626' : riskScore >= 50 ? '#ea580c' : riskScore >= 25 ? '#d97706' : '#059669';
    const riskLabel = riskScore >= 75 ? '🔴 حرج — اشتباه تزوير قوي'
      : riskScore >= 50 ? '🟠 مرتفع — يتطلب تدقيقاً'
      : riskScore >= 25 ? '🟡 متوسط'
      : '🟢 منخفض — طبيعي';

    const encodedIds = _escAttr(JSON.stringify({
      depositDocId: depDoc?.id || '',
      bankDepositId: bankDep?.id || '',
      rechargeReqId: rechReq?.id || '',
      orderId: refOrderId || ''
    }));

    window.openModal(`
      <div class="modal-header">
        <h2 class="modal-title">🔬 المختبر الجنائي لمراجعة الإيصال البنكي</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>

      <div style="display:grid;grid-template-columns:1fr;gap:12px;text-align:right">
        <!-- شريط مؤشر المخاطر -->
        <div style="padding:12px;border-radius:12px;background:${riskScore >= 50 ? 'rgba(239,68,68,0.1)' : 'var(--surface2)'};border:1.5px solid ${riskBadgeColor}44;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">
          <div>
            <div style="font-size:12px;color:var(--text-muted)">درجة الاشتباه والتحليل الآلي:</div>
            <div style="font-size:15px;font-weight:800;color:${riskBadgeColor}">${riskLabel} (${riskScore}/100)</div>
          </div>
          <span class="badge" style="background:${riskBadgeColor}20;color:${riskBadgeColor};font-weight:700">الحالة: ${_esc(status)}</span>
        </div>

        ${riskFlags.length ? `
          <div style="background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.35);border-radius:10px;padding:10px;font-size:12.5px">
            <strong style="color:#b45309;display:block;margin-bottom:4px">⚠️ مؤشرات الفحص المرصودة:</strong>
            <ul style="margin:0;padding-right:18px;line-height:1.7">
              ${riskFlags.map(f => `<li>${_esc(f)}</li>`).join('')}
            </ul>
          </div>
        ` : ''}

        <!-- جدول البيانات المالية والجنائية -->
        <div style="background:var(--surface2);border-radius:12px;padding:12px;font-size:13px;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">
          <div><span style="color:var(--text-muted)">العميل:</span><br><strong>${_esc(customerName)}</strong> (${_esc(customerPhone)})</div>
          <div><span style="color:var(--text-muted)">المبلغ المصرح به:</span><br><strong style="color:#10b981;font-size:15px">${_esc(window.CurrencyEngine ? window.CurrencyEngine.formatAmount(amount, depDoc?.currency || bankDep?.currency || rechReq?.currency || 'YER_NEW') : `${amount.toLocaleString('ar-YE')} ر.ي`)}</strong> ${window.CurrencyEngine ? window.CurrencyEngine.badgeHtml(depDoc?.currency || bankDep?.currency || rechReq?.currency || 'YER_NEW') : ''}</div>
          <div><span style="color:var(--text-muted)">رقم الحوالة / المرجع:</span><br><strong style="font-family:monospace;direction:ltr;display:inline-block">${_esc(refNo)}</strong></div>
          <div><span style="color:var(--text-muted)">البنك / الحساب:</span><br><strong>${_esc(depDoc?.bankName || bankDep?.bankName || '—')}</strong></div>
          <div><span style="color:var(--text-muted)">الصيغة / الأبعاد:</span><br><strong>${_esc(forensics.format || '—')} (${forensics.width || 0}×${forensics.height || 0})</strong></div>
          <div><span style="color:var(--text-muted)">بصمة SHA-256:</span><br><span style="font-family:monospace;font-size:11px">${_esc(rawHash ? rawHash.slice(0, 16) + '...' : 'غير مسجلة (قديم)')}</span></div>
        </div>

        <!-- معاينة الإيصال مع أدوات التكبير والتباين لكشف التلاعب بالخطوط -->
        ${receiptImg ? `
          <div style="border:1px solid var(--border);border-radius:12px;padding:10px;background:#0b1220;text-align:center">
            <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">
              <button type="button" class="btn btn-sm btn-secondary" onclick="BankDepositEngine._adjustInspectorImg(0.35, null)">🔍+ تكبير</button>
              <button type="button" class="btn btn-sm btn-secondary" onclick="BankDepositEngine._adjustInspectorImg(-0.35, null)">🔍- تصغير</button>
              <button type="button" class="btn btn-sm btn-secondary" onclick="BankDepositEngine._adjustInspectorImg(0, 'contrast(1.65) brightness(1.05)')">🎛️ تباين عالٍ لكشف التعديل</button>
              <button type="button" class="btn btn-sm btn-secondary" onclick="BankDepositEngine._adjustInspectorImg(0, 'none', true)">↺ إعادة ضبط</button>
            </div>
            <div style="overflow:auto;max-height:360px;border-radius:8px">
              <img id="bde-inspector-img" src="${_escAttr(receiptImg)}" data-scale="1"
                style="max-width:100%;transition:transform 0.15s ease;transform-origin:center center">
            </div>
          </div>
        ` : `<div style="padding:18px;text-align:center;color:var(--text-muted);background:var(--surface2);border-radius:10px">⚠️ لا توجد صورة إيصال مرفقة لهذا الطلب</div>`}

        ${status === 'pending' ? `
          <div style="border-top:1px solid var(--border);padding-top:12px;display:flex;flex-direction:column;gap:8px">
            <input class="form-control" id="bde-action-reason" placeholder="اكتب سبب الرفض أو ملاحظة التزوير (مطلوب عند الرفض/الحظر)...">
            <label style="display:flex;align-items:center;gap:6px;font-size:12.5px;color:#dc2626;cursor:pointer">
              <input type="checkbox" id="bde-suspend-on-fraud" ${riskScore >= 75 ? 'checked' : ''}>
              <span>إيقاف حساب العميل تلقائياً عند التصنيف كإيصال مزور</span>
            </label>
            <div style="display:flex;gap:8px;flex-wrap:wrap">
              <button class="btn btn-success" style="flex:1;min-width:140px"
                onclick="BankDepositEngine.approveDepositUnified(JSON.parse(this.dataset.ids))" data-ids="${encodedIds}">
                ✅ اعتماد وتأكيد المبلغ
              </button>
              <button class="btn btn-warning" style="flex:1;min-width:140px"
                onclick="BankDepositEngine.rejectDepositUnified(JSON.parse(this.dataset.ids), document.getElementById('bde-action-reason').value)" data-ids="${encodedIds}">
                ❌ رفض (طلب إعادة رفع)
              </button>
              <button class="btn btn-danger" style="flex:1;min-width:140px"
                onclick="BankDepositEngine.markDepositAsFraud(JSON.parse(this.dataset.ids), { reason: document.getElementById('bde-action-reason').value, suspendUser: document.getElementById('bde-suspend-on-fraud').checked })" data-ids="${encodedIds}">
                🚨 تصنيف كإيصال مزور
              </button>
            </div>
          </div>
        ` : `
          <button class="btn btn-secondary btn-block" onclick="closeModal()">إغلاق</button>
        `}
      </div>
    `);
  }

  function _adjustInspectorImg(deltaScale, filterCss, reset) {
    const img = document.getElementById('bde-inspector-img');
    if (!img) return;
    if (reset) {
      img.dataset.scale = '1';
      img.style.transform = 'scale(1)';
      img.style.filter = 'none';
      return;
    }
    if (deltaScale) {
      const cur = parseFloat(img.dataset.scale || '1');
      const next = Math.max(1, Math.min(3, cur + deltaScale));
      img.dataset.scale = String(next);
      img.style.transform = `scale(${next})`;
    }
    if (filterCss) img.style.filter = filterCss;
  }

  /** نافذة تمكين العميل من رفع أو إعادة رفع إيصال التحويل لأي طلب أو إيداع مرفوض */
  function openReuploadReceiptModal({ orderId, orderNum, bankDepositId, depositDocId, amount, purpose, rejectReason }) {
    const cleanAmt = Number(amount || 0);
    window.openModal(`
      <div class="modal-header">
        <h2 class="modal-title">${_esc(_bt('bde_reup_title'))}</h2>
        <button class="modal-close" onclick="closeModal()">✕</button>
      </div>
      ${rejectReason ? `
        <div style="background:rgba(239,68,68,0.1);border:1px solid rgba(239,68,68,0.35);border-radius:10px;padding:10px;margin-bottom:10px;font-size:12.5px;color:#dc2626">
          <strong>${_esc(_bt('bde_reup_reason'))}</strong> ${_esc(rejectReason)}
        </div>
      ` : ''}
      ${renderInlineBankBox('reup', { title: purpose || _bt('bde_reup_default_purpose'), amount: cleanAmt })}
      <button class="btn btn-primary btn-block" style="margin-top:12px"
        data-target="${_escAttr(JSON.stringify({ orderId: orderId || '', orderNum: orderNum || '', bankDepositId: bankDepositId || '', depositDocId: depositDocId || '', amount: cleanAmt, purpose: purpose || '' }))}"
        onclick="BankDepositEngine.submitReuploadReceipt(JSON.parse(this.dataset.target))">
        ${_esc(_bt('bde_reup_btn'))}
      </button>
    `);
  }

  async function submitReuploadReceipt(target) {
    const prep = await collectAndValidateFromUI('reup', target.amount, {
      currentOrderId: target.orderId || target.orderNum || ''
    });
    if (!prep.ok) return;

    if (typeof window.showLoader === 'function') window.showLoader();
    try {
      await recordDepositSubmission({
        orderId: target.orderNum || target.orderId,
        dbOrderId: target.orderId || target.orderNum,
        existingBankDepositId: target.bankDepositId || '',
        existingDepositDocId: target.depositDocId || '',
        depositType: 'order_payment',
        depositPurpose: target.purpose || 'إعادة رفع إيصال تحويل بنكي',
        amount: target.amount,
        ...prep,
        isReupload: true
      });

      if (target.orderId && typeof window.fsUpdate === 'function') {
        try {
          await window.fsUpdate('orders', target.orderId, {
            paymentStatus: 'verifying',
            bankRefNumber: prep.refNo,
            depositRejectReason: ''
          });
        } catch (_) {}
      }

      _toast(_bt('bde_reup_ok'), 'success');
      if (typeof window.closeModal === 'function') window.closeModal();
      if (typeof window.loadAllData === 'function') await window.loadAllData();
      if (typeof window.render === 'function') await window.render();
    } catch (e) {
      console.error('[BankDepositEngine.submitReuploadReceipt]', e);
      _toast(_bt('bde_reup_err'), 'error');
    } finally {
      if (typeof window.hideLoader === 'function') window.hideLoader();
    }
  }

  window.BankDepositEngine = {
    normalizeDigits,
    normalizeRefNo,
    sha256Hex,
    inspectBinaryForensics,
    checkReceiptAndRefUniqueness,
    computeRiskAssessment,
    analyzeAndPrepareReceipt,
    renderInlineBankBox,
    onBankSelect,
    copyAccount,
    onReceiptSelected,
    collectAndValidateFromUI,
    recordDepositSubmission,
    approveDepositUnified,
    rejectDepositUnified,
    markDepositAsFraud,
    openForensicInspectorModal,
    openReuploadReceiptModal,
    submitReuploadReceipt,
    _adjustInspectorImg
  };
})();
