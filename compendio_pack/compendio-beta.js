/* COMPÊNDIO BETA — filtros no celular, "Limpar filtros", busca mais leve e atalho "/".
   Só muda a tela; nenhum item é alterado. */
(function(){
  const $=id=>document.getElementById(id);
  const toolbar=document.querySelector(".toolbar");
  const busca=$("search");
  if(!toolbar||!busca)return;
  const FILTROS=["category","source","livroFiltro","ordenarPor"];

  /* botão "Filtros (n)" no celular */
  const btn=document.createElement("button");
  btn.type="button";btn.id="lmFiltrosBtn";btn.className="btn";btn.setAttribute("aria-expanded","false");
  toolbar.firstElementChild.after(btn);
  btn.addEventListener("click",()=>{
    const aberto=toolbar.classList.toggle("lm-aberto");
    document.body.classList.toggle("lm-filtros-abertos",aberto);
    btn.setAttribute("aria-expanded",String(aberto));
  });

  /* limpar filtros */
  const limpar=document.createElement("button");
  limpar.type="button";limpar.id="lmLimpar";limpar.className="btn";limpar.textContent="Limpar filtros";limpar.hidden=true;
  ($("exportCatalogBtn")||toolbar.lastElementChild).before(limpar);
  function ativos(){return FILTROS.filter(id=>$(id)?.value).length+(busca.value.trim()?1:0)}
  function atualizar(){
    const n=ativos();
    btn.textContent=n?`Filtros (${n})`:"Filtros";
    limpar.hidden=!n;
  }
  function limparTudo(){
    FILTROS.forEach(id=>{const s=$(id);if(s&&s.value){s.value="";s.dispatchEvent(new Event("change",{bubbles:true}))}});
    if(busca.value){busca.value="";disparar()}
    atualizar();busca.focus();
  }
  limpar.addEventListener("click",limparTudo);
  FILTROS.forEach(id=>$(id)?.addEventListener("change",atualizar));

  /* busca: espera a pessoa parar de digitar antes de redesenhar 2.600 itens */
  let t=null;
  function disparar(){const ev=new Event("input",{bubbles:true});ev.lmDebounced=true;busca.dispatchEvent(ev)}
  window.addEventListener("input",ev=>{
    if(ev.target!==busca||ev.lmDebounced)return;
    ev.stopImmediatePropagation();
    clearTimeout(t);t=setTimeout(()=>{disparar();atualizar()},160);
  },true);

  /* "/" foca a busca */
  document.addEventListener("keydown",ev=>{
    if(ev.key!=="/"||ev.ctrlKey||ev.metaKey||ev.altKey)return;
    const a=document.activeElement;if(a&&(a.matches("input,textarea,select")||a.isContentEditable))return;
    ev.preventDefault();busca.focus();busca.select();
  });
  busca.setAttribute("aria-keyshortcuts","/");
  if(!busca.placeholder.includes("/"))busca.placeholder="Buscar por nome, descrição, tag…  ( / )";

  /* rótulos ligados aos campos (leitores de tela) */
  toolbar.querySelectorAll(".field").forEach(f=>{const l=f.querySelector("label"),c=f.querySelector("input,select");if(l&&c&&c.id)l.htmlFor=c.id});

  /* status "Compêndio carregado" só aparece enquanto carrega ou se der erro */
  const sync=$("sync");
  if(sync){const ver=()=>{const txt=(sync.textContent||"").toLowerCase();sync.classList.toggle("lm-quieto",!sync.classList.contains("error")&&!sync.classList.contains("saving")&&!/carregando|salvando|erro|falh/.test(txt))};
    new MutationObserver(ver).observe(sync,{childList:true,characterData:true,subtree:true,attributes:true,attributeFilter:["class"]});ver()}

  /* lista vazia: diz o porquê e oferece saída */
  const obsLista=new MutationObserver(()=>{
    const lista=$("compV5List");if(!lista)return;
    if(lista.children.length===1&&!lista.querySelector(".comp-item-row")&&!lista.querySelector(".lm-vazio")&&/nenhum item/i.test(lista.textContent)){
      lista.innerHTML=`<div class="lm-vazio">Nenhum item com esses filtros.<br><button type="button" class="btn">Limpar filtros</button></div>`;
      lista.querySelector("button").onclick=limparTudo;
    }
  });
  obsLista.observe(document.querySelector(".content")||document.body,{childList:true,subtree:true});
  /* emojis no lugar de ícones saem dos botões (o texto fica) */
  const EMOJI=/^[\p{Extended_Pictographic}\uFE0F\u200D]+\s*/u;
  const SEL="button:not(.comp-item-row),a.btn";
  function tirar(b){for(const x of b.childNodes){if(x.nodeType===3&&!x.textContent.trim())continue;
    if(x.nodeType===3&&EMOJI.test(x.textContent.trimStart()))x.textContent=x.textContent.trimStart().replace(EMOJI,"");
    else if(x.nodeType===1&&!x.children.length&&EMOJI.test(x.textContent)&&!x.textContent.replace(EMOJI,"").trim())x.remove();
    break}}
  function limparEmoji(n){if(n.matches?.(SEL))tirar(n);else if(!n.classList?.contains("comp-item-row"))n.querySelectorAll?.(SEL).forEach(tirar)}
  new MutationObserver(ms=>ms.forEach(m=>m.addedNodes.forEach(n=>n.nodeType===1&&limparEmoji(n)))).observe(document.body,{childList:true,subtree:true});
  limparEmoji(document);
  atualizar();
})();
