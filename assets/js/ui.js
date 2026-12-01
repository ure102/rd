/* RED DIGITAL · mejoras de interfaz (sin dependencias, no toca la lógica de Firebase) */
(function(){
  const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
  const mobile=()=>matchMedia('(max-width:760px)').matches;

  /* 1 · Tablas: completa data-label desde el encabezado para que en móvil se vean como tarjetas */
  function labelTable(table){
    const heads=$$('thead th',table).map(th=>th.textContent.trim());
    $$('tbody tr',table).forEach(tr=>{
      if($('td[colspan]',tr))return;
      [...tr.children].forEach((td,i)=>{if(!td.hasAttribute('data-label')&&heads[i])td.setAttribute('data-label',heads[i]);});
    });
  }
  $$('table').forEach(t=>{
    labelTable(t);
    const body=$('tbody',t); if(body)new MutationObserver(()=>labelTable(t)).observe(body,{childList:true});
  });

  /* 1b · Tooltips en el menú lateral compacto (tablet) */
  $$('.nav-item').forEach(b=>{const l=b.querySelector('span:not(.nav-icon):not(.nav-count)');if(l&&!b.title)b.title=l.textContent.trim();});

  /* 2 · Contadores del menú: se ocultan cuando valen 0 */
  $$('.nav-count').forEach(el=>{
    const sync=()=>{ if(el.textContent.trim()==='0'||!el.textContent.trim())el.setAttribute('data-zero',''); else el.removeAttribute('data-zero'); };
    sync(); new MutationObserver(sync).observe(el,{childList:true,characterData:true,subtree:true});
  });

  /* 3 · Modales: bloquear scroll del fondo y cerrar con Escape */
  const modals=$$('.modal-backdrop,.public-modal');
  const syncLock=()=>document.body.classList.toggle('modal-open',modals.some(m=>!m.classList.contains('hidden')));
  modals.forEach(m=>new MutationObserver(syncLock).observe(m,{attributes:true,attributeFilter:['class']}));
  syncLock();
  document.addEventListener('keydown',e=>{
    if(e.key!=='Escape')return;
    const open=modals.filter(m=>!m.classList.contains('hidden')).pop(); if(!open)return;
    const x=$('.icon-close,.modal-x',open); if(x)x.click(); else open.classList.add('hidden');
  });
  modals.forEach(m=>m.addEventListener('click',e=>{ if(e.target===m&&m.classList.contains('modal-backdrop')){const x=$('.icon-close',m); if(x)x.click(); else m.classList.add('hidden');} }));

  /* 4 · Barra inferior: centrar el ítem activo y mostrar/ocultar el degradado de scroll */
  const nav=$('.app-nav');
  if(nav){
    const fade=()=>nav.classList.toggle('no-fade',nav.scrollWidth-nav.clientWidth<6||nav.scrollLeft+nav.clientWidth>=nav.scrollWidth-6);
    nav.addEventListener('scroll',fade,{passive:true}); addEventListener('resize',fade); fade();
    nav.addEventListener('click',e=>{const b=e.target.closest('.nav-item'); if(b&&mobile())b.scrollIntoView({inline:'center',block:'nearest',behavior:'smooth'});});
    new MutationObserver(()=>{const a=$('.nav-item.active',nav); if(a&&mobile())a.scrollIntoView({inline:'center',block:'nearest'});}).observe(nav,{subtree:true,attributes:true,attributeFilter:['class']});
  }

  /* 5 · Menú de usuario en móvil (el botón de cerrar sesión del menú lateral no se ve en pantallas chicas) */
  const avatar=$('.topbar-user .user-avatar'), logout=$('#logout');
  if(avatar&&logout){
    avatar.setAttribute('role','button'); avatar.setAttribute('tabindex','0'); avatar.setAttribute('aria-label','Cuenta');
    const close=()=>{const m=$('.user-menu'); if(m)m.remove();};
    const open=()=>{
      if($('.user-menu')){close();return;}
      const name=($('#masterName')||$('#welcome')||{}).textContent||'Mi cuenta';
      const role=($('.user-meta small')||{}).textContent||'';
      const menu=document.createElement('div'); menu.className='user-menu';
      menu.innerHTML='<div class="user-menu-head"><b></b><small></small></div><button type="button"><svg class="ico" viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/></svg>Cerrar sesión</button>';
      $('b',menu).textContent=name; $('small',menu).textContent=role.charAt(0)+role.slice(1).toLowerCase();
      $('button',menu).addEventListener('click',()=>logout.click());
      $('.topbar-user').appendChild(menu);
    };
    avatar.addEventListener('click',()=>{ if(mobile())open(); });
    avatar.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&mobile()){e.preventDefault();open();} });
    document.addEventListener('click',e=>{ if(!e.target.closest('.topbar-user'))close(); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape')close(); });
  }

  /* 6 · Aviso breve al copiar el enlace de la landing */
  window.rdToast=function(text){
    $$('.toast').forEach(t=>t.remove());
    const t=document.createElement('div'); t.className='toast'; t.setAttribute('role','status'); t.textContent=text;
    document.body.appendChild(t); setTimeout(()=>t.remove(),2200);
  };
})();
