/* ============================================================
   language.js — Unified Language Switcher Adapter (Phase 35)
   Delegates all state to core/i18n.js (single source of truth)
   ============================================================ */

(function () {
  if (typeof I18N === 'undefined') return;
  if (typeof registerI18N === 'function') {
    registerI18N({
      ar: {
        language: 'اللغة',
        arabic: 'العربية',
        english: 'English',
        switch_language: 'تبديل اللغة',
        current_language: 'اللغة الحالية',
      },
      en: {
        language: 'Language',
        arabic: 'Arabic',
        english: 'English',
        switch_language: 'Switch Language',
        current_language: 'Current Language',
      },
    });
  }
})();

window.ph35_currentLang = (typeof getLang === 'function') ? getLang() : 'ar';
window.ph35_direction = (typeof getDir === 'function') ? getDir() : 'rtl';

window.ph35_setLanguage = function(lang) {
  if (!['ar', 'en'].includes(lang)) return;
  if (typeof setLang === 'function') {
    setLang(lang);
  }
  window.ph35_currentLang = lang;
  window.ph35_direction = lang === 'ar' ? 'rtl' : 'ltr';
};

window.ph35_toggleLanguage = function() {
  const current = (typeof getLang === 'function') ? getLang() : (window.ph35_currentLang || 'ar');
  window.ph35_setLanguage(current === 'ar' ? 'en' : 'ar');
};

window.ph35_renderSwitcher = function() {
  const current = (typeof getLang === 'function') ? getLang() : (window.ph35_currentLang || 'ar');
  return `
    <button type="button" class="btn btn-sm" data-no-i18n onclick="ph35_toggleLanguage()" style="background:var(--bg-card);border:1px solid var(--glass-border)">
      ${current === 'ar' ? '🌐 EN' : '🌐 عربي'}
    </button>
  `;
};

window.ph35_init = function() {
  const lang = (typeof getLang === 'function') ? getLang() : 'ar';
  window.ph35_currentLang = lang;
  window.ph35_direction = lang === 'ar' ? 'rtl' : 'ltr';
};

window.addEventListener('mahjooz:langchange', function(e) {
  if (e && e.detail) {
    window.ph35_currentLang = e.detail.lang;
    window.ph35_direction = e.detail.dir;
  }
});

window.addEventListener('DOMContentLoaded', window.ph35_init);
