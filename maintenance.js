/* BAINARI 共通メンテナンス制御 v20261224-1
 * GET JSON: {schemaVersion:2,globalMaintenance:{enabled,startAt,endAt},services:[{key,maintenanceEnabled,maintenanceStartAt,maintenanceEndAt}]}
 * 旧JSON（status:'メンテナンス中'）も読み取り可能。
 */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbwOJATEtUjlnDH0ufn1ypC4NJwjCtcmFlDanMp5Qwgg2Cc4aY9g8n3Si_oLkUVErP5QaA/exec';
  var INTERVAL = 30000, TIMEOUT = 12000, busy = false, shown = false, timerId = null;
  function serviceId() {
    var v = '', current = document.currentScript;
    if (current) v = current.getAttribute('data-bainari-service-id') || current.getAttribute('data-service-key') || '';
    if (!v) { var nodes=document.querySelectorAll('script[data-bainari-service-id],script[data-service-key]'); for(var i=0;i<nodes.length;i++){v=nodes[i].getAttribute('data-bainari-service-id')||nodes[i].getAttribute('data-service-key')||'';if(v)break;} }
    if (!v) { var meta=document.querySelector('meta[name="bainari-service-id"],meta[name="data-service-key"]');if(meta)v=meta.getAttribute('content')||''; }
    if (!v && document.documentElement) v=document.documentElement.getAttribute('data-bainari-service-id')||'';
    if (!v && document.body) v=document.body.getAttribute('data-bainari-service-id')||'';
    return String(v||'').trim();
  }
  function get(o,names){for(var i=0;o&&i<names.length;i++)if(Object.prototype.hasOwnProperty.call(o,names[i])&&o[names[i]]!==null&&String(o[names[i]]).trim()!=='')return o[names[i]];return '';}
  function enabled(v){return v===true||v===1||String(v).toLowerCase()==='true'||String(v)==='1'||String(v)==='有効';}
  function parseDate(v){if(!v)return null;if(typeof v==='number')return v<1000000000000?v*1000:v;var s=String(v).trim(),d=new Date(s);if(!isNaN(d.getTime()))return d.getTime();d=new Date(s.replace(/年|月/g,'/').replace(/日/g,''));return isNaN(d.getTime())?null:d.getTime();}
  function activeWindow(start,end,now){var a=parseDate(start),b=parseDate(end);return(a===null||now>=a)&&(b===null||now<=b);}
  function unwrap(raw){var d=raw;for(var i=0;i<3&&d&&typeof d==='object';i++){if(Array.isArray(d.services)||d.globalMaintenance||d.global_maintenance)break;if(d.data&&typeof d.data==='object')d=d.data;else if(d.payload&&typeof d.payload==='object')d=d.payload;else if(d.result&&typeof d.result==='object')d=d.result;else break;}return d||{};}
  function findService(data,id){if(!id)return null;var list=Array.isArray(data.services)?data.services:(Array.isArray(data.serviceList)?data.serviceList:[]);for(var i=0;i<list.length;i++)if(String(get(list[i],['key','id','serviceId','serviceKey'])).trim()===id)return list[i];if(data.service&&typeof data.service==='object'&&String(get(data.service,['key','id','serviceId','serviceKey'])).trim()===id)return data.service;return null;}
  function config(data){var g=get(data,['globalMaintenance','global_maintenance','global']);if(g&&typeof g==='object')return g;if(enabled(g))return{enabled:true};if(data.maintenance&&typeof data.maintenance==='object')return data.maintenance;return{};}
  function globalActive(g,now){var on=Object.prototype.hasOwnProperty.call(g,'enabled')?enabled(g.enabled):enabled(get(g,['active','isActive','maintenanceEnabled']));return on&&activeWindow(get(g,['startAt','maintenanceStartAt','start','startsAt']),get(g,['endAt','maintenanceEndAt','end','endsAt']),now);}
  function serviceActive(s,now){if(!s)return false;var m=s.maintenance,on;if(Object.prototype.hasOwnProperty.call(s,'maintenanceEnabled'))on=enabled(s.maintenanceEnabled);else if(m&&typeof m==='object'&&Object.prototype.hasOwnProperty.call(m,'enabled'))on=enabled(m.enabled);else if(m&&typeof m==='object')on=enabled(get(m,['active','isActive']));else if(m!==undefined&&m!==null&&m!=='')on=enabled(m);else{var status=String(s.status||s.state||'').trim().toLowerCase();on=status==='メンテナンス中'||status==='maintenance'||status==='maintenance_mode';}if(!on)return false;var start=get(s,['maintenanceStartAt','maintenanceStart','startAt'])||get(m,['startAt','start','maintenanceStartAt']);var end=get(s,['maintenanceEndAt','maintenanceEnd','scheduledEndAt','endAt'])||get(m,['endAt','end','maintenanceEndAt']);return activeWindow(start,end,now);}
  function render(){if(shown||!document.body)return;shown=true;document.title='メンテナンス中';document.body.innerHTML='<center><br><br><br><br><h2>ただいまメンテナンス中です</h2><p>現在、システムメンテナンスを実施しております。<br>ご不便をおかけいたしますが、<br>しばらく経ってから再度アクセスしてください。</p></center>';document.body.setAttribute('bgcolor','#f8f8f8');document.body.setAttribute('text','#333333');document.documentElement.style.background='#f8f8f8';document.body.style.background='#f8f8f8';document.body.style.color='#333333';}
  function restore(){if(shown)location.reload();}
  async function check(){if(busy)return;busy=true;var controller=new AbortController(),timeout=setTimeout(function(){controller.abort();},TIMEOUT);try{var url=API+(API.indexOf('?')<0?'?':'&')+'_='+Date.now();var response=await fetch(url,{method:'GET',cache:'no-store',credentials:'omit',mode:'cors',signal:controller.signal});if(!response.ok)throw new Error('HTTP '+response.status);var data=unwrap(await response.json()),now=Date.now(),id=serviceId();if(!id){if(shown)restore();return;}var s=findService(data,id);if(serviceActive(s,now))render();else if(shown)restore();}catch(e){console.warn('[BAINARI] メンテナンス情報を取得できませんでした。',e);}finally{clearTimeout(timeout);busy=false;}}
  function start(){check();if(timerId)clearInterval(timerId);timerId=setInterval(check,INTERVAL);}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();