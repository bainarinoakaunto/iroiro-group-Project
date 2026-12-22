/* BAINARI centralized maintenance control
 * Reads the central service status API. When a service is under maintenance,
 * the page content is replaced (not covered by a floating overlay).
 */
(function () {
  'use strict';

  var STATUS_API_URL = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var CHECK_INTERVAL = 60000;
  var REQUEST_TIMEOUT = 15000;
  var FALLBACK_KEY = 'iroiro';
  var maintenanceShown = false;
  var checking = false;

  function normalizeUrl(value) {
    try {
      var u = new URL(String(value), location.href);
      return u.origin + u.pathname.replace(/\\/$/, '');
    } catch (e) {
      return '';
    }
  }

  function matchesCurrentPage(service) {
    if (!service) return false;
    var current = normalizeUrl(location.href);
    var candidates = [
      service.url,
      service.homepage,
      service.pageUrl,
      service.siteUrl,
      service.href
    ];
    for (var i = 0; i < candidates.length; i++) {
      if (candidates[i]) {
        var target = normalizeUrl(candidates[i]);
        if (target === current) return true;
        try {
          var targetUrl = new URL(String(candidates[i]), location.href);
          var currentUrl = new URL(location.href);
          var targetPath = targetUrl.pathname.replace(/\\/$/, '');
          if (targetUrl.origin === currentUrl.origin && (!targetPath || targetPath === '/')) return true;
          if (targetUrl.origin === currentUrl.origin && targetPath && currentUrl.pathname.indexOf(targetPath + '/') === 0) return true;
        } catch (e) {}
      }
    }
    if (String(service.key || '').trim() === FALLBACK_KEY) {
      return location.hostname === 'bainarinoakaunto.github.io' &&
        location.pathname.indexOf('/iroiro-group-Project/') === 0;
    }
    return false;
  }

  function renderMaintenance(service, updatedAt) {
    if (maintenanceShown || !document.body) return;
    maintenanceShown = true;
    document.title = 'メンテナンス中 | BAINARI';

    var style = document.createElement('style');
    style.textContent =
      'html,body{margin:0!important;min-height:100%!important;background:#f5f7f8!important;color:#263238!important;font-family:-apple-system,BlinkMacSystemFont,"Noto Sans JP",sans-serif!important}' +
      'body{display:flex!important;align-items:center!important;justify-content:center!important;min-height:100vh!important;padding:24px!important;box-sizing:border-box!important}' +
      '#bainari-maintenance-page{width:min(680px,100%);margin:auto;text-align:center;padding:42px 28px;background:#fff;border:1px solid #e1e7eb;border-radius:16px;box-shadow:0 8px 30px rgba(20,40,50,.08);box-sizing:border-box}' +
      '#bainari-maintenance-page h1{font-size:clamp(23px,4vw,30px);margin:0 0 18px;color:#263238}' +
      '#bainari-maintenance-page p{font-size:15px;line-height:1.9;margin:0;color:#53636b}' +
      '#bainari-maintenance-page .brand{margin-top:24px;font-size:12px;color:#87949a}';
    document.head.appendChild(style);

    var page = document.createElement('main');
    page.id = 'bainari-maintenance-page';
    var heading = document.createElement('h1');
    heading.textContent = 'ただいまメンテナンス中です';
    var message = document.createElement('p');
    var serviceName = service && service.name ? String(service.name) : '';
    message.textContent = (serviceName ? serviceName + 'は、' : 'このサービスは、') +
      '現在メンテナンスを実施しております。\n' +
      'ご不便をおかけいたしますが、時間をおいてから再度アクセスしてください。';
    message.style.whiteSpace = 'pre-line';
    var brand = document.createElement('div');
    brand.className = 'brand';
    brand.textContent = 'BAINARI システムメンテナンス' +
      (updatedAt ? ' ／ 最終更新：' + String(updatedAt) : '');
    page.appendChild(heading);
    page.appendChild(message);
    page.appendChild(brand);

    // Replace the document body itself; do not place a fixed overlay over the old page.
    document.body.replaceChildren(page);
  }

  function restorePage() {
    if (!maintenanceShown) return;
    // Reload the original document after the central status returns to normal.
    location.reload();
  }

  async function checkStatus() {
    if (checking) return;
    checking = true;
    var controller = new AbortController();
    var timeoutId = window.setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT);
    try {
      var url = new URL(STATUS_API_URL);
      url.searchParams.set('_', String(Date.now()));
      var response = await fetch(url.toString(), {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var data = await response.json();
      if (!data || !Array.isArray(data.services)) {
        throw new Error('services配列がありません');
      }

      var service = data.services.find(matchesCurrentPage);
      if (!service) return;
      var status = String(service.status || '').trim();
      if (status === 'メンテナンス中') {
        renderMaintenance(service, data.updatedAt);
      } else if (status === '稼働中') {
        restorePage();
      }
    } catch (error) {
      // API failure does not falsely declare the service under maintenance.
      console.warn('[BAINARI] メンテナンス状況を確認できませんでした。', error);
    } finally {
      window.clearTimeout(timeoutId);
      checking = false;
    }
  }

  function start() {
    checkStatus();
    window.setInterval(checkStatus, CHECK_INTERVAL);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();