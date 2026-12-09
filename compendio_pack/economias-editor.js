/* Editor das economias dos países (só no modo edição do Compêndio).

   - "⚖️ Editar economias" (barra Economia): cria, ajusta e apaga países.
   - Na ficha do item, com um país escolhido: preço fixo ou "não vendido aqui"
     só para aquele item.
   Grava na tabela compendio_economias (Projeto Players). Os itens do
   Compêndio nunca são alterados. */
(function () {
  if (!window.Economia) return;
  const E = window.Economia;
  const cliente = () => { try { return (0, eval)("typeof sb !== 'undefined' && sb && sb.auth ? sb : null"); } catch { return null; } };
  const todos = () => { try { return (0, eval)("typeof items !== 'undefined' && Array.isArray(items) ? items : []"); } catch { return []; } };
  const admin = () => { try { return (0, eval)("typeof isAdmin !== 'undefined' && isAdmin"); } catch { return false; } };
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fmt = n => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(n);
  const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const MOEDAS = ["T$", "PC", "PP", "PE", "PO", "PL"];

  const css = document.createElement("style");
  css.textContent = `
.eco-dlg{width:min(980px,96vw);max-height:92vh;padding:0;border:1px solid var(--lm-linha-forte,#8a6e4a);border-radius:14px;background:var(--lm-painel,#221d17);color:var(--lm-texto,#f1e8d6);font-family:var(--lm-texto-fonte,inherit);box-shadow:0 24px 70px rgba(0,0,0,.5)}
.eco-dlg::backdrop{background:rgba(10,7,4,.72)}
.eco-dlg [hidden]{display:none!important}
.eco-dlg h2{font-family:var(--lm-display,inherit);color:var(--lm-ouro,inherit)}
.eco-dlg form{display:grid;grid-template-columns:220px minmax(0,1fr);grid-template-rows:auto minmax(0,1fr) auto;max-height:92vh}
.eco-cab{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:14px 18px;border-bottom:1px solid var(--lm-linha,var(--line))}
.eco-cab h2{margin:0;font-size:20px}
.eco-cab p{margin:2px 0 0;color:var(--lm-apagado,var(--muted));font-size:12px}
.eco-lado{border-right:1px solid var(--lm-linha,var(--line));padding:12px;overflow:auto;display:flex;flex-direction:column;gap:6px}
.eco-lado button{text-align:left;padding:8px 10px;border:1px solid transparent;border-radius:9px;background:transparent;color:var(--lm-texto,var(--ink));cursor:pointer;font:inherit}
.eco-lado button:hover{border-color:var(--line)}
.eco-lado button[aria-current="true"]{border-color:var(--accent);background:rgba(201,162,90,.12)}
.eco-lado .eco-novo{border-style:dashed;border-color:var(--line);color:var(--lm-apagado,var(--muted))}
.eco-corpo{padding:14px 18px;overflow:auto;display:grid;gap:16px;align-content:start}
.eco-corpo fieldset{border:1px solid var(--lm-linha,var(--line));border-radius:11px;padding:10px 12px 12px;margin:0;min-width:0}
.eco-corpo legend{padding:0 6px;font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--lm-apagado,var(--muted))}
.eco-corpo label{display:grid;gap:4px;font-size:12px;color:var(--lm-apagado,var(--muted))}
.eco-corpo input,.eco-corpo select{font:inherit;color:var(--lm-texto,#f1e8d6);background:var(--lm-bg,#14120f);border:1px solid var(--lm-linha-forte,#8a6e4a);border-radius:8px;padding:6px 8px;min-width:0}
.eco-corpo input[type=checkbox]{width:auto}
.eco-linha2{display:grid;grid-template-columns:2fr 1fr;gap:10px}
.eco-linha3{display:grid;grid-template-columns:90px 1fr 120px;gap:10px;align-items:end}
.eco-dica{margin:6px 0 0;font-size:12px;color:var(--lm-apagado,var(--muted))}
.eco-dica strong{color:var(--gold,var(--ink))}
.eco-regras{display:grid;gap:6px}
.eco-regra{display:grid;grid-template-columns:minmax(0,1fr) 92px auto auto;gap:8px;align-items:center}
.eco-regra.item{grid-template-columns:minmax(0,1fr) 92px 74px auto auto}
.eco-regra .nome{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;color:var(--lm-texto,var(--ink))}
.eco-regra label.chk{display:flex;align-items:center;gap:5px;white-space:nowrap}
.eco-x{border:0;background:transparent;color:var(--lm-apagado,var(--muted));cursor:pointer;font-size:16px;padding:2px 6px}
.eco-x:hover{color:var(--lm-texto,var(--ink))}
.eco-add{display:flex;gap:8px;margin-top:8px}
.eco-add input{flex:1}
.eco-vazio{font-size:12px;color:var(--lm-apagado,var(--muted));margin:0}
.eco-pe{grid-column:1/-1;display:flex;gap:8px;align-items:center;padding:12px 18px;border-top:1px solid var(--lm-linha,var(--line))}
.eco-pe .eco-erro{flex:1;color:#e58a7a;font-size:12px}
.eco-pe .perigo{margin-right:auto}
.eco-item{margin-top:14px;padding:12px;border:1px dashed var(--accent);border-radius:10px;background:rgba(201,162,90,.06);display:grid;gap:8px}
.eco-item h3{margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.06em}
.eco-item .eco-item-l{display:flex;flex-wrap:wrap;gap:8px;align-items:center;font-size:12px}
.eco-item input,.eco-item select{font:inherit;color:var(--lm-texto,var(--ink));background:rgba(0,0,0,.18);border:1px solid var(--lm-linha,var(--line));border-radius:8px;padding:5px 8px;width:90px}
.eco-item small{color:var(--lm-apagado,var(--muted))}
@media(max-width:760px){.eco-dlg form{grid-template-columns:1fr}.eco-lado{flex-direction:row;flex-wrap:wrap;border-right:0;border-bottom:1px solid var(--lm-linha,var(--line))}.eco-linha2,.eco-linha3{grid-template-columns:1fr}}`;
  document.head.appendChild(css);

  /* ---------- janela ---------- */
  let dlg = null, atualId = null, rascunho = null;

  function vazio() {
    return { id: "", nome: "Novo país", ordem: 0, dados: { nota: "", somente_listados: false, multiplicador: 1, moeda: null, categorias: {}, tags: {}, indisponivel_categorias: [], indisponivel_tags: [], itens: {} } };
  }
  const copia = p => JSON.parse(JSON.stringify(p));

  function opcoes() {
    const cats = new Set(), tags = new Set();
    todos().forEach(i => {
      if (i.categoria) cats.add(E.canon(i.categoria));
      (i.categorias || []).forEach(c => c && cats.add(E.canon(c)));
      (i.tags || []).forEach(t => t && tags.add(E.canon(t)));
    });
    const ord = s => [...s].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
    return { cats: ord(cats), tags: ord(tags) };
  }

  // categorias/tags: multiplicador e "não vendido" juntos numa linha
  function regrasDe(mapa, bloqueadas) {
    const chaves = [...new Set([...Object.keys(mapa), ...bloqueadas])].sort((a, b) => a.localeCompare(b, "pt-BR"));
    return chaves.map(k => ({ k, mult: mapa[k] ?? 1, bloq: bloqueadas.includes(k) }));
  }

  function htmlRegras(tipo, regras) {
    if (!regras.length) return `<p class="eco-vazio">Nenhuma regra: ${tipo === "cat" ? "todas as categorias" : "todas as tags"} seguem o multiplicador geral.</p>`;
    return regras.map((r, i) => `<div class="eco-regra" data-tipo="${tipo}" data-i="${i}">
      <span class="nome" title="${esc(r.k)}">${esc(r.k)}</span>
      <input type="number" min="0" step="0.05" value="${r.mult}" data-campo="mult" aria-label="Multiplicador de ${esc(r.k)}" ${r.bloq ? "disabled" : ""}>
      <label class="chk"><input type="checkbox" data-campo="bloq" ${r.bloq ? "checked" : ""}> não vendido</label>
      <button type="button" class="eco-x" data-remover title="Tirar a regra">✕</button></div>`).join("");
  }

  function htmlItens(itens) {
    const ids = Object.keys(itens);
    if (!ids.length) return `<p class="eco-vazio">Nenhum item com regra própria. Também dá para ajustar abrindo o item com este país escolhido.</p>`;
    const mapa = new Map(todos().map(i => [String(i.id), i]));
    return ids.map(id => {
      const o = itens[id], it = mapa.get(id);
      return `<div class="eco-regra item" data-tipo="item" data-id="${esc(id)}">
        <span class="nome" title="${esc(id)}">${esc(it?.nome || id)}${it?.preco?.valor != null ? ` <small style="color:var(--lm-apagado,var(--muted))">(livro: ${esc(it.preco.valor)} ${esc(it.preco.moeda || "")})</small>` : ""}</span>
        <input type="number" min="0" step="0.01" value="${o.valor ?? ""}" placeholder="${rascunho.dados.somente_listados ? "regra geral" : "preço"}" data-campo="valor" ${o.indisponivel || o.esgotado ? "disabled" : ""}>
        <select data-campo="moeda" ${o.indisponivel || o.esgotado ? "disabled" : ""}>${moedasOpcoes(o.moeda || it?.preco?.moeda || "T$")}</select>
        <select data-campo="estado" aria-label="Situação">${[["venda", "à venda"], ["esgotado", "esgotado"], ["bloq", "não vendido"]].map(([v, t]) => `<option value="${v}" ${(o.esgotado ? "esgotado" : o.indisponivel ? "bloq" : "venda") === v ? "selected" : ""}>${t}</option>`).join("")}</select>
        <button type="button" class="eco-x" data-remover title="Tirar a regra">✕</button></div>`;
    }).join("");
  }

  function moedasOpcoes(sel) {
    const lista = [...MOEDAS];
    E.perfis().forEach(p => { const s = p.dados.moeda?.sigla; if (s && !lista.includes(s)) lista.push(s); });
    const m = rascunho?.dados.moeda?.sigla; if (m && !lista.includes(m)) lista.push(m);
    if (sel && !lista.includes(String(sel).toUpperCase())) lista.push(String(sel).toUpperCase());
    return lista.map(s => `<option ${s === String(sel).toUpperCase() ? "selected" : ""}>${esc(s)}</option>`).join("");
  }

  function exemplo() {
    const d = rascunho.dados;
    const m = num(d.multiplicador) ?? 1;
    const em = d.moeda && num(d.moeda.em_tibares) > 0 ? ` = ${fmt(10 * m / num(d.moeda.em_tibares))} ${esc(d.moeda.sigla || "?")}` : "";
    return `Um item de 10 T$ no livro custa <strong>${fmt(10 * m)} T$</strong>${em} aqui (antes das regras de categoria, tag e item).`;
  }

  function desenhar() {
    const { cats, tags } = opcoes();
    const d = rascunho.dados;
    const perfis = E.perfis();
    dlg.querySelector(".eco-lado").innerHTML =
      perfis.map(p => `<button type="button" data-perfil="${esc(p.id)}" aria-current="${p.id === atualId}">${esc(p.nome)}</button>`).join("") +
      `<button type="button" class="eco-novo" data-perfil="" aria-current="${!atualId}">＋ Novo país</button>`;
    dlg.querySelector(".eco-corpo").innerHTML = `
      <fieldset><legend>País</legend>
        <div class="eco-linha2">
          <label>Nome<input name="nome" required maxlength="80" value="${esc(rascunho.nome)}"></label>
          <label>Multiplicador geral<input name="mult" type="number" min="0" step="0.05" value="${d.multiplicador}"></label>
        </div>
        <p class="eco-dica" data-exemplo>${exemplo()}</p>
        <label class="chk" style="display:flex;gap:6px;align-items:center;margin-top:8px;color:var(--lm-texto,var(--ink))"><input type="checkbox" name="soListados" ${d.somente_listados ? "checked" : ""}> Só vende os itens da lista “Itens com regra própria” (o resto aparece como não vendido)</label>
        <label style="margin-top:8px">Nota para os jogadores (aparece embaixo da barra)<input name="nota" maxlength="240" value="${esc(d.nota)}" placeholder="Ex.: armas de aço são caras; o porto barateia o peixe"></label>
      </fieldset>
      <fieldset><legend>Moeda</legend>
        <label class="chk" style="display:flex;gap:6px;align-items:center;color:var(--lm-texto,var(--ink))"><input type="checkbox" name="temMoeda" ${d.moeda ? "checked" : ""}> Este país tem moeda própria</label>
        <p class="eco-dica">Sem moeda própria, o país usa as moedas do sistema (T$, PO…). Com ela, os preços aparecem na moeda do país e a Loja converte pela taxa abaixo.</p>
        <div class="eco-linha3" ${d.moeda ? "" : "hidden"} data-moeda>
          <label>Sigla<input name="msigla" maxlength="6" value="${esc(d.moeda?.sigla || "")}" placeholder="DR"></label>
          <label>Nome<input name="mnome" maxlength="40" value="${esc(d.moeda?.nome || "")}" placeholder="Dracma"></label>
          <label>1 desta moeda vale (T$)<input name="mtaxa" type="number" min="0.0001" step="0.01" value="${d.moeda?.em_tibares ?? 1}"></label>
        </div>
      </fieldset>
      <fieldset><legend>Por categoria</legend>
        <div class="eco-regras" data-lista="cat">${htmlRegras("cat", regrasDe(d.categorias, d.indisponivel_categorias))}</div>
        <div class="eco-add"><select data-novo="cat"><option value="">Escolher categoria…</option>${cats.map(c => `<option>${esc(c)}</option>`).join("")}</select><button type="button" class="btn" data-adicionar="cat">Adicionar</button></div>
      </fieldset>
      <fieldset><legend>Por tag</legend>
        <div class="eco-regras" data-lista="tag">${htmlRegras("tag", regrasDe(d.tags, d.indisponivel_tags))}</div>
        <div class="eco-add"><input list="ecoTags" data-novo="tag" placeholder="Digite uma tag (ex.: importado)"><datalist id="ecoTags">${tags.map(t => `<option value="${esc(t)}">`).join("")}</datalist><button type="button" class="btn" data-adicionar="tag">Adicionar</button></div>
      </fieldset>
      <fieldset><legend>Itens com regra própria${Object.keys(d.itens).length ? ` (${Object.keys(d.itens).length})` : ""}</legend>
        <p class="eco-dica" style="margin-top:0">Preço fixo vale no lugar de todos os multiplicadores. Sem preço, o item segue as regras gerais.</p>
        <div class="eco-regras" data-lista="item">${htmlItens(d.itens)}</div>
        <div class="eco-add"><input list="ecoItens" data-novo="item" placeholder="Nome do item"><datalist id="ecoItens">${todos().map(i => `<option value="${esc(i.nome)}">${esc(i.fonte || "")}</option>`).join("")}</datalist><button type="button" class="btn" data-adicionar="item">Adicionar</button></div>
      </fieldset>`;
    dlg.querySelector("[data-apagar]").hidden = !atualId;
    dlg.querySelector(".eco-erro").textContent = "";
  }

  // lê o formulário para o rascunho (mantém as linhas na ordem em que estão)
  function ler() {
    const f = dlg.querySelector("form");
    const d = rascunho.dados;
    rascunho.nome = f.nome.value.trim();
    d.nota = f.nota.value.trim();
    d.somente_listados = f.soListados.checked;
    d.multiplicador = Math.max(0, num(f.mult.value) ?? 1);
    d.moeda = f.temMoeda.checked ? { sigla: f.msigla.value.trim().toUpperCase(), nome: f.mnome.value.trim(), em_tibares: num(f.mtaxa.value) } : null;
    for (const [tipo, mapa, bloq] of [["cat", "categorias", "indisponivel_categorias"], ["tag", "tags", "indisponivel_tags"]]) {
      const m = {}, b = [];
      dlg.querySelectorAll(`.eco-regra[data-tipo="${tipo}"]`).forEach(el => {
        const k = el.querySelector(".nome").textContent;
        const v = num(el.querySelector('[data-campo="mult"]').value);
        if (el.querySelector('[data-campo="bloq"]').checked) b.push(k);
        m[k] = v === null ? 1 : Math.max(0, v);
      });
      d[mapa] = m; d[bloq] = b;
    }
    const itens = {};
    dlg.querySelectorAll('.eco-regra[data-tipo="item"]').forEach(el => {
      const id = el.dataset.id;
      const estado = el.querySelector('[data-campo="estado"]').value;
      if (estado === "bloq") { itens[id] = { indisponivel: true }; return; }
      if (estado === "esgotado") { itens[id] = { esgotado: true }; return; }
      const v = num(el.querySelector('[data-campo="valor"]').value);
      itens[id] = v === null ? {} : { valor: v, moeda: el.querySelector('[data-campo="moeda"]').value };
    });
    d.itens = itens;
  }

  // o que vai para o banco: tira multiplicadores 1 sem bloqueio e itens sem regra
  function limpo() {
    const d = rascunho.dados;
    const enxuga = (m, b) => Object.fromEntries(Object.entries(m).filter(([k, v]) => v !== 1 && !b.includes(k)));
    return {
      id: atualId || "", nome: rascunho.nome, ordem: rascunho.ordem || 0,
      dados: {
        nota: d.nota, somente_listados: d.somente_listados, multiplicador: d.multiplicador, moeda: d.moeda,
        categorias: enxuga(d.categorias, d.indisponivel_categorias), indisponivel_categorias: d.indisponivel_categorias,
        tags: enxuga(d.tags, d.indisponivel_tags), indisponivel_tags: d.indisponivel_tags,
        itens: Object.fromEntries(Object.entries(d.itens).filter(([, o]) => d.somente_listados || o.indisponivel || o.esgotado || o.valor !== undefined))
      }
    };
  }

  function validar(p) {
    if (!p.nome) return "Dê um nome ao país.";
    const m = p.dados.moeda;
    if (m) {
      if (!/^[A-Z0-9$¥€£]{1,6}$/u.test(m.sigla)) return "A sigla da moeda precisa de 1 a 6 letras ou números.";
      if (MOEDAS.includes(m.sigla) || ["TC", "TP", "TO", "¥O", "¥P", "¥"].includes(m.sigla)) return `${m.sigla} já é uma moeda do sistema; use outra sigla.`;
      const outro = E.perfis().find(x => x.id !== atualId && x.dados.moeda?.sigla === m.sigla && x.dados.moeda.em_tibares !== m.em_tibares);
      if (outro) return `${outro.nome} já usa a sigla ${m.sigla} com outra taxa.`;
      if (!(m.em_tibares > 0)) return "Diga quanto 1 da moeda vale em T$.";
    }
    return "";
  }

  function selecionar(id) {
    atualId = id || null;
    const p = id ? E.porId(id) : null;
    rascunho = p ? copia(p) : vazio();
    desenhar();
  }

  function criar() {
    dlg = document.createElement("dialog");
    dlg.className = "eco-dlg";
    dlg.innerHTML = `<form method="dialog" novalidate>
      <div class="eco-cab"><div><h2>⚖️ Economias dos países</h2><p>Cada país muda só o preço que aparece e o que a Loja cobra. Os itens do Compêndio continuam iguais.</p></div><button type="button" class="eco-x" data-fechar aria-label="Fechar">✕</button></div>
      <nav class="eco-lado" aria-label="Países"></nav>
      <div class="eco-corpo"></div>
      <div class="eco-pe"><button type="button" class="btn perigo" data-apagar>Apagar país</button><span class="eco-erro" role="alert"></span><button type="button" class="btn" data-fechar>Fechar</button><button type="submit" class="btn primary" data-salvar>Salvar</button></div>
    </form>`;
    document.body.appendChild(dlg);

    dlg.addEventListener("click", async e => {
      const t = e.target;
      if (t.closest("[data-fechar]")) { dlg.close(); return; }
      const pf = t.closest("[data-perfil]");
      if (pf) { selecionar(pf.dataset.perfil); return; }
      const rem = t.closest("[data-remover]");
      if (rem) { ler(); const el = rem.closest(".eco-regra"); el.remove(); ler(); desenhar(); return; }
      const add = t.closest("[data-adicionar]");
      if (add) {
        ler();
        const tipo = add.dataset.adicionar;
        const campo = dlg.querySelector(`[data-novo="${tipo}"]`);
        const v = campo.value.trim();
        if (!v) { campo.focus(); return; }
        const d = rascunho.dados;
        if (tipo === "cat") { const k = E.canon(v); if (!(k in d.categorias) && !d.indisponivel_categorias.includes(k)) d.categorias[k] = 1; }
        else if (tipo === "tag") { const k = E.canon(v); if (!(k in d.tags) && !d.indisponivel_tags.includes(k)) d.tags[k] = 1; }
        else {
          const it = todos().find(i => i.nome === v) || todos().find(i => E.canon(i.nome) === E.canon(v));
          if (!it) { dlg.querySelector(".eco-erro").textContent = `Item "${v}" não encontrado.`; return; }
          if (!d.itens[it.id]) d.itens[it.id] = {};
        }
        desenhar();
        return;
      }
      if (t.closest("[data-apagar]") && atualId) {
        const p = E.porId(atualId);
        if (!confirm(`Apagar a economia de ${p?.nome}? Os itens do Compêndio não mudam; só o perfil some e quem estava com ele volta ao preço do livro.`)) return;
        try { await E.apagar(atualId, cliente()); selecionar(E.perfis()[0]?.id || ""); }
        catch (err) { console.error(err); dlg.querySelector(".eco-erro").textContent = "Não deu para apagar: " + (err.message || err); }
      }
    });

    dlg.addEventListener("input", e => {
      const t = e.target;
      if (t.name === "temMoeda") { dlg.querySelector("[data-moeda]").hidden = !t.checked; }
      if (t.dataset.campo === "estado") {
        t.closest(".eco-regra").querySelectorAll('[data-campo="valor"],[data-campo="moeda"]').forEach(x => { x.disabled = t.value !== "venda"; });
      }
      if (t.dataset.campo === "bloq") {
        t.closest(".eco-regra").querySelectorAll('[data-campo="mult"],[data-campo="valor"],[data-campo="moeda"]').forEach(x => { x.disabled = t.checked; });
      }
      if (["mult", "mtaxa", "msigla", "temMoeda"].includes(t.name)) { ler(); dlg.querySelector("[data-exemplo]").innerHTML = exemplo(); }
    });

    dlg.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault();
      ler();
      const p = limpo();
      const erro = validar(p);
      const msg = dlg.querySelector(".eco-erro");
      if (erro) { msg.textContent = erro; return; }
      const b = dlg.querySelector("[data-salvar]");
      b.disabled = true; b.textContent = "Salvando…";
      try {
        const salvo = await E.salvar(p, cliente());
        atualId = salvo.id;
        rascunho = copia(salvo);
        desenhar();
        msg.style.color = "var(--muted)"; msg.textContent = "Salvo.";
        setTimeout(() => { msg.textContent = ""; msg.style.color = ""; }, 2200);
      } catch (err) {
        console.error(err);
        msg.textContent = /row-level|permission|42501/i.test(err.message || "") ? "Só o Mestre pode salvar economias (entre com a conta de edição)." : "Não deu para salvar: " + (err.message || err);
      } finally { b.disabled = false; b.textContent = "Salvar"; }
    });
  }

  function abrir() {
    if (!admin()) return;
    if (!dlg) criar();
    selecionar(E.ativo()?.id || E.perfis()[0]?.id || "");
    dlg.showModal();
  }

  /* ---------- painel rápido na ficha do item ---------- */
  function painelItem() {
    const host = document.getElementById("compV5Preview");
    if (!host) return;
    const velho = host.querySelector(".eco-item");
    const p = E.ativo();
    const id = (host.querySelector(".comp-preview-origin")?.textContent || "").replace(/^\s*ID:\s*/, "").trim();
    const item = id && todos().find(i => String(i.id) === id);
    if (!admin() || !p || !item) { velho?.remove(); return; }
    if (velho && velho.dataset.chave === `${p.id}|${id}|${p.atualizado_em}`) return;
    velho?.remove();
    const o = p.dados.itens[id] || {};
    const e = E.preco(item, p);
    const div = document.createElement("div");
    div.className = "eco-item";
    div.dataset.chave = `${p.id}|${id}|${p.atualizado_em}`;
    const agora = e.indisponivel ? `não vendido (${esc(e.motivo)})` : e.valor != null && e.valor !== "" ? `${fmt(Number(e.valor))} ${esc(e.moeda)}${e.detalhe ? ` · ${esc(e.detalhe)}` : ""}` : "sem preço";
    div.innerHTML = `<h3>⚖️ Em ${esc(p.nome)}</h3>
      <small>Agora: ${agora}</small>
      <div class="eco-item-l">
        <label>Preço fixo <input type="number" min="0" step="0.01" data-v value="${o.valor ?? ""}" placeholder="—"></label>
        <select data-m>${moedasOpcoes(o.moeda || p.dados.moeda?.sigla || item.preco?.moeda || "T$")}</select>
        <select data-e style="width:auto">${[["venda", "À venda"], ["esgotado", "Esgotado"], ["bloq", "Não vendido aqui"]].map(([v, t]) => `<option value="${v}" ${((o.esgotado ? "esgotado" : o.indisponivel ? "bloq" : "venda") === v) ? "selected" : ""}>${t}</option>`).join("")}</select>
        <button type="button" class="btn primary" data-s>Salvar</button>
        <button type="button" class="btn" data-l ${p.dados.itens[id] ? "" : "disabled"}>Voltar à regra geral</button>
        <small data-msg></small>
      </div>`;
    const alvo = host.querySelector(".comp-preview-stats") || host.querySelector(".comp-preview-body");
    if (!alvo) return;
    alvo.after(div);
    const salvarItem = async limpar => {
      const novo = copia(p);
      if (limpar) delete novo.dados.itens[id];
      else if (div.querySelector("[data-e]").value === "bloq") novo.dados.itens[id] = { indisponivel: true };
      else if (div.querySelector("[data-e]").value === "esgotado") novo.dados.itens[id] = { esgotado: true };
      else {
        const v = num(div.querySelector("[data-v]").value);
        if (v === null && !p.dados.somente_listados) { div.querySelector("[data-msg]").textContent = "Digite um preço ou escolha “Esgotado” ou “Não vendido aqui”."; return; }
        novo.dados.itens[id] = v === null ? {} : { valor: v, moeda: div.querySelector("[data-m]").value };
      }
      try { await E.salvar(novo, cliente()); }
      catch (err) { console.error(err); div.querySelector("[data-msg]").textContent = "Não deu para salvar."; }
    };
    div.querySelector("[data-s]").addEventListener("click", () => salvarItem(false));
    div.querySelector("[data-l]").addEventListener("click", () => salvarItem(true));
  }

  let agendado = false;
  const agendar = () => { if (agendado) return; agendado = true; requestAnimationFrame(() => { agendado = false; painelItem(); }); };
  new MutationObserver(agendar).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["class"] });
  E.aoMudar(() => { document.querySelector("#compV5Preview .eco-item")?.remove(); agendar(); });

  window.EconomiaEditor = { abrir };
})();
