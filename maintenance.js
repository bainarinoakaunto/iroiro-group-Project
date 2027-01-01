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
    document.title = 'メンテナンスのお知らせ | iroiro';
    document.documentElement.style.cssText = 'min-height:100%;background:#a9e9e7;overflow-x:hidden;';
    document.body.innerHTML =
      '<main class="maintenance-page">' +
        '<div class="maintenance-topline" aria-hidden="true"></div>' +
        '<article class="maintenance-panel" aria-labelledby="maintenance-heading">' +
          '<header class="notice-header">' +
            '<span class="notice-kicker">IROIRO GROUP / INFORMATION</span>' +
            '<h1 id="maintenance-heading">システム停止のお知らせ</h1>' +
            '<p class="notice-lead">安全にご利用いただくため、iroiroの各ページを一時的に停止しています。</p>' +
          '</header>' +
          '<section class="notice-section">' +
            '<h2>停止の理由</h2>' +
            '<p>システムの不具合（脆弱性）に関する安全性確保のため、予防的措置として一時停止しています。現時点で、利用者の皆さまに安全にご利用いただける状態を確保することを優先し、公開を停止しています。</p>' +
          '</section>' +
          '<section class="notice-section">' +
            '<h2>対象となる範囲</h2>' +
            '<p>本対応の対象は、<strong>iroiro-group-Project内の全ページ</strong>です。一部のページだけではなく、同プロジェクト内のページを共通の案内画面に切り替えています。</p>' +
          '</section>' +
          '<section class="notice-section">' +
            '<h2>現在の対応について</h2>' +
            '<p>安全性への影響を確認し、必要な修正および再発防止に向けた確認を進めるため、ページの公開を一時的に見合わせています。安全性を確認できるまでは、通常のページ表示を再開しません。</p>' +
          '</section>' +
          '<section class="notice-section notice-schedule">' +
            '<h2>実施予定</h2>' +
            '<p class="notice-date"><span>予定</span><time>2027/1/1〜</time></p>' +
            '<p class="notice-small">終了日時は現時点で確定していません。確認状況に応じて案内を更新します。</p>' +
          '</section>' +
          '<section class="notice-section">' +
            '<h2>ご利用の皆さまへ</h2>' +
            '<p>停止中は、対象ページの閲覧や各機能をご利用いただけません。復旧までお待ちくださいますようお願いいたします。</p>' +
          '</section>' +
          '<footer class="notice-footer">' +
            '<p>ご不便とご迷惑をおかけしておりますことを、深くお詫び申し上げます。</p>' +
            '<p class="notice-signature">iroiro Group</p>' +
          '</footer>' +
        '</article>' +
        '<p class="notice-bottom">この画面は、iroiro-group-Projectのメンテナンスに関するお知らせです。</p>' +
      '</main>';
    document.body.setAttribute('bgcolor', '#a9e9e7');
    document.body.style.cssText = 'margin:0;min-height:100vh;background:#a9e9e7;color:#203329;font-family:Arial,"Noto Sans JP",sans-serif;line-height:1.8;overflow-x:hidden;';
    var style = document.createElement('style');
    style.textContent =
      '*{box-sizing:border-box;}' +
      'html{min-height:100%;scroll-behavior:smooth;}' +
      'body{margin:0;min-height:100vh;}' +
      '.maintenance-page{width:100%;min-height:100vh;padding:clamp(14px,3vw,34px);background:#a9e9e7;}' +
      '.maintenance-topline{height:7px;width:100%;margin:0 0 clamp(18px,3vw,30px);background:#08b9df;}' +
      '.maintenance-panel{width:100%;max-width:1120px;margin:0 auto;padding:clamp(22px,4vw,52px);background:#fff;border:2px solid #08b9df;border-radius:0;box-shadow:none;overflow-wrap:anywhere;}' +
      '.notice-header{padding:0 0 22px;border-bottom:1px solid #d6e9ec;}' +
      '.notice-kicker{display:inline-block;color:#078eae;font-size:12px;font-weight:700;letter-spacing:.12em;}' +
      '.notice-header h1{margin:10px 0 8px;color:#173b49;font-size:clamp(26px,4vw,40px);line-height:1.4;}' +
      '.notice-lead{margin:0;color:#38545d;font-size:clamp(15px,1.7vw,18px);}' +
      '.notice-section{padding:22px 0;border-bottom:1px solid #e1ecee;}' +
      '.notice-section h2{margin:0 0 10px;padding-left:12px;border-left:5px solid #08b9df;color:#087f9b;font-size:clamp(18px,2vw,22px);line-height:1.5;}' +
      '.notice-section p{margin:0;color:#293d43;font-size:clamp(15px,1.5vw,17px);line-height:2;}' +
      '.notice-section strong{color:#173b49;}' +
      '.notice-date{display:flex;align-items:center;gap:14px;flex-wrap:wrap;}' +
      '.notice-date span{display:inline-block;padding:3px 12px;border:1px solid #08b9df;color:#087f9b;font-size:14px;font-weight:700;}' +
      '.notice-date time{color:#173b49;font-size:clamp(20px,2.5vw,26px);font-weight:700;font-variant-numeric:tabular-nums;}' +
      '.notice-section .notice-small{margin-top:8px;color:#60777d;font-size:13px;}' +
      '.notice-footer{padding-top:24px;}' +
      '.notice-footer p{margin:0;color:#293d43;font-size:15px;line-height:1.9;}' +
      '.notice-footer .notice-signature{margin-top:14px;color:#087f9b;font-weight:700;text-align:right;}' +
      '.notice-bottom{max-width:1120px;margin:14px auto 0;color:#31565e;font-size:12px;text-align:center;}' +
      '@media(max-width:600px){.maintenance-page{padding:12px}.maintenance-topline{margin-bottom:16px}.maintenance-panel{padding:22px 18px}.notice-section{padding:18px 0}.notice-header{padding-bottom:18px}}';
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