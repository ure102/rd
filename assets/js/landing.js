import {db} from './firebase.js';
import {collection,doc,getDoc,getDocs,addDoc,query,where,serverTimestamp} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';
import {$,escapeHtml,waLink,money} from './common.js';

const slug=new URLSearchParams(location.search).get('r');
const grid=$('#services'),status=$('#landingStatus');
let reseller=null,services=[],selectedService=null;
const infoModal=$('#infoModal'),requestModal=$('#requestModal');
const clean=(s)=>String(s||'').trim();
function showNotice(text,type=''){status.textContent=text;status.className=`notice ${type}`;status.classList.remove('hidden');}
function priceMarkup(s){
 const regular=Number(s.publicPrice||0),promo=Number(s.promoPrice||0);
 if(promo>0&&(regular===0||promo<regular))return `<div class="public-price">${regular>promo?`<del>${money(regular)}</del>`:''}<strong>${money(promo)}</strong><small>Precio promo</small></div>`;
 return `<div class="public-price"><strong>${regular>0?money(regular):'Consultar'}</strong></div>`;
}
function card(s){
 const img=s.imageUrl?`<img src="${escapeHtml(s.imageUrl)}" alt="${escapeHtml(s.name)}" loading="lazy">`:`<div class="service-placeholder"><span>✦</span></div>`;
 const ribbon=s.ribbonText?`<div class="service-ribbon"><span>✦</span>${escapeHtml(s.ribbonText)}</div>`:'';
 const demo=s.allowDemo===true?`<span class="demo-flag">Demo gratis</span>`:'';
 return `<article class="public-service-card" data-card="${s.id}"><div class="public-card-media">${img}${demo}</div><div class="public-card-content">${ribbon}<span class="tag">${escapeHtml(s.category||'Servicio digital')}</span><h3>${escapeHtml(s.name)}</h3><p>${escapeHtml(s.shortDescription||s.description||'Conocé las características de este servicio.')}</p>${priceMarkup(s)}<div class="public-card-actions"><button class="btn btn-quiet" data-info="${s.id}">Más info</button><button class="btn btn-primary" data-ask="${s.id}">Consultar</button></div>${s.allowDemo===true?`<button class="demo-link" data-demo="${s.id}">Solicitar demo gratis</button>`:''}</div></article>`;
}
async function init(){
 if(!slug){showNotice('Este enlace no corresponde a una landing individual. Solicitá el enlace de tu vendedor.','error');return;}
 const snap=await getDocs(query(collection(db,'resellerPublic'),where('slug','==',slug),where('active','==',true)));
 if(snap.empty){showNotice('Esta página no está disponible.','error');return;}
 reseller={id:snap.docs[0].id,...snap.docs[0].data()};
 $('#sellerName').textContent=reseller.name||'Asesor digital';
 const hi=waLink(reseller.whatsapp,`Hola ${reseller.name||''}, quiero información sobre los servicios disponibles.`);
 ['#generalWhatsapp','#heroWhatsapp','#floatWhatsapp'].forEach(sel=>{const el=$(sel);if(el)el.href=hi;});
 const hs=$('#heroSeller');if(hs)hs.textContent=reseller.name||'Asesor digital';
 document.body.classList.add('has-seller');
 const promoSnap=await getDocs(collection(db,'publicCampaigns',reseller.id,'items'));const promos=promoSnap.docs.map(d=>({id:d.id,...d.data()})).filter(p=>p.published!==false);if(promos.length){$('#landingCampaigns').innerHTML=promos.map(p=>`<article class="landing-promo">${p.imageUrl?`<img src="${escapeHtml(p.imageUrl)}" alt="${escapeHtml(p.title||'Promoción')}">`:''}<div><span class="eyebrow">Promoción</span><h2>${escapeHtml(p.title||'Oferta especial')}</h2><p>${escapeHtml(p.message||'')}</p></div></article>`).join('');$('#landingCampaigns').classList.remove('hidden');}
 const servicesSnap=await getDocs(query(collection(db,'services'),where('active','==',true)));
 services=servicesSnap.docs.map(d=>({id:d.id,...d.data()}));
 $('#catalogCount').textContent=`${services.length} ${services.length===1?'servicio':'servicios'}`;
 if(!services.length){grid.innerHTML='<div class="catalog-empty">Estamos preparando el catálogo. Volvé a consultar pronto.</div>';return;}
 grid.innerHTML=services.map(card).join('');
 grid.querySelectorAll('[data-info]').forEach(b=>b.addEventListener('click',()=>openInfo(b.dataset.info)));
 grid.querySelectorAll('[data-ask]').forEach(b=>b.addEventListener('click',()=>openRequest(b.dataset.ask,'paid')));
 grid.querySelectorAll('[data-demo]').forEach(b=>b.addEventListener('click',()=>openRequest(b.dataset.demo,'demo')));
 $('#infoAsk').addEventListener('click',()=>{const id=selectedService?.id;closeInfo();if(id)openRequest(id,'paid');});
 $('#infoDemo').addEventListener('click',()=>{const id=selectedService?.id;closeInfo();if(id)openRequest(id,'demo');});
}
function openInfo(id){
 selectedService=services.find(s=>s.id===id);if(!selectedService)return;
 const s=selectedService;
 $('#infoImage').innerHTML=s.imageUrl?`<img src="${escapeHtml(s.imageUrl)}" alt="${escapeHtml(s.name)}">`:'<div class="service-placeholder large">✦</div>';
 $('#infoCategory').textContent=s.category||'Servicio digital';$('#infoTitle').textContent=s.name;
 $('#infoRibbon').textContent=s.ribbonText||'';$('#infoRibbon').classList.toggle('hidden',!s.ribbonText);
 $('#infoDescription').textContent=s.details||s.description||'Consultá con tu asesor para conocer más detalles.';
 $('#infoDetails').innerHTML=(Array.isArray(s.features)?s.features:[]).map(x=>`<div>✓ ${escapeHtml(x)}</div>`).join('');
 $('#infoPrice').innerHTML=priceMarkup(s);
 $('#infoDemo').classList.toggle('hidden',s.allowDemo!==true);
 infoModal.classList.remove('hidden');
}
function closeInfo(){infoModal.classList.add('hidden');}
function openRequest(id,type='paid'){
 selectedService=services.find(s=>s.id===id);if(!selectedService)return;
 $('#requestTitle').textContent=type==='demo'?'Solicitar demo gratis':'Consultar este servicio';
 $('#requestServiceLabel').textContent=selectedService.name;
 $('#demoChoice').classList.toggle('hidden',selectedService.allowDemo!==true);
 const radio=document.querySelector(`input[name="requestType"][value="${type}"]`);if(radio)radio.checked=true;
 $('#leadForm').reset();if(type==='demo'&&selectedService.allowDemo===true)document.querySelector('input[name="requestType"][value="demo"]').checked=true;
 $('#leadMessage').classList.add('hidden');requestModal.classList.remove('hidden');
}
function closeRequest(){requestModal.classList.add('hidden');}
document.querySelectorAll('[data-close-info]').forEach(b=>b.addEventListener('click',closeInfo));
document.querySelectorAll('[data-close-request]').forEach(b=>b.addEventListener('click',closeRequest));
[infoModal,requestModal].forEach(m=>m.addEventListener('click',e=>{if(e.target===m)m.classList.add('hidden');}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeInfo();closeRequest();}});

$('#leadForm').addEventListener('submit',async e=>{
 e.preventDefault();if(!selectedService||!reseller)return;
 const name=clean($('#leadName').value),phone=clean($('#leadPhone').value);
 const type=document.querySelector('input[name="requestType"]:checked')?.value||'paid';
 if(type==='demo'&&selectedService.allowDemo!==true){$('#leadMessage').textContent='Este servicio no tiene demos habilitadas.';$('#leadMessage').classList.remove('hidden');return;}
 const btn=$('#submitLead');btn.disabled=true;btn.textContent='Registrando…';
 try{
  const price=Number(selectedService.promoPrice>0?selectedService.promoPrice:selectedService.publicPrice||0);
  const leadRef=await addDoc(collection(db,'leads'),{
   resellerId:reseller.id,resellerSlug:slug,serviceId:selectedService.id,serviceName:selectedService.name,
   customerName:name,customerPhone:phone,type,priceQuoted:type==='demo'?0:price,recommendedPrice:type==='demo'?0:price,
   status:'new',source:'individual_landing',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),adminRequestCount:0
  });
  const id=leadRef.id;
  const msg=`Hola ${reseller.name||''}, quiero ${type==='demo'?'solicitar una DEMO GRATUITA':'consultar / contratar'} este servicio.\n\nServicio: ${selectedService.name}\nNombre: ${name}\nWhatsApp: ${phone}\nSolicitud: ${id}\nModalidad: ${type==='demo'?'Demo sin cargo':'Consulta / venta'}\nPrecio publicado: ${type==='demo'?'Sin cargo':money(price)}\n\nQuedo atento/a.`;
  closeRequest();
  $('#handoffService').textContent=selectedService.name;
  $('#handoffRequestId').textContent=id;
  $('#continueWhatsapp').href=waLink(reseller.whatsapp,msg);
  $('#handoffModal').classList.remove('hidden');
 }catch(err){
  console.error(err);$('#leadMessage').textContent='No se pudo registrar la solicitud. Intentá nuevamente.';$('#leadMessage').classList.remove('hidden');
 }finally{btn.disabled=false;btn.textContent='Enviar consulta';}
});

$('#closeHandoff').addEventListener('click',()=>$('#handoffModal').classList.add('hidden'));
$('#handoffModal').addEventListener('click',e=>{if(e.target===$('#handoffModal'))$('#handoffModal').classList.add('hidden');});

init().catch(e=>{console.error(e);showNotice('No se pudo cargar el catálogo. Intentá nuevamente más tarde.','error');});
