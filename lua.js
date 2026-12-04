/* Fases da lua de Malkharya (La Magie)
   - Ciclo fixo de 30 dias, sincronizado com cada mês do calendário.
   - Cada fase ocupa os dias definidos na tabela lunar da campanha. */
(function(){
  const CICLO=30;
  const NOMES=['Lua Nova','Lua Crescente','Quarto Crescente','Gibosa Crescente','Lua Cheia','Gibosa Minguante','Quarto Minguante','Lua Minguante'];
  const LIMITES=[3,7,11,15,18,22,26,30];
  const mod=(a,b)=>((a%b)+b)%b;

  // o índice da timeline começa em zero; o dia do mês começa em um
  function fase(t){
    const dia=mod(Math.floor(t),CICLO)+1;
    const i=LIMITES.findIndex(limite=>dia<=limite);
    const ang=i*Math.PI/4;
    const luz=(1-Math.cos(ang))/2;
    return{indice:i,nome:NOMES[i],principal:i%2===0,idade:mod(t,CICLO),luz,ang,crescente:i<4};
  }

  const NS='http://www.w3.org/2000/svg';
  // desenho: disco escuro + parte iluminada (limbo + terminador elíptico)
  function svg(t,cls){
    const f=fase(t);
    const s=document.createElementNS(NS,'svg');
    s.setAttribute('viewBox','-1.15 -1.15 2.3 2.3');
    s.setAttribute('class','lua-fase'+(cls?' '+cls:'')+(f.indice===4?' lua-cheia':'')+(f.indice===0?' lua-nova':''));
    s.setAttribute('role','img');
    s.setAttribute('aria-label',f.nome);
    const titulo=document.createElementNS(NS,'title');
    titulo.textContent=`${f.nome} · ${Math.round(f.luz*100)}% iluminada`;
    s.append(titulo);
    const disco=document.createElementNS(NS,'circle');
    disco.setAttribute('r','1');disco.setAttribute('class','lua-sombra');s.append(disco);
    if(f.indice===4){
      const c=document.createElementNS(NS,'circle');c.setAttribute('r','1');c.setAttribute('class','lua-luz');s.append(c);
    }else if(f.indice!==0){
      const rx=Math.abs(Math.cos(f.ang)).toFixed(3);
      const cosPos=Math.cos(f.ang)>0;
      const d=f.crescente
        ?`M0,-1A1,1 0 0 1 0,1A${rx},1 0 0 ${cosPos?0:1} 0,-1Z`
        :`M0,-1A1,1 0 0 0 0,1A${rx},1 0 0 ${cosPos?1:0} 0,-1Z`;
      const p=document.createElementNS(NS,'path');p.setAttribute('d',d);p.setAttribute('class','lua-luz');s.append(p);
    }
    const aro=document.createElementNS(NS,'circle');
    aro.setAttribute('r','1');aro.setAttribute('class','lua-aro');s.append(aro);
    return s;
  }

  // aparência compartilhada pelas duas timelines (usa as cores do tema da página)
  const css=document.createElement('style');
  css.id='lua-malkharya-style';
  css.textContent=`
.lua-fase{width:15px;height:15px;flex:none;display:inline-block;vertical-align:middle;overflow:visible}
.lua-fase .lua-sombra{fill:color-mix(in srgb,var(--ink,#3a2a1a) 58%,var(--panel,#f3e8d0))}
.lua-fase .lua-luz{fill:#fffaeb}
.lua-fase .lua-aro{fill:none;stroke:color-mix(in srgb,var(--ink,#3a2a1a) 60%,transparent);stroke-width:.1}
.lua-fase.lua-cheia{filter:drop-shadow(0 0 3px rgba(230,190,90,.9))}
.lua-fase.lua-nova .lua-sombra{fill:color-mix(in srgb,var(--ink,#3a2a1a) 75%,var(--panel,#f3e8d0))}
.lua-dia{margin-left:auto;display:inline-flex;align-items:center;opacity:.92}
.lua-dia.lua-principal .lua-fase{width:17px;height:17px}
.lua-legenda{display:inline-flex;align-items:center;gap:6px;color:var(--mut,#7a6a55);font-size:12px;font-weight:400}
.lua-legenda .lua-fase{width:19px;height:19px}
@media(max-width:700px){.lua-fase{width:11px;height:11px}.lua-dia.lua-principal .lua-fase{width:13px;height:13px}}
`;
  (document.head||document.documentElement).append(css);

  // ícone pequeno para a célula do dia
  function dia(t){
    const f=fase(t);
    const w=document.createElement('span');
    w.className='lua-dia'+(f.principal?' lua-principal':'');
    w.title=`${f.nome} · ${Math.round(f.luz*100)}% iluminada`;
    w.append(svg(t));
    return w;
  }
  // ícone + nome, para o cabeçalho da agenda
  function legenda(t){
    const f=fase(t);
    const w=document.createElement('span');w.className='lua-legenda';
    const txt=document.createElement('span');txt.textContent=f.nome;
    w.append(svg(t),txt);
    return w;
  }

  window.LuaMalkharya={CICLO,fase,svg,dia,legenda};
})();
