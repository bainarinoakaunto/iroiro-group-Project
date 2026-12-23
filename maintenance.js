/* BAINARI centralized maintenance control
 * Matches the current page to the central JSON by service ID (services[].key).
 * A page must declare its ID with:
 * <meta name="bainari-service-id" content="waterlog">
 * or data-bainari-service-id on html/body/script.
 */
(function () {
  'use strict';

  var STATUS_API_URL = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var CHECK_INTERVAL = 60000;
  var REQUEST_TIMEOUT = 15000;
  var maintenanceShown = false;
  var checking = false;

  function getServiceId() {
    var meta = document.querySelector('meta[name="bainari-service-id"]');
    if (meta && meta.content) return String(meta.content).trim();

    var htmlId = document.documentElement && document.documentElement.getAttribute('data-bainari-service-id');
    if (htmlId) return String(htmlId).trim();

    var bodyId = document.body && document.body.getAttribute('data-bainari-service-id');
    if (bodyId) return String(bodyId).trim();

    var scripts = document.querySelectorAll('script[data-bainari-service-id]');
    for (var i = 0; i < scripts.length; i++) {
      var id = scripts[i].getAttribute('data-bainari-service-id');
      if (id) return String(id).trim();
    }
    return '';
  }

  function findService(services, serviceId) {
    if (!serviceId) return null;
    for (var i = 0; i < services.length; i++) {
      var service = services[i];
      if (!service) continue;
      var key = String(service.key || service.id || '').trim();
      if (key === serviceId) return service;
    }
    return null;
  }

  function firstValue(object, names) {
    for (var i = 0; i < names.length; i++) {
      var value = object && object[names[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        return String(value).trim();
      }
    }
    return '';
  }

  function displayDate(value) {
    if (!value) return '';
    var text = String(value).trim();
    // datetime-local values such as 2026-12-25T18:00
    var match = text.match(/^(\\d{4})-(\\d{2})-(\\d{2})T(\\d{2}):(\\d{2})/);
    if (match) return match[1] + '年' + Number(match[2]) + '月' + Number(match[3]) +
      '日 ' + match[4] + ':' + match[5];
    return text;
  }

  function renderMaintenance(service, updatedAt) {
    if (maintenanceShown || !document.body) return;
    maintenanceShown = true;
    document.title = 'メンテナンス中 | BAINARI';

    var style = document.createElement('style');
    style.textContent =
      'html,body{margin:0!important;min-height:100%!important;background:#f4f6f8!important;color:#222!important;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Noto Sans JP",sans-serif!important}' +
      'body{display:flex!important;align-items:flex-start!important;justify-content:center!important;min-height:100vh!important;padding:24px 20px!important;box-sizing:border-box!important}' +
      '#bainari-maintenance-page{width:min(760px,100%);margin:0 auto!important;text-align:left;padding:28px 24px;background:#fff;border:1px solid #eee;border-radius:12px;box-shadow:0 2px 5px rgba(30,45,60,.05);box-sizing:border-box}' +
      '#bainari-maintenance-page h1{font-size:clamp(22px,3.5vw,30px);margin:0 0 18px;color:#263746}' +
      '#bainari-maintenance-page p{font-size:15px;line-height:1.9;margin:0;color:#343b42}' +
      '#bainari-maintenance-page .brand{margin-top:20px;font-size:12px;color:#777f87;border-top:1px solid #eee;padding-top:12px}';
    document.head.appendChild(style);

    var page = document.createElement('main');
    page.id = 'bainari-maintenance-page';
    var heading = document.createElement('h1');
    heading.textContent = 'ただいまメンテナンス中です';
    var message = document.createElement('p');
    var serviceName = service && service.name ? String(service.name) : '';
    message.textContent = (serviceName ? serviceName + 'は、' : 'このサービスは、') +
      '現在メンテナンスを実施しております。\\n' +
      'ご不便をおかけいたしますが、時間をおいてから再度アクセスしてください。';
    message.style.whiteSpace = 'pre-line';
    var brand = document.createElement('div');
    brand.className = 'brand';
    brand.textContent = 'BAINARI システムメンテナンス' +
      (updatedAt ? ' ／ 最終更新：' + String(updatedAt) : '');
    page.appendChild(heading);
    page.appendChild(message);
    page.appendChild(brand);

    // Replace the whole body instead of displaying a layer over the original page.
    document.body.replaceChildren(page);
  }

  function restorePage() {
    if (maintenanceShown) location.reload();
  }

  async function checkStatus() {
    if (checking) return;
    checking = true;
    var controller = new AbortController();
    var timeoutId = window.setTimeout(function () {
      controller.abort();
    }, REQUEST_TIMEOUT);

    try {
      var serviceId = getServiceId();
      if (!serviceId) return;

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
        throw new Error('中央JSONにservices配列がありません');
      }

      var service = findService(data.services, serviceId);
      if (!service) {
        console.warn('[BAINARI] 中央JSONにサービスID "' + serviceId + '" が見つかりません。');
        return;
      }

      var status = String(service.status || '').trim();
      if (status === 'メンテナンス中') {
        renderMaintenance(service, data.updatedAt);
      } else if (status === '稼働中') {
        restorePage();
      }
    } catch (error) {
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
