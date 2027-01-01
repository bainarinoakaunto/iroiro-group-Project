/* BAINARI 共通メンテナンス制御 v20261225-4
 * ページアクセス時に1回だけ中央JSONを取得。定期取得・ページ再読み込みは行わない。
 * 新旧JSON両対応。旧来のシンプルな中央配置画面に戻し、予定時刻のみ表示。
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
  function showMaintenance(settings) {
    if (!document.body) return;
    var message = settings.message || 'システムの安全性を確保するため、予防的措置として一時的にサービスを停止しています。現在、システムの点検および安全性の確認を行っております。';
    var started = settings.start === '2027-01-01T15:00:00+09:00' ? '2027/1/1〜' : (dateText(settings.start) || '開始日時を確認中');
    document.title = 'メンテナンス中';
    document.documentElement.style.cssText = 'min-height:100%;background:#f8f8f8;';
    document.body.innerHTML =
      '<main class="maintenance-page">' +
        '<section class="maintenance-panel" aria-labelledby="maintenance-heading">' +
          '<p class="maintenance-eyebrow">SYSTEM MAINTENANCE</p>' +
          '<h1 id="maintenance-heading">ただいまメンテナンス中です</h1>' +
          '<p class="maintenance-intro">安全性確保のため、予防的措置として停止しています。</p>' +
          '<div class="maintenance-copy">' +
            '<p>' + esc(message).replace(/\\n/g, '<br>') + '</p>' +
          '</div>' +
          '<div class="maintenance-date">' +
            '<span class="maintenance-date-label">メンテナンス開始日</span>' +
            '<time>' + esc(started) + '</time>' +
          '</div>' +
          '<p class="maintenance-footer">確認が完了するまで、しばらくお待ちください。</p>' +
        '</section>' +
      '</main>';
    document.body.setAttribute('bgcolor', '#f8f8f8');
    document.body.style.cssText = 'margin:0;min-height:100vh;background:#f8f8f8;color:#30343a;';
    var style = document.createElement('style');
    style.textContent =
      '*{box-sizing:border-box;}' +
      '.maintenance-page{min-height:100vh;width:100%;display:flex;align-items:center;justify-content:center;padding:64px 24px 80px;background:#f8f8f8;color:#30343a;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;}' +
      '.maintenance-panel{width:100%;max-width:660px;margin:0 auto;text-align:center;}' +
      '.maintenance-eyebrow{display:inline-block;margin:0 0 25px;padding:6px 12px;border-radius:3px;background:#e8f1f3;color:#426b78;font-size:11px;font-weight:650;letter-spacing:.19em;}' +
      '.maintenance-panel h1{margin:0;color:#26343a;font-size:clamp(24px,4vw,31px);font-weight:650;letter-spacing:.025em;line-height:1.55;}' +
      '.maintenance-intro{margin:17px 0 0;color:#52717a;font-size:16px;line-height:1.9;}' +
      '.maintenance-copy{max-width:570px;margin:42px auto 0;padding:0 8px;}' +
      '.maintenance-copy p{margin:0;color:#41474e;font-size:15px;line-height:2.15;overflow-wrap:anywhere;}' +
      '.maintenance-date{display:flex;flex-direction:column;align-items:center;gap:8px;margin:38px auto 0;padding:19px 12px 18px;border:1px solid #d7e5e8;border-left:3px solid #6c9aa5;border-radius:4px;background:#f0f6f7;}' +
      '.maintenance-date-label{color:#607d85;font-size:12px;letter-spacing:.04em;}' +
      '.maintenance-date time{color:#294b55;font-size:15px;font-weight:650;font-variant-numeric:tabular-nums;}' +
      '.maintenance-footer{margin:29px 0 0;color:#747b83;font-size:13px;line-height:1.9;}' +
      '@media(max-width:600px){.maintenance-page{align-items:flex-start;padding:18vh 23px 48px;font-family:"Hiragino Mincho ProN","Yu Mincho",YuMincho,"Noto Serif JP",serif;}.maintenance-eyebrow{margin-bottom:22px;font-family:system-ui,sans-serif;font-size:10px;}.maintenance-panel h1{font-size:22px;line-height:1.7;}.maintenance-intro{margin-top:14px;font-size:14px;}.maintenance-copy{margin-top:34px;padding:0 2px;}.maintenance-copy p{font-size:14px;line-height:2.15;}.maintenance-date{margin-top:32px;padding:16px 8px;}.maintenance-date-label{font-size:12px;}.maintenance-date time{font-size:14px;}.maintenance-footer{margin-top:24px;font-size:12px;}}';
    document.head.appendChild(style);
  }
  async function checkOnce() {
    // 2027-01-01 緊急停止：不具合・脆弱性の疑いが確認されたため、点検完了まで強制停止
    showMaintenance({
      start: '2027-01-01T15:00:00+09:00',
      end: '',
      message: 'システムの安全性を確保するため、予防的措置として一時的にサービスを停止しています。\n現在、システムの点検および安全性の確認を行っております。\nご不便をおかけいたしますが、確認が完了するまでしばらくお待ちください。'
    });
    return;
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
      if (settings) showMaintenance(settings);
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