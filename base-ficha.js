/* Baú da Base nas fichas de jogador (index.html).

   Se a ficha aberta é do jogador logado e está numa equipe com base
   (ver base.html e supabase/migrations/20261128120000_base_equipe.sql),
   cada item do inventário ganha o botão 📦 para guardar no baú da base:
   baú comum ou o baú pessoal desta ficha.

   Ordem segura: primeiro o banco guarda o item (base_bau_guardar); só depois
   a ficha tira a quantidade do inventário e salva. Se a gravação da ficha
   falhar, o item fica nos dois lugares (nunca some).
   O caminho de volta (tirar do baú) usa a caixa de entrega de refeicoes-ficha.js. */
(function () {
  const num = (v, p = 0) => { const n = Number(v); return Number.isFinite(n) ? n : p; };
  let bases = [];      // [{ id, nome }] em que esta ficha é membro
  let pronto = false;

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
    avisar.timer = setTimeout(() => (t.style.opacity = "0"), 4200);
  }

  const fichaPronta = () => typeof conteudo !== "undefined" && typeof isOwner !== "undefined" && isOwner &&
    typeof FICHA_ID !== "undefined" && FICHA_ID && typeof sb !== "undefined";

  async function carregarBases() {
    if (!fichaPronta()) return false;
    try {
      const { data, error } = await sb.rpc("minhas_bases");
      if (error) return false;
      bases = (data || []).filter(b => (b.minhas_fichas || []).includes(String(FICHA_ID))).map(b => ({ id: b.id, nome: b.nome }));
      fichaDasBases = String(FICHA_ID);
      pronto = true;
      return true;
    } catch (e) { return false; }
  }

  /* ---------- diálogo ---------- */
  function dialogo() {
    let d = document.getElementById("baseFichaDlg");
    if (d) return d;
    d = document.createElement("dialog");
    d.id = "baseFichaDlg";
    d.style.cssText = "border:1px solid #b08f5c;border-radius:12px;padding:0;background:#f4e9d2;color:#2f2216;width:min(420px,calc(100vw - 24px));box-shadow:0 20px 50px rgba(30,20,10,.4);font:16px Georgia,serif";
    d.innerHTML = `<form method="dialog" style="padding:16px 18px;display:flex;flex-direction:column;gap:10px">
      <strong style="font-size:18px">📦 Guardar no baú da base</strong>
      <span id="bfInfo" style="color:#86705a;font-size:14px"></span>
      <label style="display:flex;flex-direction:column;gap:3px;font-size:14px">Base<select id="bfBase"></select></label>
      <label style="display:flex;flex-direction:column;gap:3px;font-size:14px">Baú<select id="bfBau"><option value="comum">Baú comum (toda a equipe)</option><option value="meu">Meu baú pessoal</option></select></label>
      <label style="display:flex;flex-direction:column;gap:3px;font-size:14px">Quantidade<input type="number" id="bfQtd" min="1" step="1"></label>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:4px">
        <button type="button" id="bfCancelar">Cancelar</button>
        <button type="submit" id="bfOk" style="background:#8e2a1f;color:#fff3e0;border:1px solid #6b1d15;border-radius:7px;padding:5px 12px">Guardar</button>
      </div></form>`;
    d.querySelectorAll("select,input").forEach(e => (e.style.cssText = "border:1px solid #b08f5c;background:#fffaf0;border-radius:7px;padding:5px 8px;font:inherit"));
    document.body.append(d);
    d.querySelector("#bfCancelar").onclick = () => d.close();
    return d;
  }

  async function guardar(itemId) {
    if (!fichaPronta()) return;
    const item = (conteudo.inventario || []).find(i => i.id === itemId);
    if (!item) return;
    const max = Math.max(0, Math.trunc(num(item.quantidade, 0)));
    if (max < 1) return avisar("Este item está com quantidade 0.");
    if (!bases.length) return avisar("Esta ficha não está numa equipe com base.");

    const d = dialogo();
    d.querySelector("#bfInfo").textContent = `${item.nome} — você tem ${max}`;
    d.querySelector("#bfBase").innerHTML = bases.map(b => `<option value="${b.id}"></option>`).join("");
    [...d.querySelector("#bfBase").options].forEach((o, i) => (o.textContent = bases[i].nome));
    d.querySelector("#bfBase").parentElement.style.display = bases.length > 1 ? "" : "none";
    const q = d.querySelector("#bfQtd"); q.max = max; q.value = max;
    d.querySelector("#bfOk").disabled = false;

    d.querySelector("form").onsubmit = async ev => {
      ev.preventDefault();
      const qtd = Math.min(max, Math.max(1, Math.trunc(num(q.value, 1))));
      const pessoal = d.querySelector("#bfBau").value === "meu";
      const baseId = d.querySelector("#bfBase").value;
      d.querySelector("#bfOk").disabled = true;
      // cópia limpa: o banco ignora id e quantidade do item
      const copia = JSON.parse(JSON.stringify(item));
      delete copia.ativo;
      const { error } = await sb.rpc("base_bau_guardar", {
        p_base: baseId, p_item: copia, p_quantidade: qtd,
        p_dono_tipo: pessoal ? "jogador" : null, p_dono_id: pessoal ? String(FICHA_ID) : null,
        p_origem_ficha: String(FICHA_ID)
      });
      if (error) {
        d.querySelector("#bfOk").disabled = false;
        return avisar("Não deu para guardar: " + (error.message || error));
      }
      d.close();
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
        avisar(`${qtd}× ${item.nome} guardado no ${pessoal ? "seu baú pessoal" : "baú comum"}.`);
      } catch (e) {
        console.warn(e);
        avisar("O item foi para o baú, mas a ficha não salvou. Recarregue a ficha e confira o inventário.");
      }
    };
    d.showModal();
  }

  /* ---------- botão em cada item ---------- */
  let fichaDasBases = null;
  function decorar() {
    if (!fichaPronta()) return;
    // trocou de ficha na mesma aba: busca as bases da ficha nova
    if (pronto && fichaDasBases !== String(FICHA_ID)) {
      pronto = false;
      carregarBases().then(ok => ok && decorar());
      return;
    }
    if (!pronto || !bases.length) return;
    document.querySelectorAll("#inventoryList .inventory-compact-row").forEach(row => {
      const id = row.dataset.inventoryItemId;
      const acoes = row.querySelector(".inventory-compact-actions");
      if (!id || !acoes || acoes.querySelector(".base-guardar")) return;
      const item = (conteudo.inventario || []).find(i => i.id === id);
      if (!item || item.refeicaoAtiva) return;
      const b = document.createElement("button");
      b.type = "button";
      b.className = "inventory-compact-use base-guardar";
      b.textContent = "📦";
      b.title = "Guardar no baú da base";
      b.setAttribute("aria-label", `Guardar ${item.nome || "item"} no baú da base`);
      b.addEventListener("click", ev => { ev.stopPropagation(); guardar(id); });
      acoes.prepend(b);
    });
  }

  function ligar() {
    if (typeof renderizarInventario !== "function") return;
    const anterior = renderizarInventario;
    renderizarInventario = function (...args) {
      const r = anterior.apply(this, args);
      decorar();
      return r;
    };
  }

  ligar();
  // a ficha carrega depois do login; tenta algumas vezes até saber quem é o dono
  let tentativas = 0;
  const tentar = async () => {
    if (await carregarBases()) { decorar(); return; }
    if (++tentativas < 20) setTimeout(tentar, 3000);
  };
  setTimeout(tentar, 2500);
  window.BaseFicha = { recarregar: async () => { await carregarBases(); decorar(); } };
})();
