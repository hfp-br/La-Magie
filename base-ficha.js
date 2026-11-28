/* Base da Equipe nas fichas — jogador (index.html) e NPC (npcsync.html).

   1) Botão do caixote (desenho em img/icones) em cada item do inventário: guarda no baú da base (comum ou
      pessoal desta ficha). Ordem segura: primeiro o banco guarda o item
      (base_bau_guardar); só depois a ficha tira a quantidade e salva. Se a
      gravação da ficha falhar, o item fica nos dois lugares (nunca some).
   2) Botão "Cofre da guilda" junto do dinheiro: depositar ou sacar moedas.
      - Jogador: o banco mexe em fichas.dinheiro_* e no caixa numa transação só.
      - NPC (o dinheiro fica no projeto Npcs Do Mestre): depositar = o banco põe
        no caixa e depois a ficha tira as moedas dela e salva; sacar = o banco
        tira do caixa e manda as moedas pela caixa de entrega (refeicoes-ficha.js).
   NPC precisa de sessão de Mestre no Projeto Players (a mesma do Gerenciador de
   Combate, da Base ou da ficha de jogador). Tirar itens do baú: base.html. */
(function () {
  const URL_PLAYERS = "https://drkcfrhjgkztdtneuofr.supabase.co";
  const KEY_PLAYERS = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const ehNpc = typeof NPC_ID !== "undefined" && !!NPC_ID;
  // desenhos da guilda (game-icons.net, CC BY 3.0; créditos em img/icones/CREDITOS.md)
  const PASTA_ICONES = new URL("img/icones/", document.currentScript?.src || location.href).href;
  const desenho = (nome, px) => `<span aria-hidden="true" style="display:inline-block;width:${px}px;height:${px}px;vertical-align:-3px;background:currentColor;` +
    `-webkit-mask:url('${PASTA_ICONES}${nome}.svg') center/contain no-repeat;mask:url('${PASTA_ICONES}${nome}.svg') center/contain no-repeat"></span>`;
  const num = (v, p = 0) => { const n = Number(v); return Number.isFinite(n) ? n : p; };
  // T$ (tibares) primeiro: moeda principal
  const MOEDAS = [["t", "moneyT", "T$"], ["pl", "moneyPL", "PL"], ["po", "moneyPO", "PO"], ["pp", "moneyPP", "PP"], ["pc", "moneyPC", "PC"]];
  let bases = [];          // [{ id, nome }] em que esta ficha é membro
  let pronto = false, fichaDasBases = null, cli = null;

  const eu = () => (ehNpc ? { tipo: "npc", id: String(NPC_ID) } : { tipo: "jogador", id: String(FICHA_ID) });
  const fichaPronta = () => typeof conteudo !== "undefined" && typeof isOwner !== "undefined" && isOwner &&
    (ehNpc ? typeof npcAtual !== "undefined" && !!npcAtual : typeof FICHA_ID !== "undefined" && !!FICHA_ID && typeof sb !== "undefined");

  function avisar(texto) {
    let t = document.getElementById("baseFichaToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "baseFichaToast";
      t.setAttribute("role", "status");
      t.style.cssText = "position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:99999;max-width:min(92vw,520px);" +
        "padding:10px 16px;border-radius:12px;background:#3d2b1d;color:#fbf3e2;font:14px Georgia,serif;box-shadow:0 8px 24px rgba(0,0,0,.3);" +
        "opacity:0;transition:opacity .25s;pointer-events:none;text-align:center";
      document.body.append(t);
    }
    t.textContent = texto;
    t.style.opacity = "1";
    clearTimeout(avisar.timer);
    avisar.timer = setTimeout(() => (t.style.opacity = "0"), 4600);
  }
  const msgErro = e => String(e?.message || e || "erro").replace(/^.*?ERROR:\s*/, "");

  /* ---------- cliente e bases ---------- */
  async function cliente() {
    if (cli) return cli;
    if (!ehNpc) return (cli = typeof sb !== "undefined" ? sb : null);
    if (!window.supabase) return null;
    // NPC: a ficha usa o projeto "Npcs Do Mestre"; a sessão de Mestre no Projeto Players
    // vem do Gerenciador de Combate (la-magie-combate) ou da Base / ficha de jogador.
    for (const opcoes of [{ auth: { storageKey: "la-magie-combate" } }, {}]) {
      const c = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS, opcoes);
      const { data } = await c.auth.getSession();
      if (data?.session) return (cli = c);
    }
    return null;
  }

  async function carregarBases() {
    if (!fichaPronta()) return false;
    try {
      const c = await cliente();
      if (!c) return false;
      const me = eu();
      if (ehNpc) {
        const { data, error } = await c.from("bases").select("id,equipe_nome,membros").order("equipe_nome");
        if (error) return false;
        bases = (data || []).filter(b => (b.membros || []).some(m => m.tipo === "npc" && String(m.id) === me.id))
          .map(b => ({ id: b.id, nome: b.equipe_nome }));
      } else {
        const { data, error } = await c.rpc("minhas_bases");
        if (error) return false;
        bases = (data || []).filter(b => (b.minhas_fichas || []).includes(me.id)).map(b => ({ id: b.id, nome: b.equipe_nome }));
      }
      fichaDasBases = me.id;
      pronto = true;
      return true;
    } catch (e) { return false; }
  }

  /* ---------- diálogo genérico ---------- */
  const estiloCampo = "border:1px solid #b08f5c;background:#fffaf0;border-radius:7px;padding:5px 8px;font:inherit;min-width:0";
  function dialogo(id, html) {
    let d = document.getElementById(id);
    if (!d) {
      d = document.createElement("dialog");
      d.id = id;
      d.style.cssText = "border:1px solid #b08f5c;border-radius:12px;padding:0;background:#f4e9d2;color:#2f2216;width:min(440px,calc(100vw - 24px));box-shadow:0 20px 50px rgba(30,20,10,.4);font:16px Georgia,serif";
      document.body.append(d);
    }
    d.innerHTML = `<form method="dialog" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px">${html}
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
        <button type="button" data-cancelar>Cancelar</button>
        <button type="submit" data-ok style="background:#8e2a1f;color:#fff3e0;border:1px solid #6b1d15;border-radius:7px;padding:5px 12px">Confirmar</button>
      </div></form>`;
    d.querySelectorAll("select,input").forEach(e => { if (e.type !== "radio") e.style.cssText = estiloCampo; });
    d.querySelector("[data-cancelar]").onclick = () => d.close();
    return d;
  }
  const rotulo = t => `<label style="display:flex;flex-direction:column;gap:3px;font-size:14px">${t}</label>`;
  const seletorBase = () => bases.length > 1
    ? rotulo(`Equipe<select data-base>${bases.map((b, i) => `<option value="${i}"></option>`).join("")}</select>`) : "";
  function preencherBases(d) {
    const s = d.querySelector("[data-base]");
    if (s) [...s.options].forEach((o, i) => (o.textContent = bases[i].nome));
  }
  const baseEscolhida = d => bases[num(d.querySelector("[data-base]")?.value, 0)] || bases[0];

  /* ---------- 1) guardar item ---------- */
  async function guardar(itemId) {
    if (!fichaPronta()) return;
    const item = (conteudo.inventario || []).find(i => i.id === itemId);
    if (!item) return;
    const max = Math.max(0, Math.trunc(num(item.quantidade, 0)));
    if (max < 1) return avisar("Este item está com quantidade 0.");
    if (!bases.length) return avisar(ehNpc ? "Este NPC não está em nenhuma equipe com base (ou falta a sessão de Mestre)." : "Esta ficha não está numa equipe com base.");

    const d = dialogo("baseFichaDlgItem", `<strong style="font-size:18px">${desenho("armazem", 18)} Levar para a guilda</strong>
      <span data-info style="color:#86705a;font-size:14px"></span>
      ${seletorBase()}
      ${rotulo(`Baú<select data-bau><option value="comum">Armazém da guilda (toda a equipe)</option><option value="meu">Baú do ${ehNpc ? "quarto deste NPC" : "meu quarto (só eu e o Mestre)"}</option></select>`)}
      ${rotulo(`Quantidade<input type="number" data-qtd min="1" step="1">`)}`);
    preencherBases(d);
    d.querySelector("[data-info]").textContent = `${item.nome} — há ${max} na ficha`;
    const q = d.querySelector("[data-qtd]"); q.max = max; q.value = max;
    d.querySelector("[data-ok]").textContent = "Guardar";

    d.querySelector("form").onsubmit = async ev => {
      ev.preventDefault();
      const qtd = Math.min(max, Math.max(1, Math.trunc(num(q.value, 1))));
      const pessoal = d.querySelector("[data-bau]").value === "meu";
      const base = baseEscolhida(d);
      const me = eu();
      d.querySelector("[data-ok]").disabled = true;
      const copia = JSON.parse(JSON.stringify(item));
      delete copia.ativo;
      const c = await cliente();
      const { error } = await c.rpc("base_bau_guardar", {
        p_base: base.id, p_item: copia, p_quantidade: qtd,
        p_dono_tipo: pessoal ? me.tipo : null, p_dono_id: pessoal ? me.id : null,
        p_origem_ficha: ehNpc ? null : me.id
      });
      if (error) { d.querySelector("[data-ok]").disabled = false; return avisar("Não deu para guardar: " + msgErro(error)); }
      d.close();
      window.Som?.tocar("couro");
      // só agora tira da ficha (o item já está seguro no baú)
      const atual = (conteudo.inventario || []).find(i => i.id === itemId);
      if (atual) {
        const resta = Math.max(0, num(atual.quantidade) - qtd);
        if (resta > 0) atual.quantidade = resta;
        else conteudo.inventario = conteudo.inventario.filter(i => i.id !== itemId);
      }
      try { sincronizarAtaquesDeItensInventario(); renderizarAtaques(); } catch (e) { /* sem ataques */ }
      try { renderizarInventario(); } catch (e) { console.warn(e); }
      try { atualizarPesoInventario(); } catch (e) { /* ficha sem peso */ }
      try { updateSheet(); } catch (e) { console.warn(e); }
      try {
        await salvarConteudo();
        avisar(`${qtd}× ${item.nome} guardado ${pessoal ? "no baú do quarto" : "no armazém"} (${base.nome}).`);
      } catch (e) {
        console.warn(e);
        avisar("O item foi para o baú, mas a ficha não salvou. Recarregue a ficha e confira o inventário.");
      }
    };
    d.showModal();
  }

  /* ---------- 2) caixa ---------- */
  const lerBolsa = () => Object.fromEntries(MOEDAS.map(([k, id]) => [k, Math.max(0, Math.trunc(num(document.getElementById(id)?.value)))]));
  function mudarBolsa(delta, salvar) {
    for (const [k, id] of MOEDAS) {
      const campo = document.getElementById(id);
      if (!campo || !delta[k]) continue;
      campo.value = Math.max(0, num(campo.value) + delta[k]);
      if (salvar) {
        campo.dispatchEvent(new Event("input", { bubbles: true }));
        campo.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    try { updateSheet(); } catch (e) { /* ok */ }
  }

  async function abrirCaixa() {
    if (!fichaPronta()) return;
    if (!pronto) await carregarBases();
    if (!bases.length) return avisar(ehNpc ? "Este NPC não está em nenhuma equipe com base (ou falta a sessão de Mestre)." : "Esta ficha não está numa equipe com base.");
    const bolsa = lerBolsa();
    const campos = MOEDAS.map(([k, , rot]) => rotulo(`${rot}<input type="number" min="0" step="1" value="0" data-m="${k}">`)).join("");
    const d = dialogo("baseFichaDlgCaixa", `<strong style="font-size:18px">${desenho("cofre", 18)} Cofre da guilda</strong>
      ${seletorBase()}
      <div style="display:flex;gap:14px;font-size:15px">
        <label><input type="radio" name="bfSentido" value="dep" checked> Depositar</label>
        <label><input type="radio" name="bfSentido" value="saq"> Sacar</label>
      </div>
      <span data-info style="color:#86705a;font-size:14px"></span>
      <div style="display:grid;grid-template-columns:repeat(5,1fr);gap:8px">${campos}</div>
      ${rotulo(`Motivo<input type="text" data-motivo maxlength="300" placeholder="opcional">`)}`);
    preencherBases(d);
    const info = d.querySelector("[data-info]");
    const atualizarInfo = () => {
      const dep = d.querySelector('input[name="bfSentido"]:checked').value === "dep";
      info.textContent = dep ? `Na bolsa: ${bolsa.t} T$ · ${bolsa.pl} PL, ${bolsa.po} PO, ${bolsa.pp} PP, ${bolsa.pc} PC`
        : (ehNpc ? "As moedas chegam nesta ficha em alguns segundos." : "As moedas entram na sua bolsa na hora.");
      d.querySelector("[data-ok]").textContent = dep ? "Depositar" : "Sacar";
    };
    d.querySelectorAll('input[name="bfSentido"]').forEach(r => (r.onchange = atualizarInfo));
    atualizarInfo();

    d.querySelector("form").onsubmit = async ev => {
      ev.preventDefault();
      const dep = d.querySelector('input[name="bfSentido"]:checked').value === "dep";
      const v = Object.fromEntries([...d.querySelectorAll("[data-m]")].map(i => [i.dataset.m, Math.max(0, Math.trunc(num(i.value)))]));
      if (!(v.t + v.pc + v.pp + v.po + v.pl > 0)) return avisar("Ponha algum valor.");
      if (dep && MOEDAS.some(([k]) => v[k] > bolsa[k])) return avisar("A bolsa não tem essas moedas.");
      const base = baseEscolhida(d), me = eu(), motivo = d.querySelector("[data-motivo]").value.trim();
      const c = await cliente();
      d.querySelector("[data-ok]").disabled = true;
      const args = { p_base: base.id, p_t: v.t, p_pc: v.pc, p_pp: v.pp, p_po: v.po, p_pl: v.pl, p_motivo: motivo };
      let fn;
      if (dep) { fn = ehNpc ? "base_caixa_npc_depositar" : "base_caixa_depositar"; args[ehNpc ? "p_npc" : "p_ficha"] = me.id; }
      else { fn = "base_caixa_retirar"; args.p_destino_tipo = me.tipo; args.p_destino_id = me.id; }
      const { error } = await c.rpc(fn, args);
      if (error) { d.querySelector("[data-ok]").disabled = false; return avisar("Não deu: " + msgErro(error)); }
      d.close();
      window.Som?.tocar("moedas");
      const delta = Object.fromEntries(MOEDAS.map(([k]) => [k, dep ? -v[k] : v[k]]));
      if (ehNpc) {
        // NPC: depósito tira daqui e salva; saque chega pela caixa de entrega
        if (dep) mudarBolsa(delta, true);
        else window.RefeicoesFicha?.buscarEntregas?.();
      } else {
        // jogador: o banco já gravou; só acompanha na tela (o Realtime confirma)
        mudarBolsa(delta, false);
      }
      avisar(`${dep ? "Depositado no" : "Sacado do"} cofre de ${base.nome}.`);
    };
    d.showModal();
  }

  function botaoCaixa() {
    if (document.getElementById("baseFichaCaixaBtn")) return;
    const grade = document.querySelector(".money-grid");
    if (!grade) return;
    const b = document.createElement("button");
    b.type = "button";
    b.id = "baseFichaCaixaBtn";
    b.innerHTML = `${desenho("cofre", 15)} Cofre da guilda`;
    b.title = "Depositar ou sacar moedas do cofre da guilda";
    b.style.cssText = "margin-top:8px;border:1px solid #b08f5c;background:linear-gradient(180deg,#fbf3e2,#ecdcbc);color:#3b2a1c;border-radius:8px;padding:4px 10px;font:13px Georgia,serif;cursor:pointer";
    b.addEventListener("click", abrirCaixa);
    grade.insertAdjacentElement("afterend", b);
  }

  /* ---------- botões ---------- */
  function decorar() {
    if (!fichaPronta()) return;
    // trocou de ficha na mesma aba: busca as bases da ficha nova
    if (pronto && fichaDasBases !== eu().id) {
      pronto = false;
      carregarBases().then(ok => ok && decorar());
      return;
    }
    const caixaBtn = document.getElementById("baseFichaCaixaBtn");
    if (!pronto || !bases.length) { if (caixaBtn) caixaBtn.hidden = true; return; }
    botaoCaixa();
    document.getElementById("baseFichaCaixaBtn").hidden = false;
    document.querySelectorAll("#inventoryList .inventory-compact-row").forEach(row => {
      const id = row.dataset.inventoryItemId;
      const acoes = row.querySelector(".inventory-compact-actions");
      if (!id || !acoes || acoes.querySelector(".base-guardar")) return;
      const item = (conteudo.inventario || []).find(i => i.id === id);
      if (!item || item.refeicaoAtiva) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "inventory-compact-use base-guardar";
      b.innerHTML = desenho("armazem", 16);
      b.title = "Levar para a guilda (armazém ou baú do quarto)";
      b.setAttribute("aria-label", `Guardar ${item.nome || "item"} no baú da base`);
      b.addEventListener("click", ev => { ev.stopPropagation(); guardar(id); });
      acoes.prepend(b);
    });
  }

  if (typeof renderizarInventario === "function") {
    const anterior = renderizarInventario;
    renderizarInventario = function (...args) {
      const r = anterior.apply(this, args);
      decorar();
      return r;
    };
  }
  // a ficha carrega depois do login; tenta algumas vezes até saber de quem é
  let tentativas = 0;
  const tentar = async () => {
    if (await carregarBases()) { decorar(); return; }
    if (++tentativas < 20) setTimeout(tentar, 3000);
  };
  setTimeout(tentar, 2500);
  window.BaseFicha = { recarregar: async () => { await carregarBases(); decorar(); }, abrirCaixa };
})();
