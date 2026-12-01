export const $ = (s, root=document) => root.querySelector(s);
export const money = n => new Intl.NumberFormat('es-AR',{style:'currency',currency:'ARS',maximumFractionDigits:0}).format(Number(n||0));
export const cleanPhone = value => String(value||'').replace(/\D/g,'');
export const waLink = (phone,message) => `https://wa.me/${cleanPhone(phone)}?text=${encodeURIComponent(message)}`;
export const showMessage = (el,message,type='') => { if(!el)return; el.textContent=message; el.className=`notice ${type}`; el.classList.remove('hidden'); };
export const escapeHtml = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
