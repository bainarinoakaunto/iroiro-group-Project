/* BAINARI 共通メンテナンス制御 v20261223-6
 * 全ページ共通取得仕様:
 *   GET https://script.google.com/macros/s/.../exec
 *   JSON: { schemaVersion?, updatedAt?, globalMaintenance?, services:[{key,status,maintenanceStartAt,maintenanceEndAt,...}] }
 * 旧形式 services[].status / maintenanceStartAt / maintenanceEndAt にも対応。
 */
(function () {
  'use strict';

  var API = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var INTERVAL = 60000;
  var TIMEOUT = 15000;
  var busy = false;
  var shown = false;
  var timerId = null;

  function serviceId() {
    var v = '';
    var current = document.currentScript;
    if (current) v = current.getAttribute('data-bainari-service-id') || current.getAttribute('data-service-key') || '';
    if (!v) {
      var scripts = document.querySelectorAll('script[data-bainari-service-id],script[data-service-key]');
      for (var i = 0; i < scripts.length; i++) {
        v = scripts[i].getAttribute('data-bainari-service-id') || scripts[i].getAttribute('data-service-key') || '';
        if (v) break;
      }
    }
    if (!v) {
      var meta = document.querySelector('meta[name="bainari-service-id"],meta[name="data-service-key"]');
      if (meta) v = meta.getAttribute('content') || '';
    }
    if (!v && document.documentElement) v = document.documentElement.getAttribute('data-bainari-service-id') || '';
    if (!v && document.body) v = document.body.getAttribute('data-bainari-service-id') || '';
    return String(v || '').trim();
  }

  function first(o, keys) {
    for (var i = 0; o && i < keys.length; i++) {
      if (o[keys[i]] !== undefined && o[keys[i]] !== null && String(o[keys[i]]).trim() !== '') return o[keys[i]];
    }
    return '';
  }

  function truthy(v) {
    return v === true || v === 1 || String(v).toLowerCase() === 'true' ||
      String(v).toLowerCase() === 'yes' || String(v) === '1' || String(v) === '有効';
  }

  function parseDate(v) {
    if (!v) return null;
    var d = new Date(v);
    if (!isNaN(d.getTime())) return d;
    var s = String(v).trim().replace(/年|月/g, '/').replace(/日/g, '');
    d = new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }

  function inWindow(start, end, now) {
    var a = parseDate(start);
    var b = parseDate(end);
    return (!a || now >= a.getTime()) && (!b || now <= b.getTime());
  }

  function dateText(v) {
    var d = parseDate(v);
    return d ? d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日' : String(v || '');
  }

  function unwrap(raw) {
    var data = raw;
    for (var i = 0; i < 3 && data && typeof data === 'object'; i++) {
      if (data.services || data.globalMaintenance || data.global_maintenance) break;
      if (data.data && typeof data.data === 'object') data = data.data;
      else if (data.payload && typeof data.payload === 'object') data = data.payload;
      else if (data.result && typeof data.result === 'object') data = data.result;
      else break;
    }
    return data || {};
  }

  function findService(data, id) {
    if (!id) return null;
    var list = Array.isArray(data.services) ? data.services :
      (Array.isArray(data.serviceList) ? data.serviceList : []);
    for (var i = 0; i < list.length; i++) {
      var key = first(list[i], ['key', 'id', 'serviceId', 'serviceKey']);
      if (String(key).trim() === id) return list[i];
    }
    if (data.service && typeof data.service === 'object') {
      var oneKey = first(data.service, ['key', 'id', 'serviceId', 'serviceKey']);
      if (String(oneKey).trim() === id) return data.service;
    }
    return null;
  }

  function globalConfig(data) {
    var g = first(data, ['globalMaintenance', 'global_maintenance', 'global']);
    if (g && typeof g === 'object') return g;
    if (truthy(g)) return { enabled: true };
    var m = data.maintenance;
    if (m && typeof m === 'object' && !Array.isArray(m)) return m;
    if (truthy(m)) return { enabled: true };
    return {};
  }

  function isGlobalActive(data, g, now) {
    var enabled = truthy(first(g, ['enabled', 'active', 'isActive', 'maintenanceEnabled'])) ||
      truthy(first(data, ['globalMaintenanceEnabled', 'maintenanceEnabled']));
    var status = String(first(g, ['status', 'state']) || '').toLowerCase();
    if (status === 'メンテナンス中' || status === 'maintenance' || status === 'maintenance_mode') enabled = true;
    var start = first(g, ['startAt', 'maintenanceStartAt', 'start', 'startsAt']) ||
      first(data, ['globalMaintenanceStartAt', 'maintenanceStartAt']);
    var end = first(g, ['endAt', 'maintenanceEndAt', 'end', 'endsAt']) ||
      first(data, ['globalMaintenanceEndAt', 'maintenanceEndAt']);
    return enabled && inWindow(start, end, now);
  }

  function isServiceActive(service, now) {
    if (!service) return false;
    var m = service.maintenance;
    var enabled = truthy(first(service, ['maintenanceEnabled', 'isMaintenance', 'maintenanceActive']));
    if (m && typeof m === 'object') enabled = enabled || truthy(first(m, ['enabled', 'active', 'isActive']));
    else enabled = enabled || truthy(m);
    var status = String(service.status || service.state || '').trim().toLowerCase();
    if (status === 'メンテナンス中' || status === 'maintenance' || status === 'maintenance_mode') enabled = true;
    if (!enabled) return false;
    var start = first(service, ['maintenanceStartAt', 'maintenanceStart', 'startAt']) ||
      first(m, ['startAt', 'start', 'maintenanceStartAt']);
    var end = first(service, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']) ||
      first(m, ['endAt', 'end', 'maintenanceEndAt']);
    return inWindow(start, end, now);
  }

  function render(service, global) {
    if (shown || !document.body) return;
    shown = true;

    var startAt = first(global, ['startAt', 'maintenanceStartAt', 'start', 'startsAt']) ||
      first(service, ['maintenanceStartAt', 'maintenanceStart', 'startAt']);
    var endAt = first(global, ['endAt', 'maintenanceEndAt', 'end', 'endsAt']) ||
      first(service, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']);

    document.title = 'メンテナンス中';
    var style = document.createElement('style');
    style.textContent = 'html,body{margin:0;min-height:100%;background:#f8f8f8;color:#333333;font-family:serif}body{min-height:100vh}#bainari-maintenance-center{text-align:center;padding:0 16px}#bainari-maintenance-center h2{font-size:1.5em;font-weight:bold;margin:0.83em 0}#bainari-maintenance-center p{line-height:1.6;margin:1em 0}';
    document.head.appendChild(style);
    document.body.setAttribute('bgcolor', '#f8f8f8');
    document.body.setAttribute('text', '#333333');

    var center = document.createElement('center');
    center.id = 'bainari-maintenance-center';
    for (var i = 0; i < 4; i++) center.appendChild(document.createElement('br'));
    var h2 = document.createElement('h2');
    h2.textContent = 'ただいまメンテナンス中です';
    center.appendChild(h2);

    var p = document.createElement('p');
    p.appendChild(document.createTextNode('現在、システムメンテナンスを実施しております。'));
    p.appendChild(document.createElement('br'));
    p.appendChild(document.createTextNode('ご不便をおかけいたしますが、'));
    p.appendChild(document.createElement('br'));
    p.appendChild(document.createTextNode('しばらく経ってから再度アクセスしてください。'));
    if (startAt || endAt) {
      p.appendChild(document.createElement('br'));
      p.appendChild(document.createElement('br'));
      p.appendChild(document.createTextNode('メンテナンス期間：' + (startAt ? dateText(startAt) : '') +
        (startAt && endAt ? ' ～ ' : '') + (endAt ? dateText(endAt) : (!startAt ? '終了日時未定' : ''))));
    }
    center.appendChild(p);
    document.body.replaceChildren(center);
  }

  function restore() {
    if (shown) location.reload();
  }

  async function check() {
    if (busy) return;
    busy = true;
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, TIMEOUT);
    try {
      var url = new URL(API);
      url.searchParams.set('_', String(Date.now()));
      var response = await fetch(url.toString(), {
        method: 'GET',
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var raw = await response.json();
      var data = unwrap(raw);
      var id = serviceId();
      var service = findService(data, id);
      var global = globalConfig(data);
      var now = Date.now();
      var globalActive = isGlobalActive(data, global, now);
      var serviceActive = isServiceActive(service, now);
      if (globalActive || serviceActive) render(service || {}, globalActive ? global : {});
      else if (shown) restore();
    } catch (error) {
      console.warn('[BAINARI] 共通メンテナンス情報を取得できませんでした。', error);
    } finally {
      clearTimeout(timeout);
      busy = false;
    }
  }

  function start() {
    check();
    if (timerId) clearInterval(timerId);
    timerId = setInterval(check, INTERVAL);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();