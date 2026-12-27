/* Formas do personagem na ficha do jogador (index.html): o mesmo personagem com fichas diferentes por forma
   (forma selvagem, licantropia, metamorfose), como as formas dos NPCs.

   Onde fica: dentro de fichas.conteudo_dinamico, em `formas` [{id, nome, dados}] e `formaAtivaId`. Não precisa de
   coluna nova. As colunas normais da ficha sempre têm a forma ATIVA, então combate, loja, cozinha e as outras
   páginas continuam lendo a ficha como antes.

   O que muda com a forma (FORMA_COLUNAS e FORMA_CONTEUDO): nome, classe, raça, antecedente, origem e talentos (nomes
   e listas; uma forma pode ser outra criatura, como um familiar), nível, XP, atributos, PV atual e temporário, CA,
   perícias treinadas, subtítulos, retrato, PV por nível, atributo de conjuração, ataques, magias, recursos (PM incluído), ações,
   lembretes e opções de combate, movimento, armadura e conjuração.
   O que é do personagem e não muda: dinheiro, inventário, notas, obsidiana, fundo, tema, cozinha.

   Formas guardadas antes da versão 2 não têm nome, classe, raça, antecedente, origem, talentos, nível e XP: na primeira troca
   elas ficam com os que estão na ficha, e daí em diante cada forma tem os seus.

   Trocar de forma: lê a ficha do banco, guarda o estado da forma atual nela, põe na ficha o estado da forma escolhida
   e recarrega a página. Só o dono da ficha troca; quem só vê (o Mestre por ?ficha=) vê o nome da forma ativa. */
(function () {
  const FORMA_VERSAO = 2;
  const FORMA_COLUNAS = ["nome_personagem", "classe_nome", "raca_nome", "antecedente_nome", "nivel", "xp", "vida_atual", "vida_temp", "modo_ca", "ca_manual",
    "forca", "destreza", "constituicao", "inteligencia", "sabedoria", "carisma",
    "proficiencias", "subtitulo", "subtitulo_combate", "retrato_url",
    "pv_base_nivel_1", "pv_por_nivel", "atributo_conjuracao"];
  const FORMA_CONTEUDO = ["classe", "raca", "antecedente", "origem", "origemNome", "talentos", "pmConfig", "chiConfig",
    "ataques", "magias", "recursos", "lembretesCombate", "acoesCombate", "togglesCombate",
    "efeitosPericia", "efeitosAtaque", "portrait", "movement", "armor", "spellcasting"];

  const g = name => { try { return eval(name); } catch (e) { return undefined; } };   // variáveis globais da ficha (let)
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  let ocupado = false, ultimo = "";

  const css = document.createElement("style");
  css.textContent = `
  .formas-ficha { display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-top:6px; font-size:13px; }
  .formas-ficha .rotulo { opacity:.75; letter-spacing:.06em; text-transform:uppercase; font-size:11px; }
  .formas-ficha select { font:inherit; padding:3px 8px; border-radius:8px; border:1px solid var(--line, #8886);
    background:var(--panel-strong, transparent); color:inherit; max-width:220px; }
  .formas-ficha button { font:inherit; font-size:12px; padding:3px 9px; border-radius:8px; cursor:pointer;
    border:1px solid var(--line, #8886); background:transparent; color:inherit; }
  .formas-ficha button:hover { background:var(--panel-strong, #8882); }
  .formas-ficha .so-nome { font-weight:bold; }
  .formas-ficha[aria-busy="true"] { opacity:.5; pointer-events:none; }`;
  document.head.appendChild(css);

  function lista(cd) {
    const f = Array.isArray(cd?.formas) && cd.formas.length ? cd.formas : null;
    return f || [{ id: "forma-1", nome: "Forma normal" }];
  }

  function captura(row) {
    const cd = row.conteudo_dinamico || {};
    const colunas = {}, conteudo = {};
    FORMA_COLUNAS.forEach(k => { if (k in row) colunas[k] = row[k]; });
    FORMA_CONTEUDO.forEach(k => { if (k in cd) conteudo[k] = cd[k]; });
    return { versao: FORMA_VERSAO, colunas, conteudo };
  }

  async function ler() {
    const sb = g("sb"), id = g("FICHA_ID");
    const { data, error } = await sb.from("fichas").select("*").eq("id", id).single();
    if (error) throw error;
    return data;
  }

  async function espera() {
    // termina o que estava sendo digitado: os campos salvam ao perder o foco
    document.activeElement?.blur?.();
    await new Promise(r => setTimeout(r, 900));
  }

  async function grava(row, formas, ativaId, dadosAlvo) {
    const sb = g("sb"), id = g("FICHA_ID");
    const cd = { ...(row.conteudo_dinamico || {}), formas, formaAtivaId: ativaId };
    const upd = { updated_at: new Date().toISOString() };
    if (dadosAlvo) {
      Object.entries(dadosAlvo.colunas || {}).forEach(([k, v]) => { upd[k] = v; });
      // o que a forma escolhida não tinha não pode sobrar da forma anterior
      if (dadosAlvo.versao >= FORMA_VERSAO) FORMA_CONTEUDO.forEach(k => { delete cd[k]; });
      Object.entries(dadosAlvo.conteudo || {}).forEach(([k, v]) => { cd[k] = v; });
    }
    upd.conteudo_dinamico = cd;
    const { error } = await sb.from("fichas").update(upd).eq("id", id);
    if (error) throw error;
  }

  async function acao(fn) {
    if (ocupado) return;
    ocupado = true; document.querySelectorAll(".formas-ficha").forEach(e => e.setAttribute("aria-busy", "true"));
    try { await fn(); }
    catch (e) { console.error("Formas:", e); alert("Não deu para mudar a forma: " + (e.message || e)); }
    finally { ocupado = false; document.querySelectorAll(".formas-ficha").forEach(e => e.removeAttribute("aria-busy")); ultimo = ""; }
  }

  function trocar(alvoId) {
    return acao(async () => {
      await espera();
      const row = await ler(); const cd = row.conteudo_dinamico || {};
      const formas = lista(cd); const ativa = cd.formaAtivaId || formas[0].id;
      if (alvoId === ativa) return;
      const alvo = formas.find(f => f.id === alvoId); if (!alvo) return;
      const novas = formas.map(f => f.id === ativa ? { ...f, dados: captura(row) } : f);
      await grava(row, novas, alvoId, alvo.dados || captura(row));
      location.reload();
    });
  }

  function nova() {
    const nome = prompt("Nome da nova forma (ela começa como cópia da forma atual):", "");
    if (!nome || !nome.trim()) return;
    return acao(async () => {
      await espera();
      const row = await ler(); const cd = row.conteudo_dinamico || {};
      const formas = lista(cd); const ativa = cd.formaAtivaId || formas[0].id;
      const atual = captura(row);
      const id = "forma-" + Date.now().toString(36);
      const novas = formas.map(f => f.id === ativa ? { ...f, dados: atual } : f)
        .concat([{ id, nome: nome.trim().slice(0, 60), dados: JSON.parse(JSON.stringify(atual)) }]);
      await grava(row, novas, id, null);
      location.reload();
    });
  }

  function renomear() {
    return acao(async () => {
      const row = await ler(); const cd = row.conteudo_dinamico || {};
      const formas = lista(cd); const ativa = cd.formaAtivaId || formas[0].id;
      const f = formas.find(x => x.id === ativa);
      const nome = prompt("Novo nome desta forma:", f?.nome || "");
      if (!nome || !nome.trim()) return;
      await grava(row, formas.map(x => x.id === ativa ? { ...x, nome: nome.trim().slice(0, 60) } : x), ativa, null);
      g("conteudo") && (g("conteudo").formas = formas.map(x => x.id === ativa ? { ...x, nome: nome.trim().slice(0, 60) } : x));
    });
  }

  function apagar() {
    return acao(async () => {
      const row = await ler(); const cd = row.conteudo_dinamico || {};
      const formas = lista(cd); const ativa = cd.formaAtivaId || formas[0].id;
      if (formas.length < 2) { alert("Esta é a única forma. Crie outra antes."); return; }
      const f = formas.find(x => x.id === ativa);
      if (!confirm(`Apagar a forma "${f?.nome}"? A ficha volta para a forma "${formas.find(x => x.id !== ativa).nome}" e o que era só desta forma se perde.`)) return;
      const resto = formas.filter(x => x.id !== ativa); const alvo = resto[0];
      await grava(row, resto, alvo.id, alvo.dados || null);
      location.reload();
    });
  }

  function desenha() {
    const id = g("FICHA_ID"), cd = g("conteudo");
    if (!id || !cd) return;
    const dono = !!g("isOwner");
    const formas = lista(cd); const ativa = cd.formaAtivaId || formas[0].id;
    const chave = JSON.stringify([id, dono, ativa, formas.map(f => [f.id, f.nome])]);
    if (chave === ultimo || ocupado) return;
    ultimo = chave;
    const html = dono
      ? `<span class="rotulo">Forma</span>
         <select aria-label="Forma do personagem">${formas.map(f => `<option value="${esc(f.id)}"${f.id === ativa ? " selected" : ""}>${esc(f.nome)}</option>`).join("")}</select>
         <button type="button" data-f="nova" title="Nova forma, copiada da atual">+ Forma</button>
         ${formas.length > 1 || cd.formas ? `<button type="button" data-f="renomear" title="Renomear esta forma">Renomear</button>` : ""}
         ${formas.length > 1 ? `<button type="button" data-f="apagar" title="Apagar esta forma">Apagar</button>` : ""}`
      : (formas.length > 1 ? `<span class="rotulo">Forma</span> <span class="so-nome">${esc(formas.find(f => f.id === ativa)?.nome)}</span>` : "");
    [".header .name", ".combat-header .combat-name"].forEach(sel => {
      const pai = document.querySelector(sel); if (!pai) return;
      let box = pai.querySelector(".formas-ficha");
      if (!box) { box = document.createElement("div"); box.className = "formas-ficha"; pai.appendChild(box); }
      box.innerHTML = html;
      box.querySelector("select")?.addEventListener("change", e => trocar(e.target.value));
      box.querySelector('[data-f="nova"]')?.addEventListener("click", nova);
      box.querySelector('[data-f="renomear"]')?.addEventListener("click", renomear);
      box.querySelector('[data-f="apagar"]')?.addEventListener("click", apagar);
    });
  }

  setInterval(desenha, 700);
})();
