/* SALVAR STATUS (beta) — mostra quando a ficha está salvando, salvou ou falhou.
   Antes, um erro de salvamento só ia para o console e o jogador nunca sabia.
   Observa toda escrita (update/insert/upsert/delete) feita pelo cliente `sb` da página,
   sem mudar o que é salvo. Se falhar, guarda a escrita e oferece "Tentar de novo". */
(function(){
  if(typeof sb==="undefined"||!sb?.from)return;
  const ESCRITAS=["update","insert","upsert","delete"];
  const falhas=new Map();          // chave → builder que falhou (repetível)
  let pendentes=0,timerOk=null,incerto=false;

  const chip=document.createElement("div");
  chip.id="lmSalvar";chip.setAttribute("role","status");chip.setAttribute("aria-live","polite");chip.hidden=true;
  const pôr=()=>document.body.append(chip);
  if(document.body)pôr();else document.addEventListener("DOMContentLoaded",pôr);

  function mostrar(){
    clearTimeout(timerOk);
    if(incerto&&!falhas.size){
      chip.hidden=false;chip.className="erro";
      chip.innerHTML=`<span class="ponto"></span><span>A conexão caiu: confira se o item novo apareceu</span><button type="button">Recarregar</button>`;
      chip.querySelector("button").onclick=()=>location.reload();
      return;
    }
    if(falhas.size){
      chip.hidden=false;chip.className="erro";
      const n=falhas.size;
      chip.innerHTML=`<span class="ponto"></span><span>${navigator.onLine?"Não salvou":"Sem internet: não salvou"} ${n>1?`(${n} alterações)`:""}</span><button type="button">Tentar de novo</button>`;
      chip.querySelector("button").onclick=tentarDeNovo;
      return;
    }
    if(pendentes>0){chip.hidden=false;chip.className="salvando";chip.innerHTML=`<span class="ponto"></span><span>Salvando…</span>`;return}
    chip.hidden=false;chip.className="ok";chip.innerHTML=`<span class="ponto"></span><span>Salvo</span>`;
    timerOk=setTimeout(()=>{chip.hidden=true},1800);
  }

  function observar(builder,metodo,campos){
    const thenOriginal=builder.then.bind(builder);
    builder.then=function(ok,falha){
      // a chave é montada aqui, depois dos filtros (.eq etc.): mesma linha + mesmos campos = mesma alteração
      const chave=`${metodo}:${builder.url?.href||""}:${campos}`;
      pendentes++;mostrar();
      return thenOriginal(res=>{
        pendentes--;
        if(res?.error){falhas.set(chave,builder);console.error("Erro ao salvar:",res.error)}
        else falhas.delete(chave);
        mostrar();
        return ok?ok(res):res;
      },err=>{
        pendentes--;
        // sem resposta: um insert pode já ter sido gravado, então não é repetido (evita item duplicado)
        if(metodo==="insert"){incerto=true}else falhas.set(chave,builder);
        mostrar();
        if(falha)return falha(err);throw err;
      });
    };
    builder.__thenOriginal=thenOriginal;
    return builder;
  }

  async function tentarDeNovo(){
    const lista=[...falhas.entries()];
    for(const [chave,b] of lista){
      pendentes++;mostrar();
      try{const res=await b.__thenOriginal(r=>r);pendentes--;if(res?.error)falhas.set(chave,b);else falhas.delete(chave)}
      catch{pendentes--}
      mostrar();
    }
  }

  const fromOriginal=sb.from.bind(sb);
  let seq=0;
  sb.from=function(tabela){
    const q=fromOriginal(tabela);
    ESCRITAS.forEach(m=>{
      const orig=q[m]?.bind(q);if(!orig)return;
      q[m]=function(...args){
        const b=orig(...args);
        // mesma tabela + mesmo campo = mesma alteração (a mais nova substitui a falha antiga)
        const campos=m==="update"&&args[0]&&typeof args[0]==="object"?Object.keys(args[0]).filter(k=>k!=="updated_at").sort().join(","):String(++seq);
        return observar(b,m,campos);
      };
    });
    return q;
  };
  addEventListener("online",()=>{if(falhas.size)tentarDeNovo()});
  addEventListener("beforeunload",ev=>{if(pendentes>0||falhas.size){ev.preventDefault();ev.returnValue=""}});
})();
