/* BAINARI 共通メンテナンス制御 v20261223-3
 * 新形式: globalMaintenance / maintenanceScreens
 * 旧形式: services[].status, maintenanceStartAt, maintenanceEndAt, maintenanceMessage
 * 旧ページ属性: data-service-key / data-bainari-service-id / meta[name=bainari-service-id]
 */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var INTERVAL = 60000, TIMEOUT = 15000, busy = false, shown = false;

  function serviceId() {
    var s = document.currentScript;
    var v = s && (s.getAttribute('data-service-key') || s.getAttribute('data-bainari-service-id'));
    var m = document.querySelector('meta[name="bainari-service-id"]');
    if (!v && m) v = m.content;
    if (!v && document.documentElement) v = document.documentElement.getAttribute('data-bainari-service-id');
    if (!v && document.body) v = document.body.getAttribute('data-bainari-service-id');
    if (!v) {
      var all = document.querySelectorAll('script[data-bainari-service-id],script[data-service-key]');
      for (var i=0;i<all.length;i++) { v=all[i].getAttribute('data-bainari-service-id')||all[i].getAttribute('data-service-key'); if(v) break; }
    }
    return String(v || '').trim();
  }
  function val(o, keys) {
    for (var i=0;o&&i<keys.length;i++) if(o[keys[i]]!==undefined&&o[keys[i]]!==null&&String(o[keys[i]]).trim()!=='') return o[keys[i]];
    return '';
  }
  function date(v) { if(!v) return null; var d=new Date(v); return isNaN(d.getTime())?null:d; }
  function activeWindow(start,end,now) {
    var a=date(start), b=date(end);
    return (!a || now>=a.getTime()) && (!b || now<=b.getTime());
  }
  function dateText(v) {
    var d=date(v); return d ? d.getFullYear()+'年'+(d.getMonth()+1)+'月'+d.getDate()+'日' : String(v||'');
  }
  function findService(data,id) {
    var list=Array.isArray(data.services)?data.services:[];
    for(var i=0;i<list.length;i++) if(list[i]&&String(list[i].key||list[i].id||'').trim()===id) return list[i];
    return null;
  }
  function safeText(el,tag,text) { var n=document.createElement(tag); n.textContent=String(text||''); el.appendChild(n); return n; }
  function defaultScreen() {
    return {title:'メンテナンスのお知らせ',heading:'システムメンテナンスのお知らせ',
      body:'現在、システムメンテナンスを実施しております。',
      backgroundColor:'#713b43',backgroundImage:'https://bainarinoakaunto.github.io/web/labo.png',
      periodLabel:'上記の期間中、',footer:'利用者の皆様にはご不便をおかけいたしますが、ご理解とご協力をお願いいたします。',
      note:'※メンテナンスの状況により、終了予定時刻が前後する場合があります。'};
  }
  function render(service,data,global) {
    if(shown||!document.body) return;
    shown=true;
    var screens=Array.isArray(data.maintenanceScreens)?data.maintenanceScreens:[];
    var sid=String(global&&global.screenId||'');
    var screen=null;
    for(var i=0;i<screens.length;i++) if(screens[i]&&String(screens[i].id)===sid) {screen=screens[i];break;}
    screen=screen||screens[0]||defaultScreen();
    var title=val(screen,['title'])||'メンテナンスのお知らせ';
    var heading=val(screen,['heading'])||'システムメンテナンスのお知らせ';
    var body=val(global,['message','maintenanceMessage'])||val(service,['maintenanceMessage','message','notice'])||val(screen,['body'])||'現在、システムメンテナンスを実施しております。';
    var start=val(global,['startAt','maintenanceStartAt'])||val(service,['maintenanceStartAt','maintenanceStart','startAt'])||val(data,['maintenanceStartAt','startAt']);
    var end=val(global,['endAt','maintenanceEndAt'])||val(service,['maintenanceEndAt','maintenanceEnd','scheduledEndAt','endAt'])||val(data,['maintenanceEndAt','endAt']);
    document.title=title+' | BAINARI';
    var style=document.createElement('style');
    style.textContent='*{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:"Yu Gothic","Meiryo",sans-serif;color:#111}body{min-height:100vh;background-color:'+(val(screen,['backgroundColor'])||'#713b43')+';background-image:url("'+(val(screen,['backgroundImage'])||'https://bainarinoakaunto.github.io/web/labo.png')+'");background-size:cover;background-position:center;background-repeat:no-repeat;background-attachment:fixed}#bainari-maintenance-hero{height:38vh;min-height:240px;display:flex;justify-content:center;align-items:center;background:rgba(205,170,170,.35);backdrop-filter:blur(30px);-webkit-backdrop-filter:blur(30px)}#bainari-maintenance-wrap{padding:44px 5%;background:rgba(90,32,42,.25);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px)}#bainari-maintenance-notice{width:100%;max-width:1000px;margin:0 auto;padding:45px 50px;background:rgba(255,255,255,.94);line-height:2}#bainari-maintenance-notice h1,#bainari-maintenance-notice h2{text-align:center;line-height:1.8}#bainari-maintenance-notice h1{margin:0 0 8px;font-size:24px;font-weight:600}#bainari-maintenance-notice h2{margin:0 0 35px;font-size:24px;font-weight:500}#bainari-maintenance-notice p{margin:0;font-size:19px;line-height:2.2;overflow-wrap:anywhere}#bainari-maintenance-period{display:block;width:fit-content;max-width:100%;margin:10px auto 18px;padding:8px 18px;border:1px solid rgba(90,32,42,.35);background:rgba(255,255,255,.65);text-align:center;font-size:16px;line-height:1.8}@media(max-width:600px){body{background-attachment:scroll}#bainari-maintenance-notice{padding:80px 7%}#bainari-maintenance-notice h1,#bainari-maintenance-notice h2{font-size:22px}#bainari-maintenance-notice h2{margin-bottom:32px}#bainari-maintenance-notice p{font-size:19px}#bainari-maintenance-period{font-size:15px}}@media(min-width:601px){#bainari-maintenance-wrap{padding:44px 24px}#bainari-maintenance-notice h1,#bainari-maintenance-notice h2{font-size:19px}#bainari-maintenance-notice p{font-size:14px;text-align:center}}';
    document.head.appendChild(style);
    var hero=document.createElement('header');hero.id='bainari-maintenance-hero';
    var wrap=document.createElement('main');wrap.id='bainari-maintenance-wrap';
    var box=document.createElement('section');box.id='bainari-maintenance-notice';
    safeText(box,'h1','ただいまメンテナンス中です');safeText(box,'h2',heading);
    safeText(box,'p',body);
    if(start||end){safeText(box,'p',val(screen,['periodLabel'])||'上記の期間中、');var p=safeText(box,'div',(start?dateText(start):'')+(start&&end?' ～ ':'')+(end?dateText(end):(!start?'終了日時未定':'')));p.id='bainari-maintenance-period';}
    safeText(box,'p','対象のサービス・ホームページをご利用いただけません。');
    safeText(box,'p',val(screen,['footer'])||'利用者の皆様にはご不便をおかけいたしますが、ご理解とご協力をお願いいたします。');
    safeText(box,'p',val(screen,['note'])||'※メンテナンスの状況により、終了予定時刻が前後する場合があります。');
    wrap.appendChild(box);document.body.replaceChildren(hero,wrap);
  }
  function restore(){if(shown) location.reload();}
  async function check(){
    if(busy)return;busy=true;var ctl=new AbortController();var timer=setTimeout(function(){ctl.abort();},TIMEOUT);
    try{
      var u=new URL(API);u.searchParams.set('_',String(Date.now()));
      var r=await fetch(u.toString(),{method:'GET',cache:'no-store',credentials:'omit',mode:'cors',signal:ctl.signal});
      if(!r.ok)throw new Error('HTTP '+r.status);
      var data=await r.json();if(!data)throw new Error('中央データが空です');
      var id=serviceId(), service=id?findService(data,id):null, g=data.globalMaintenance||data.global_maintenance||{};
      var now=Date.now(), globalEnabled=(g.enabled===true||g.enabled==='true'||g.active===true);
      var globalStart=val(g,['startAt','maintenanceStartAt','start']),globalEnd=val(g,['endAt','maintenanceEndAt','end']);
      var globalActive=globalEnabled&&activeWindow(globalStart,globalEnd,now);
      var status=String(service&&service.status||'').trim();
      var oldStart=val(service,['maintenanceStartAt','maintenanceStart','startAt']);
      var oldEnd=val(service,['maintenanceEndAt','maintenanceEnd','scheduledEndAt','endAt']);
      var legacyActive=!!service&&(status==='メンテナンス中'||status==='maintenance'||status==='maintenance_mode')&&activeWindow(oldStart,oldEnd,now);
      if(globalActive||legacyActive) render(service||{},data,globalActive?g:null);
      else if(shown) restore();
    }catch(e){console.warn('[BAINARI] メンテナンス状況を確認できませんでした。',e);}
    finally{clearTimeout(timer);busy=false;}
  }
  function start(){check();setInterval(check,INTERVAL);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();