/* BAINARI 共通メンテナンス制御 v20261223-5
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
    var startAt=val(global,['startAt','maintenanceStartAt'])||val(service,['maintenanceStartAt','maintenanceStart','startAt'])||val(data,['maintenanceStartAt','startAt']);
    var endAt=val(global,['endAt','maintenanceEndAt'])||val(service,['maintenanceEndAt','maintenanceEnd','scheduledEndAt','endAt'])||val(data,['maintenanceEndAt','endAt']);
    document.title='メンテナンス中';
    var style=document.createElement('style');
    style.textContent='html,body{margin:0;min-height:100%;background:#f8f8f8;color:#333333;font-family:serif}body{min-height:100vh}#bainari-maintenance-center{text-align:center;padding:0 16px}#bainari-maintenance-center h2{font-size:1.5em;font-weight:bold;margin:0.83em 0}#bainari-maintenance-center p{line-height:1.6;margin:1em 0}';
    document.head.appendChild(style);
    document.body.setAttribute('bgcolor','#f8f8f8');
    document.body.setAttribute('text','#333333');
    var center=document.createElement('center');
    center.id='bainari-maintenance-center';
    for(var i=0;i<4;i++) center.appendChild(document.createElement('br'));
    safeText(center,'h2','ただいまメンテナンス中です');
    var p=document.createElement('p');
    p.appendChild(document.createTextNode('現在、システムメンテナンスを実施しております。'));
    p.appendChild(document.createElement('br'));
    p.appendChild(document.createTextNode('ご不便をおかけいたしますが、'));
    p.appendChild(document.createElement('br'));
    p.appendChild(document.createTextNode('しばらく経ってから再度アクセスしてください。'));
    if(startAt||endAt){
      p.appendChild(document.createElement('br'));
      p.appendChild(document.createElement('br'));
      p.appendChild(document.createTextNode('メンテナンス期間：'+(startAt?dateText(startAt):'')+(startAt&&endAt?' ～ ':'')+(endAt?dateText(endAt):(!startAt?'終了日時未定':''))));
    }
    center.appendChild(p);
    document.body.replaceChildren(center);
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