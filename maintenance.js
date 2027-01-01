/* BAINARI 共通メンテナンス制御 v20270101-1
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
    document.title = 'システム停止のお知らせ | iroiro';
    document.documentElement.style.cssText = 'min-height:100%;background:#a9e9e7;overflow-x:hidden;';
    document.body.innerHTML =
      '<main class="maintenance-page">' +
        '<div class="maintenance-topline" aria-hidden="true"></div>' +
        '<article class="maintenance-panel" aria-labelledby="maintenance-heading">' +
          '<span class="notice-kicker">IROIRO GROUP / INFORMATION</span>' +
          '<h1 id="maintenance-heading">システム停止のお知らせ</h1>' +
          '<p class="notice-lead">現在、iroiroの各ページを一時的に停止しています。</p>' +
          '<div class="notice-rule"></div>' +
          '<p>今回の停止は、システムの安全性を確保するための<strong>予防的措置</strong>です。現時点で脆弱性による被害が確認されたという告知ではなく、今後も安心してご利用いただけるよう、念のため公開を見合わせています。</p>' +
          '<p>対象は、iroiro-group-Project内の全ページです。現在、システムの状態や安全性について確認を行っており、必要に応じた対応を進めています。確認が完了し、安全に利用できる状態と判断できるまで、通常のページや各機能はご利用いただけません。</p>' +
          '<p class="notice-date"><span>予定</span><time>2027/1/1〜</time></p>' +
          '<p>終了日時はまだ確定していません。再開時期については、確認状況を踏まえて改めてお知らせします。</p>' +
          '<p class="notice-apology">ご不便とご迷惑をおかけしておりますことを、深くお詫び申し上げます。</p>' +
          '<p class="notice-signature">iroiro Group</p>' +
        '</article>' +
      '</main>';
    document.body.setAttribute('bgcolor', '#a9e9e7');
    document.body.style.cssText = 'margin:0;min-height:100vh;background:#a9e9e7;color:#203329;font-family:Arial,"Noto Sans JP",sans-serif;line-height:1.8;overflow-x:hidden;';
    var style = document.createElement('style');
    style.textContent =
      '*{box-sizing:border-box}html{min-height:100%;scroll-behavior:smooth}body{margin:0;min-height:100vh}' +
      '.maintenance-page{width:100%;min-height:100vh;padding:clamp(12px,2.5vw,26px);background:#a9e9e7}' +
      '.maintenance-topline{height:6px;width:100%;margin:0 0 18px;background:#08b9df}' +
      '.maintenance-panel{width:100%;max-width:780px;margin:0 auto;padding:clamp(20px,3vw,30px);background:#fff;border:2px solid #08b9df;border-radius:0;box-shadow:none;overflow-wrap:anywhere}' +
      '.notice-kicker{color:#078eae;font-size:11px;font-weight:700;letter-spacing:.1em}' +
      '.maintenance-panel h1{margin:7px 0 5px;color:#173b49;font-size:clamp(22px,3vw,30px);line-height:1.4}' +
      '.notice-lead{margin:0;color:#38545d;font-size:15px}' +
      '.notice-rule{height:1px;margin:16px 0;background:#d6e9ec}' +
      '.maintenance-panel>p{margin:0 0 15px;color:#293d43;font-size:15px;line-height:1.9}' +
      '.maintenance-panel strong{color:#087f9b}' +
      '.maintenance-panel .notice-date{display:flex;align-items:center;gap:12px;margin:18px 0 12px}' +
      '.notice-date span{padding:2px 10px;border:1px solid #08b9df;color:#087f9b;font-size:13px;font-weight:700}' +
      '.notice-date time{color:#173b49;font-size:19px;font-weight:700;font-variant-numeric:tabular-nums}' +
      '.maintenance-panel .notice-apology{margin-top:20px;margin-bottom:4px;padding-top:15px;border-top:1px solid #e1ecee}' +
      '.maintenance-panel .notice-signature{margin:8px 0 0;color:#087f9b;font-weight:700;text-align:right}' +
      '@media(max-width:600px){.maintenance-page{padding:10px}.maintenance-topline{margin-bottom:12px}.maintenance-panel{padding:18px 16px}.maintenance-panel>p{font-size:14px;line-height:1.85}}';
    document.head.appendChild(style);
  }
  async function checkOnce() {
    // iroiro本体のページだけを対象にする。独立サービス・作品ページは通常表示。
    var id = serviceId();
    // iroiro-group-Project 内の全ページを対象にする。
    // 現在のページID（iroiroPage001〜iroiroPage054）を共通画面へ統一。
    // 欠番の iroiroPage023 はページが存在しないため対象外。
    if (!/^iroiroPage\d{3}$/.test(id) && id !== 'iroiro') return;
    // 2027-01-01 予防的措置として、点検完了まで一時停止
    showMaintenance({
      start: '2027-01-01T15:00:00+09:00',
      end: '',
      message: 'システムの不具合（脆弱性）に関する安全性確保の予防的措置として、iroiroの全ページを一時的に停止しています。\nご不便とご迷惑をおかけしておりますことを、深くお詫び申し上げます。'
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