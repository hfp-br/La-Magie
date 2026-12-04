/* TEMA BETA — junta os botões flutuantes "Portal" e "Som" num dock só
   e faz o botão Portal das páginas beta levar ao Portal beta.
   Só carregado pelas páginas *_beta.html. */
(function(){
  const base=document.currentScript?.src||location.href;
  const portalBeta=new URL('portal/index_beta.html',base).href;
  function montar(){
    const portal=document.getElementById('laMagiePortalLink');
    const som=document.getElementById('laMagieSomBtn');
    if(!portal&&!som)return false;
    /* página com lugar próprio para o Som (o Portal): o botão vai para o topo e não há dock cobrindo o conteúdo */
    const slot=document.getElementById('lmSomSlot');
    if(slot){if(som&&som.parentNode!==slot){slot.append(som);document.body.classList.add('lm-som-no-topo')}return !!som}
    let dock=document.getElementById('lmDock');
    if(!dock){dock=document.createElement('nav');dock.id='lmDock';dock.setAttribute('aria-label','Atalhos do site');document.body.append(dock)}
    if(portal&&portal.parentNode!==dock){portal.href=portalBeta;portal.setAttribute('aria-label','Portal');portal.innerHTML='<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" style="margin-right:6px"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>Portal';dock.prepend(portal)}
    if(som&&som.parentNode!==dock){
      if(portal&&!dock.querySelector('.lm-dock-sep')){const s=document.createElement('span');s.className='lm-dock-sep';s.setAttribute('aria-hidden','true');dock.append(s)}
      dock.append(som);
    }
    document.body.classList.add('lm-com-dock');
    return !!som&&(!!portal||!document.querySelector('script[src*="portal-link"]'));
  }
  /* o dock some ao rolar para baixo e volta ao rolar para cima (não cobre o conteúdo) */
  /* vale para a página e para listas com rolagem própria (ex.: lista do Compêndio) */
  const ultimos=new WeakMap();
  document.addEventListener('scroll',ev=>{const d=document.getElementById('lmDock');if(!d)return;
    const alvo=ev.target===document?document.scrollingElement:ev.target;if(!alvo)return;
    const y=alvo.scrollTop,ant=ultimos.get(alvo)??0;
    if(Math.abs(y-ant)<6)return;d.classList.toggle('lm-escondido',y>ant&&y>60);ultimos.set(alvo,y)},{passive:true,capture:true});
  function tentar(n){if(montar()||n>40)return;setTimeout(()=>tentar(n+1),150)}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>tentar(0));else tentar(0);
})();
