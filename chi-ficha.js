/* Chi do Monge (ficha de jogador)
   Painel no molde do de Pontos de Mana, com uma cola rápida das técnicas.
   Só aparece quando o nome da classe tem "Monge". Fica na aba Ficha e na aba Combate.

   Máximo = nível de Monge (o nível da ficha, ou o digitado no Modo Edição) + máscara, se estiver em uso.
   Descanso curto ou longo recupera tudo.

   Técnicas: as três básicas sempre existem. As outras conhecidas (Mão de Cura, Defletir Ataques...) só
   aparecem se a habilidade estiver na ficha. Qualquer outra habilidade cujo texto fale em gastar Pontos
   de Foco/Chi/Ki também entra na lista. A pessoa marca quais quer ver no acesso rápido.

   Guardado em conteudo.chiConfig:
     atual, gastoExtra, mascara, bonusMascara, nivelMonge, marcadas, metabolismoUsado */
(function(){
  const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const num=(v,p=0)=>{const n=Number(v);return Number.isFinite(n)?n:p};
  const inteiro=v=>Math.max(0,Math.trunc(num(v,0)));
  const sinal=n=>`${n<0?'−':'+'} ${Math.abs(n)}`;

  const dono=()=>Boolean(typeof isOwner!=='undefined'&&isOwner);
  const editando=()=>dono()&&Boolean(document.getElementById('editModeToggle')?.checked);
  const ehMonge=()=>/\bmonge\b|\bmonja\b/.test(norm(document.getElementById('configClassName')?.value||document.getElementById('classSectionTitle')?.textContent));
  const nivelFicha=()=>Math.max(1,num(document.getElementById('level')?.value,1));
  const modDe=a=>{try{return num(getMods()?.[a],0)}catch{return 0}};
  const profic=()=>{try{return num(proficiency(nivelFicha()),2)}catch{return 2}};
  const dado=n=>n>=17?'1d12':n>=11?'1d10':n>=5?'1d8':'1d6';

  // habilidades escritas na ficha
  const habilidades=()=>['classe','talentos','obsidiana','raca','origem','antecedente']
    .flatMap(k=>Array.isArray(conteudo?.[k])?conteudo[k]:[]);
  const textoDe=h=>norm(`${h?.name??''} ${h?.description??''}`);

  /* Cada técnica: opções {custo, acao, texto}. "busca" = precisa existir na ficha. */
  const TECNICAS=[
    {id:'defesa-paciente',nome:'Defesa Paciente',busca:/defesa paciente/,basica:true,opcoes:()=>[
      {custo:0,acao:'Ação Bônus',texto:'Desengajar.'},
      {custo:1,acao:'Ação Bônus',texto:'Desengajar e Esquivar.'}]},
    {id:'passo-do-vento',nome:'Passo do Vento',busca:/passo do vento/,basica:true,opcoes:()=>[
      {custo:0,acao:'Ação Bônus',texto:'Correr.'},
      {custo:1,acao:'Ação Bônus',texto:'Desengajar e Correr. Distância de salto dobrada durante o turno.'}]},
    {id:'torrente-de-golpes',nome:'Torrente de Golpes',busca:/torrente de golpes/,basica:true,opcoes:c=>[
      {custo:1,acao:'Ação Bônus',texto:'Dois Ataques Desarmados.'+(c.tem(/mao de cura/)?' Pode trocar um deles pela Mão de Cura, sem gastar Chi na cura.':'')}]},
    {id:'mao-de-cura',nome:'Mão de Cura',busca:/mao de cura/,opcoes:c=>[
      {custo:1,acao:'Ação',texto:`Toca uma criatura e cura ${c.dado} ${sinal(c.sab)} PV.`}]},
    {id:'mao-de-dolo',nome:'Mão de Dolo',busca:/mao de dolo/,opcoes:c=>[
      {custo:1,acao:'1× por turno',texto:`Ao acertar um Ataque Desarmado e causar dano: ${c.dado} ${sinal(c.sab)} de dano Necrótico adicional.`}]},
    {id:'defletir-ataques',nome:'Defletir Ataques',busca:/defletir ataques/,opcoes:c=>[
      {custo:0,acao:'Reação',texto:`Atingida por dano Contundente, Cortante ou Perfurante: reduz 1d10 ${sinal(c.des+c.nivel)} do dano.`},
      {custo:1,acao:'Se o dano cair a 0',texto:`Redireciona a uma criatura à vista (1,5 m se corpo a corpo, 18 m se à distância e sem Cobertura Total). Salvaguarda de Destreza CD ${c.cd} ou sofre 2${c.dado.slice(1)} ${sinal(c.des)}, do mesmo tipo do ataque.`}]},
    {id:'metabolismo-incomum',nome:'Metabolismo Incomum',busca:/metabolismo incomum/,opcoes:c=>[
      {especial:'metabolismo',custo:0,acao:'Ao jogar Iniciativa',texto:`Restaura todo o Chi e recupera ${c.dado} ${sinal(c.nivel)} PV. Uma vez por Descanso Longo.`}]}
  ];
  const BASICAS=TECNICAS.filter(t=>t.basica).map(t=>t.id);
  const FALA_DE_CHI=/(?:pontos? de (?:foco|chi|ki|shi)|\d+ (?:chi|ki|shi)\b)/;

  function bonusDaMascara(){
    for(const h of habilidades()){
      const t=textoDe(h);
      if(!t.includes('mascara'))continue;
      const m=t.match(/(\d+) (?:pontos? )?(?:de )?(?:chi|ki|shi|foco)\b/);
      if(m)return Number(m[1]);
    }
    return 0;
  }
  function config(){
    const c=conteudo?.chiConfig&&typeof conteudo.chiConfig==='object'?conteudo.chiConfig:{};
    return{atual:null,gastoExtra:0,mascara:false,bonusMascara:null,nivelMonge:null,metabolismoUsado:false,...c,
      marcadas:Array.isArray(c.marcadas)?c.marcadas:BASICAS};
  }
  const nivelMonge=c=>c.nivelMonge!=null?inteiro(c.nivelMonge):nivelFicha();
  const valorMascara=c=>c.bonusMascara!=null?inteiro(c.bonusMascara):bonusDaMascara();
  const maximo=c=>nivelMonge(c)+(c.mascara?valorMascara(c):0);
  const atualDe=c=>c.atual==null?maximo(c):Math.min(maximo(c),inteiro(c.atual));

  function contexto(c){
    const hs=habilidades().map(textoDe),nivel=nivelMonge(c);
    return{nivel,dado:dado(nivel),sab:modDe('wis'),des:modDe('dex'),cd:8+modDe('wis')+profic(),tem:re=>hs.some(t=>re.test(t))};
  }
  function tecnicas(ctx){
    const lista=TECNICAS.filter(t=>t.basica||ctx.tem(t.busca)).map(t=>({id:t.id,nome:t.nome,opcoes:t.opcoes(ctx)}));
    // outras habilidades da ficha que gastam Chi
    habilidades().forEach(h=>{
      const t=textoDe(h);
      if(!h?.id||!FALA_DE_CHI.test(t)||t.includes('mascara')||TECNICAS.some(x=>x.busca.test(t)))return;
      const m=t.match(/(?:gast\w*|custo:?|por) (\d+) (?:pontos? de )?(?:foco|chi|ki|shi)\b/);
      if(!m)return;
      lista.push({id:'ficha:'+h.id,nome:String(h.name||'Habilidade').trim(),completo:String(h.description||'').trim(),
        opcoes:[{custo:Number(m[1]),acao:'Da ficha',texto:''}]});
    });
    return lista;
  }

  function salvar(c){conteudo.chiConfig=c;agendarSalvamentoConteudo();desenhar()}

  function mudar(delta){
    const c=config();
    c.atual=Math.max(0,Math.min(maximo(c),atualDe(c)+delta));
    if(delta>0)c.gastoExtra=0;
    salvar(c);
  }
  function descansar(longo){
    const c=config();c.atual=maximo(c);c.gastoExtra=0;
    if(longo)c.metabolismoUsado=false;
    salvar(c);
  }
  // O Chi gasto continua gasto: tirar e recolocar a máscara não recupera pontos
  function trocarMascara(ligada){
    const c=config(),gasto=maximo(c)-atualDe(c)+inteiro(c.gastoExtra);
    c.mascara=ligada;
    const max=maximo(c);
    c.atual=Math.max(0,max-gasto);c.gastoExtra=Math.max(0,gasto-max);
    salvar(c);
  }

  // painéis: aba Ficha (com configuração) e aba Combate
  const HOSTS=['chiPanel','chiPanelCombat'];
  const hosts=()=>HOSTS.map(id=>document.getElementById(id)).filter(Boolean);
  function criarPaineis(){
    const ficha=document.getElementById('pmSection'),combate=document.getElementById('pmPanelCombat');
    if(ficha&&!document.getElementById('chiPanel'))
      ficha.insertAdjacentHTML('afterend','<div class="section" data-chi-bloco hidden><div class="section-title">Chi</div><div id="chiPanel" class="panel pm-painel chi-painel"></div></div>');
    if(combate&&!document.getElementById('chiPanelCombat'))
      combate.insertAdjacentHTML('afterend','<div data-chi-bloco hidden><div class="section-title">Chi</div><div id="chiPanelCombat" class="resource-block pm-painel chi-painel"></div></div>');
  }

  function desenhar(){
    if(typeof conteudo==='undefined')return;
    const mostra=ehMonge();
    document.querySelectorAll('[data-chi-bloco]').forEach(b=>{b.hidden=!mostra});
    if(mostra)hosts().forEach(desenharEm);
  }
  function desenharEm(host){
    const c=config(),ctx=contexto(c),max=maximo(c),atual=atualDe(c),d=dono(),masc=valorMascara(c);
    const todas=tecnicas(ctx),marcadas=todas.filter(t=>c.marcadas.includes(t.id));
    const pct=max>0?atual/max*100:0;

    const opcao=(t,o,i)=>{
      const usado=o.especial==='metabolismo'&&c.metabolismoUsado;
      const falta=o.custo>atual;
      const botao=!d||(!o.custo&&!o.especial)?'':
        `<button type="button" class="pm-btn" data-usar="${esc(t.id)}" data-opcao="${i}"${usado||falta?' disabled':''} aria-label="Usar ${esc(t.nome)}">${usado?'Já usado':falta?'Sem Chi':o.especial?'Restaurar':'Usar'}</button>`;
      return`<div class="chi-opcao"><span class="chi-custo${o.custo?'':' livre'}">${o.custo?`${o.custo} Chi`:'Grátis'}</span>
        <span class="chi-texto"><b>${esc(o.acao)}</b>${o.texto?` · ${esc(o.texto)}`:''}</span>${botao}</div>`;
    };
    const cartao=t=>`<article class="chi-tecnica"><h4>${esc(t.nome)}</h4>${t.opcoes.map((o,i)=>opcao(t,o,i)).join('')}
      ${t.completo?`<details data-det="${esc(t.id)}"${host._chiDet?.has(t.id)?' open':''}><summary>Ler a habilidade</summary><p>${esc(t.completo)}</p></details>`:''}</article>`;

    host.innerHTML=`<div class="pm-topo">
      <div class="pm-valor"><span class="pm-atual">${atual}</span><span class="pm-sep">/</span><span class="pm-max">${max}</span><small>Chi</small></div>
      ${d?`<div class="pm-botoes">
        <button type="button" class="pm-btn" data-chi="-1" title="Gastar 1 Chi">−1</button>
        <button type="button" class="pm-btn" data-chi="1" title="Recuperar 1 Chi">+1</button>
        <button type="button" class="pm-btn" data-chi="curto" title="Recupera todo o Chi">Descanso curto</button>
        <button type="button" class="pm-btn" data-chi="longo" title="Recupera todo o Chi e o Metabolismo Incomum">Descanso longo</button>
      </div>`:''}</div>
      <div class="pm-barra" role="meter" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${atual}" aria-label="Pontos de Chi"><span style="width:${pct}%"></span></div>
      <div class="chi-linha">
        <span class="pm-formula">Nível de Monge ${nivelMonge(c)}${c.mascara&&masc?` + ${masc} (máscara)`:''} = ${max}</span>
        <span class="chi-cd" title="8 + Sabedoria + proficiência">CD <b>${ctx.cd}</b></span>
        <span class="chi-cd" title="Dado de Artes Marciais">Dado <b>${ctx.dado}</b></span>
        ${masc?`<label class="chi-check"><input type="checkbox" data-chi-mascara${c.mascara?' checked':''}${d?'':' disabled'}> Usando a máscara (+${masc})</label>`:''}
      </div>
      ${marcadas.length?`<div class="chi-tecnicas">${marcadas.map(cartao).join('')}</div>`:'<div class="pm-formula">Nenhuma técnica marcada.</div>'}
      ${d?`<details class="chi-escolher" data-det="escolher"${host._chiDet?.has('escolher')?' open':''}><summary>Escolher técnicas do acesso rápido</summary>
        <div class="chi-lista">${todas.map(t=>`<label class="chi-check"><input type="checkbox" data-chi-marcar="${esc(t.id)}"${c.marcadas.includes(t.id)?' checked':''}> ${esc(t.nome)}</label>`).join('')}</div></details>`:''}
      ${editando()&&host.id==='chiPanel'?`<div class="pm-config">
        <label>Nível de Monge<input type="number" min="0" data-chi-config="nivelMonge" value="${esc(c.nivelMonge??'')}" placeholder="${nivelFicha()}" title="Vazio: usa o nível da ficha"></label>
        <label>Chi da máscara<input type="number" min="0" data-chi-config="bonusMascara" value="${esc(c.bonusMascara??'')}" placeholder="${bonusDaMascara()}" title="Vazio: lê da habilidade da máscara"></label>
      </div>`:''}`;
  }

  function usar(id,i){
    const c=config(),o=tecnicas(contexto(c)).find(t=>t.id===id)?.opcoes[i];
    if(!o)return;
    if(o.especial==='metabolismo'){
      if(c.metabolismoUsado)return;
      c.metabolismoUsado=true;c.atual=maximo(c);c.gastoExtra=0;salvar(c);
    }else if(o.custo<=atualDe(c))mudar(-o.custo);
  }

  function ligarHost(host){
    host._chiDet=new Set();
    host.addEventListener('click',e=>{
      const b=e.target.closest('button');if(!b||!dono())return;
      if(b.dataset.usar)usar(b.dataset.usar,Number(b.dataset.opcao));
      else if(b.dataset.chi==='curto'||b.dataset.chi==='longo')descansar(b.dataset.chi==='longo');
      else if(b.dataset.chi)mudar(Number(b.dataset.chi));
    });
    host.addEventListener('change',e=>{
      if(!dono())return;
      const el=e.target,marcar=el.dataset.chiMarcar,campo=el.dataset.chiConfig;
      if('chiMascara' in el.dataset)trocarMascara(el.checked);
      else if(marcar){
        const c=config();
        c.marcadas=c.marcadas.filter(x=>x!==marcar);
        if(el.checked)c.marcadas.push(marcar);
        salvar(c);
        [...host.querySelectorAll('[data-chi-marcar]')].find(x=>x.dataset.chiMarcar===marcar)?.focus();
      }else if(campo){
        const c=config(),cheio=atualDe(c)>=maximo(c);
        c[campo]=el.value===''?null:inteiro(el.value);
        c.atual=cheio?maximo(c):atualDe(c);
        salvar(c);
      }
    });
    // toggle não sobe na árvore: escuta na captura para lembrar o que está aberto
    host.addEventListener('toggle',e=>{
      const id=e.target.dataset?.det;if(id&&e.target.isConnected)host._chiDet[e.target.open?'add':'delete'](id);
    },true);
  }

  function ligar(){
    criarPaineis();
    if(!hosts().length)return;
    hosts().forEach(ligarHost);
    ['editModeToggle','level','configClassName'].forEach(id=>document.getElementById(id)?.addEventListener('change',()=>setTimeout(desenhar,50)));
    if(typeof renderizarRecursos==='function'){
      const original=renderizarRecursos;
      renderizarRecursos=function(){const r=original.apply(this,arguments);desenhar();return r};
    }
    if(typeof updateSheet==='function'){
      const original=updateSheet;
      updateSheet=function(){const r=original.apply(this,arguments);desenhar();return r};
    }
    desenhar();
  }

  const css=document.createElement('style');
  css.id='chi-ficha-style';
  css.textContent=`
[data-chi-bloco][hidden]{display:none!important}
.chi-painel .pm-atual{color:#8a3a6b}
.chi-painel .pm-barra{background:rgba(138,58,107,.14);border-color:rgba(138,58,107,.4)}
.chi-painel .pm-barra span{background:linear-gradient(90deg,#8a3a6b,#cf7fae);box-shadow:0 0 8px rgba(207,127,174,.55);transition:width .35s ease-out}
.chi-painel .pm-btn:disabled{opacity:.5;cursor:not-allowed}
.chi-linha{display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px;font-size:.85rem}
.chi-check{display:inline-flex;align-items:center;gap:6px;font-size:.88rem;cursor:pointer;min-height:28px}
.chi-check input{width:auto;margin:0;flex:none}
.chi-tecnicas{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,270px),1fr));gap:8px}
.chi-tecnica{border:1px solid var(--line,#c9a96b);border-radius:10px;padding:8px 10px;display:grid;gap:6px;align-content:start;min-width:0}
.chi-tecnica h4{margin:0;font-size:.98rem}
.chi-opcao{display:grid;grid-template-columns:auto minmax(0,1fr) auto;align-items:center;gap:8px;font-size:.88rem;line-height:1.35}
.chi-custo{font-size:.74rem;font-weight:bold;border-radius:999px;padding:2px 8px;background:#8a3a6b;color:#fff;white-space:nowrap}
.chi-custo.livre{background:transparent;color:inherit;border:1px solid currentColor}
.chi-painel summary{cursor:pointer;font-size:.85rem;font-weight:bold;padding:4px 10px}
.chi-tecnica details p{margin:4px 10px 8px;white-space:pre-line;font-size:.85rem}
.chi-lista{display:flex;flex-wrap:wrap;gap:4px 16px;padding:4px 10px}
@media(prefers-reduced-motion:reduce){.chi-painel .pm-barra span{transition:none}}
`;
  document.head.append(css);

  if(document.getElementById('pmSection')||document.readyState!=='loading')ligar();else document.addEventListener('DOMContentLoaded',ligar);
  window.ChiFicha={desenhar};
})();
