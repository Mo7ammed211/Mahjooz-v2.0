// ═══════════════════════════════════════════════════════════════════
//  Mahjooz v2.0 — Unified Internationalization & Translation Engine
// ═══════════════════════════════════════════════════════════════════
'use strict';

const I18N = {
  ar: {
    // ── App & Brand ──
    app_name: 'محجوز',
    app_tagline: 'منصة الحجوزات والخدمات الشاملة',
    app_meta_desc: 'محجوز — منصة الحجوزات والخدمات الشاملة. فنادق، سيارات، خدمات مهنية، صيدليات ومزيد في مكان واحد.',
    loading: 'جاري التحميل...',
    setting_up: 'جاري إعداد المنصة...',
    pwa_install_title: 'ثبّت تطبيق محجوز',
    pwa_install_sub: 'احصل على تجربة أفضل — يعمل بدون متصفح',
    pwa_install_btn: 'ثبّت الآن',
    pwa_install_later: 'لاحقاً',
    pwa_nav_label: 'ثبّت',
    pwa_nav_title: 'ثبّت التطبيق على جهازك',
    back_to_top: 'العودة للأعلى',

    // ── Common Actions ──
    save: 'حفظ', cancel: 'إلغاء', delete: 'حذف', edit: 'تعديل', add: 'إضافة',
    search: 'بحث', close: 'إغلاق', back: 'رجوع', next: 'التالي', prev: 'السابق',
    yes: 'نعم', no: 'لا', confirm: 'تأكيد', optional: 'اختياري', required: 'مطلوب',
    apply: 'تطبيق', reset: 'إعادة ضبط', refresh: 'تحديث', filter: 'تصفية',
    sort: 'ترتيب', export: 'تصدير', import: 'استيراد', view: 'عرض', details: 'التفاصيل',
    send: 'إرسال', submit: 'إرسال', retry: 'إعادة المحاولة', done: 'تم',
    all: 'الكل', none: 'لا يوجد', more: 'المزيد', less: 'أقل',
    show_all: 'عرض الكل', see_more: 'اعرف المزيد',
    name: 'الاسم', email: 'البريد الإلكتروني', password: 'كلمة المرور',
    phone: 'رقم الجوال', age: 'العمر', region: 'المنطقة', city: 'المدينة',
    address: 'العنوان', location: 'الموقع', actions: 'الإجراءات', status: 'الحالة',
    active: 'نشط', inactive: 'معطل', enabled: 'مفعّل', disabled: 'معطّل',
    date: 'التاريخ', time: 'الوقت', price: 'السعر', total: 'الإجمالي',
    subtotal: 'المجموع الفرعي', discount: 'الخصم', notes: 'ملاحظات',
    description: 'الوصف', category: 'التصنيف', type: 'النوع',
    copy: 'نسخ', copied: 'تم النسخ ✅',
    sar: 'ريال', currency_yer: 'ر.ي', currency_sar: 'ر.س', currency_usd: 'دولار',
    error_generic: 'حدث خطأ، يرجى المحاولة مرة أخرى',
    success_saved: 'تم الحفظ بنجاح',

    // ── Navigation & Shell ──
    nav_home: 'الرئيسية',
    nav_services: 'الخدمات',
    nav_stores: 'المتاجر',
    nav_offers: 'العروض',
    nav_myorders: 'طلباتي',
    nav_cart: 'السلة',
    nav_favorites: 'المفضلة',
    nav_wallet: 'المحفظة',
    nav_points: 'نقاطي',
    nav_settings: 'الإعدادات',
    nav_help: 'مركز المساعدة',
    nav_account: 'حسابي',
    nav_my_panel: 'لوحتي',
    nav_view_site: 'عرض الموقع (الرئيسية)',
    nav_change_region: 'تغيير المنطقة',
    nav_saved_addresses: 'العناوين المحفوظة',
    nav_logout: 'تسجيل الخروج',
    nav_menu: 'القائمة',
    nav_navigation: 'التنقل',
    nav_options: 'الخيارات',
    nav_user_default: 'مستخدم',
    nav_back_home: 'العودة إلى الرئيسية',

    // ── Roles ──
    role_admin: 'مدير النظام',
    role_staff: 'موظف',
    role_vendor: 'مقدم خدمة',
    role_provider: 'مقدم خدمة',
    role_driver: 'مندوب توصيل',
    role_customer: 'عميل',
    role_guest: 'زائر',
    role_cs: 'دعم العملاء',

    // ── Login landing ──
    login_choose_method: 'كيف تريد الدخول؟',
    login_existing: 'تسجيل الدخول',
    login_existing_desc: 'لدي حساب — أدخل بريدي وكلمة سري',
    signup_new: 'إنشاء حساب جديد',
    signup_new_desc: 'سجّل الآن واستفد من جميع المزايا',
    enter_guest: 'الدخول كزائر',
    enter_guest_desc: 'تصفح المنصة بدون حساب',
    quick_demo_login: 'دخول تجريبي سريع',
    quick_demo_hint: 'للاختبار فقط — اضغط أحد الأزرار',

    // ── Login form ──
    login_title: 'تسجيل الدخول',
    login_email_placeholder: 'البريد الإلكتروني',
    login_pass_placeholder: 'كلمة المرور',
    login_btn: 'تسجيل الدخول',
    no_account_yet: 'لا تملك حساباً؟',
    create_one: 'أنشئ حساباً',

    // ── Signup form ──
    signup_title: 'إنشاء حساب جديد',
    full_name: 'الاسم الرباعي',
    full_name_placeholder: 'مثال: محمد أحمد علي السالم',
    age_placeholder: 'مثال: 28',
    region_select: '— اختر المنطقة —',
    region_no_options: 'لا توجد مناطق متاحة (يضيفها المدير)',
    location_detail: 'موقعك داخل المنطقة',
    location_detail_placeholder: 'مثال: المكلا — الديس بجانب مستشفى البرج',
    location_detail_help: 'اكتب وصفاً واضحاً ليصل إليك المندوب بسهولة',
    pick_on_map: '📍 تحديد الموقع على الخريطة',
    map_picked: '✅ تم تحديد الموقع',
    phone_with_code: 'رقم الجوال مع رمز الدولة',
    phone_placeholder: '+967 7XX XXX XXX',
    send_otp: 'إرسال رمز التحقق',
    otp_sent: 'تم إرسال رمز التحقق إلى جوالك',
    otp_code: 'رمز التحقق (6 أرقام)',
    otp_verify: 'تأكيد الرمز',
    otp_verified: '✅ تم التحقق من الجوال',
    pass_min: '6 أحرف على الأقل',
    pass_confirm: 'تأكيد كلمة المرور',
    create_account: 'إنشاء الحساب',
    have_account: 'لديك حساب بالفعل؟',
    login_now: 'سجّل الدخول',
    must_verify_phone: 'يجب التحقق من رقم الجوال أولاً',
    pass_mismatch: 'كلمتا المرور غير متطابقتين',
    pass_too_short: 'كلمة المرور قصيرة جداً (6 أحرف على الأقل)',
    fill_all_required: 'يرجى تعبئة جميع الحقول المطلوبة',
    account_created: 'تم إنشاء حسابك بنجاح ✅',

    // ── Language ──
    language: 'اللغة',
    arabic: 'العربية',
    english: 'English',
    choose_language: 'اختر اللغة',
    switch_language: 'تبديل اللغة',
    current_language: 'اللغة الحالية',
    lang_switched_ar: 'تم التبديل إلى العربية',
    lang_switched_en: 'Switched to English',

    // ── Admin sidebar & tabs ──
    regions_admin: 'المناطق',
    bank_accounts_admin: 'الحسابات البنكية',
    admin_tab_dashboard: 'الإحصائيات',
    admin_tab_users: 'المستخدمين',
    admin_tab_permissions: 'الصلاحيات',
    admin_tab_categories: 'التصنيفات',
    admin_tab_services: 'الخدمات',
    admin_tab_orders: 'الطلبات',
    admin_tab_ads: 'الإعلانات',
    admin_tab_wallet: 'المحفظة',
    admin_tab_reports: 'التقارير',
    admin_tab_payment_methods: 'طرق الدفع',
    admin_tab_deposits: 'الإيداعات',
    admin_tab_settings: 'الإعدادات العامة',

    // ── Regions admin ──
    regions_title: 'إدارة المناطق',
    region_name: 'اسم المنطقة',
    region_name_placeholder: 'مثال: المكلا',
    add_region: 'إضافة منطقة',
    edit_region: 'تعديل المنطقة',
    delete_region_confirm: 'هل تريد حذف هذه المنطقة؟ سيتم تحييدها من التسجيلات الجديدة فقط.',
    region_added: 'تم إضافة المنطقة ✅',
    region_updated: 'تم تحديث المنطقة ✅',
    region_deleted: 'تم حذف المنطقة',
    no_regions_yet: 'لا توجد مناطق بعد. أضف أولى المناطق.',

    // ── Bank accounts admin ──
    banks_title: 'الحسابات البنكية للإيداع',
    banks_help: 'هذه الحسابات تظهر للعميل عند طلب شحن المحفظة. يستطيع المدير الإضافة والتعديل والحذف.',
    bank_name: 'اسم البنك',
    bank_name_placeholder: 'مثال: البنك الأهلي',
    account_holder: 'اسم صاحب الحساب',
    account_number: 'رقم الحساب',
    iban: 'رقم الآيبان (IBAN)',
    bank_notes: 'ملاحظات إضافية',
    add_bank: 'إضافة حساب',
    edit_bank: 'تعديل الحساب',
    delete_bank_confirm: 'حذف هذا الحساب البنكي؟',
    bank_added: 'تم إضافة الحساب ✅',
    bank_updated: 'تم تحديث الحساب ✅',
    bank_deleted: 'تم حذف الحساب',
    no_banks_yet: 'لا توجد حسابات بنكية مضافة بعد.',

    // ── Orders & Booking Statuses ──
    order_pending: 'قيد الانتظار',
    order_pending_admin: 'بانتظار الإدارة',
    order_pending_provider: 'بانتظار المزود',
    order_confirmed: 'مؤكد',
    order_accepted: 'مقبول',
    order_in_progress: 'قيد التنفيذ',
    order_on_the_way: 'في الطريق',
    order_completed: 'مكتمل',
    order_delivered: 'تم التوصيل',
    order_cancelled: 'ملغي',
    order_rejected: 'مرفوض',
    book_now: 'احجز الآن',
    order_now: 'اطلب الآن',
    add_to_cart: 'أضف للسلة',
    refunded_suffix: 'مسترد',
    cancel_and_refund: 'والاسترداد',
  },

  en: {
    // ── App & Brand ──
    app_name: 'MAHJOOZ',
    app_tagline: 'Comprehensive Bookings & Services Platform',
    app_meta_desc: 'MAHJOOZ — Your all-in-one bookings and services platform. Hotels, cars, professional services, pharmacies, and smart delivery.',
    loading: 'Loading...',
    setting_up: 'Setting up the platform...',
    pwa_install_title: 'Install MAHJOOZ App',
    pwa_install_sub: 'Get a faster, native-like experience — works right from your home screen',
    pwa_install_btn: 'Install Now',
    pwa_install_later: 'Later',
    pwa_nav_label: 'Install',
    pwa_nav_title: 'Install the app on your device',
    back_to_top: 'Back to top',

    // ── Common Actions ──
    save: 'Save', cancel: 'Cancel', delete: 'Delete', edit: 'Edit', add: 'Add',
    search: 'Search', close: 'Close', back: 'Back', next: 'Next', prev: 'Previous',
    yes: 'Yes', no: 'No', confirm: 'Confirm', optional: 'optional', required: 'Required',
    apply: 'Apply', reset: 'Reset', refresh: 'Refresh', filter: 'Filter',
    sort: 'Sort', export: 'Export', import: 'Import', view: 'View', details: 'Details',
    send: 'Send', submit: 'Submit', retry: 'Retry', done: 'Done',
    all: 'All', none: 'None', more: 'More', less: 'Less',
    show_all: 'Show All', see_more: 'Learn More',
    name: 'Name', email: 'Email', password: 'Password',
    phone: 'Phone', age: 'Age', region: 'Region', city: 'City',
    address: 'Address', location: 'Location', actions: 'Actions', status: 'Status',
    active: 'Active', inactive: 'Inactive', enabled: 'Enabled', disabled: 'Disabled',
    date: 'Date', time: 'Time', price: 'Price', total: 'Total',
    subtotal: 'Subtotal', discount: 'Discount', notes: 'Notes',
    description: 'Description', category: 'Category', type: 'Type',
    copy: 'Copy', copied: 'Copied ✅',
    sar: 'SAR', currency_yer: 'YER', currency_sar: 'SAR', currency_usd: 'USD',
    error_generic: 'Something went wrong. Please try again.',
    success_saved: 'Saved successfully',

    // ── Navigation & Shell ──
    nav_home: 'Home',
    nav_services: 'Services',
    nav_stores: 'Stores',
    nav_offers: 'Offers',
    nav_myorders: 'My Orders',
    nav_cart: 'Cart',
    nav_favorites: 'Favorites',
    nav_wallet: 'Wallet',
    nav_points: 'Points',
    nav_settings: 'Settings',
    nav_help: 'Help Center',
    nav_account: 'Account',
    nav_my_panel: 'Dashboard',
    nav_view_site: 'View Site (Home)',
    nav_change_region: 'Change Region',
    nav_saved_addresses: 'Saved Addresses',
    nav_logout: 'Log Out',
    nav_menu: 'Menu',
    nav_navigation: 'Navigation',
    nav_options: 'Options',
    nav_user_default: 'User',
    nav_back_home: 'Back to Home',

    // ── Roles ──
    role_admin: 'Admin',
    role_staff: 'Staff',
    role_vendor: 'Service Provider',
    role_provider: 'Service Provider',
    role_driver: 'Delivery Courier',
    role_customer: 'Customer',
    role_guest: 'Guest',
    role_cs: 'Customer Support',

    // ── Login landing ──
    login_choose_method: 'How would you like to enter?',
    login_existing: 'Log in',
    login_existing_desc: 'I have an account — enter my email & password',
    signup_new: 'Create new account',
    signup_new_desc: 'Sign up now and unlock all features',
    enter_guest: 'Continue as guest',
    enter_guest_desc: 'Browse the platform without an account',
    quick_demo_login: 'Quick demo login',
    quick_demo_hint: 'For testing only — pick a role',

    // ── Login form ──
    login_title: 'Log in',
    login_email_placeholder: 'Email address',
    login_pass_placeholder: 'Password',
    login_btn: 'Log in',
    no_account_yet: 'No account yet?',
    create_one: 'Create one',

    // ── Signup form ──
    signup_title: 'Create new account',
    full_name: 'Full name (4 parts)',
    full_name_placeholder: 'e.g. Mohammed Ahmed Ali Al-Salem',
    age_placeholder: 'e.g. 28',
    region_select: '— Select region —',
    region_no_options: 'No regions available (admin must add them)',
    location_detail: 'Your location inside the region',
    location_detail_placeholder: 'e.g. Mukalla — Al-Dis next to Al-Burj hospital',
    location_detail_help: 'Write a clear description so the courier can find you easily',
    pick_on_map: '📍 Pick location on map',
    map_picked: '✅ Location picked',
    phone_with_code: 'Phone with country code',
    phone_placeholder: '+967 7XX XXX XXX',
    send_otp: 'Send OTP code',
    otp_sent: 'OTP code sent to your phone',
    otp_code: 'OTP code (6 digits)',
    otp_verify: 'Verify code',
    otp_verified: '✅ Phone verified',
    pass_min: 'At least 6 characters',
    pass_confirm: 'Confirm password',
    create_account: 'Create account',
    have_account: 'Already have an account?',
    login_now: 'Log in now',
    must_verify_phone: 'You must verify your phone first',
    pass_mismatch: 'Passwords do not match',
    pass_too_short: 'Password is too short (min 6 characters)',
    fill_all_required: 'Please fill in all required fields',
    account_created: 'Account created successfully ✅',

    // ── Language ──
    language: 'Language',
    arabic: 'العربية',
    english: 'English',
    choose_language: 'Choose language',
    switch_language: 'Switch Language',
    current_language: 'Current Language',
    lang_switched_ar: 'تم التبديل إلى العربية',
    lang_switched_en: 'Switched to English',

    // ── Admin sidebar & tabs ──
    regions_admin: 'Regions',
    bank_accounts_admin: 'Bank Accounts',
    admin_tab_dashboard: 'Dashboard',
    admin_tab_users: 'Users',
    admin_tab_permissions: 'Permissions',
    admin_tab_categories: 'Categories',
    admin_tab_services: 'Services',
    admin_tab_orders: 'Orders',
    admin_tab_ads: 'Ads',
    admin_tab_wallet: 'Wallet',
    admin_tab_reports: 'Reports',
    admin_tab_payment_methods: 'Payment Methods',
    admin_tab_deposits: 'Deposits',
    admin_tab_settings: 'General Settings',

    // ── Regions admin ──
    regions_title: 'Manage Regions',
    region_name: 'Region Name',
    region_name_placeholder: 'e.g. Mukalla',
    add_region: 'Add Region',
    edit_region: 'Edit Region',
    delete_region_confirm: 'Delete this region? It will only stop appearing for new sign-ups.',
    region_added: 'Region added ✅',
    region_updated: 'Region updated ✅',
    region_deleted: 'Region deleted',
    no_regions_yet: 'No regions yet. Add the first one.',

    // ── Bank accounts admin ──
    banks_title: 'Bank Accounts for Deposits',
    banks_help: 'These accounts are shown to customers when requesting a wallet top-up. Admin can add, edit, or remove them.',
    bank_name: 'Bank Name',
    bank_name_placeholder: 'e.g. National Bank',
    account_holder: 'Account Holder Name',
    account_number: 'Account Number',
    iban: 'IBAN',
    bank_notes: 'Additional Notes',
    add_bank: 'Add Account',
    edit_bank: 'Edit Account',
    delete_bank_confirm: 'Delete this bank account?',
    bank_added: 'Account added ✅',
    bank_updated: 'Account updated ✅',
    bank_deleted: 'Account deleted',
    no_banks_yet: 'No bank accounts added yet.',

    // ── Orders & Booking Statuses ──
    order_pending: 'Pending',
    order_pending_admin: 'Pending Admin',
    order_pending_provider: 'Pending Provider',
    order_confirmed: 'Confirmed',
    order_accepted: 'Accepted',
    order_in_progress: 'In Progress',
    order_on_the_way: 'On the Way',
    order_completed: 'Completed',
    order_delivered: 'Delivered',
    order_cancelled: 'Cancelled',
    order_rejected: 'Rejected',
    book_now: 'Book Now',
    order_now: 'Order Now',
    add_to_cart: 'Add to Cart',
    refunded_suffix: 'refunded',
    cancel_and_refund: '& Refund',
  },
};

// Check whether English is enabled for the current user (admins always keep access)
function isEnglishEnabled() {
  try {
    if (window.State?.currentUser?.role === 'admin') return true;
    if (window.SV && window.SV._data && window.SV._data.english_lang === false) return false;
    const raw = localStorage.getItem('sv_config_v3');
    if (raw) {
      const cfg = JSON.parse(raw);
      if (cfg && cfg.english_lang === false) return false;
    }
  } catch (e) {}
  return true;
}

// ── Single Source of Truth for Active Language ──────────────────────
function _resolveInitialLang() {
  try {
    const saved = localStorage.getItem('mahjooz_lang') || localStorage.getItem('app_lang');
    if (saved === 'en' && isEnglishEnabled()) return 'en';
    if (saved === 'ar') return 'ar';
  } catch (e) {}
  return 'ar';
}

let _lang = _resolveInitialLang();

function getLang() { return _lang; }
function isRTL() { return _lang === 'ar'; }
function getDir() { return isRTL() ? 'rtl' : 'ltr'; }

// Register additional module translations cleanly
function registerI18N(entries) {
  if (!entries || typeof entries !== 'object') return;
  if (entries.ar) Object.assign(I18N.ar, entries.ar);
  if (entries.en) Object.assign(I18N.en, entries.en);
}

// Dynamic Text Translation with interpolation: t('hello', { name: 'Ali' })
function t(key, vars) {
  let str;
  // 1. Admin CMS custom dictionary override
  if (typeof AppData !== 'undefined' && AppData.dictionary && AppData.dictionary[_lang] && AppData.dictionary[_lang][key]) {
    str = AppData.dictionary[_lang][key];
  } else if (I18N[_lang] && I18N[_lang][key] !== undefined) {
    // 2. Built-in current language
    str = I18N[_lang][key];
  } else if (I18N.en && I18N.en[key] !== undefined) {
    // 3. Fallback to English
    str = I18N.en[key];
  } else if (I18N.ar && I18N.ar[key] !== undefined) {
    // 4. Fallback to Arabic
    str = I18N.ar[key];
  } else {
    str = key;
  }
  if (vars && typeof vars === 'object') {
    Object.keys(vars).forEach(k => {
      str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), vars[k]);
    });
  }
  return str;
}

// Dynamic Icon Rendering (supports Emojis or Image Links)
function tIcon(key, defaultEmoji = '') {
  let val = t(key);
  if (val === key) val = defaultEmoji;
  if (!val) return '';
  if (val.startsWith('http://') || val.startsWith('https://') || val.startsWith('/')) {
    return `<img src="${val}" alt="icon" style="width:1.2em; height:1.2em; vertical-align:middle; object-fit:contain;">`;
  }
  return val;
}

// Locale-aware formatters (Latin 0-9 digits enforced in BOTH Arabic & English)
function fmtNum(n, options) {
  const num = Number(n || 0);
  if (isNaN(num)) return '0';
  return num.toLocaleString(_lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', options);
}

function fmtDate(d, options) {
  if (!d) return '';
  const dt = d instanceof Date ? d : (d.toDate ? d.toDate() : new Date(d));
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleDateString(_lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', options || { year: 'numeric', month: 'short', day: 'numeric' });
}

function fmtTime(d, options) {
  if (!d) return '';
  const dt = d instanceof Date ? d : (d.toDate ? d.toDate() : new Date(d));
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleTimeString(_lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', options || { hour: '2-digit', minute: '2-digit' });
}

function fmtDateTime(d, options) {
  if (!d) return '—';
  const dt = d instanceof Date ? d : (d.toDate ? d.toDate() : new Date(d));
  if (isNaN(dt.getTime())) return String(d);
  return dt.toLocaleString(_lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn', options || undefined);
}

function fmtCurrency(amount, currencyCode) {
  const code = (currencyCode || 'YER').toUpperCase();
  const num = fmtNum(amount);
  if (_lang === 'en') return `${num} ${code}`;
  const labels = { YER: 'ر.ي', SAR: 'ر.س', USD: '$' };
  return `${num} ${labels[code] || code}`;
}

// ═══════════════════════════════════════════════════════════════════
//  EN Auto-Localization Bridge (Zero overhead in Arabic mode)
//  Translates remaining legacy hardcoded Arabic UI strings seamlessly
//  when lang === 'en' without touching user input or data values.
// ═══════════════════════════════════════════════════════════════════
const EN_PHRASE_MAP = {
  // Core & Brand
  'محجوز': 'MAHJOOZ',
  'منصتك الشاملة للخدمات والحجوزات': 'Your All-in-One Bookings & Services Platform',
  'منصة الحجوزات والخدمات الشاملة': 'Comprehensive Bookings & Services Platform',
  'جاري التحميل...': 'Loading...',
  'جاري إعداد المنصة...': 'Setting up the platform...',
  'جاري الحفظ...': 'Saving...',
  'جاري المعالجة...': 'Processing...',
  'العودة للأعلى': 'Back to top',
  'ثبّت تطبيق محجوز': 'Install MAHJOOZ App',
  'احصل على تجربة أفضل — يعمل بدون متصفح': 'Get a faster experience — works right from your home screen',
  'ثبّت الآن': 'Install Now',
  'لاحقاً': 'Later',
  'ثبّت': 'Install',
  'ثبّت التطبيق على جهازك': 'Install the app on your device',

  // Navigation & Menu
  'الرئيسية': 'Home',
  'الخدمات': 'Services',
  'المتاجر': 'Stores',
  'المتجر': 'Store',
  'العروض': 'Offers',
  'العروض والخصومات': 'Offers & Deals',
  'طلباتي': 'My Orders',
  'حجوزاتي': 'My Bookings',
  'الطلبات': 'Orders',
  'الحجوزات': 'Bookings',
  'السلة': 'Cart',
  'سلة التسوق': 'Shopping Cart',
  'المفضلة': 'Favorites',
  'المحفظة': 'Wallet',
  'نقاطي': 'My Points',
  'المكافآت': 'Rewards',
  'الإعدادات': 'Settings',
  'الإعدادات العامة': 'General Settings',
  'مركز المساعدة': 'Help Center',
  'المساعدة': 'Help',
  'حسابي': 'Account',
  'الملف الشخصي': 'Profile',
  'لوحتي': 'Dashboard',
  'لوحة التحكم': 'Dashboard',
  'لوحة المدير': 'Admin Dashboard',
  'عرض الموقع (الرئيسية)': 'View Site (Home)',
  'تغيير المنطقة': 'Change Region',
  'العناوين المحفوظة': 'Saved Addresses',
  'سجل النشاط': 'Activity Log',
  'الإشعارات': 'Notifications',
  'التنبيهات': 'Alerts',
  'تسجيل الخروج': 'Log Out',
  'تسجيل الدخول': 'Log In',
  'إنشاء حساب جديد': 'Create New Account',
  'إنشاء حساب': 'Create Account',
  'الدخول كزائر': 'Continue as Guest',
  'القائمة': 'Menu',
  'القائمة الجانبية': 'Sidebar Menu',
  'التنقل': 'Navigation',
  'الخيارات': 'Options',
  'المزيد': 'More',
  'الكل': 'All',
  'عرض الكل': 'View All',
  'البحث': 'Search',
  'بحث': 'Search',
  'تصفية': 'Filter',
  'ترتيب': 'Sort',
  'العودة إلى الرئيسية': 'Back to Home',
  'رجوع': 'Back',
  'العودة': 'Back',
  'التالي': 'Next',
  'السابق': 'Previous',
  'إغلاق': 'Close',

  // Roles
  'مدير النظام': 'Admin',
  'المدير': 'Admin',
  'موظف': 'Staff',
  'مقدم خدمة': 'Service Provider',
  'مزود الخدمة': 'Service Provider',
  'مزود خدمة': 'Service Provider',
  'مندوب توصيل': 'Delivery Courier',
  'المندوب': 'Courier',
  'مندوب': 'Courier',
  'عميل': 'Customer',
  'زائر': 'Guest',
  'مستخدم': 'User',
  'المستخدمين': 'Users',
  'المستخدمون': 'Users',
  'دعم العملاء': 'Customer Support',

  // Admin Sections
  'الإحصائيات': 'Analytics',
  'التقارير': 'Reports',
  'الصلاحيات': 'Permissions',
  'الأدوار والصلاحيات': 'Roles & Permissions',
  'التصنيفات': 'Categories',
  'الأقسام': 'Sections',
  'المنتجات': 'Products',
  'كتالوج المنتجات': 'Products Catalog',
  'الإعلانات': 'Ads',
  'إدارة الإعلانات': 'Ads Management',
  'طرق الدفع': 'Payment Methods',
  'الإيداعات': 'Deposits',
  'الحسابات البنكية': 'Bank Accounts',
  'المناطق': 'Regions',
  'إدارة المناطق': 'Manage Regions',
  'إدارة المستخدمين': 'Manage Users',
  'إدارة الطلبات': 'Manage Orders',
  'إدارة الخدمات': 'Manage Services',
  'إدارة المتاجر': 'Manage Stores',
  'إدارة الكوبونات': 'Manage Coupons',
  'الكوبونات': 'Coupons',
  'كوبونات الخصم': 'Discount Coupons',
  'الموظفين': 'Staff',
  'المندوبين': 'Couriers',
  'المزودين': 'Providers',
  'مقدمي الخدمات': 'Service Providers',
  'الرسائل': 'Messages',
  'المحادثات': 'Chats',
  'الدعم الفني': 'Technical Support',
  'الشكاوى': 'Complaints',
  'التقييمات': 'Reviews',
  'العملات': 'Currencies',
  'المصارفة': 'Exchange',
  'المحاسبة': 'Accounting',
  'النسخ الاحتياطي': 'Backup',
  'سجل الأخطاء': 'Error Log',
  'نشاط المنصة': 'Platform Activity',
  'استيراد جماعي': 'Bulk Import',
  'تصدير البيانات': 'Export Data',
  'طلبات معلقة': 'Pending Orders',
  'حسابات معلقة': 'Pending Accounts',
  'إجمالي معلق': 'Total Pending',

  // Actions & Buttons
  'حفظ': 'Save',
  'حفظ التغييرات': 'Save Changes',
  'إلغاء': 'Cancel',
  'حذف': 'Delete',
  'تعديل': 'Edit',
  'إضافة': 'Add',
  'جديد': 'New',
  'إضافة جديد': 'Add New',
  'تأكيد': 'Confirm',
  'موافق': 'OK',
  'نعم': 'Yes',
  'لا': 'No',
  'قبول': 'Accept',
  'رفض': 'Reject',
  'اعتماد': 'Approve',
  'تفعيل': 'Enable',
  'تعطيل': 'Disable',
  'إيقاف': 'Pause',
  'تشغيل': 'Start',
  'تحديث': 'Refresh',
  'إعادة ضبط': 'Reset',
  'تطبيق': 'Apply',
  'إرسال': 'Send',
  'رفع': 'Upload',
  'تحميل': 'Download',
  'تصدير': 'Export',
  'استيراد': 'Import',
  'طباعة': 'Print',
  'نسخ': 'Copy',
  'نسخ الرابط': 'Copy Link',
  'مشاركة': 'Share',
  'عرض': 'View',
  'التفاصيل': 'Details',
  'عرض التفاصيل': 'View Details',
  'احجز الآن': 'Book Now',
  'اطلب الآن': 'Order Now',
  'أضف للسلة': 'Add to Cart',
  'إتمام الطلب': 'Checkout',
  'متابعة': 'Continue',
  'تخطي': 'Skip',
  'إزالة': 'Remove',
  'مسح': 'Clear',
  'مسح الكل': 'Clear All',
  'تحديد الكل': 'Select All',
  'اختيار': 'Select',
  'اختر': 'Choose',
  'تغيير': 'Change',
  'دفع': 'Pay',
  'شحن المحفظة': 'Top Up Wallet',
  'سحب': 'Withdraw',
  'إيداع': 'Deposit',
  'تحويل': 'Transfer',
  'استرداد': 'Refund',
  'إلغاء الطلب': 'Cancel Order',
  'تتبع الطلب': 'Track Order',
  'تقييم': 'Rate',
  'تواصل معنا': 'Contact Us',
  'اتصل بنا': 'Call Us',

  // Statuses
  'نشط': 'Active',
  'معطل': 'Inactive',
  'معطّل': 'Inactive',
  'مفعّل': 'Enabled',
  'قيد الانتظار': 'Pending',
  'بانتظار الإدارة': 'Pending Admin',
  'بانتظار المزود': 'Pending Provider',
  'مؤكد': 'Confirmed',
  'مقبول': 'Accepted',
  'قيد التنفيذ': 'In Progress',
  'قيد التجهيز': 'Preparing',
  'في الطريق': 'On the Way',
  'مكتمل': 'Completed',
  'تم التوصيل': 'Delivered',
  'ملغي': 'Cancelled',
  'مرفوض': 'Rejected',
  'مدفوع': 'Paid',
  'غير مدفوع': 'Unpaid',
  'متاح': 'Available',
  'غير متاح': 'Unavailable',
  'نفذت الكمية': 'Out of Stock',
  'مفتوح': 'Open',
  'مغلق': 'Closed',
  'متصل': 'Online',
  'غير متصل': 'Offline',
  'موافق عليه': 'Approved',
  'معلق': 'Suspended',
  'محظور': 'Blocked',

  // Common Labels & Units
  'الاسم': 'Name',
  'الاسم الكامل': 'Full Name',
  'البريد الإلكتروني': 'Email',
  'كلمة المرور': 'Password',
  'رقم الجوال': 'Phone Number',
  'الجوال': 'Phone',
  'الهاتف': 'Phone',
  'العنوان': 'Address',
  'الموقع': 'Location',
  'المنطقة': 'Region',
  'المدينة': 'City',
  'التاريخ': 'Date',
  'الوقت': 'Time',
  'السعر': 'Price',
  'الإجمالي': 'Total',
  'المجموع': 'Total',
  'المجموع الفرعي': 'Subtotal',
  'الخصم': 'Discount',
  'الكمية': 'Quantity',
  'التوصيل': 'Delivery',
  'رسوم التوصيل': 'Delivery Fee',
  'توصيل مجاني': 'Free Delivery',
  'استلام ذاتي': 'Self Pickup',
  'الحالة': 'Status',
  'النوع': 'Type',
  'الوصف': 'Description',
  'ملاحظات': 'Notes',
  'الإجراءات': 'Actions',
  'اختياري': 'Optional',
  'مطلوب': 'Required',
  'الرصيد': 'Balance',
  'رصيد المحفظة': 'Wallet Balance',
  'النقاط': 'Points',
  'العملة': 'Currency',
  'ريال': 'SAR',
  'اللغة': 'Language',
  'المظهر': 'Theme',
  'الوضع الداكن': 'Dark Mode',
  'الوضع الفاتح': 'Light Mode',
  'تلقائي': 'System',
  'لا توجد بيانات': 'No data available',
  'لا توجد نتائج': 'No results found',
  'لا توجد طلبات': 'No orders yet',
  'لا توجد إشعارات': 'No notifications',
  'السلة فارغة': 'Your cart is empty',
  'بحث سريع...': 'Quick search...',
  'ابحث...': 'Search...',
  'ابحث عن خدمة أو متجر...': 'Search for a service or store...',
  'اختر اللغة': 'Choose language',
  'العربية': 'العربية',
  'سياسة الإلغاء': 'Cancellation Policy',
  'الاستخدامات': 'Uses',
  'تاريخ الانتهاء': 'Expiry Date',
  'الحد الأدنى': 'Minimum',
  'الأمان': 'Security',
  'المصادقة الثنائية': 'Two-Factor Authentication',
  'الشروط والأحكام': 'Terms & Conditions',
  'سياسة الخصوصية': 'Privacy Policy',
  'عن المنصة': 'About Us',
  'الأسئلة الشائعة': 'FAQ',
  // Extra Admin, Vendor & Platform Navigation Terms
  'مركز الإشعارات': 'Notifications Center',
  'لوحة العمل': 'Workspace',
  'الأنظمة المستقلة': 'Independent Systems',
  'العمليات والطلبات': 'Operations & Orders',
  'المالية': 'Finance',
  'الإدارة': 'Administration',
  'الأدوات': 'Tools',
  'الأرباح': 'Earnings',
  'إجمالي الإيرادات': 'Total Revenue',
  'إجمالي الطلبات': 'Total Orders',
  'الطلبات المكتملة': 'Completed Orders',
  'إيداعات معلقة': 'Pending Deposits',
  'إجراءات سريعة': 'Quick Actions',
  'الأداء المالي': 'Financial Performance',
  'إضافة تصنيف': 'Add Category',
  'إضافة خدمة': 'Add Service',
  'إدارة المحافظ': 'Manage Wallets',
  'تقرير PDF': 'PDF Report',
  'نظام الحجوزات': 'Bookings System',
  'نظام المهن': 'Trades & Crafts',
  'نظام المتاجر': 'Stores System',
  'نظام التأجير': 'Rental System',
  'النظام الرقمي': 'Digital Store',
  'خدمات أخرى': 'Other Services',
  'كتالوج المنتجات': 'Products Catalog',
  'الطلبات المرفوضة': 'Rejected Orders',
  'الطلبات العالقة': 'Stalled Orders',
  'مراقبة الرفض': 'Rejection Monitor',
  'مراقبة التوفر': 'Availability Monitor',
  'مواقع المزودين': 'Provider Locations',
  'قاعدة المزودين': 'Providers Database',
  'قاعدة المندوبين': 'Couriers Database',
  'مجموعات المزودين': 'Provider Groups',
  'توزيع الموظفين': 'Staff Assignments',
  'إدارة المحتوى': 'CMS Manager',
  'النصوص والأيقونات': 'Texts & Icons',
  'الرسائل والإشعارات': 'Banners & Alerts',
  'الصفحات الإضافية': 'Static Pages',
  'إخفاء وإظهار الأقسام': 'Section Visibility',
  'قاعدة البيانات': 'Database Manager',
  'أسعار التوصيل': 'Delivery Pricing',
  'الشحن المجاني': 'Free Shipping',
  'نموذج التسجيل': 'Signup Form',
  'أمان المحفظة': 'Wallet Security',
  'العملاء': 'Customers',
  'موثّق': 'Verified',
  'غير موثّق': 'Not Verified',
  'غير محدد': 'Not Set',
  'قيد المراجعة': 'Under Review',
  'المراجعة': 'Review',
  'ر.ي جديد': 'YER (New)',
  'ر.ي قديم': 'YER (Old)',
  'ريال جديد': 'YER (New)',
  'ريال قديم': 'YER (Old)',
  'ر.ي': 'YER',
  'ر.س': 'SAR',
  'إعادة التحميل': 'Reload',
  'عرض المزيد': 'Show More',
  'الخدمات المهنية': 'Professional Services',
  'المتاجر والصيدليات': 'Stores & Pharmacies',
  'الشحن والمنتجات الرقمية': 'Top-Up & Digital Products',
};

let _enObserver = null;
let _enTranslating = false;
const _origTextMap = new WeakMap();
const _origAttrMap = new WeakMap();
const _trackedTextNodes = new Set();
const _trackedAttrEls = new Set();
const _ARABIC_RE = /[\u0600-\u06FF\u0660-\u0669\u06F0-\u06F9]/;
const _SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'PRE', 'NOSCRIPT', 'SVG', 'PATH']);

function _toEnglishDigits(str) {
  return String(str)
    .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0));
}

function _translateSingleString(raw) {
  if (!raw || !_ARABIC_RE.test(raw)) return null;
  // Always normalize Eastern Arabic-Indic digits (٠-٩) -> 0-9 in English mode
  const normalized = _toEnglishDigits(raw);
  const trimmed = normalized.trim();
  if (!trimmed) return normalized !== raw ? normalized : null;

  // Exact dictionary match
  if (EN_PHRASE_MAP[trimmed]) {
    return normalized.replace(trimmed, EN_PHRASE_MAP[trimmed]);
  }
  // Exact match after stripping trailing colon/ellipsis
  const m = trimmed.match(/^(.+?)(\s*[:：…]|\.{3})?$/);
  if (m && m[1] && EN_PHRASE_MAP[m[1]]) {
    return normalized.replace(trimmed, EN_PHRASE_MAP[m[1]] + (m[2] || ''));
  }
  // Dynamic numeric patterns
  let dyn = null;
  const dm = trimmed.match(/^خصم\s+(\d+(?:\.\d+)?)\s*%$/);
  if (dm) dyn = `${dm[1]}% OFF`;
  else if (/^(\d[\d,.\s]*)\s*ريال$/.test(trimmed)) dyn = trimmed.replace(/^(\d[\d,.\s]*)\s*ريال$/, '$1 SAR');
  else if (/^(\d[\d,.\s]*)\s*ر\.ي\s*جديد$/.test(trimmed)) dyn = trimmed.replace(/^(\d[\d,.\s]*)\s*ر\.ي\s*جديد$/, '$1 YER (New)');
  else if (/^(\d[\d,.\s]*)\s*ر\.ي\s*قديم$/.test(trimmed)) dyn = trimmed.replace(/^(\d[\d,.\s]*)\s*ر\.ي\s*قديم$/, '$1 YER (Old)');
  else if (/^(\d[\d,.\s]*)\s*ر\.ي$/.test(trimmed)) dyn = trimmed.replace(/^(\d[\d,.\s]*)\s*ر\.ي$/, '$1 YER');
  else if (/^(\d[\d,.\s]*)\s*ر\.س$/.test(trimmed)) dyn = trimmed.replace(/^(\d[\d,.\s]*)\s*ر\.س$/, '$1 SAR');
  else if (/^(\d+)\s*متجر(\s*متاح)?$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*متجر(\s*متاح)?$/, '$1 stores');
  else if (/^(\d+)\s*خدمة(\s*متاحة)?$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*خدمة(\s*متاحة)?$/, '$1 services');
  else if (/^(\d+)\s*تصنيف$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*تصنيف$/, '$1 categories');
  else if (/^(\d+)\s*منتج$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*منتج$/, '$1 products');
  else if (/^(\d+)\s*عرض(\s*نشط)?$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*عرض(\s*نشط)?$/, '$1 offers');
  else if (/^(\d+)\s*طلب(ات)?(\s*معلقة?)?$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*طلب(ات)?(\s*معلقة?)?$/, '$1 orders');
  else if (/^(\d+)\s*نقطة$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*نقطة$/, '$1 pts');
  else if (/^(\d+)\s*عنصر|عناصر$/.test(trimmed)) dyn = trimmed.replace(/^(\d+)\s*(عنصر|عناصر)$/, '$1 items');

  if (dyn) return normalized.replace(trimmed, dyn);
  return normalized !== raw ? normalized : null;
}

// ── Global Locale Shim for Latin (0-9) Digits in BOTH AR & EN ──────────
// - In EN mode: redirect explicit Arabic locales ('ar', 'ar-YE', etc.) -> 'en-US'
// - In AR mode: keep Arabic month/day names, force Latin digits via '-u-nu-latn'
// This guarantees Western digits (0-9) everywhere across all 102 JS files.
(function _installLocaleDigitShim() {
  if (typeof window === 'undefined' || window.__mahjoozLocaleShim) return;
  window.__mahjoozLocaleShim = true;
  const _withLatinDigits = (loc) => {
    if (typeof loc !== 'string') return loc;
    if (/^ar(\b|-)/i.test(loc)) {
      if (_lang === 'en') return 'en-US';
      return /-u-.*-?nu-/i.test(loc) ? loc : `${loc}-u-nu-latn`;
    }
    return loc;
  };
  const _fixLocaleArg = (locales) => {
    if (!locales) return _lang === 'en' ? 'en-US' : 'ar-SA-u-nu-latn';
    if (typeof locales === 'string') return _withLatinDigits(locales);
    if (Array.isArray(locales)) return locales.map(_withLatinDigits);
    return locales;
  };
  const _numToLoc = Number.prototype.toLocaleString;
  Number.prototype.toLocaleString = function (locales, options) {
    return _numToLoc.call(this, _fixLocaleArg(locales), options);
  };
  const _dtToLoc = Date.prototype.toLocaleString;
  Date.prototype.toLocaleString = function (locales, options) {
    return _dtToLoc.call(this, _fixLocaleArg(locales), options);
  };
  const _dtToDateLoc = Date.prototype.toLocaleDateString;
  Date.prototype.toLocaleDateString = function (locales, options) {
    return _dtToDateLoc.call(this, _fixLocaleArg(locales), options);
  };
  const _dtToTimeLoc = Date.prototype.toLocaleTimeString;
  Date.prototype.toLocaleTimeString = function (locales, options) {
    return _dtToTimeLoc.call(this, _fixLocaleArg(locales), options);
  };
})();

function _restoreOriginalNodes() {
  _enTranslating = true;
  try {
    _trackedTextNodes.forEach(node => {
      if (node && _origTextMap.has(node)) {
        try { node.nodeValue = _origTextMap.get(node); } catch (_) {}
      }
    });
    _trackedTextNodes.clear();

    _trackedAttrEls.forEach(el => {
      const store = el && _origAttrMap.get(el);
      if (store) {
        Object.keys(store).forEach(attr => {
          try { el.setAttribute(attr, store[attr]); } catch (_) {}
        });
      }
    });
    _trackedAttrEls.clear();
  } finally {
    _enTranslating = false;
  }
}

function _translateElementNode(root) {
  if (!root || _enTranslating) return;
  _enTranslating = true;
  try {
    // Attributes: placeholder, title, aria-label
    const attrs = ['placeholder', 'title', 'aria-label'];
    const processAttrs = (el) => {
      if (!el || el.nodeType !== 1 || _SKIP_TAGS.has(el.tagName)) return;
      if (el.hasAttribute('data-no-i18n')) return;
      attrs.forEach(a => {
        const val = el.getAttribute(a);
        if (!val) return;
        const translated = _translateSingleString(val);
        if (translated && translated !== val) {
          let store = _origAttrMap.get(el);
          if (!store) { store = {}; _origAttrMap.set(el, store); }
          if (store[a] === undefined) store[a] = val;
          _trackedAttrEls.add(el);
          el.setAttribute(a, translated);
        }
      });
    };

    if (root.nodeType === 1) {
      processAttrs(root);
      if (root.querySelectorAll) {
        root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(processAttrs);
      }
    }

    // Text nodes
    const walker = document.createTreeWalker(
      root,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode(node) {
          const p = node.parentElement;
          if (!p || _SKIP_TAGS.has(p.tagName) || p.isContentEditable) return NodeFilter.FILTER_REJECT;
          if (p.closest && p.closest('[data-no-i18n], .lang-toggle')) return NodeFilter.FILTER_REJECT;
          if (!_ARABIC_RE.test(node.nodeValue || '')) return NodeFilter.FILTER_REJECT;
          return NodeFilter.FILTER_ACCEPT;
        }
      }
    );
    let node;
    while ((node = walker.nextNode())) {
      const translated = _translateSingleString(node.nodeValue);
      if (translated && translated !== node.nodeValue) {
        if (!_origTextMap.has(node)) _origTextMap.set(node, node.nodeValue);
        _trackedTextNodes.add(node);
        node.nodeValue = translated;
      }
    }
  } finally {
    _enTranslating = false;
  }
}

function _startEnObserver() {
  if (_enObserver || typeof MutationObserver === 'undefined' || !document.body) return;
  _translateElementNode(document.body);
  _enObserver = new MutationObserver((mutations) => {
    if (_lang !== 'en' || _enTranslating) return;
    for (const mut of mutations) {
      if (mut.type === 'childList') {
        mut.addedNodes.forEach(n => {
          if (n.nodeType === 1) _translateElementNode(n);
          else if (n.nodeType === 3) {
            const tr = _translateSingleString(n.nodeValue);
            if (tr && tr !== n.nodeValue) {
              if (!_origTextMap.has(n)) _origTextMap.set(n, n.nodeValue);
              _trackedTextNodes.add(n);
              _enTranslating = true;
              n.nodeValue = tr;
              _enTranslating = false;
            }
          }
        });
      } else if (mut.type === 'characterData' && mut.target && mut.target.nodeType === 3) {
        const n = mut.target;
        const p = n.parentElement;
        if (!p || _SKIP_TAGS.has(p.tagName) || p.isContentEditable) continue;
        if (p.closest && p.closest('[data-no-i18n], .lang-toggle')) continue;
        const tr = _translateSingleString(n.nodeValue);
        if (tr && tr !== n.nodeValue) {
          if (!_origTextMap.has(n)) _origTextMap.set(n, n.nodeValue);
          _trackedTextNodes.add(n);
          _enTranslating = true;
          n.nodeValue = tr;
          _enTranslating = false;
        }
      }
    }
  });
  _enObserver.observe(document.body, { childList: true, subtree: true, characterData: true });
}

function _stopEnObserver() {
  if (_enObserver) {
    _enObserver.disconnect();
    _enObserver = null;
  }
  _restoreOriginalNodes();
}

// Update static HTML elements in index.html
function _updateStaticShell() {
  const metaDesc = document.querySelector('meta[name="description"]');
  if (metaDesc) metaDesc.setAttribute('content', t('app_meta_desc'));
  const ogLocale = document.querySelector('meta[property="og:locale"]');
  if (ogLocale) ogLocale.setAttribute('content', _lang === 'en' ? 'en_US' : 'ar_AR');
  const ogTitle = document.querySelector('meta[property="og:title"]');
  if (ogTitle) ogTitle.setAttribute('content', `${t('app_name')} | ${t('app_tagline')}`);

  const glBrand = document.querySelector('#global-loader .gl-brand');
  if (glBrand) glBrand.textContent = t('app_name');
  const glTag = document.querySelector('#global-loader .gl-tagline');
  if (glTag) glTag.textContent = t('app_tagline');

  const pwaBanner = document.getElementById('pwa-install-banner');
  if (pwaBanner) {
    pwaBanner.setAttribute('aria-label', t('pwa_install_title'));
    const title = pwaBanner.querySelector('.pwa-banner-title');
    if (title) title.textContent = t('pwa_install_title');
    const sub = pwaBanner.querySelector('.pwa-banner-sub');
    if (sub) sub.textContent = t('pwa_install_sub');
    const btnIn = pwaBanner.querySelector('.pwa-btn-install');
    if (btnIn) btnIn.textContent = t('pwa_install_btn');
    const btnLt = pwaBanner.querySelector('.pwa-btn-later');
    if (btnLt) btnLt.textContent = t('pwa_install_later');
  }

  const btt = document.getElementById('back-to-top');
  if (btt) btt.setAttribute('aria-label', t('back_to_top'));
}

function applyLang() {
  if (_lang === 'en' && !isEnglishEnabled()) {
    _lang = 'ar';
  }
  const html = document.documentElement;
  const dir = getDir();
  html.lang = _lang;
  html.dir = dir;
  document.title = `${t('app_name')} | ${t('app_tagline')}`;

  if (document.body) {
    document.body.classList.remove('rtl', 'ltr');
    document.body.classList.add(dir);
  }

  // Keep legacy phase35 globals in sync
  window.ph35_currentLang = _lang;
  window.ph35_direction = dir;

  _updateStaticShell();

  if (_lang === 'en') {
    if (document.body) _startEnObserver();
  } else {
    _stopEnObserver();
  }
}

function setLang(lang, opts) {
  if (!I18N[lang]) return;
  if (lang === 'en' && !isEnglishEnabled()) return;
  const changed = _lang !== lang;
  _lang = lang;
  if (!(opts && opts.fromPrefSync)) {
    window.__langUserPicked = true;
  }
  try {
    localStorage.setItem('mahjooz_lang', lang);
    localStorage.setItem('app_lang', lang);
  } catch (e) {}

  applyLang();

  if (changed && typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent('mahjooz:langchange', {
        detail: { lang, dir: getDir(), isRTL: isRTL() }
      }));
    } catch (e) {}
  }

  if (typeof render === 'function' && typeof State !== 'undefined' && State?.currentUser !== undefined) {
    try { render(); } catch (e) {}
  }

  if (_lang === 'en' && document.body) {
    requestAnimationFrame(() => _translateElementNode(document.body));
  }

  if (changed && !(opts && opts.silent) && typeof toast === 'function') {
    toast(t(lang === 'ar' ? 'lang_switched_ar' : 'lang_switched_en'), 'success');
  }
}

function languageToggleHTML() {
  if (!isEnglishEnabled()) return '';
  return `
    <div class="lang-toggle" data-no-i18n title="${t('choose_language')}">
      <button type="button" class="lang-btn ${_lang==='ar'?'active':''}" onclick="setLang('ar')">عربي</button>
      <button type="button" class="lang-btn ${_lang==='en'?'active':''}" onclick="setLang('en')">EN</button>
    </div>`;
}

// Expose global APIs explicitly
window.I18N = I18N;
window.registerI18N = registerI18N;
window.getLang = getLang;
window.setLang = setLang;
window.isEnglishEnabled = isEnglishEnabled;
window.isRTL = isRTL;
window.getDir = getDir;
window.t = t;
window.tIcon = tIcon;
window.fmtNum = fmtNum;
window.fmtDate = fmtDate;
window.fmtDateTime = fmtDateTime;
window.fmtTime = fmtTime;
window.fmtCurrency = fmtCurrency;
window.applyLang = applyLang;
window.languageToggleHTML = languageToggleHTML;
window.EN_PHRASE_MAP = EN_PHRASE_MAP;

// Apply immediately (before DOMContentLoaded) & finish binding on DOM ready
applyLang();
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => applyLang());
}
