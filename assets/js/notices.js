(()=>{
const db=window.hyraDb,track=document.getElementById('noticeTrack');if(!track)return;
const wrap=document.getElementById('customerNotices'),dots=document.getElementById('noticeDots');let items=[],index=0,timer=null,hideTimer=null,paused=false,finished=false,touching=false;
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function load(){try{let {data,error}=await db.from('store_settings').select('setting_value').eq('setting_key','customer_notices').maybeSingle();if(error)throw error;items=Array.isArray(data?.setting_value)?data.setting_value:[];}catch(e){console.warn('Notifikasi Supabase tidak tersedia',e);items=[];}start();}
function render(){track.innerHTML=items.map((n,i)=>`<article class="g-notice-card ${i?'tone-cream':''} ${i===index?'is-active':''}" aria-hidden="${i!==index}"><small>${esc((n.kicker&&n.kicker.toUpperCase().includes('HYRASTORE')?'KABAR DARI DAPUR HYRA':(n.kicker||'KABAR DARI DAPUR HYRA')))}</small><h2>${esc(n.title||'Informasi pelanggan')}</h2><p>${esc(n.body)}</p></article>`).join('');dots.innerHTML=items.map((_,i)=>`<button type="button" class="${i===index?'active':''}" aria-label="Info ${i+1}" data-dot="${i}"></button>`).join('');dots.querySelectorAll('button').forEach(b=>b.addEventListener('click',()=>{index=+b.dataset.dot;show();schedule(5000)}));}
function show(){track.querySelectorAll('.g-notice-card').forEach((c,i)=>{c.classList.toggle('is-active',i===index);c.setAttribute('aria-hidden',i!==index)});dots.querySelectorAll('button').forEach((b,i)=>b.classList.toggle('active',i===index));}
function clear(){clearTimeout(timer);clearTimeout(hideTimer)}
function fade(){wrap.classList.add('is-ending');hideTimer=setTimeout(()=>wrap.classList.add('is-hidden'),650)}
function schedule(ms){clear();if(paused||touching||finished)return;timer=setTimeout(()=>{if(index<items.length-1){index++;show();schedule(7000)}else{finished=true;fade()}},ms)}
function start(){clear();if(!items.length){wrap.classList.add('is-hidden');return;}index=0;finished=false;wrap.classList.remove('is-hidden','is-ending');render();schedule(7000);}
function pause(){touching=true;clear();wrap.classList.add('is-paused')}
function resume(){if(!touching)return;touching=false;wrap.classList.remove('is-paused');if(!finished)schedule(5000)}
['touchstart','pointerdown','mouseenter','focusin'].forEach(ev=>wrap.addEventListener(ev,pause,{passive:true}));
['touchend','touchcancel','pointerup','pointercancel','mouseleave','focusout'].forEach(ev=>wrap.addEventListener(ev,resume,{passive:true}));
window.addEventListener('storage',e=>{if(e.key==='hyra_notice_refresh')load()});
load();
})();
