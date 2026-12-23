/* BAINARI centralized maintenance control
 * Supports legacy and current JSON fields.
 * Declare the service ID with meta[name="bainari-service-id"] or
 * data-bainari-service-id on html/body/script.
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
    var nodes = [document.documentElement, document.body];
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i]) {
        var value = nodes[i].getAttribute('data-bainari-service-id');
        if (value) return String(value).trim();
      }
    }
    var scripts = document.querySelectorAll('script[data-bainari-service-id]');
    for (var j = 0; j < scripts.length; j++) {
      var id = scripts[j].getAttribute('data-bainari-service-id');
      if (id) return String(id).trim();
    }
    return '';
  }

  function firstValue(object, names) {
    for (var i = 0; object && i < names.length; i++) {
      var value = object[names[i]];
      if (value !== undefined && value !== null && String(value).trim() !== '') return String(value).trim();
    }
    return '';
  }

  function displayDate(value) {
    if (!value) return '';
    var s = String(value).trim();
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})[T ](\d{1,2}):(\d{2})/);
    return m ? m[1] + '年' + Number(m[2]) + '月' + Number(m[3]) + '日 ' +
      ('0' + m[4]).slice(-2) + ':' + m[5] : s;
  }

  function findService(services, id) {
    for (var i = 0; i < services.length; i++) {
      var s = services[i];
      if (s && String(s.key || s.id || '').trim() === id) return s;
    }
    return null;
  }

  function addText(parent, tag, className, value) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    node.textContent = value;
    parent.appendChild(node);
    return node;
  }

  function renderMaintenance(service, data) {
    if (maintenanceShown || !document.body) return;
    maintenanceShown = true;
    document.title = 'メンテナンス中 | BAINARI';
    var style = document.createElement('style');
    style.textContent =
      'html,body{margin:0!important;min-height:100%!important;background:#f4f6f8!important;color:#222!important;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Noto Sans JP",sans-serif!important}' +
      'body{display:flex!important;align-items:flex-start!important;justify-content:center!important;min-height:100vh!important;padding:24px 20px!important;box-sizing:border-box!important}' +
      '#bainari-maintenance-page{width:min(760px,100%);margin:0 auto!important;padding:28px 24px;background:#fff;border:1px solid #e5e9ed;border-radius:12px;box-shadow:0 2px 5px rgba(30,45,60,.05);box-sizing:border-box}' +
      '#bainari-maintenance-page h1{font-size:clamp(22px,3.5vw,30px);margin:0 0 18px;color:#263746}' +
      '#bainari-maintenance-page p{font-size:15px;line-height:1.9;margin:0;color:#343b42;white-space:pre-line}' +
      '#bainari-maintenance-page .details{margin-top:18px;padding:14px 16px;background:#f5f9fc;border:1px solid #e1ebf2;border-radius:8px;font-size:14px;line-height:1.8}' +
      '#bainari-maintenance-page .details div+div{margin-top:5px}' +
      '#bainari-maintenance-page .brand{margin-top:20px;font-size:12px;color:#777f87;border-top:1px solid #eee;padding-top:12px}';
    document.head.appendChild(style);

    var page = document.createElement('main');
    page.id = 'bainari-maintenance-page';
    addText(page, 'h1', '', 'ただいまメンテナンス中です');
    var name = service && service.name ? String(service.name) : '';
    var defaultMessage = (name ? name + 'は、' : 'このサービスは、') +
      '現在メンテナンスを実施しております。\nご不便をおかけいたしますが、時間をおいてから再度アクセスしてください。';
    var messageText = firstValue(service, ['maintenanceMessage', 'message', 'notice']) ||
      firstValue(data, ['maintenanceMessage', 'message', 'notice']) || defaultMessage;
    addText(page, 'p', '', messageText);

    var start = firstValue(service, ['maintenanceStartAt', 'maintenanceStart', 'startAt']) ||
      firstValue(data, ['maintenanceStartAt', 'maintenanceStart', 'startAt']);
    var end = firstValue(service, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']) ||
      firstValue(data, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']);
    if (start || end) {
      var details = document.createElement('section');
      details.className = 'details';
      if (start) addText(details, 'div', '', '開始日時：' + displayDate(start));
      if (end) addText(details, 'div', '', '終了予定日時：' + displayDate(end));
      else addText(details, 'div', '', '終了予定日時：未定');
      page.appendChild(details);
    }
    addText(page, 'div', 'brand', 'BAINARI システムメンテナンス' +
      (data && data.updatedAt ? ' ／ 最終更新：' + String(data.updatedAt) : ''));
    document.body.replaceChildren(page);
  }

  function restorePage() {
    if (maintenanceShown) location.reload();
  }

  async function checkStatus() {
    if (checking) return;
    checking = true;
    var controller = new AbortController();
    var timeoutId = window.setTimeout(function () { controller.abort(); }, REQUEST_TIMEOUT);
    try {
      var serviceId = getServiceId();
      if (!serviceId) return;
      var url = new URL(STATUS_API_URL);
      url.searchParams.set('_', String(Date.now()));
      var response = await fetch(url.toString(), {
        method: 'GET', cache: 'no-store', credentials: 'omit', mode: 'cors',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var data = await response.json();
      if (!data || !Array.isArray(data.services)) throw new Error('中央JSONにservices配列がありません');
      var service = findService(data.services, serviceId);
      if (!service) {
        console.warn('[BAINARI] 中央JSONにサービスID "' + serviceId + '" が見つかりません。');
        return;
      }
      var status = String(service.status || '').trim();
      if (status === 'メンテナンス中') renderMaintenance(service, data);
      else if (status === '稼働中') restorePage();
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
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
})();