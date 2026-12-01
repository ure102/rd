import {auth,getProfile,signOut} from './auth.js';
import {db} from './firebase.js';
import {uploadImage} from './upload-client.js';
import {$,money,escapeHtml,showMessage,waLink} from './common.js';
import {onAuthStateChanged} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {collection,query,where,getDocs,addDoc,doc,getDoc,updateDoc,setDoc,serverTimestamp,onSnapshot,deleteDoc} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js';

let user,profile,resellerPublic,serviceItems=[],termsById={},adminWhatsapp='',liveOrders=[],liveLeads=[],unsubOrders=null,unsubLeads=null,campaignItems=[],campaignResponses=[],activeCampaign=null,unsubCampaigns=[];
const viewNames={inicio:'Inicio',operaciones:'Operaciones',perfil:'Mi negocio'};
function showView(name){if(!viewNames[name])return;document.querySelectorAll('.app-view').forEach(v=>v.classList.toggle('active',v.id===`view-${name}`));document.querySelectorAll('.app-nav [data-view]').forEach(b=>b.classList.toggle('active',b.dataset.view===name));$('#currentSection').textContent=viewNames[name];history.replaceState(null,'',`#${name}`);window.scrollTo({top:0,behavior:'smooth'});}
function showOperationTab(name){if(!['registro','comisiones','renovaciones'].includes(name))return;document.querySelectorAll('.operation-panel').forEach(p=>p.classList.toggle('active',p.id===`op-${name}`));document.querySelectorAll('[data-op-tab]').forEach(b=>b.classList.toggle('active',b.dataset.opTab===name));}
document.querySelectorAll('.app-nav [data-view]').forEach(el=>el.addEventListener('click',()=>showView(el.dataset.view)));
document.querySelectorAll('[data-goto]').forEach(el=>el.addEventListener('click',()=>{showView(el.dataset.goto);if(el.dataset.opOpen)showOperationTab(el.dataset.opOpen);}));
document.querySelectorAll('[data-op-tab]').forEach(el=>el.addEventListener('click',()=>showOperationTab(el.dataset.opTab)));
const drawer=$('#notificationDrawer');
$('#notificationBell').addEventListener('click',()=>{drawer.classList.toggle('hidden');$('#notificationBell').setAttribute('aria-expanded',String(!drawer.classList.contains('hidden')));});
$('#closeNotificationDrawer').addEventListener('click',()=>{drawer.classList.add('hidden');$('#notificationBell').setAttribute('aria-expanded','false');});
document.addEventListener('click',e=>{if(!drawer.classList.contains('hidden')&&!drawer.contains(e.target)&&!$('#notificationBell').contains(e.target)){drawer.classList.add('hidden');$('#notificationBell').setAttribute('aria-expanded','false');}});
$('#logout').addEventListener('click',()=>signOut(auth).then(()=>location.href='login.html'));

onAuthStateChanged(auth,async u=>{
 if(!u){location.href='login.html';return;}user=u;
 try{
  profile=await getProfile(u.uid);
  if(!profile||profile.role!=='reseller'||profile.status!=='active'){await signOut(auth);location.href='login.html';return;}
  const [publicSnap,servicesSnap,termsSnap,settingsSnap]=await Promise.all([
   getDoc(doc(db,'resellerPublic',u.uid)),getDocs(query(collection(db,'services'),where('active','==',true))),
   getDocs(collection(db,'serviceTerms')),getDoc(doc(db,'system','settings'))
  ]);
  resellerPublic=publicSnap.exists()?publicSnap.data():{};
  serviceItems=servicesSnap.docs.map(d=>({id:d.id,...d.data()}));
  termsSnap.docs.forEach(d=>termsById[d.id]=d.data());
  adminWhatsapp=settingsSnap.exists()?settingsSnap.data().adminWhatsapp||'':'';
  $('#welcome').textContent=profile.name||'Revendedor';$('#welcomeTitle').textContent=(profile.name||'Revendedor').split(' ')[0];
  $('#profileName').textContent=profile.name||'Revendedor';$('#profileEmail').textContent=profile.email||u.email||'—';$('#profilePhone').textContent=profile.phone||resellerPublic.whatsapp||'No configurado';$('#profileUid').textContent=u.uid;
  $('#profileAvatar').textContent=(profile.name||'V').trim().charAt(0).toUpperCase();
  const landingUrl=new URL('/index.html',location.origin);
  landingUrl.searchParams.set('r',resellerPublic.slug||'');
  $('#landingUrl').textContent=landingUrl.href;$('#openLanding').href=landingUrl.href;
  const hash=location.hash.replace('#','');showView(viewNames[hash]?hash:'inicio');
  renderServiceOptions();showOperationTab('registro');await load();watchLive();await loadCampaigns();watchCampaigns();
 }catch(e){console.error(e);alert('No se pudo cargar tu panel: '+e.message);}
});
function commissionFor(price,term,operationKind='activation'){if(!term)return 0;const renewal=operationKind==='renewal'&&term.sameCommissionForRenewal===false;const type=renewal?(term.renewalCommissionType||term.commissionType):term.commissionType;const value=renewal?Number(term.renewalCommissionValue??term.commissionValue??0):Number(term.commissionValue||0);const raw=type==='fixed'?value:price*value/100;return Math.max(0,Math.min(price,raw));}
function renderServiceOptions(){
 $('#serviceSelect').innerHTML='<option value="">Seleccioná un servicio</option>'+serviceItems.map(s=>{const t=termsById[s.id]||{};const p=Number(s.promoPrice||0)||Number(s.publicPrice||0);const c=commissionFor(p,t,'activation'),r=commissionFor(p,t,'renewal');return `<option value="${s.id}">${escapeHtml(s.name)} · ${money(p)} · Alta ${money(c)} / Ren. ${money(r)}</option>`;}).join('');
 if(!serviceItems.length)$('#serviceSelect').innerHTML='<option value="">No hay servicios activos</option>';
}
function sortNewest(a,b){return (b.createdAt?.seconds||0)-(a.createdAt?.seconds||0);}
function statusLabel(s){return ({draft:'Borrador',request_sent:'Solicitud enviada',pending_admin:'Pendiente',approved:'Aprobada',delivered:'Entregada',rejected:'Rechazada',new:'Nueva',admin_requested:'Enviada al admin'})[s]||s||'—';}
function pillClass(s){return ['delivered','approved'].includes(s)?'green':s==='rejected'?'red':'amber';}
async function load(){
 const [ordersSnap,leadsSnap]=await Promise.all([
  getDocs(query(collection(db,'orders'),where('resellerId','==',user.uid))),
  getDocs(query(collection(db,'leads'),where('resellerId','==',user.uid)))
 ]);
 liveOrders=ordersSnap.docs.map(d=>({id:d.id,kind:'order',...d.data()}));
 liveLeads=leadsSnap.docs.map(d=>({id:d.id,kind:'lead',...d.data()}));
 renderOperations();
}
function watchLive(){
 if(unsubOrders)unsubOrders();if(unsubLeads)unsubLeads();
 unsubOrders=onSnapshot(query(collection(db,'orders'),where('resellerId','==',user.uid)),snap=>{
  liveOrders=snap.docs.map(d=>({id:d.id,kind:'order',...d.data()}));renderOperations();
 });
 unsubLeads=onSnapshot(query(collection(db,'leads'),where('resellerId','==',user.uid)),snap=>{
  liveLeads=snap.docs.map(d=>({id:d.id,kind:'lead',...d.data()}));renderOperations();
 });
}
function renderOperations(){
 const all=[...liveLeads,...liveOrders].sort(sortNewest);
 const pending=all.filter(o=>!['delivered','rejected'].includes(o.status)).length;
 const delivered=all.filter(o=>o.status==='delivered').length;
 $('#countOrders').textContent=all.length;$('#countPending').textContent=pending;$('#countDelivered').textContent=delivered;$('#pendingNav').textContent=pending;
 $('#orders').innerHTML=all.length?all.map(o=>{
  const sale=Number(o.salePrice??o.priceQuoted??0),term=termsById[o.serviceId]||{},commission=o.type==='demo'?0:Number(o.commission??commissionFor(sale,term,o.operationKind||'activation')),toAdmin=Number(o.amountToAdmin??Math.max(0,sale-commission));
  const proof=o.proofUrl?`<div class="proof-control"><a class="btn secondary small" href="${escapeHtml(o.proofUrl)}" target="_blank" rel="noopener">Ver comprobante ↗</a><label class="proof-replace">Cambiar<input type="file" accept="image/*" data-proof="${o.id}" data-kind="${o.kind}" hidden></label></div>`:`<label class="btn proof-upload-btn"><span>＋ Adjuntar comprobante</span><input type="file" accept="image/*" data-proof="${o.id}" data-kind="${o.kind}" hidden></label>`;
  return `<tr><td data-label="Cliente">${escapeHtml(o.customerName||'—')}</td><td data-label="Servicio">${escapeHtml(o.serviceName||'—')}<small class="muted id-cell">ID ${escapeHtml(o.id)}</small>${o.recommendedPrice?`<small class="muted id-cell">Sugerido ${money(o.recommendedPrice)}</small>`:''}${o.renewalDate?`<small class="muted id-cell">Vence ${escapeHtml(o.renewalDate)}</small>`:''}</td><td data-label="Tipo">${o.type==='demo'?'Demo':o.operationKind==='renewal'?'Renovación':o.kind==='lead'?'Consulta':'Activación'}</td><td data-label="Venta">${money(sale)}</td><td data-label="Comisión">${money(commission)}</td><td data-label="A transferir">${money(toAdmin)}</td><td data-label="Comprobante">${proof}</td><td data-label="Estado"><span class="pill ${pillClass(o.status)}">${statusLabel(o.status)}</span></td><td data-label="Acciones"><div class="actions"><button class="btn secondary small" data-dates="${o.id}" data-kind="${o.kind}">Fechas</button>${o.type!=='demo'?`<button class="btn secondary small" data-price="${o.id}" data-kind="${o.kind}">Precio</button>`:''}${!['delivered','approved'].includes(o.status)?`<button class="btn btn-primary small" data-send="${o.id}" data-kind="${o.kind}">${o.status==='admin_requested'||o.status==='request_sent'?'Reintentar':'Enviar al admin'}</button>`:'<span class="muted">—</span>'}</div></td></tr>`;
 }).join(''):'<tr><td colspan="9" class="empty">Todavía no hay operaciones ni consultas.</td></tr>';
 $('#orders').querySelectorAll('[data-send]').forEach(b=>b.addEventListener('click',()=>sendRequest(b.dataset.send,b.dataset.kind)));
 $('#orders').querySelectorAll('[data-dates]').forEach(b=>b.addEventListener('click',()=>openSchedule(b.dataset.id,b.dataset.kind)));
 $('#orders').querySelectorAll('[data-price]').forEach(b=>b.addEventListener('click',()=>openPriceModal(b.dataset.id,b.dataset.kind)));
 $('#orders').querySelectorAll('[data-proof]').forEach(input=>input.addEventListener('change',()=>uploadProof(input)));
 renderAccounting(all);renderHomeActionLists(all);showRenewalAlerts(all);
}
function renderHomeActionLists(all){
 const today=new Date();today.setHours(0,0,0,0);
 const active=all.filter(o=>!['rejected','draft'].includes(o.status));
 const renewals=active.filter(o=>o.renewalDate).map(o=>({...o,days:Math.round((new Date(`${o.renewalDate}T00:00:00`)-today)/86400000)})).filter(o=>o.days<=30).sort((a,b)=>a.days-b.days).slice(0,6);
 $('#summaryRenewals').innerHTML=renewals.length?renewals.map(o=>`<button class="summary-row" data-home-schedule="${o.id}" data-kind="${o.kind}"><span><b>${escapeHtml(o.customerName||'Cliente')}</b><small>${escapeHtml(o.serviceName||'Servicio')} · ${escapeHtml(o.renewalDate)}</small></span><strong class="${o.days<0?'text-danger':o.days<=3?'text-warn':'text-neon'}">${o.days<0?`Vencido ${Math.abs(o.days)} d`:o.days===0?'Hoy':`${o.days} días`}</strong></button>`).join(''):'<div class="empty">No hay renovaciones próximas cargadas.</div>';
 const actions=all.filter(o=>!['delivered','approved','rejected'].includes(o.status)).sort(sortNewest).slice(0,6);
 $('#summaryActions').innerHTML=actions.length?actions.map(o=>{const missing=o.type==='paid'&&!o.proofUrl;const title=missing?'Falta comprobante':o.status==='draft'?'Solicitud sin enviar':o.status==='new'?'Consulta nueva':'Esperando gestión';return `<button class="summary-row" data-home-action="${o.id}" data-kind="${o.kind}"><span><b>${escapeHtml(o.customerName||'Cliente')}</b><small>${escapeHtml(o.serviceName||'Servicio')} · ${title}</small></span><strong class="text-warn">Revisar ›</strong></button>`;}).join(''):'<div class="empty">No tenés acciones pendientes.</div>';
 $('#summaryRenewals').querySelectorAll('[data-home-schedule]').forEach(b=>b.onclick=()=>{showView('operaciones');showOperationTab('renovaciones');openSchedule(b.dataset.homeSchedule,b.dataset.kind);});
 $('#summaryActions').querySelectorAll('[data-home-action]').forEach(b=>b.onclick=()=>{showView('operaciones');showOperationTab('registro');const row=[...$('#orders').querySelectorAll('tr')].find(r=>r.innerHTML.includes(b.dataset.homeAction));row?.scrollIntoView({behavior:'smooth',block:'center'});});
}
function renderAccounting(all=[...liveLeads,...liveOrders]){
 const paid=all.filter(o=>o.type==='paid');
 const approved=paid.filter(o=>['approved','delivered'].includes(o.status));
 const submitted=paid.filter(o=>['admin_requested','request_sent','approved','delivered'].includes(o.status));
 const pending=all.filter(o=>['new','draft','admin_requested','request_sent','pending_admin'].includes(o.status));
 const amount=o=>Number(o.salePrice??o.priceQuoted??0);
 const commission=o=>{
  const sale=amount(o),term=termsById[o.serviceId]||{};
  return Math.max(0,Math.min(sale,Number(o.commission??commissionFor(sale,term,o.operationKind||'activation'))));
 };
 const transfer=o=>Math.max(0,Number(o.amountToAdmin??(amount(o)-commission(o))));
 $('#resFinanceSales').textContent=money(approved.reduce((sum,o)=>sum+amount(o),0));
 $('#resFinanceCommission').textContent=money(approved.reduce((sum,o)=>sum+commission(o),0));
 $('#resFinanceTransfer').textContent=money(submitted.reduce((sum,o)=>sum+transfer(o),0));
 $('#resFinancePending').textContent=String(pending.length);
 const rows=[...paid].sort(sortNewest);
 $('#resFinanceRows').innerHTML=rows.length?rows.map(o=>{
  const sale=amount(o),comm=commission(o),toAdmin=transfer(o);
  return `<tr>
   <td data-label="ID"><span class="finance-id">${escapeHtml(o.id)}</span></td>
   <td data-label="Fecha">${o.createdAt?.seconds?new Intl.DateTimeFormat('es-AR',{dateStyle:'short'}).format(new Date(o.createdAt.seconds*1000)):'—'}</td>
   <td data-label="Cliente">${escapeHtml(o.customerName||'—')}</td>
   <td data-label="Servicio">${escapeHtml(o.serviceName||'—')}</td>
   <td data-label="Venta">${money(sale)}</td>
   <td data-label="Comisión">${money(comm)}</td>
   <td data-label="A transferir">${money(toAdmin)}</td>
   <td data-label="Estado"><span class="pill ${pillClass(o.status)}">${statusLabel(o.status)}</span></td>
  </tr>`;
 }).join(''):'<tr><td colspan="8" class="empty">Todavía no hay ventas pagas registradas.</td></tr>';
 const schedule=all.filter(o=>['approved','delivered','admin_requested','request_sent','pending_admin'].includes(o.status)).sort((a,b)=>(a.renewalDate||'9999').localeCompare(b.renewalDate||'9999'));
 $('#resScheduleRows').innerHTML=schedule.length?schedule.map(o=>`<tr><td data-label="Cliente">${escapeHtml(o.customerName||'—')}</td><td data-label="Servicio">${escapeHtml(o.serviceName||'—')}<small class="muted id-cell">${o.operationKind==='renewal'?'Renovación':'Activación'}</small></td><td data-label="Activación">${escapeHtml(o.deliveryDate||o.activationDate||'—')}</td><td data-label="Vencimiento">${escapeHtml(o.renewalDate||'Sin cargar')}</td><td data-label="Estado"><span class="pill ${pillClass(o.status)}">${statusLabel(o.status)}</span></td><td data-label="Acción"><button class="btn secondary small" data-schedule-account="${o.id}" data-kind="${o.kind}">Editar</button></td></tr>`).join(''):'<tr><td colspan="6" class="empty">Todavía no cargaste fechas de servicios activos.</td></tr>';
 $('#resScheduleRows').querySelectorAll('[data-schedule-account]').forEach(b=>b.onclick=()=>openSchedule(b.dataset.scheduleAccount,b.dataset.kind));
}
const priceModal=$('#priceModal');
function openPriceModal(id,kind){
 const item=(kind==='lead'?liveLeads:liveOrders).find(x=>x.id===id);if(!item)return;
 $('#priceRequestId').value=id;$('#priceRequestKind').value=kind;
 $('#finalSalePrice').value=Number(item.salePrice??item.priceQuoted??0);
 updatePricePreview();priceModal.classList.remove('hidden');
}
function updatePricePreview(){
 const id=$('#priceRequestId').value,kind=$('#priceRequestKind').value;
 const item=(kind==='lead'?liveLeads:liveOrders).find(x=>x.id===id);if(!item)return;
 const amount=Number($('#finalSalePrice').value||0),commission=commissionFor(amount,termsById[item.serviceId]||{},item.operationKind||'activation');
 $('#priceCommissionPreview').textContent=money(commission);$('#priceTransferPreview').textContent=money(Math.max(0,amount-commission));
}
$('#finalSalePrice').addEventListener('input',updatePricePreview);
$('#closePriceModal').addEventListener('click',()=>priceModal.classList.add('hidden'));
$('#cancelPriceModal').addEventListener('click',()=>priceModal.classList.add('hidden'));
priceModal.addEventListener('click',e=>{if(e.target===priceModal)priceModal.classList.add('hidden');});
$('#priceForm').addEventListener('submit',async e=>{
 e.preventDefault();const id=$('#priceRequestId').value,kind=$('#priceRequestKind').value;
 const item=(kind==='lead'?liveLeads:liveOrders).find(x=>x.id===id);if(!item)return;
 const salePrice=Number($('#finalSalePrice').value||0);if(salePrice<=0)return;
 const commission=commissionFor(salePrice,termsById[item.serviceId]||{},item.operationKind||'activation');
 try{
  await updateDoc(doc(db,kind==='lead'?'leads':'orders',id),{salePrice,commission,amountToAdmin:Math.max(0,salePrice-commission),priceEditedAt:serverTimestamp(),updatedAt:serverTimestamp()});
  priceModal.classList.add('hidden');await load();
 }catch(err){alert('No se pudo actualizar el precio: '+err.message);}
});
async function uploadProof(input){
 const file=input.files?.[0];if(!file)return;const id=input.dataset.proof,kind=input.dataset.kind;
 if(!file.type.startsWith('image/')){alert('Seleccioná una imagen válida.');input.value='';return;}
 if(file.size>8*1024*1024){alert('La imagen no puede superar 8 MB.');input.value='';return;}
 const label=input.closest('label'),span=label?.querySelector('span'),previous=span?.textContent;
 input.disabled=true;if(span)span.textContent='Subiendo imagen…';
 try{
  const url=await uploadImage(file);
  await updateDoc(doc(db,kind==='lead'?'leads':'orders',id),{proofUrl:url,proofUploadedAt:serverTimestamp()});
  await load();alert('Comprobante cargado correctamente. Ya podés enviar la solicitud al administrador.');
 }catch(e){alert('No se pudo cargar el comprobante: '+e.message);}
 finally{input.disabled=false;if(span&&previous)span.textContent=previous;input.value='';}
}
const scheduleModal=$('#scheduleModal');
function openSchedule(id,kind){const item=(kind==='lead'?liveLeads:liveOrders).find(x=>x.id===id);if(!item)return;$('#scheduleId').value=id;$('#scheduleKind').value=kind;$('#scheduleOperationKind').value=item.operationKind||'activation';$('#scheduleActivationDate').value=item.activationDate||'';$('#scheduleDeliveryDate').value=item.deliveryDate||'';$('#scheduleRenewalDate').value=item.renewalDate||'';$('#scheduleMessage').classList.add('hidden');scheduleModal.classList.remove('hidden');}
function closeSchedule(){scheduleModal.classList.add('hidden');}
$('#closeScheduleModal').addEventListener('click',closeSchedule);$('#cancelScheduleModal').addEventListener('click',closeSchedule);scheduleModal.addEventListener('click',e=>{if(e.target===scheduleModal)closeSchedule();});
$('#scheduleForm').addEventListener('submit',async e=>{e.preventDefault();const id=$('#scheduleId').value,kind=$('#scheduleKind').value;try{await updateDoc(doc(db,kind==='lead'?'leads':'orders',id),{operationKind:$('#scheduleOperationKind').value,activationDate:$('#scheduleActivationDate').value||$('#scheduleDeliveryDate').value||'',deliveryDate:$('#scheduleDeliveryDate').value||'',renewalDate:$('#scheduleRenewalDate').value||'',scheduleUpdatedAt:serverTimestamp(),updatedAt:serverTimestamp()});closeSchedule();await load();}catch(err){showMessage($('#scheduleMessage'),err.message,'error');}});
const modal=$('#orderModal');
function openModal(){renderServiceOptions();$('#orderForm').reset();$('#priceField').classList.add('hidden');updateOperationPreview();modal.classList.remove('hidden');$('#customerName').focus();}
function closeModal(){modal.classList.add('hidden');}
$('#newOrder').addEventListener('click',openModal);$('#newOrderAlt').addEventListener('click',openModal);$('#closeModal').addEventListener('click',closeModal);$('#cancelModal').addEventListener('click',closeModal);
modal.addEventListener('click',e=>{if(e.target===modal)closeModal();});
function updateOperationPreview(){const price=$('#orderType').value==='paid'?Number($('#salePrice').value||0):0;const term=termsById[$('#serviceSelect').value]||{};const kind=$('#operationKind').value;const comm=commissionFor(price,term,kind);$('#operationCommissionValue').textContent=money(comm);$('#operationTransferValue').textContent=money(Math.max(0,price-comm));$('#operationKindField').classList.toggle('hidden',$('#orderType').value!=='paid');const paid=$('#orderType').value==='paid';$('#activationDateField').classList.toggle('hidden',!paid);const service=serviceItems.find(s=>s.id===$('#serviceSelect').value);$('#renewalDateField').classList.toggle('hidden',!paid||service?.recurrent===false);$('#activationDate').required=false;$('#renewalDate').required=false;}
$('#orderType').addEventListener('change',()=>{$('#priceField').classList.toggle('hidden',$('#orderType').value!=='paid');updateOperationPreview();});
$('#operationKind').addEventListener('change',updateOperationPreview);$('#salePrice').addEventListener('input',updateOperationPreview);
$('#serviceSelect').addEventListener('change',()=>{const selected=serviceItems.find(x=>x.id===$('#serviceSelect').value);const demoOption=$('#orderType').querySelector('option[value="demo"]');demoOption.disabled=!!selected&&selected.allowDemo!==true;if(demoOption.disabled&&$('#orderType').value==='demo')$('#orderType').value='paid';$('#priceField').classList.toggle('hidden',$('#orderType').value!=='paid');updateOperationPreview();});
$('#orderForm').addEventListener('submit',async e=>{
 e.preventDefault();const button=e.submitter,type=$('#orderType').value,serviceId=$('#serviceSelect').value;
 const salePrice=type==='demo'?0:Number($('#salePrice').value||0);
 if(!serviceId){showMessage($('#orderMessage'),'Seleccioná un servicio activo.','error');return;}
 if(type==='paid'&&(!Number.isFinite(salePrice)||salePrice<=0)){showMessage($('#orderMessage'),'Ingresá un precio válido.','error');return;}
 const selectedTerms=termsById[serviceId]||{};if(type==='paid'&&salePrice<Number(selectedTerms.minPrice||0)){showMessage($('#orderMessage'),`El precio mínimo permitido es ${money(selectedTerms.minPrice)}.`,'error');return;}
 const service=serviceItems.find(s=>s.id===serviceId),term=termsById[serviceId]||{};
 const operationKind=$('#operationKind').value||'activation';const commission=type==='demo'?0:commissionFor(salePrice,term,operationKind);
 button.disabled=true;button.textContent='Guardando…';
 try{
  await addDoc(collection(db,'orders'),{resellerId:user.uid,customerName:$('#customerName').value.trim(),customerPhone:$('#customerPhone').value.trim(),serviceId,serviceName:service.name,type,operationKind,activationDate:$('#activationDate').value||'',renewalDate:$('#renewalDate').value||'',salePrice,recommendedPrice:Number(service.promoPrice||0)||Number(service.publicPrice||0),commission,amountToAdmin:Math.max(0,salePrice-commission),commissionType:term.commissionType||'percent',commissionValue:Number(term.commissionValue||0),status:'draft',createdAt:serverTimestamp()});
  closeModal();await load();showView('operaciones');
 }catch(err){showMessage($('#orderMessage'),'No se pudo guardar: '+err.message,'error');}
 finally{button.disabled=false;button.textContent='Guardar operación';}
});
async function sendRequest(id,kind){
 const waWindow=window.open('about:blank','_blank');
 try{
  const ref=doc(db,kind==='lead'?'leads':'orders',id),snap=await getDoc(ref);
  if(!snap.exists()){if(waWindow)waWindow.close();return;}
  const o=snap.data();if(o.resellerId!==user.uid){if(waWindow)waWindow.close();return;}
  if(o.type==='paid'&&!o.proofUrl){
    if(waWindow)waWindow.close();
    alert('Antes de enviar una venta paga, adjuntá el comprobante desde la columna “Comprobante”.');
    const proofInput=[...document.querySelectorAll('[data-proof]')].find(el=>el.dataset.proof===id&&el.dataset.kind===kind);
    proofInput?.closest('tr')?.scrollIntoView({behavior:'smooth',block:'center'});
    proofInput?.focus();
    return;
   }
  const attemptNo=Number(o.adminRequestCount||0)+1;
  const finalPrice=Number(o.salePrice??o.priceQuoted??0);
  const commission=o.type==='demo'?0:Number(o.commission??commissionFor(finalPrice,termsById[o.serviceId]||{},o.operationKind||'activation'));
  const amountToAdmin=Math.max(0,finalPrice-commission);
  const msg=`${o.type==='demo'?'🎁 SOLICITUD DE DEMO':'📩 SOLICITUD DE SERVICIO'}
ID SOLICITUD: ${id}
Intento: ${attemptNo}
Revendedor: ${profile.name}
ID revendedor: ${user.uid}
Cliente: ${o.customerName}
WhatsApp cliente: ${o.customerPhone}
Servicio: ${o.serviceName}
Movimiento: ${o.operationKind==='renewal'?'Renovación':'Activación'}
Fecha activación: ${o.activationDate||'No informada'}
Próximo vencimiento: ${o.renewalDate||'No informado'}
Modalidad: ${o.type==='demo'?'Demo gratuita':o.type==='paid'?'Venta paga':'Consulta'}
Importe informado: ${money(finalPrice)}
Comisión estimada: ${money(commission)}
Monto a transferir: ${money(amountToAdmin)}
Comprobante: ${o.proofUrl||'No adjuntado'}

Solicito gestionar esta solicitud.`;
  await addDoc(collection(db,'leadAttempts'),{requestId:id,resellerId:user.uid,requestKind:kind,attemptNo,createdAt:serverTimestamp(),channel:'whatsapp'});
  await updateDoc(ref,{status:kind==='lead'?'admin_requested':'request_sent',adminRequestCount:attemptNo,lastRequestedAt:serverTimestamp(),salePrice:finalPrice,commission,amountToAdmin,updatedAt:serverTimestamp()});
  await load();
  if(adminWhatsapp&&waWindow)waWindow.location.href=waLink(adminWhatsapp,msg);
  else {if(waWindow)waWindow.close();alert(adminWhatsapp?'Solicitud registrada, pero el navegador bloqueó la apertura de WhatsApp.':'Solicitud registrada. Configurá el WhatsApp administrador en Master para abrir el chat.');}
 }catch(e){if(waWindow)waWindow.close();alert('No se pudo registrar el envío: '+e.message);}
}
async function copyLandingLink(button){try{await navigator.clipboard.writeText($('#landingUrl').textContent);const old=button.textContent;button.textContent='¡Enlace copiado!';window.rdToast&&window.rdToast('Enlace copiado');setTimeout(()=>button.textContent=old,2200);}catch(e){alert('Copiá el enlace manualmente: '+$('#landingUrl').textContent);}}
$('#copyLanding').addEventListener('click',()=>copyLandingLink($('#copyLanding')));
$('#copyLandingHome').addEventListener('click',()=>copyLandingLink($('#copyLandingHome')));

// Renewal reminders: one modal per calendar day, repeated daily while due or overdue.
function dateDiff(dateStr){if(!dateStr)return null;const d=new Date(`${dateStr}T00:00:00`);if(Number.isNaN(d.getTime()))return null;const t=new Date();t.setHours(0,0,0,0);return Math.round((d-t)/86400000);}
function showRenewalAlerts(items){const due=items.filter(x=>x.renewalDate&&['approved','delivered','admin_requested','request_sent'].includes(x.status)).map(x=>({...x,days:dateDiff(x.renewalDate)})).filter(x=>x.days!==null&&x.days<=3).sort((a,b)=>a.days-b.days);if(!due.length)return;const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-'),key=`rd_reseller_${user.uid}_${today}`;if(localStorage.getItem(key))return;$('#renewalAlertList').innerHTML=due.map(x=>`<div class="renewal-alert-item"><div><b>${escapeHtml(x.customerName||'Cliente')} · ${escapeHtml(x.serviceName||'Servicio')}</b><small>ID ${escapeHtml(x.id)} · WhatsApp ${escapeHtml(x.customerPhone||'—')} · Vence ${escapeHtml(x.renewalDate)}</small></div><div class="renewal-alert-days">${x.days<0?`Vencido ${Math.abs(x.days)} d`:x.days===0?'VENCE HOY':`En ${x.days} días`}</div></div>`).join('');$('#renewalAlertModal').classList.remove('hidden');localStorage.setItem(key,'1');}
$('#closeRenewalAlert').addEventListener('click',()=>{$('#renewalAlertModal').classList.add('hidden');maybeShowCampaignNotice();});$('#dismissRenewalAlert').addEventListener('click',()=>{$('#renewalAlertModal').classList.add('hidden');maybeShowCampaignNotice();});
// Campaign inbox and optional landing publication.
async function loadCampaigns(){
 const [globalSnap,targetSnap,responseSnap]=await Promise.all([
  getDocs(query(collection(db,'campaigns'),where('targetMode','==','all'))),
  getDocs(query(collection(db,'campaigns'),where('targetResellerIds','array-contains',user.uid))),
  getDocs(query(collection(db,'campaignResponses'),where('resellerId','==',user.uid)))
 ]);
 const map=new Map();[...globalSnap.docs,...targetSnap.docs].forEach(d=>map.set(d.id,{id:d.id,...d.data()}));campaignItems=[...map.values()].filter(c=>c.status==='published').sort(sortNewest);campaignResponses=responseSnap.docs.map(d=>({id:d.id,...d.data()}));renderCampaigns();
}
function watchCampaigns(){
 const a=onSnapshot(query(collection(db,'campaigns'),where('targetMode','==','all')),()=>loadCampaigns());
 const b=onSnapshot(query(collection(db,'campaigns'),where('targetResellerIds','array-contains',user.uid)),()=>loadCampaigns());unsubCampaigns=[a,b];
}
function renderCampaigns(){const pending=campaignItems.filter(c=>!campaignResponses.some(r=>r.campaignId===c.id)).length;$('#campaignNavCount').textContent=String(pending);$('#campaignNavCount').classList.toggle('hidden',pending===0);$('#resellerCampaignList').innerHTML=campaignItems.length?campaignItems.map(c=>{const response=campaignResponses.find(r=>r.campaignId===c.id);return `<article class="reseller-campaign-card">${c.imageUrl?`<img class="campaign-flyer" src="${escapeHtml(c.imageUrl)}" alt="Flyer">`:''}<div><div class="campaign-item-head"><h3>${escapeHtml(c.title||'Novedad')}</h3><span class="pill ${response?.status==='accepted'?'green':response?.status==='dismissed'?'amber':'amber'}">${response?.status==='accepted'?'Aceptada':response?.status==='dismissed'?'Descartada':'Nueva'}</span></div><p>${escapeHtml(c.message||'')}</p><div class="campaign-meta">${c.showOnLanding?'Puede publicarse en tu landing':'Notificación interna'}</div><div class="campaign-actions">${!response?`<button class="btn btn-primary small" data-campaign-accept="${c.id}">Aceptar${c.showOnLanding?' y publicar':''}</button><button class="btn btn-ghost small" data-campaign-dismiss="${c.id}">Descartar</button>`:response.status==='accepted'&&c.showOnLanding?`<span class="pill green">Visible en tu landing</span><button class="btn danger small" data-promo-remove="${c.id}">Quitar de mi landing</button>`:''}</div></div></article>`;}).join(''):'<div class="empty">No tenés novedades por el momento.</div>';
 $('#resellerCampaignList').querySelectorAll('[data-campaign-accept]').forEach(b=>b.onclick=()=>respondCampaign(b.dataset.campaignAccept,'accepted'));
 $('#resellerCampaignList').querySelectorAll('[data-campaign-dismiss]').forEach(b=>b.onclick=()=>respondCampaign(b.dataset.campaignDismiss,'dismissed'));
 $('#resellerCampaignList').querySelectorAll('[data-promo-remove]').forEach(b=>b.onclick=()=>removeLandingPromo(b.dataset.promoRemove));
 $('#resellerCampaignList').querySelectorAll('[data-promo-publish]').forEach(b=>b.onclick=()=>publishLandingPromo(b.dataset.promoPublish));
 maybeShowCampaignNotice();
}
async function removeLandingPromo(id){
 if(!confirm('¿Quitar esta promoción de tu landing? La notificación seguirá en tu historial.'))return;
 try{await deleteDoc(doc(db,'publicCampaigns',user.uid,'items',id));await updateDoc(doc(db,'campaignResponses',`${id}_${user.uid}`),{landingPublished:false});await loadCampaigns();}
 catch(e){alert('No se pudo quitar la promoción: '+e.message);}
}
async function publishLandingPromo(id){
 const c=campaignItems.find(x=>x.id===id);if(!c||c.showOnLanding!==true)return;
 try{await setDoc(doc(db,'publicCampaigns',user.uid,'items',id),{campaignId:id,title:c.title||'',message:c.message||'',imageUrl:c.imageUrl||'',published:true,createdAt:serverTimestamp()});await updateDoc(doc(db,'campaignResponses',`${id}_${user.uid}`),{landingPublished:true});await loadCampaigns();}
 catch(e){alert('No se pudo publicar la promoción: '+e.message);}
}
function maybeShowCampaignNotice(){if(!$('#renewalAlertModal').classList.contains('hidden'))return;const first=campaignItems.find(c=>!campaignResponses.some(r=>r.campaignId===c.id));if(first&&!activeCampaign){activeCampaign=first;openCampaignNotice(first);}}
function openCampaignNotice(c){$('#campaignNoticeTitle').textContent=c.title||'Novedad';$('#campaignNoticeBody').innerHTML=`${c.imageUrl?`<img class="campaign-flyer" src="${escapeHtml(c.imageUrl)}" alt="Flyer">`:''}<p>${escapeHtml(c.message||'')}</p><small class="muted">${c.showOnLanding?'Si aceptás, también podrás publicarla en tu landing.':'Notificación para tu cuenta.'}</small>`;$('#acceptCampaign').textContent=c.showOnLanding?'Aceptar y publicar':'Aceptar';$('#campaignNoticeModal').classList.remove('hidden');}
async function respondCampaign(id,status){const c=campaignItems.find(x=>x.id===id);if(!c)return;try{const responseId=`${id}_${user.uid}`;await setDoc(doc(db,'campaignResponses',responseId),{campaignId:id,resellerId:user.uid,status,landingPublished:status==='accepted'&&c.showOnLanding===true,respondedAt:serverTimestamp()});if(status==='accepted'&&c.showOnLanding===true){await setDoc(doc(db,'publicCampaigns',user.uid,'items',id),{campaignId:id,title:c.title||'',message:c.message||'',imageUrl:c.imageUrl||'',published:true,createdAt:serverTimestamp()});}else if(status==='dismissed'){/* no public promo */}$('#campaignNoticeModal').classList.add('hidden');activeCampaign=null;await loadCampaigns();}catch(e){alert('No se pudo guardar tu respuesta: '+e.message);}}
$('#acceptCampaign').addEventListener('click',()=>{if(activeCampaign)respondCampaign(activeCampaign.id,'accepted');});
$('#laterCampaign').addEventListener('click',()=>{$('#campaignNoticeModal').classList.add('hidden');activeCampaign=null;});
$('#closeCampaignNotice').addEventListener('click',()=>{$('#campaignNoticeModal').classList.add('hidden');activeCampaign=null;});
