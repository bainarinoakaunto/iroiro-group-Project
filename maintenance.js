/* BAINARI centralized maintenance control
 * All display data (message, start/end datetime) is read from the same central status endpoint.
 * Service ID: meta[name="bainari-service-id"] or data-bainari-service-id.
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
      if (value !== undefined && value !== null && String(value).trim() !== '') {
        return String(value).trim();
      }
    }
    return '';
  }

  function parseDate(value) {
    if (!value) return null;
    var date = new Date(value);
    return isNaN(date.getTime()) ? null : date;
  }

  function dateOnly(value) {
    var date = parseDate(value);
    if (!date) return String(value || '');
    return date.getFullYear() + '年' + (date.getMonth() + 1) + '月' + date.getDate() + '日';
  }

  function findService(services, id) {
    for (var i = 0; i < services.length; i++) {
      var service = services[i];
      if (service && String(service.key || service.id || '').trim() === id) return service;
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
    document.title = 'メンテナンスのお知らせ | BAINARI';

    var style = document.createElement('style');
    style.textContent =
      '*{box-sizing:border-box}' +
      'html,body{margin:0;min-height:100%;font-family:"Yu Gothic","Meiryo",sans-serif;color:#111}' +
      'body{min-height:100vh;background-color:#713b43;background-image:url("https://bainarinoakaunto.github.io/web/labo.png");background-size:cover;background-position:center;background-repeat:no-repeat;background-attachment:fixed}' +
      '#bainari-maintenance-hero{height:38vh;min-height:240px;display:flex;justify-content:center;align-items:center;background:rgba(205,170,170,.35);backdrop-filter:blur(30px);-webkit-backdrop-filter:blur(30px)}' +
      '#bainari-maintenance-wrap{padding:44px 5%;background:rgba(90,32,42,.25);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}' +
      '#bainari-maintenance-notice{width:100%;max-width:1000px;margin:0 auto;padding:45px 50px;background:rgba(255,255,255,.94);line-height:2}' +
      '#bainari-maintenance-notice h1{margin:0 0 8px;font-size:24px;font-weight:600;text-align:center;line-height:1.8}' +
      '#bainari-maintenance-notice h2{margin:0 0 35px;font-size:24px;font-weight:500;text-align:center;line-height:1.8}' +
      '#bainari-maintenance-notice p{margin:0;font-size:19px;line-height:2.2;overflow-wrap:anywhere}' +
      '#bainari-maintenance-period{display:block;width:fit-content;max-width:100%;margin:10px auto 18px;padding:8px 18px;border:1px solid rgba(90,32,42,.35);background:rgba(255,255,255,.65);text-align:center;font-size:16px;line-height:1.8}' +
      '@media(max-width:600px){body{background-attachment:scroll}#bainari-maintenance-hero{height:38vh;min-height:240px}#bainari-maintenance-wrap{padding:44px 5%}#bainari-maintenance-notice{padding:80px 7%}#bainari-maintenance-notice h1,#bainari-maintenance-notice h2{font-size:22px}#bainari-maintenance-notice h2{margin-bottom:32px}#bainari-maintenance-notice p{font-size:19px;line-height:2.2}#bainari-maintenance-period{font-size:15px}}' +
      '@media(min-width:601px){#bainari-maintenance-wrap{padding:44px 24px}#bainari-maintenance-notice h1,#bainari-maintenance-notice h2{font-size:19px}#bainari-maintenance-notice p{font-size:14px;text-align:center}}';
    document.head.appendChild(style);

    var hero = document.createElement('header');
    hero.id = 'bainari-maintenance-hero';

    var wrap = document.createElement('main');
    wrap.id = 'bainari-maintenance-wrap';
    var notice = document.createElement('section');
    notice.id = 'bainari-maintenance-notice';

    addText(notice, 'h1', '', 'ただいまメンテナンス中です');
    addText(notice, 'h2', '', 'システムメンテナンスのお知らせ');

    var message = firstValue(service, ['maintenanceMessage', 'message', 'notice']) ||
      firstValue(data, ['maintenanceMessage', 'message', 'notice']);
    addText(notice, 'p', '', message || '現在、システムメンテナンスを実施しております。');

    var start = firstValue(service, ['maintenanceStartAt', 'maintenanceStart', 'startAt']) ||
      firstValue(data, ['maintenanceStartAt', 'maintenanceStart', 'startAt']);
    var end = firstValue(service, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']) ||
      firstValue(data, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']);

    if (start || end) {
      addText(notice, 'p', '', '上記の期間中、');
      var periodText = start && end ? dateOnly(start) + ' ～ ' + dateOnly(end) :
        (start ? dateOnly(start) : '') + (end ? ' ～ ' + dateOnly(end) : '終了日時未定');
      addText(notice, 'div', '', '');
      var period = addText(notice, 'div', '', periodText);
      period.id = 'bainari-maintenance-period';
    }

    addText(notice, 'p', '', '対象のサービス・ホームページをご利用いただけません。');
    addText(notice, 'p', '', '利用者の皆様にはご不便をおかけいたしますが、ご理解とご協力をお願いいたします。');
    addText(notice, 'p', '', '※メンテナンスの状況により、終了予定時刻が前後する場合があります。');

    wrap.appendChild(notice);
    document.body.replaceChildren(hero, wrap);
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
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();