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

  function showNotice() {
    var style = document.createElement('style');
    style.textContent =
      '.iroiro-access-notice{position:fixed;left:0;right:0;bottom:0;z-index:2147483000;display:flex;align-items:center;justify-content:center;gap:16px;padding:13px 18px;background:rgba(0,0,0,.92);color:#fff;box-shadow:0 -3px 15px rgba(0,0,0,.25);font-family:Arial,sans-serif}' +
      '.iroiro-access-notice-text{font-size:12px;line-height:1.6}' +
      '.iroiro-access-notice button{flex-shrink:0;padding:9px 23px;border:0;border-radius:20px;background:#fff;color:#006F68;font-size:13px;font-weight:bold;cursor:pointer}' +
      '@media(max-width:700px){.iroiro-access-notice{gap:9px;padding:10px 11px}.iroiro-access-notice-text{font-size:10px}.iroiro-access-notice button{padding:8px 16px;font-size:12px}}';
    document.head.appendChild(style);

    var notice = document.createElement('div');
    notice.className = 'iroiro-access-notice';
    notice.setAttribute('role', 'note');

    var message = document.createElement('div');
    message.className = 'iroiro-access-notice-text';
    message.textContent = 'このサイトでは、アクセス日時・ページURL・ページ名・端末・OS・ブラウザ等のアクセス情報を記録しています。個人を識別・特定できる情報は取得していません。';

    var button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'OK';
    button.setAttribute('aria-label', 'アクセス記録のお知らせを閉じる');
    button.addEventListener('click', function () {
      if (notice.parentNode) notice.parentNode.removeChild(notice);
      try { sessionStorage.setItem('iroiroAccessNoticeAccepted', '1'); } catch (e) {}
    });

    notice.appendChild(message);
    notice.appendChild(button);

    try {
      if (sessionStorage.getItem('iroiroAccessNoticeAccepted') === '1') return;
    } catch (e) {}
    document.body.appendChild(notice);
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
    script.src = 'https://bainarinoakaunto.github.io/iroiro-group-Project/maintenance.js?v=20261224-2';
    if (serviceId) script.setAttribute('data-bainari-service-id', serviceId);
    script.async = true;
    script.onerror = function () {
      console.warn('[BAINARI] メンテナンス状況の読み込みに失敗しました。');
    };
    document.head.appendChild(script);
  }

  function start() {
    showNotice();
    sendAccessLog();
    loadMaintenanceControl();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();