/* BAINARI 共通メンテナンス制御 v20261224-2
 * ページアクセス時に1回だけ中央JSONを取得。定期取得・ページ再読み込みは行わない。
 * 新旧JSON両対応。共通メンテナンス画面に現在時刻・中央情報更新日時・予定時刻を表示。
 */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var TIMEOUT = 12000;

  function get(o, names) {
    for (var i = 0; o && i < names.length; i++) {
      if (Object.prototype.hasOwnProperty.call(o, names[i]) &&
          o[names[i]] !== null && String(o[names[i]]).trim() !== '') return o[names[i]];
    }
    return '';
  }
  function enabled(v) {
    return v === true || v === 1 || String(v).toLowerCase() === 'true' ||
      String(v) === '1' || String(v) === '有効';
  }
  function parseDate(v) {
    if (!v) return null;
    if (typeof v === 'number') return v < 1000000000000 ? v * 1000 : v;
    var d = new Date(String(v).trim());
    if (!isNaN(d.getTime())) return d.getTime();
    d = new Date(String(v).replace(/年|月/g, '/').replace(/日/g, ''));
    return isNaN(d.getTime()) ? null : d.getTime();
  }
  function dateText(v) {
    var t = parseDate(v);
    return t === null ? '' : new Date(t).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function unwrap(raw) {
    var d = raw;
    for (var i = 0; i < 3 && d && typeof d === 'object'; i++) {
      if (Array.isArray(d.services) || d.globalMaintenance || d.global_maintenance) break;
      if (d.data && typeof d.data === 'object') d = d.data;
      else if (d.payload && typeof d.payload === 'object') d = d.payload;
      else if (d.result && typeof d.result === 'object') d = d.result;
      else break;
    }
    return d || {};
  }
  function serviceId() {
    var v = '', nodes = document.querySelectorAll('script[data-bainari-service-id],script[data-service-key]');
    for (var i = 0; i < nodes.length; i++) {
      v = nodes[i].getAttribute('data-bainari-service-id') || nodes[i].getAttribute('data-service-key') || '';
      if (v) break;
    }
    if (!v) {
      var meta = document.querySelector('meta[name="bainari-service-id"],meta[name="data-service-key"]');
      if (meta) v = meta.getAttribute('content') || '';
    }
    if (!v && document.documentElement) v = document.documentElement.getAttribute('data-bainari-service-id') || '';
    if (!v && document.body) v = document.body.getAttribute('data-bainari-service-id') || '';
    return String(v || '').trim();
  }
  function findService(data, id) {
    if (!id) return null;
    var list = Array.isArray(data.services) ? data.services :
      (Array.isArray(data.serviceList) ? data.serviceList : []);
    for (var i = 0; i < list.length; i++) {
      if (String(get(list[i], ['key', 'id', 'serviceId', 'serviceKey'])).trim() === id) return list[i];
    }
    if (data.service && typeof data.service === 'object' &&
        String(get(data.service, ['key', 'id', 'serviceId', 'serviceKey'])).trim() === id) return data.service;
    return null;
  }
  function windowActive(start, end, now) {
    var a = parseDate(start), b = parseDate(end);
    return (a === null || now >= a) && (b === null || now <= b);
  }
  function globalSettings(data) {
    var g = get(data, ['globalMaintenance', 'global_maintenance', 'global']);
    if (g && typeof g === 'object') return g;
    if (enabled(g)) return { enabled: true };
    if (data.maintenance && typeof data.maintenance === 'object') return data.maintenance;
    if (Object.prototype.hasOwnProperty.call(data, 'maintenanceEnabled') ||
        Object.prototype.hasOwnProperty.call(data, 'status')) return data;
    return {};
  }
  function isGlobalActive(g, now) {
    var flag = Object.prototype.hasOwnProperty.call(g, 'enabled') ? enabled(g.enabled) :
      enabled(get(g, ['active', 'isActive', 'maintenanceEnabled']));
    if (!flag) {
      var st = String(get(g, ['status', 'state'])).trim().toLowerCase();
      flag = st === 'メンテナンス中' || st === 'maintenance' || st === 'maintenance_mode';
    }
    return flag && windowActive(
      get(g, ['startAt', 'maintenanceStartAt', 'start', 'startsAt']),
      get(g, ['endAt', 'maintenanceEndAt', 'end', 'endsAt']), now);
  }
  function serviceSettings(s, now) {
    if (!s) return null;
    var m = s.maintenance, flag = false;
    if (Object.prototype.hasOwnProperty.call(s, 'maintenanceEnabled')) flag = enabled(s.maintenanceEnabled);
    else if (m && typeof m === 'object' && Object.prototype.hasOwnProperty.call(m, 'enabled')) flag = enabled(m.enabled);
    else if (m && typeof m === 'object') flag = enabled(get(m, ['active', 'isActive']));
    else if (m !== undefined && m !== null && m !== '') flag = enabled(m);
    else {
      var st = String(get(s, ['status', 'state'])).trim().toLowerCase();
      flag = st === 'メンテナンス中' || st === 'maintenance' || st === 'maintenance_mode';
    }
    var start = get(s, ['maintenanceStartAt', 'maintenanceStart', 'startAt']) ||
      get(m, ['startAt', 'start', 'maintenanceStartAt']);
    var end = get(s, ['maintenanceEndAt', 'maintenanceEnd', 'scheduledEndAt', 'endAt']) ||
      get(m, ['endAt', 'end', 'maintenanceEndAt']);
    if (!flag || !windowActive(start, end, now)) return null;
    return {
      start: start,
      end: end,
      message: get(s, ['maintenanceMessage', 'message', 'notice', 'description']) ||
        get(m, ['message', 'notice', 'description'])
    };
  }
  function showMaintenance(settings, data) {
    if (!document.body) return;
    var nowText = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
    var updated = dateText(get(data, ['updatedAt', 'updated_at', 'lastUpdated', 'timestamp']));
    var start = dateText(settings.start);
    var end = dateText(settings.end);
    var message = settings.message || '現在、システムメンテナンスを実施しております。';
    var rows = '';
    if (start) rows += '<p class="maintenance-time-row"><span>開始日時</span><strong>' + esc(start) + '</strong></p>';
    if (end) rows += '<p class="maintenance-time-row"><span>終了予定</span><strong>' + esc(end) + '</strong></p>';
    document.title = 'メンテナンス中';
    document.documentElement.style.background = '#f8f8f8';
    document.body.innerHTML =
      '<main class="bainari-maintenance" role="status" aria-live="polite">' +
        '<section class="bainari-maintenance-panel">' +
          '<h1>ただいまメンテナンス中です</h1>' +
          '<p class="maintenance-message">' + esc(message).replace(/\n/g, '<br>') + '</p>' +
          rows +
          '<div class="maintenance-meta">' +
            '<p><span>現在時刻</span><strong id="bainari-current-time">' + esc(nowText) + '</strong></p>' +
            (updated ? '<p><span>情報更新日時</span><strong>' + esc(updated) + '</strong></p>' : '') +
          '</div>' +
          '<p class="maintenance-footer">ご不便をおかけいたしますが、終了までしばらくお待ちください。</p>' +
        '</section>' +
      '</main>';
    document.body.style.cssText = 'margin:0;min-height:100vh;background:#f8f8f8;color:#333;font-family:Arial,"Noto Sans JP",sans-serif;';
    var style = document.createElement('style');
    style.textContent =
      '.bainari-maintenance{min-height:100vh;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:24px;background:#f8f8f8;color:#333}' +
      '.bainari-maintenance-panel{box-sizing:border-box;width:min(100%,620px);padding:30px 28px;background:#fff;border:1px solid #e5e5e5;border-radius:8px;text-align:center}' +
      '.bainari-maintenance h1{font-size:22px;font-weight:600;margin:0 0 22px;color:#333}' +
      '.bainari-maintenance p{line-height:1.8;margin:12px 0}' +
      '.bainari-maintenance .maintenance-message{font-size:15px;white-space:normal}' +
      '.bainari-maintenance .maintenance-time-row{display:flex;justify-content:space-between;gap:16px;border-top:1px solid #eee;padding-top:10px;text-align:left;font-size:14px}' +
      '.bainari-maintenance .maintenance-time-row strong{font-weight:500;text-align:right}' +
      '.bainari-maintenance .maintenance-meta{margin-top:22px;padding-top:12px;border-top:1px solid #eee;color:#666;font-size:12px}' +
      '.bainari-maintenance .maintenance-meta p{display:flex;justify-content:space-between;gap:12px;margin:5px 0}' +
      '.bainari-maintenance .maintenance-meta strong{font-weight:400;text-align:right}' +
      '.bainari-maintenance .maintenance-footer{margin-top:22px;font-size:12px;color:#777}' +
      '@media(max-width:480px){.bainari-maintenance-panel{padding:24px 18px}.bainari-maintenance h1{font-size:19px}.bainari-maintenance .maintenance-time-row,.bainari-maintenance .maintenance-meta p{display:block}.bainari-maintenance .maintenance-time-row strong,.bainari-maintenance .maintenance-meta strong{display:block;text-align:center;margin-top:3px}}';
    document.head.appendChild(style);
    var clock = document.getElementById('bainari-current-time');
    if (clock) {
      window.setInterval(function () {
        clock.textContent = new Date().toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
      }, 1000);
    }
  }
  async function checkOnce() {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, TIMEOUT);
    try {
      var url = API + (API.indexOf('?') < 0 ? '?' : '&') + '_=' + Date.now();
      var response = await fetch(url, {
        method: 'GET', cache: 'no-store', credentials: 'omit', mode: 'cors',
        signal: controller.signal
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      var data = unwrap(await response.json());
      var now = Date.now();
      var global = globalSettings(data);
      var settings = null;
      if (isGlobalActive(global, now)) {
        settings = {
          start: get(global, ['startAt', 'maintenanceStartAt', 'start', 'startsAt']),
          end: get(global, ['endAt', 'maintenanceEndAt', 'end', 'endsAt']),
          message: get(global, ['message', 'maintenanceMessage', 'notice', 'description'])
        };
      } else {
        settings = serviceSettings(findService(data, serviceId()), now);
      }
      if (settings) showMaintenance(settings, data);
    } catch (e) {
      console.warn('[BAINARI] メンテナンス情報の取得に失敗しました。ページ表示は継続します。', e);
    } finally {
      clearTimeout(timeout);
    }
  }
  function start() { checkOnce(); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }
})();