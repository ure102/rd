import {auth,getProfile,signOut} from './auth.js';
import {db} from './firebase.js';
import {$,money,escapeHtml,showMessage} from './common.js';
import {uploadImage} from './upload-client.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {collection,getDocs,doc,updateDoc,addDoc,setDoc,writeBatch,serverTimestamp,getDoc,onSnapshot,deleteDoc} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

const viewNames={dashboard:'Resumen general',solicitudes:'Solicitudes',consultas:'Consultas',revendedores:'Revendedores',servicios:'Servicios',contabilidad:'Contabilidad',campanas:'Campañas'};
let currentData={orders:[],users:[],services:[],leads:[],resellerPublic:[],attempts:[],serviceFinance:[],serviceTerms:[],campaigns:[],campaignResponses:[]};
function showView(name){if(!viewNames[name])return;document.querySelectorAll('.app-view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));document.querySelectorAll('.app-nav [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('#currentSection').textContent=viewNames[name];history.replaceState(null,'',`#${name}`);window.scrollTo({top:0,behavior:'smooth'});}
document.querySelectorAll('.app-nav [data-view], [data-goto]').forEach(el=>el.addEventListener('click',()=>showView(el.dataset.view||el.dataset.goto)));
$('#logout').addEventListener('click',()=>signOut(auth).then(()=>location.href='login.html'));
onAuthStateChanged(auth,async u=>{
 if(!u){location.href='login.html';return;}
 try{const p=await getProfile(u.uid);if(!p||p.role!=='master'||p.status!=='active'){await signOut(auth);location.href='login.html';return;}
 $('#masterName').textContent=p.name||'Administrador';$('#todayLabel').textContent=new Intl.DateTimeFormat('es-AR',{dateStyle:'full'}).format(new Date());
 const hash=location.hash.replace('#','');showView(viewNames[hash]?hash:'dashboard');await load();watchLive();await loadSettings();
 }catch(e){console.error(e);alert('No se pudieron cargar los datos: '+e.message);}
});
async function load(){
 const [ordersSnap,usersSnap,servicesSnap,leadsSnap,resellerPublicSnap,attemptsSnap,financeSnap,termsSnap,campaignsSnap,responsesSnap]=await Promise.all([
  getDocs(collection(db,'orders')),getDocs(collection(db,'users')),getDocs(collection(db,'services')),
  getDocs(collection(db,'leads')),getDocs(collection(db,'resellerPublic')),getDocs(collection(db,'leadAttempts')),getDocs(collection(db,'serviceFinance')),getDocs(collection(db,'serviceTerms')),
  getDocs(collection(db,'campaigns')),getDocs(collection(db,'campaignResponses'))
 ]);
 currentData={orders:ordersSnap.docs.map(d=>({id:d.id,...d.data()})),users:usersSnap.docs.map(d=>({id:d.id,...d.data()})),
 services:servicesSnap.docs.map(d=>({id:d.id,...d.data()})),leads:leadsSnap.docs.map(d=>({id:d.id,...d.data()})),
 resellerPublic:resellerPublicSnap.docs.map(d=>({id:d.id,...d.data()})),attempts:attemptsSnap.docs.map(d=>({id:d.id,...d.data()})),serviceFinance:financeSnap.docs.map(d=>({id:d.id,...d.data()})),serviceTerms:termsSnap.docs.map(d=>({id:d.id,...d.data()})),
 campaigns:campaignsSnap.docs.map(d=>({id:d.id,...d.data()})),campaignResponses:responsesSnap.docs.map(d=>({id:d.id,...d.data()}))};
 render();
}
function watchLive(){
 onSnapshot(collection(db,'orders'),snap=>{currentData.orders=snap.docs.map(d=>({id:d.id,...d.data()}));render();});
 onSnapshot(collection(db,'leads'),snap=>{currentData.leads=snap.docs.map(d=>({id:d.id,...d.data()}));render();});
 onSnapshot(collection(db,'leadAttempts'),snap=>{currentData.attempts=snap.docs.map(d=>({id:d.id,...d.data()}));render();});
 onSnapshot(collection(db,'campaigns'),snap=>{currentData.campaigns=snap.docs.map(d=>({id:d.id,...d.data()}));renderCampaigns();});
 onSnapshot(collection(db,'campaignResponses'),snap=>{currentData.campaignResponses=snap.docs.map(d=>({id:d.id,...d.data()}));renderCampaigns();});
}
function dateLabel(ts){if(!ts?.seconds)return '—';return new Intl.DateTimeFormat('es-AR',{dateStyle:'short',timeStyle:'short'}).format(new Date(ts.seconds*1000));}
function statusLabel(s){return ({draft:'Borrador',request_sent:'Solicitada',pending_admin:'Pendiente',approved:'Aprobada',delivered:'Entregada',rejected:'Rechazada',new:'Nueva',admin_requested:'Enviada al admin'})[s]||s||'—';}
function pillClass(s){return ['delivered','approved','active'].includes(s)?'green':['rejected','suspended'].includes(s)?'red':'amber';}
function resellerName(uid){return currentData.users.find(u=>u.id===uid)?.name||uid||'—';}
function render(){
 const {orders,users,services,leads}=currentData;
 const pendingOrders=orders.filter(o=>['request_sent','pending_admin'].includes(o.status));
 const pendingLeads=leads.filter(l=>['new','admin_requested'].includes(l.status));
 const requests=[...pendingLeads.map(o=>({...o,kind:'lead'})),...pendingOrders.map(o=>({...o,kind:'order'}))].sort(sortNewest);
 $('#statOrders').textContent=orders.length+leads.length;$('#statResellers').textContent=users.filter(u=>u.role==='reseller').length;
 $('#statServices').textContent=services.filter(s=>s.active!==false).length;$('#statLeads').textContent=leads.length;
 $('#navRequests').textContent=requests.length;$('#requestCount').textContent=`${requests.length} ${requests.length===1?'pendiente':'pendientes'}`;
 const recent=requests.slice(0,6);
 $('#recentRequests').innerHTML=recent.length?recent.map(o=>`<tr><td>${escapeHtml(o.customerName)}</td><td>${escapeHtml(o.serviceName)}<small class="muted id-cell">${o.operationKind==='renewal'?'Renovación':'Activación'} · Vence ${escapeHtml(o.renewalDate||'sin fecha')}</small></td><td>${o.type==='demo'?'Demo':o.kind==='lead'?'Consulta':'Venta paga'}</td><td>${money(o.salePrice??o.priceQuoted??0)}</td><td><span class="pill ${pillClass(o.status)}">${statusLabel(o.status)}</span></td></tr>`).join(''):'<tr><td colspan="5" class="empty">Todavía no hay solicitudes recientes.</td></tr>';
 $('#requests').innerHTML=requests.length?requests.map(o=>`<tr><td>${escapeHtml(o.id)}</td><td>${escapeHtml(o.customerName)}</td><td>${escapeHtml(o.serviceName)}<small class="muted id-cell">${o.operationKind==='renewal'?'Renovación':'Activación'} · Vence ${escapeHtml(o.renewalDate||'sin fecha')}</small></td><td>${o.type==='demo'?'Demo':o.kind==='lead'?'Consulta':'Venta paga'}</td><td>${money(o.recommendedPrice??o.priceQuoted??0)}</td><td>${money(o.salePrice??o.priceQuoted??0)}</td><td>${money(o.amountToAdmin??o.salePrice??o.priceQuoted??0)}</td><td>${o.proofUrl?`<a class="text-action" href="${escapeHtml(o.proofUrl)}" target="_blank" rel="noopener">Ver ↗</a>`:'<span class="muted">—</span>'}</td><td>${escapeHtml(resellerName(o.resellerId))}</td><td><div class="actions"><button class="btn green small" data-status="approved" data-kind="${o.kind}" data-id="${o.id}">Aprobar</button><button class="btn secondary small" data-status="delivered" data-kind="${o.kind}" data-id="${o.id}">Entregado</button><button class="btn danger small" data-status="rejected" data-kind="${o.kind}" data-id="${o.id}">Rechazar</button><button class="btn secondary small" data-master-dates="${o.id}" data-kind="${o.kind}">Fechas</button></div></td></tr>`).join(''):'<tr><td colspan="10" class="empty">No hay solicitudes pendientes.</td></tr>';
 $('#requests').querySelectorAll('[data-status]').forEach(b=>b.onclick=()=>changeStatus(b.dataset.kind,b.dataset.id,b.dataset.status));
 $('#requests').querySelectorAll('[data-master-dates]').forEach(b=>b.onclick=()=>openMasterSchedule(b.dataset.id,b.dataset.kind));
 const resellerUsers=users.filter(u=>u.role==='reseller');
 $('#resellers').innerHTML=resellerUsers.length?resellerUsers.map(u=>{
  const pub=currentData.resellerPublic.find(r=>r.id===u.id)||{},slug=pub.slug||'';
  const link=slug?`${location.origin}${location.pathname.replace(/[^/]*$/,'')}?r=${encodeURIComponent(slug)}`:'';
  return `<tr><td>${escapeHtml(u.name||'Sin nombre')}</td><td>${escapeHtml(u.email||'—')}</td><td><span class="pill ${pillClass(u.status)}">${escapeHtml(u.status||'pending')}</span></td><td>${link?`<a class="text-action" href="${escapeHtml(link)}" target="_blank" rel="noopener">Abrir landing ↗</a>`:'<span class="muted">Pendiente de enlace</span>'}</td><td><button class="btn ${u.status==='active'?'secondary':'green'} small" data-user="${u.id}" data-status="${u.status}">${u.status==='active'?'Suspender':'Aprobar / Activar'}</button></td></tr>`;
 }).join(''):'<tr><td colspan="5" class="empty">Todavía no hay revendedores registrados.</td></tr>';
 $('#resellers').querySelectorAll('[data-user]').forEach(b=>b.onclick=async()=>{const active=b.dataset.status!=='active';try{
  await updateDoc(doc(db,'users',b.dataset.user),{status:active?'active':'suspended'});
  await updateDoc(doc(db,'resellerPublic',b.dataset.user),{active});await load();
 }catch(e){alert('No se pudo actualizar el revendedor: '+e.message);}});
 $('#leads').innerHTML=leads.length?[...leads].sort(sortNewest).map(l=>`<tr><td>${dateLabel(l.createdAt)}</td><td>${escapeHtml(l.id)}</td><td>${escapeHtml(l.customerName)}</td><td>${escapeHtml(l.customerPhone)}</td><td>${escapeHtml(l.serviceName)}</td><td>${escapeHtml(resellerName(l.resellerId))}</td><td>${Number(l.adminRequestCount||0)}</td><td><span class="pill ${pillClass(l.status)}">${statusLabel(l.status)}</span></td></tr>`).join(''):'<tr><td colspan="8" class="empty">Todavía no hay consultas desde las landings.</td></tr>';
 $('#attempts').innerHTML=currentData.attempts.length?[...currentData.attempts].sort(sortNewest).map(a=>`<tr><td>${dateLabel(a.createdAt)}</td><td>${escapeHtml(a.requestId)}</td><td>${escapeHtml(resellerName(a.resellerId))}</td><td>${Number(a.attemptNo||0)}</td><td>${escapeHtml(a.channel||'whatsapp')}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">Todavía no hay envíos ni reintentos registrados.</td></tr>';
 $('#serviceCount').textContent=`${services.length} ${services.length===1?'servicio':'servicios'}`;
 $('#serviceList').innerHTML=services.length?services.map(s=>`<div class="service-row">${s.imageUrl?`<img class="service-thumb" src="${escapeHtml(s.imageUrl)}" alt="">`:`<div class="service-row-icon">✦</div>`}<div class="service-row-main"><b>${escapeHtml(s.name)}</b><small>${escapeHtml(s.category||'Servicio')} · ${s.active===false?'Oculto':'Visible'}${s.allowDemo?' · Demo':''}</small><small>${escapeHtml(s.ribbonText||'')}</small></div><div class="service-row-price">${s.promoPrice?money(s.promoPrice):s.publicPrice?money(s.publicPrice):'Consultar'}</div><div class="actions"><button class="btn secondary small" data-service-edit="${s.id}">Editar</button><button class="btn ${s.active===false?'green':'secondary'} small" data-service-toggle="${s.id}" data-active="${s.active!==false}">${s.active===false?'Activar':'Ocultar'}</button></div></div>`).join(''):'<div class="empty">Todavía no publicaste servicios.</div>';
 $('#serviceList').querySelectorAll('[data-service-toggle]').forEach(b=>b.onclick=async()=>{try{await updateDoc(doc(db,'services',b.dataset.serviceToggle),{active:b.dataset.active!=='true'});await load();}catch(e){alert('No se pudo actualizar: '+e.message);}});
 $('#serviceList').querySelectorAll('[data-service-edit]').forEach(b=>b.onclick=()=>openServiceEditor(b.dataset.serviceEdit));
 renderFinance();renderCampaigns();populateCampaignResellers();showRenewalAlerts([...orders,...leads]);
}
function dateDiff(dateStr){if(!dateStr)return null;const d=new Date(`${dateStr}T00:00:00`);if(Number.isNaN(d.getTime()))return null;const t=new Date();t.setHours(0,0,0,0);return Math.round((d-t)/86400000);}
function showRenewalAlerts(items){
 const due=items.filter(x=>x.renewalDate&&['approved','delivered','admin_requested','request_sent'].includes(x.status)).map(x=>({...x,days:dateDiff(x.renewalDate)})).filter(x=>x.days!==null&&x.days<=3).sort((a,b)=>a.days-b.days);
 if(!due.length)return;const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),key=`rd_master_renewals_${today}`;if(localStorage.getItem(key))return;
 $('#renewalAlertList').innerHTML=due.map(x=>`<div class="renewal-alert-item"><div><b>${escapeHtml(x.customerName||'Cliente')} · ${escapeHtml(x.serviceName||'Servicio')}</b><small>${escapeHtml(resellerName(x.resellerId))} · ID ${escapeHtml(x.id)} · Vence ${escapeHtml(x.renewalDate)}</small></div><div class="renewal-alert-days">${x.days<0?`Vencido ${Math.abs(x.days)} d`:x.days===0?'VENCE HOY':`En ${x.days} días`}</div></div>`).join('');
 $('#renewalAlertModal').classList.remove('hidden');localStorage.setItem(key,'1');
}
$('#closeRenewalAlert').addEventListener('click',()=>$('#renewalAlertModal').classList.add('hidden'));$('#dismissRenewalAlert').addEventListener('click',()=>$('#renewalAlertModal').classList.add('hidden'));
function renderFinance(){
 const financeMap=Object.fromEntries(currentData.serviceFinance.map(x=>[x.id,x]));
 const termsMap=Object.fromEntries(currentData.serviceTerms.map(x=>[x.id,x]));
 const all=[...currentData.orders.map(o=>({...o,kind:'order'})),...currentData.leads.map(o=>({...o,kind:'lead'}))].sort(sortNewest);
 const rows=all.map(o=>{
  const sale=Number(o.salePrice??o.priceQuoted??0),term=termsMap[o.serviceId]||{};
  const renewal=o.operationKind==='renewal'&&term.sameCommissionForRenewal===false;const cType=renewal?(term.renewalCommissionType||term.commissionType):term.commissionType;const cValue=renewal?Number(term.renewalCommissionValue??term.commissionValue??0):Number(term.commissionValue||0);const rawCommission=o.type==='demo'?0:(cType==='fixed'?cValue:sale*cValue/100);const commission=Number(o.commission??Math.max(0,Math.min(sale,rawCommission)));
  const transfer=Number(o.amountToAdmin??Math.max(0,sale-commission)),cost=Number(financeMap[o.serviceId]?.wholesaleCost||0);
  const completed=['approved','delivered'].includes(o.status)&&o.type!=='demo';
  return {o,sale,commission,transfer,cost,profit:completed?transfer-cost:0,completed};
 });
 const completed=rows.filter(x=>x.completed);
 $('#financeGross').textContent=money(completed.reduce((a,x)=>a+x.sale,0));
 $('#financeCommissions').textContent=money(completed.reduce((a,x)=>a+x.commission,0));
 $('#financeTransfer').textContent=money(rows.filter(x=>['admin_requested','request_sent','approved','delivered'].includes(x.o.status)&&x.o.type!=='demo').reduce((a,x)=>a+x.transfer,0));
 $('#financeProfit').textContent=money(completed.reduce((a,x)=>a+x.profit,0));
 $('#financeRows').innerHTML=rows.length?rows.map(x=>`<tr><td>${escapeHtml(x.o.id)}</td><td>${dateLabel(x.o.createdAt)}</td><td>${escapeHtml(resellerName(x.o.resellerId))}</td><td>${escapeHtml(x.o.serviceName||'—')}<small class="muted id-cell">${x.o.operationKind==='renewal'?'Renovación':'Activación'}</small></td><td>${money(x.o.recommendedPrice??x.o.priceQuoted??0)}</td><td>${money(x.sale)}</td><td>${money(x.commission)}</td><td>${money(x.transfer)}</td><td>${money(x.cost)}</td><td>${money(x.profit)}</td><td><span class="pill ${pillClass(x.o.status)}">${statusLabel(x.o.status)}</span></td></tr>`).join(''):'<tr><td colspan="11" class="empty">Todavía no hay movimientos.</td></tr>';
 const schedule=[...currentData.orders.map(o=>({...o,kind:'order'})),...currentData.leads.map(o=>({...o,kind:'lead'}))].filter(o=>['approved','delivered','admin_requested','request_sent','pending_admin'].includes(o.status)).sort((a,b)=>(a.renewalDate||a.deliveryDate||'9999').localeCompare(b.renewalDate||b.deliveryDate||'9999'));
 $('#masterScheduleRows').innerHTML=schedule.length?schedule.map(o=>`<tr><td data-label="Cliente">${escapeHtml(o.customerName||'—')}</td><td data-label="Servicio">${escapeHtml(o.serviceName||'—')}<small class="muted id-cell">${o.operationKind==='renewal'?'Renovación':'Activación'}</small></td><td data-label="Revendedor">${escapeHtml(resellerName(o.resellerId))}</td><td data-label="Entrega / activación">${escapeHtml(o.deliveryDate||o.activationDate||'—')}</td><td data-label="Próxima renovación">${escapeHtml(o.renewalDate||'Sin cargar')}</td><td data-label="Estado"><span class="pill ${pillClass(o.status)}">${statusLabel(o.status)}</span></td><td data-label="Acción"><button class="btn secondary small" data-master-schedule="${o.id}" data-kind="${o.kind}">Editar</button></td></tr>`).join(''):'<tr><td colspan="7" class="empty">No hay fechas cargadas todavía.</td></tr>';
 $('#masterScheduleRows').querySelectorAll('[data-master-schedule]').forEach(b=>b.onclick=()=>openMasterSchedule(b.dataset.masterSchedule,b.dataset.kind));
}
function sortNewest(a,b){return (b.createdAt?.seconds||0)-(a.createdAt?.seconds||0);}
async function changeStatus(kind,id,status){try{const item=(kind==='lead'?currentData.leads:currentData.orders).find(x=>x.id===id)||{};const localDate=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10);await updateDoc(doc(db,kind==='lead'?'leads':'orders',id),{status,...(status==='delivered'?{deliveryDate:item.deliveryDate||localDate,activationDate:item.activationDate||item.deliveryDate||localDate}:{}),updatedAt:serverTimestamp(),adminStatusAt:serverTimestamp()});await load();}catch(e){alert('No se pudo actualizar la solicitud: '+e.message);}}
async function loadSettings(){const s=await getDoc(doc(db,'system','settings'));if(s.exists())$('#adminWhatsapp').value=s.data().adminWhatsapp||'';}
$('#adminSettingsForm').addEventListener('submit',async e=>{e.preventDefault();try{await setDoc(doc(db,'system','settings'),{adminWhatsapp:$('#adminWhatsapp').value.trim(),updatedAt:serverTimestamp()},{merge:true});showMessage($('#settingsMessage'),'WhatsApp administrador guardado.','success');}catch(err){showMessage($('#settingsMessage'),err.message,'error');}});
$('#addService').addEventListener('submit',async e=>{
 e.preventDefault();const button=e.submitter;button.disabled=true;button.textContent='Publicando…';
 try{
  let imageUrl='';const file=$('#serviceImage').files[0];if(file)imageUrl=await uploadImage(file);
  const serviceRef=doc(collection(db,'services'));
  const publicData={name:$('#serviceName').value.trim(),category:$('#serviceCategory').value.trim(),description:$('#serviceDescription').value.trim(),details:$('#serviceDetails').value.trim(),features:$('#serviceFeatures').value.split('\n').map(x=>x.trim()).filter(Boolean),ribbonText:$('#serviceRibbon').value.trim(),publicPrice:Number($('#servicePrice').value||0),promoPrice:Number($('#servicePromoPrice').value||0),imageUrl,allowDemo:$('#serviceAllowDemo').checked,recurrent:$('#serviceRecurring').checked,icon:'✦',active:true,createdAt:serverTimestamp()};
  const terms={commissionType:$('#serviceCommissionType').value,commissionValue:Number($('#serviceCommission').value||0),sameCommissionForRenewal:$('#serviceSameRenewal').checked,renewalCommissionType:$('#serviceRenewalCommissionType').value,renewalCommissionValue:Number($('#serviceRenewalCommission').value||0),minPrice:Number($('#serviceMinPrice').value||0),updatedAt:serverTimestamp()};
  const finance={wholesaleCost:Number($('#serviceCost').value||0),updatedAt:serverTimestamp()};
  const batch=writeBatch(db);batch.set(serviceRef,publicData);batch.set(doc(db,'serviceTerms',serviceRef.id),terms);batch.set(doc(db,'serviceFinance',serviceRef.id),finance);await batch.commit();
  e.target.reset();$('#servicePrice').value='0';$('#servicePromoPrice').value='0';$('#serviceCommission').value='10';$('#serviceSameRenewal').checked=true;$('#serviceRenewalCommission').value='10';showMessage($('#message'),'Servicio publicado. Catálogo y condiciones sincronizados.','success');await load();
 }catch(err){console.error(err);showMessage($('#message'),'No se pudo publicar: '+err.message,'error');}
 finally{button.disabled=false;button.textContent='＋ Publicar servicio';}
});

$('#serviceSameRenewal').addEventListener('change',()=>$('#serviceRenewalFields').classList.toggle('hidden',$('#serviceSameRenewal').checked));
$('#editServiceSameRenewal').addEventListener('change',()=>$('#editServiceRenewalFields').classList.toggle('hidden',$('#editServiceSameRenewal').checked));
const editModal=$('#editServiceModal');
function closeServiceEditor(){editModal.classList.add('hidden');}
async function openServiceEditor(id){
 const service=currentData.services.find(x=>x.id===id);if(!service)return;
 const [termsSnap,financeSnap]=await Promise.all([getDoc(doc(db,'serviceTerms',id)),getDoc(doc(db,'serviceFinance',id))]);
 const terms=termsSnap.exists()?termsSnap.data():{},finance=financeSnap.exists()?financeSnap.data():{};
 $('#editServiceId').value=id;$('#editServiceName').value=service.name||'';$('#editServiceCategory').value=service.category||'';
 $('#editServicePrice').value=service.publicPrice||0;$('#editServicePromo').value=service.promoPrice||0;$('#editServiceCost').value=finance.wholesaleCost||0;
 $('#editServiceMin').value=terms.minPrice||0;$('#editServiceCommission').value=terms.commissionValue??10;
 $('#editServiceCommissionType').value=terms.commissionType||'percent';$('#editServiceSameRenewal').checked=terms.sameCommissionForRenewal!==false;$('#editServiceRenewalCommission').value=terms.renewalCommissionValue??10;$('#editServiceRenewalCommissionType').value=terms.renewalCommissionType||'percent';$('#editServiceRenewalFields').classList.toggle('hidden',$('#editServiceSameRenewal').checked);$('#editServiceDescription').value=service.description||'';
 $('#editServiceDetails').value=service.details||'';$('#editServiceFeatures').value=(service.features||[]).join('\n');$('#editServiceRibbon').value=service.ribbonText||'';
 $('#editServiceDemo').checked=service.allowDemo===true;$('#editServiceRecurring').checked=service.recurrent!==false;$('#editServiceImage').value='';
 $('#editServiceMessage').classList.add('hidden');editModal.classList.remove('hidden');
}
$('#closeEditService').addEventListener('click',closeServiceEditor);$('#cancelEditService').addEventListener('click',closeServiceEditor);
editModal.addEventListener('click',e=>{if(e.target===editModal)closeServiceEditor();});
$('#editServiceForm').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.submitter,id=$('#editServiceId').value;btn.disabled=true;btn.textContent='Guardando…';
 try{
  const file=$('#editServiceImage').files[0];let imageUrl=currentData.services.find(x=>x.id===id)?.imageUrl||'';if(file)imageUrl=await uploadImage(file);
  const batch=writeBatch(db);
  batch.update(doc(db,'services',id),{name:$('#editServiceName').value.trim(),category:$('#editServiceCategory').value.trim(),publicPrice:Number($('#editServicePrice').value||0),promoPrice:Number($('#editServicePromo').value||0),description:$('#editServiceDescription').value.trim(),details:$('#editServiceDetails').value.trim(),features:$('#editServiceFeatures').value.split('\n').map(x=>x.trim()).filter(Boolean),ribbonText:$('#editServiceRibbon').value.trim(),allowDemo:$('#editServiceDemo').checked,recurrent:$('#editServiceRecurring').checked,imageUrl,updatedAt:serverTimestamp()});
  batch.set(doc(db,'serviceTerms',id),{commissionType:$('#editServiceCommissionType').value,commissionValue:Number($('#editServiceCommission').value||0),sameCommissionForRenewal:$('#editServiceSameRenewal').checked,renewalCommissionType:$('#editServiceRenewalCommissionType').value,renewalCommissionValue:Number($('#editServiceRenewalCommission').value||0),minPrice:Number($('#editServiceMin').value||0),updatedAt:serverTimestamp()},{merge:true});
  batch.set(doc(db,'serviceFinance',id),{wholesaleCost:Number($('#editServiceCost').value||0),updatedAt:serverTimestamp()},{merge:true});
  await batch.commit();closeServiceEditor();await load();
 }catch(err){showMessage($('#editServiceMessage'),err.message,'error');}
 finally{btn.disabled=false;btn.textContent='Guardar cambios';}
});

// Master can set or correct subscription dates for any request.
function openMasterSchedule(id,kind){const item=(kind==='lead'?currentData.leads:currentData.orders).find(x=>x.id===id);if(!item)return;$('#masterScheduleId').value=id;$('#masterScheduleKind').value=kind;$('#masterScheduleOperation').value=item.operationKind||'activation';$('#masterActivationDate').value=item.activationDate||'';$('#masterDeliveryDate').value=item.deliveryDate||'';$('#masterRenewalDate').value=item.renewalDate||'';$('#masterScheduleModal').classList.remove('hidden');}
function closeMasterSchedule(){$('#masterScheduleModal').classList.add('hidden');}
$('#closeMasterSchedule').addEventListener('click',closeMasterSchedule);$('#cancelMasterSchedule').addEventListener('click',closeMasterSchedule);$('#masterScheduleModal').addEventListener('click',e=>{if(e.target===$('#masterScheduleModal'))closeMasterSchedule();});
$('#masterScheduleForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('#masterScheduleId').value,kind=$('#masterScheduleKind').value;try{await updateDoc(doc(db,kind==='lead'?'leads':'orders',id),{operationKind:$('#masterScheduleOperation').value,activationDate:$('#masterActivationDate').value||$('#masterDeliveryDate').value||'',deliveryDate:$('#masterDeliveryDate').value||'',renewalDate:$('#masterRenewalDate').value||'',scheduleUpdatedAt:serverTimestamp(),updatedAt:serverTimestamp()});closeMasterSchedule();await load();}catch(err){alert('No se pudieron guardar las fechas: '+err.message);}});
// Campaign center: master creates global or selected notifications; reseller accepts separately.
$('#campaignTarget').addEventListener('change',()=>$('#campaignResellersWrap').classList.toggle('hidden',$('#campaignTarget').value!=='selected'));
function populateCampaignResellers(){const sel=$('#campaignResellers');if(!sel)return;const prior=[...sel.selectedOptions].map(o=>o.value);sel.innerHTML=currentData.users.filter(u=>u.role==='reseller'&&u.status==='active').map(u=>`<option value="${escapeHtml(u.id)}">${escapeHtml(u.name||u.email||u.id)}</option>`).join('');[...sel.options].forEach(o=>o.selected=prior.includes(o.value));}
function renderCampaigns(){
 const items=[...(currentData.campaigns||[])].sort(sortNewest);$('#campaignCount').textContent=String(items.length);$('#navCampaigns').textContent=String(items.filter(c=>c.status==='published').length);
 $('#campaignList').innerHTML=items.length?items.map(c=>{const responses=(currentData.campaignResponses||[]).filter(r=>r.campaignId===c.id);const target=c.targetMode==='all'?'Toda la red':`${(c.targetResellerIds||[]).length} seleccionado(s)`;return `<article class="campaign-item">${c.imageUrl?`<img class="campaign-flyer" src="${escapeHtml(c.imageUrl)}" alt="Flyer de campaña">`:''}<div class="campaign-item-head"><div><h3>${escapeHtml(c.title||'Campaña')}</h3><p>${escapeHtml(c.message||'')}</p></div><span class="pill ${c.status==='published'?'green':'amber'}">${c.status==='published'?'Publicada':'Pausada'}</span></div><div class="campaign-meta"><span>${target}</span><span>${responses.length} respuestas</span><span>${c.showOnLanding?'Landing habilitada':'Solo notificación'}</span></div><div class="actions"><button class="btn danger small" data-campaign-delete="${c.id}">Eliminar campaña</button></div></article>`;}).join(''):'<div class="empty">Todavía no enviaste campañas.</div>';
 $('#campaignList').querySelectorAll('[data-campaign-delete]').forEach(b=>b.onclick=()=>deleteCampaign(b.dataset.campaignDelete));
 $('#campaignResponses').innerHTML=(currentData.campaignResponses||[]).length?[...currentData.campaignResponses].sort(sortNewest).map(r=>`<tr><td>${dateLabel(r.respondedAt)}</td><td>${escapeHtml(currentData.campaigns.find(c=>c.id===r.campaignId)?.title||r.campaignId)}</td><td>${escapeHtml(resellerName(r.resellerId))}</td><td><span class="pill ${r.status==='accepted'?'green':'amber'}">${r.status==='accepted'?'Aceptada':'Descartada'}</span></td><td>${r.landingPublished?'Publicada':'No publicada'}</td></tr>`).join(''):'<tr><td colspan="5" class="empty">Todavía no hay respuestas.</td></tr>';
}
async function deleteCampaign(id){
 const campaign=currentData.campaigns.find(c=>c.id===id);if(!campaign)return;
 if(!confirm(`¿Eliminar la campaña «${campaign.title||'sin título'}» y quitarla de todas las landings? Esta acción no se puede deshacer.`))return;
 try{
  const jobs=[deleteDoc(doc(db,'campaigns',id))];
  for(const response of currentData.campaignResponses.filter(r=>r.campaignId===id))jobs.push(deleteDoc(doc(db,'campaignResponses',response.id)));
  for(const reseller of currentData.users.filter(u=>u.role==='reseller'))jobs.push(deleteDoc(doc(db,'publicCampaigns',reseller.id,'items',id)).catch(()=>{}));
  await Promise.all(jobs);await load();showMessage($('#campaignMessageStatus'),'Campaña eliminada y retirada de las landings.','success');
 }catch(e){alert('No se pudo eliminar la campaña: '+e.message);}
}
$('#campaignForm').addEventListener('submit',async e=>{
 e.preventDefault();const btn=e.submitter;btn.disabled=true;btn.textContent='Enviando…';
 try{const targetMode=$('#campaignTarget').value;const targetResellerIds=targetMode==='all'?[]:[...$('#campaignResellers').selectedOptions].map(o=>o.value);if(targetMode==='selected'&&!targetResellerIds.length)throw new Error('Elegí al menos un revendedor.');
 const file=$('#campaignImage').files[0];const imageUrl=file?await uploadImage(file):'';
 await addDoc(collection(db,'campaigns'),{title:$('#campaignTitle').value.trim(),message:$('#campaignMessage').value.trim(),imageUrl,targetMode,targetResellerIds,showOnLanding:$('#campaignShowLanding').checked,status:'published',createdAt:serverTimestamp(),createdBy:auth.currentUser.uid});
 e.target.reset();$('#campaignResellersWrap').classList.add('hidden');showMessage($('#campaignMessageStatus'),'Notificación publicada para los destinatarios seleccionados.','success');await load();
 }catch(err){showMessage($('#campaignMessageStatus'),err.message,'error');}finally{btn.disabled=false;btn.textContent='✦ Enviar notificación';}
});
