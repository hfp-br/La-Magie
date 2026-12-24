/* Aba "Confronto de Guerra" nas fichas: jogador (index.html) e NPC (npcsync.html).

   - Frentes do Crepúsculo: bônus individual em Ataque, Defesa e Reparos/Controle.
     Teste da frente: 1d20 + soma dos bônus dos NPCs alocados nela.
   - Aspectos de guerra: pontuação + anotação em cada um.
   Fica na tabela guerra_fichas do Projeto Players. Só o Mestre escreve; o dono
   lê a própria ficha; as de NPC só o Mestre vê (o banco confere).
   Nada é gravado na ficha nem muda os números dela. */
(function () {
  const URL_PLAYERS = "https://drkcfrhjgkztdtneuofr.supabase.co";
  const KEY_PLAYERS = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const LIMITE = 999;
  const FRENTES = [
    ["ataque", "Ataque", "Elimina ou contém os inimigos."],
    ["defesa", "Defesa", "Impede que a ameaça cause novos danos."],
    ["reparos", "Reparos/Controle", "Recupera danos que já ocorreram."]
  ];
  // os ids vão para o banco: não renomear
  const ASPECTOS = [
    ["pericias", "Perícias de atuação militar"],
    ["poderes", "Poderes ofensivos e defensivos aplicáveis"],
    ["destruicao", "Capacidades de destruição em massa"],
    ["desgaste", "Reduções de desgaste"],
    ["custos_pm", "Custos de PM"],
    ["protecao", "Capacidades de proteção das tropas"],
    ["restricoes", "Restrições de utilização pública"],
    ["mascarada", "Poderes exclusivos da identidade mascarada"],
    ["especiais", "Habilidades especiais de guerra"]
  ];
  const ehNpc = typeof NPC_ID !== "undefined" && !!NPC_ID;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const sinal = n => (n < 0 ? `−${Math.abs(n)}` : `+${n}`);

  // situacao: carregando | entrar | semAcesso | erro | pronto
  const E = { alvo: null, situacao: "carregando", erro: "", mestre: false, dados: null, sujo: false, salvando: false, pedido: 0 };
  let cli = null;

  const vazio = () => ({ ataque: 0, defesa: 0, reparos: 0, aspectos: {} });
  const secao = () => document.getElementById("guerra");
  const alvoAtual = () => {
    if (ehNpc) return { tipo: "npc", id: String(NPC_ID) };
    return typeof FICHA_ID !== "undefined" && FICHA_ID ? { tipo: "jogador", id: String(FICHA_ID) } : null;
  };

  // cliente com sessão no Projeto Players, ou null
  async function cliente() {
    if (!ehNpc && typeof sb !== "undefined" && sb) {
      const { data } = await sb.auth.getSession();
      return data?.session ? sb : null;
    }
    if (cli) {
      const { data } = await cli.auth.getSession();
      if (data?.session) return cli;
      cli = null;
    }
    if (!window.supabase) return null;
    for (const opcoes of [{ auth: { storageKey: "la-magie-combate" } }, {}]) {
      const c = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS, opcoes);
      const { data } = await c.auth.getSession();
      if (data?.session) return (cli = c);
    }
    return null;
  }

  async function carregar() {
    const alvo = alvoAtual();
    if (!alvo || E.salvando) return;
    const mudou = !E.alvo || E.alvo.tipo !== alvo.tipo || E.alvo.id !== alvo.id;
    if (E.sujo && !mudou) return; // não passa por cima do que está sendo digitado
    const pedido = ++E.pedido;
    if (mudou) { E.alvo = alvo; E.dados = null; E.mestre = false; E.sujo = false; E.situacao = "carregando"; desenhar(); }
    let novo;
    try {
      const c = await cliente();
      if (!c) novo = { situacao: "entrar", mestre: false, dados: null };
      else {
        const [m, r] = await Promise.all([
          c.rpc("eh_mestre"),
          c.from("guerra_fichas").select("ataque,defesa,reparos,aspectos").eq("alvo_tipo", alvo.tipo).eq("alvo_id", alvo.id).maybeSingle()
        ]);
        const falha = m.error || r.error;
        if (falha) throw new Error(falha.message);
        const dono = !ehNpc && typeof isOwner !== "undefined" && !!isOwner;
        novo = { situacao: m.data || dono ? "pronto" : "semAcesso", mestre: !!m.data, dados: r.data || vazio() };
      }
    } catch (e) { novo = { situacao: "erro", erro: e.message, mestre: false, dados: null }; }
    if (pedido !== E.pedido || E.sujo || E.salvando) return;
    Object.assign(E, novo);
    desenhar();
  }

  /* ---------- desenho ---------- */
  function corpo() {
    if (E.situacao === "carregando") return `<div class="gf-bloco"><p class="gf-mudo">Carregando…</p></div>`;
    if (E.situacao === "erro") return `<div class="gf-bloco"><p class="gf-erro">Não deu para carregar: ${esc(E.erro)}</p><button type="button" class="gf-btn" data-gf-tentar>Tentar de novo</button></div>`;
    if (E.situacao === "semAcesso" || (E.situacao === "entrar" && !ehNpc))
      return `<div class="gf-bloco"><p class="gf-mudo">Só o Mestre${ehNpc ? "" : " e o dono da ficha"} veem o Confronto de Guerra.${E.situacao === "entrar" ? " Entre na sua conta." : ""}</p></div>${ehNpc ? login() : ""}`;
    if (E.situacao === "entrar") return login();

    const d = E.dados, ed = E.mestre;
    const frentes = FRENTES.map(([id, nome, dica]) => `<div class="gf-frente gf-${id}">
        <label for="gf-${id}">${nome}</label>
        ${ed ? `<input id="gf-${id}" type="number" step="1" min="-${LIMITE}" max="${LIMITE}" value="${esc(d[id])}" data-gf-frente="${id}">` : `<output id="gf-${id}">${sinal(d[id])}</output>`}
        <small>${dica}</small></div>`).join("");
    const aspectos = ASPECTOS.map(([id, nome]) => {
      const a = d.aspectos?.[id] || {}, pts = a.pontos ?? "";
      if (!ed) return `<div class="gf-aspecto"><h3>${nome}</h3><output>${pts === "" ? "–" : esc(pts)}</output>
        <p class="${a.texto ? "" : "gf-mudo"}">${a.texto ? esc(a.texto) : "Sem anotação."}</p></div>`;
      return `<div class="gf-aspecto"><h3>${nome}</h3>
        <input type="number" step="1" min="-${LIMITE}" max="${LIMITE}" value="${esc(pts)}" placeholder="–" aria-label="Pontuação: ${nome}" data-gf-pontos="${id}">
        <textarea rows="2" maxlength="4000" aria-label="Anotação: ${nome}" placeholder="O que conta aqui" data-gf-texto="${id}">${esc(a.texto)}</textarea></div>`;
    }).join("");
    return `<div class="gf-bloco"><h2>Frentes do Crepúsculo</h2>
        <p class="gf-mudo">Bônus deste personagem em cada frente. Teste da frente: 1d20 + soma dos bônus de quem foi alocado nela.</p>
        <div class="gf-frentes">${frentes}</div></div>
      <div class="gf-bloco"><h2>Atuação em guerra</h2><div class="gf-aspectos">${aspectos}</div></div>
      ${ed ? `<div class="gf-salvar"><button type="button" class="gf-btn gf-pri" data-gf-salvar>Salvar</button><span data-gf-aviso role="status"></span></div>` : ""}`;
  }
  function login() {
    return `<form class="gf-bloco" data-gf-login><h2>Confronto de Guerra deste NPC</h2>
      <p class="gf-mudo">Só o Mestre. Entre com a conta de Mestre do site dos jogadores:</p>
      <div class="gf-linha"><label>Usuário<input type="text" name="u" autocomplete="username" required></label>
      <label>Senha<input type="password" name="s" autocomplete="current-password" required></label>
      <button type="submit" class="gf-btn">Entrar</button></div><p class="gf-erro" data-gf-login-erro role="alert"></p></form>`;
  }
  function desenhar() {
    const s = secao(); if (!s) return;
    s.innerHTML = `<div class="gf-wrap">${corpo()}</div>`;
    estado();
  }
  function estado(texto, erro) {
    const s = secao(), b = s?.querySelector("[data-gf-salvar]"), a = s?.querySelector("[data-gf-aviso]");
    if (!b) return;
    b.disabled = E.salvando || !E.sujo;
    a.textContent = texto || (E.salvando ? "Salvando…" : E.sujo ? "Há alterações não salvas." : "");
    a.classList.toggle("gf-erro", !!erro);
  }

  /* ---------- salvar ---------- */
  function lerCampos(s) {
    const invalido = [...s.querySelectorAll("input[type=number]")].find(i => !i.checkValidity());
    if (invalido) { invalido.reportValidity(); return null; }
    const d = { aspectos: { ...(E.dados?.aspectos || {}) } };
    s.querySelectorAll("[data-gf-frente]").forEach(i => { d[i.dataset.gfFrente] = Number(i.value || 0); });
    for (const [id] of ASPECTOS) {
      const p = s.querySelector(`[data-gf-pontos="${id}"]`).value, texto = s.querySelector(`[data-gf-texto="${id}"]`).value.trim();
      if (p === "" && !texto) delete d.aspectos[id];
      else d.aspectos[id] = { ...d.aspectos[id], pontos: p === "" ? null : Number(p), texto };
    }
    return d;
  }
  async function salvar() {
    if (E.salvando || !E.mestre) return;
    const d = lerCampos(secao()), alvo = E.alvo; if (!d) return;
    const nome = (typeof npcAtual !== "undefined" && npcAtual?.nome) || document.getElementById("configName")?.value || document.getElementById("characterName")?.textContent || "";
    // o que for digitado durante o envio volta a marcar "sujo"
    E.salvando = true; E.sujo = false; estado();
    let falha = "";
    try {
      const c = await cliente();
      if (!c) falha = "a sessão expirou, entre de novo.";
      else {
        const { error } = await c.from("guerra_fichas").upsert({ alvo_tipo: alvo.tipo, alvo_id: alvo.id,
          alvo_nome: String(nome).trim().slice(0, 120), ...d, atualizado_em: new Date().toISOString() }, { onConflict: "alvo_tipo,alvo_id" });
        falha = error?.message || "";
      }
    } catch (e) { falha = e.message; }
    E.salvando = false;
    if (falha) { E.sujo = true; estado("Não deu para salvar: " + falha, true); return; }
    E.dados = d;
    estado(E.sujo ? "" : "Salvo.");
    if (typeof Som !== "undefined") try { Som.tocar("papel"); } catch {}
  }

  async function entrar(form) {
    const nome = form.u.value.trim().toLowerCase(), senha = form.s.value;
    const aviso = form.querySelector("[data-gf-login-erro]"); aviso.textContent = "";
    const c = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS);
    for (const email of nome.includes("@") ? [nome] : [`${nome}@mestre.rpg`, `${nome}@players.rpg`]) {
      const { error } = await c.auth.signInWithPassword({ email, password: senha });
      if (!error) { cli = c; carregar(); return; }
    }
    aviso.textContent = "Usuário ou senha incorretos.";
  }

  /* ---------- aba ---------- */
  function criarAba() {
    const abas = document.querySelector(".tabs"), ultima = [...document.querySelectorAll("section.tab-panel")].pop();
    if (!abas || !ultima || secao()) return;
    const b = document.createElement("button");
    b.className = "tab-button"; b.dataset.tab = "guerra"; b.type = "button"; b.textContent = "Confronto de Guerra";
    b.addEventListener("click", () => { if (typeof openTab === "function") openTab("guerra"); carregar(); });
    abas.append(b);
    const s = document.createElement("section");
    s.id = "guerra"; s.className = "tab-panel";
    ultima.after(s);
    s.addEventListener("click", ev => {
      if (ev.target.closest("[data-gf-salvar]")) salvar();
      else if (ev.target.closest("[data-gf-tentar]")) carregar();
    });
    s.addEventListener("input", ev => {
      if (!ev.target.matches("[data-gf-frente],[data-gf-pontos],[data-gf-texto]")) return;
      E.sujo = true; estado();
    });
    s.addEventListener("submit", ev => { if (ev.target.matches("[data-gf-login]")) { ev.preventDefault(); entrar(ev.target); } });
    window.addEventListener("beforeunload", ev => { if (E.sujo || E.salvando) ev.preventDefault(); });
    desenhar();
    // a ficha descobre o próprio id depois de carregar
    setInterval(() => {
      const a = alvoAtual();
      if (a && (!E.alvo || a.id !== E.alvo.id || a.tipo !== E.alvo.tipo)) carregar();
    }, 2000);
    carregar();
  }

  const css = document.createElement("style");
  css.textContent = `
#guerra .gf-wrap{display:grid;gap:16px}
#guerra .gf-bloco{background:var(--panel,#f6edd7);border:1px solid var(--line,#c9a96b);border-radius:14px;padding:14px 18px}
#guerra h2{margin:0 0 8px;font-size:1.2rem;color:var(--sand-5,#3d2b1d)}
#guerra h3{margin:0;font-size:1rem;color:var(--sand-5,#3d2b1d)}
#guerra p{margin:6px 0}
#guerra .gf-mudo,#guerra small{color:var(--muted,#7d684d);font-size:.92rem}
#guerra .gf-erro{color:#8e2a1f}
#guerra .gf-frentes{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px;margin-top:10px}
#guerra .gf-frente{display:grid;gap:6px;align-content:start;background:var(--panel-strong,#fbf3e2);border:1px solid var(--line,#c9a96b);border-radius:12px;padding:12px 14px}
#guerra .gf-frente label{font-weight:bold;color:var(--sand-5,#3d2b1d)}
#guerra .gf-frente input,#guerra .gf-frente output{font-size:1.7rem;font-weight:bold;width:100%}
#guerra .gf-aspectos{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:12px}
#guerra .gf-aspecto{display:grid;grid-template-columns:1fr 84px;gap:8px;align-items:center;align-content:start;background:var(--panel-strong,#fbf3e2);border:1px solid var(--line,#c9a96b);border-radius:12px;padding:12px 14px}
#guerra .gf-aspecto > :is(textarea,p){grid-column:1/-1;margin:0;white-space:pre-wrap;overflow-wrap:anywhere}
#guerra .gf-aspecto output{font-weight:bold;text-align:right}
#guerra :is(input,textarea){font:inherit;box-sizing:border-box;padding:6px 9px;border-radius:8px;border:1px solid var(--line,#c9a96b);background:#fffaf0;color:#3d2b1d}
#guerra .gf-aspecto input{width:100%;text-align:right}
#guerra textarea{width:100%;resize:vertical}
#guerra .gf-linha{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end}
#guerra .gf-linha label{display:grid;gap:3px;font-size:.85rem;font-weight:bold}
#guerra .gf-salvar{display:flex;flex-wrap:wrap;align-items:center;gap:12px}
#guerra .gf-btn{font:inherit;font-weight:bold;min-height:40px;padding:6px 18px;border-radius:999px;border:1px solid var(--line,#c9a96b);background:var(--sand-1,#ead8ad);color:var(--sand-5,#3d2b1d);cursor:pointer}
#guerra .gf-pri{background:#8e2a1f;color:#fff3e0;border-color:#6b1d15}
#guerra .gf-btn:disabled{opacity:.55;cursor:default}
`;
  document.head.append(css);
  if (document.readyState !== "loading") criarAba(); else document.addEventListener("DOMContentLoaded", criarAba);
})();
