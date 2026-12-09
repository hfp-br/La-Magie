/* Economias por país (compendio.html, lista.html, loja.js)

   A lista de itens continua uma só. Cada país é um perfil (tabela
   compendio_economias, Projeto Players) que guarda só as diferenças:
   multiplicador geral, multiplicadores por categoria e por tag, preço fixo ou
   "não vendido aqui" por item, e uma moeda própria opcional.
   Nada disso altera os itens: o preço do país é calculado na hora de mostrar
   e de comprar.

   Cada jogador escolhe a economia que vê (salvo neste navegador).

   API: Economia.carregar(), Economia.perfis(), Economia.ativo(), Economia.escolher(id),
        Economia.aoMudar(fn), Economia.preco(item[, perfil]), Economia.taxa(sigla),
        Economia.salvar(perfil, sb), Economia.apagar(id, sb), Economia.canon(txt) */
(function () {
  if (window.Economia) return;
  const URL = "https://drkcfrhjgkztdtneuofr.supabase.co";
  const KEY = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const TABELA = "compendio_economias";
  const CHAVE = "laMagie.economia";

  // em tibares (T$); mesma tabela do Câmbio / "Preços em"
  const EM_TIBARES = { "T$": 1, "PC": 0.1, "PP": 1, "PE": 5, "PO": 10, "PL": 100, "TC": 0.1, "TP": 1, "TO": 10, "¥O": 10, "¥P": 1, "¥": 0.1 };

  let lista = [];
  let escolhido = "";
  try { escolhido = localStorage.getItem(CHAVE) || ""; } catch {}
  let carregando = null;
  const ouvintes = new Set();

  const canon = s => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const sigla = s => String(s ?? "").trim().toUpperCase();
  const num = v => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const arred = n => Math.round(n * 100) / 100;

  function normalizar(linha) {
    const d = linha?.dados && typeof linha.dados === "object" ? linha.dados : {};
    const mapa = o => Object.fromEntries(Object.entries(o && typeof o === "object" ? o : {})
      .map(([k, v]) => [canon(k), num(v)]).filter(([k, v]) => k && v !== null && v >= 0));
    const lista = a => (Array.isArray(a) ? a : []).map(canon).filter(Boolean);
    const m = d.moeda && typeof d.moeda === "object" ? d.moeda : null;
    const moeda = m && sigla(m.sigla) && num(m.em_tibares) > 0
      ? { sigla: sigla(m.sigla), nome: String(m.nome || "").trim(), em_tibares: num(m.em_tibares) } : null;
    const mult = num(d.multiplicador);
    return {
      id: String(linha.id), nome: String(linha.nome || linha.id), ordem: Number(linha.ordem) || 0,
      atualizado_em: linha.atualizado_em || null,
      dados: {
        nota: String(d.nota || ""),
        somente_listados: d.somente_listados === true,
        multiplicador: mult !== null && mult >= 0 ? mult : 1,
        moeda,
        categorias: mapa(d.categorias),
        tags: mapa(d.tags),
        indisponivel_categorias: lista(d.indisponivel_categorias),
        indisponivel_tags: lista(d.indisponivel_tags),
        itens: d.itens && typeof d.itens === "object" ? d.itens : {}
      }
    };
  }

  function avisar() { ouvintes.forEach(fn => { try { fn(ativo()); } catch (e) { console.error(e); } }); }

  async function carregar(forcar = false) {
    if (carregando && !forcar) return carregando;
    carregando = (async () => {
      try {
        const r = await fetch(`${URL}/rest/v1/${TABELA}?select=*&order=ordem.asc,nome.asc`,
          { cache: "no-store", headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const d = await r.json();
        lista = (Array.isArray(d) ? d : []).map(normalizar);
      } catch (e) {
        console.warn("Economias indisponíveis; preços do livro.", e);
        lista = [];
      }
      avisar();
      return lista;
    })();
    return carregando;
  }

  const perfis = () => lista.slice();
  const porId = id => lista.find(p => p.id === id) || null;
  const ativo = () => (escolhido ? porId(escolhido) : null);

  function escolher(id) {
    escolhido = id && porId(id) ? id : "";
    try { escolhido ? localStorage.setItem(CHAVE, escolhido) : localStorage.removeItem(CHAVE); } catch {}
    avisar();
  }

  function aoMudar(fn) { ouvintes.add(fn); return () => ouvintes.delete(fn); }

  // taxa em tibares; inclui as moedas próprias dos países
  function taxa(s) {
    const k = sigla(s);
    if (EM_TIBARES[k]) return EM_TIBARES[k];
    const p = lista.find(x => x.dados.moeda?.sigla === k);
    return p ? p.dados.moeda.em_tibares : null;
  }

  function categoriasDe(item) {
    const s = new Set();
    if (item?.categoria) s.add(canon(item.categoria));
    (Array.isArray(item?.categorias) ? item.categorias : []).forEach(c => c && s.add(canon(c)));
    return s;
  }
  const tagsDe = item => new Set((Array.isArray(item?.tags) ? item.tags : []).map(canon).filter(Boolean));
  const fmt = n => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 }).format(n);

  /* Preço do item no país. Devolve:
     { valor, moeda, indisponivel, esgotado, motivo, base: {valor, moeda}, mudou, detalhe, perfil }
     Regras do item (dados.itens[id]): { valor, moeda } preço fixo; { esgotado: true };
     { indisponivel: true }; {} = listado, segue as regras gerais.
     Com somente_listados, item que não está em dados.itens não é vendido. */
  function preco(item, perfil = ativo()) {
    const base = item?.preco && typeof item.preco === "object" ? item.preco : {};
    const r = { valor: base.valor, moeda: base.moeda || "", indisponivel: false, esgotado: false, motivo: "", base: { valor: base.valor, moeda: base.moeda || "" }, mudou: false, detalhe: "", perfil: perfil || null };
    if (!perfil) return r;
    const d = perfil.dados;
    const cats = categoriasDe(item), tags = tagsDe(item);
    const ov = item?.id != null ? d.itens[String(item.id)] : null;

    // regra do item vale mais que a da categoria/tag: preço fixo libera a venda
    const fixo = ov && !ov.indisponivel && num(ov.valor) !== null;
    if (ov?.esgotado) { r.motivo = "esgotado"; r.esgotado = true; }
    else if (ov?.indisponivel) r.motivo = "item";
    else if (!ov && d.somente_listados) r.motivo = "fora da lista";
    else if (fixo) r.motivo = "";
    else if (d.indisponivel_categorias.some(c => cats.has(c))) r.motivo = `categoria ${d.indisponivel_categorias.find(c => cats.has(c))}`;
    else if (d.indisponivel_tags.some(t => tags.has(t))) r.motivo = `tag ${d.indisponivel_tags.find(t => tags.has(t))}`;
    r.indisponivel = !!r.motivo;

    if (ov && num(ov.valor) !== null) {
      r.valor = num(ov.valor);
      r.moeda = sigla(ov.moeda) || d.moeda?.sigla || sigla(base.moeda);
      r.detalhe = `Preço fixo em ${perfil.nome}`;
      r.mudou = true;
      return r;
    }
    const v = num(base.valor);
    if (v === null || base.valor === "" || base.valor == null) return r;

    let fator = d.multiplicador;
    const partes = [];
    if (d.multiplicador !== 1) partes.push(`× ${fmt(d.multiplicador)} geral`);
    cats.forEach(c => { if (d.categorias[c] !== undefined && d.categorias[c] !== 1) { fator *= d.categorias[c]; partes.push(`× ${fmt(d.categorias[c])} ${c}`); } });
    tags.forEach(t => { if (d.tags[t] !== undefined && d.tags[t] !== 1) { fator *= d.tags[t]; partes.push(`× ${fmt(d.tags[t])} ${t}`); } });

    let valor = v * fator, moeda = sigla(base.moeda);
    const tb = taxa(moeda);
    if (d.moeda && tb && moeda !== d.moeda.sigla) {
      valor = valor * tb / d.moeda.em_tibares;
      moeda = d.moeda.sigla;
      partes.push(`em ${d.moeda.nome || d.moeda.sigla}`);
    }
    if (v > 0 && valor > 0 && valor < 0.01) valor = 0.01;
    r.valor = arred(valor);
    r.moeda = moeda || base.moeda || "";
    r.mudou = partes.length > 0;
    r.detalhe = r.mudou ? `Livro: ${base.valor} ${base.moeda || ""} ${partes.join(" ")}`.replace(/\s+/g, " ").trim() : "";
    return r;
  }

  function slug(nome) {
    return canon(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50) || "pais";
  }

  async function salvar(perfil, sb) {
    if (!sb) throw new Error("Sem conexão com o Supabase");
    const id = perfil.id || `${slug(perfil.nome)}-${Math.random().toString(36).slice(2, 6)}`;
    const linha = { id, nome: String(perfil.nome || "").trim() || "País", ordem: Number(perfil.ordem) || 0, dados: perfil.dados || {} };
    const { data, error } = await sb.from(TABELA).upsert(linha).select().single();
    if (error) throw error;
    const p = normalizar(data);
    const ix = lista.findIndex(x => x.id === p.id);
    if (ix >= 0) lista[ix] = p; else lista.push(p);
    lista.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
    avisar();
    return p;
  }

  async function apagar(id, sb) {
    if (!sb) throw new Error("Sem conexão com o Supabase");
    const { error } = await sb.from(TABELA).delete().eq("id", id);
    if (error) throw error;
    lista = lista.filter(p => p.id !== id);
    if (escolhido === id) escolher(""); else avisar();
  }

  // texto curto para o jogador: "Esgotado em X" ou "Não vendido em X"
  const textoBloqueio = e => `${e.esgotado ? "Esgotado" : "Não vendido"} em ${e.perfil?.nome || ""}`.trim();

  window.Economia = { textoBloqueio, carregar, perfis, porId, ativo, escolher, aoMudar, preco, taxa, salvar, apagar, canon, EM_TIBARES };
  carregar();
})();
