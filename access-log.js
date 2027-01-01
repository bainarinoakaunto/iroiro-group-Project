/* iroiro-group-Project access logger
 * Records visit time, page URL/title, device class, OS and browser.
 * Does not collect form contents, account credentials or IP addresses.
 */
(function () {
  'use strict';

  var FORM_URL = 'https://docs.google.com/forms/d/e/1FAIpQLSccfR4g1Ytnzr0aLv31R3NkjUWRmaaD6YwQnjNYF0d60Uexmg/formResponse';

  function getDevice() {
    var width = window.innerWidth || document.documentElement.clientWidth || 0;
    if (width <= 700) return 'スマートフォン';
    if (width <= 1100) return 'タブレット';
    return 'PC';
  }

  function getOS() {
    var ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'Android';
    if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS / iPadOS';
    if (/Windows/i.test(ua)) return 'Windows';
    if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
    if (/CrOS/i.test(ua)) return 'ChromeOS';
    if (/Linux/i.test(ua)) return 'Linux';
    return 'その他 / 不明';
  }

  function getBrowser() {
    var ua = navigator.userAgent || '';
    if (/Edg\//i.test(ua)) return 'Microsoft Edge';
    if (/OPR\//i.test(ua)) return 'Opera';
    if (/Firefox\//i.test(ua)) return 'Firefox';
    if (/Chrome\//i.test(ua)) return 'Google Chrome';
    if (/Safari\//i.test(ua)) return 'Safari';
    return 'その他 / 不明';
  }

  function sendAccessLog() {
    if (window.__BAINARI_ACCESS_LOG_SENT__) return;
    window.__BAINARI_ACCESS_LOG_SENT__ = true;

    var params = new URLSearchParams();
    params.set('entry.1390942320', new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }));
    // 公式ホームページと同じGET送信・非表示iframe方式
    params.set('entry.600562719', location.origin + location.pathname);
    params.set('entry.32786128', document.title || '');
    params.set('entry.318452337', getDevice());
    params.set('entry.1152326462', getOS());
    params.set('entry.777710718', getBrowser());

    try {
      var iframe = document.createElement('iframe');
      iframe.name = 'accessLogFrame_' + Date.now();
      iframe.style.display = 'none';
      document.body.appendChild(iframe);

      var form = document.createElement('form');
      form.method = 'GET';
      form.action = FORM_URL;
      form.target = iframe.name;
      form.style.display = 'none';

      params.forEach(function (value, key) {
        var input = document.createElement('input');
        input.type = 'hidden';
        input.name = key;
        input.value = value;
        form.appendChild(input);
      });

      document.body.appendChild(form);
      form.submit();
    } catch (e) {
      console.warn('[BAINARI] アクセス記録の送信に失敗しました。', e);
    }
  }

  function loadCookieConsent() {
    if (document.querySelector('script[data-site-cookie-consent]')) return;
    var script = document.createElement('script');
    script.src = 'https://bainarinoakaunto.github.io/cookie-consent.js?v=20261225-1';
    script.async = true;
    script.setAttribute('data-site-cookie-consent', '1');
    script.onerror = function () {
      console.warn('[Site] Cookie設定の読み込みに失敗しました。');
    };
    document.head.appendChild(script);
  }

  function loadMaintenanceControl() {
    if (document.querySelector('script[src*="maintenance.js"]')) return;

    var serviceId = '';
    var source = document.currentScript;
    if (source) {
      serviceId = source.getAttribute('data-bainari-service-id') ||
        source.getAttribute('data-service-key') || '';
    }
    var meta = document.querySelector('meta[name="bainari-service-id"],meta[name="data-service-key"]');
    if (!serviceId && meta) serviceId = meta.getAttribute('content') || '';
    if (!serviceId && document.documentElement) {
      serviceId = document.documentElement.getAttribute('data-bainari-service-id') || '';
    }
    if (!serviceId && document.body) {
      serviceId = document.body.getAttribute('data-bainari-service-id') || '';
    }
    // このリポジトリの旧ページは共通サービスID iroiro として扱う
    if (!serviceId) serviceId = 'iroiro';

    var script = document.createElement('script');
    script.src = 'https://bainarinoakaunto.github.io/iroiro-group-Project/maintenance.js?v=20270101-18';
    if (serviceId) script.setAttribute('data-bainari-service-id', serviceId);
    script.async = true;
    script.onerror = function () {
      console.warn('[BAINARI] メンテナンス状況の読み込みに失敗しました。');
    };
    document.head.appendChild(script);
  }

  function start() {
    loadCookieConsent();
    sendAccessLog();
    loadMaintenanceControl();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();