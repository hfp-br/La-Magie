/* Aba "Maestria" nas fichas — jogador (index.html) e NPC (npcsync.html).
   Precisa de maestria-comum.js antes.

   - Lê os totais com a função maestria_totais do Projeto Players (aberta a
     qualquer um: só números). Ficha de NPC usa a sessão de Mestre do Projeto
     Players se houver (Gerenciador de Combate ou ficha de jogador); senão, anônimo.
   - Soma no PV máximo (getHpBreakdown chama MaestriaFicha.pv()) e no PM
     máximo (pm-ficha.js chama MaestriaFicha.pm()).
   - Mostra a explicação da mecânica e o histórico (o jogador vê o da própria
     ficha; o Mestre vê tudo). Só o Mestre registra, no Gerenciador de Maestria.
   Nada é gravado na ficha por este arquivo. */
(function () {
  const R = window.MaestriaRegras;
  if (!R) { console.warn("maestria-ficha.js: falta maestria-comum.js"); return; }
  const URL_PLAYERS = "https://drkcfrhjgkztdtneuofr.supabase.co";
  const KEY_PLAYERS = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const ehNpc = typeof NPC_ID !== "undefined" && !!NPC_ID;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = (v, p = 0) => { const n = Number(v); return Number.isFinite(n) ? n : p; };
  const fmtS = n => (n >= 0 ? `+${n}` : `−${Math.abs(n)}`);

  const E = { alvo: null, totais: { pv: 0, pm: 0, iluminacao: 0, atributo_pv: "con" }, registros: null, mestre: false, carregando: false,
    form: { tipo: "pv", cat: "relevante", grau: null, motivo: "", jogo: null }, hoje: null, salvando: false,
    visto: null, idsVistos: null, entrada: true };
  let cli = null;

  const alvoAtual = () => {
    if (ehNpc) return { tipo: "npc", id: String(NPC_ID) };
    return typeof FICHA_ID !== "undefined" && FICHA_ID ? { tipo: "jogador", id: String(FICHA_ID) } : null;
  };

  async function cliente() {
    if (cli) return cli;
    if (!ehNpc && typeof sb !== "undefined" && sb) return (cli = sb);
    if (!window.supabase) return null;
    for (const opcoes of [{ auth: { storageKey: "la-magie-combate" } }, {}]) {
      const c = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS, opcoes);
      const { data } = await c.auth.getSession();
      if (data?.session) return (cli = c);
    }
    return (cli = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "la-magie-maestria-anonimo" } }));
  }

  /* ---------- cálculo usado pelas fichas ---------- */
  function modAtributo(atr) { try { return num(getMods()?.[atr], 0); } catch { return 0; } }
  function pv() {
    const atr = R.ATRIBUTOS[E.totais.atributo_pv] ? E.totais.atributo_pv : "con";
    const mod = modAtributo(atr), maestria = num(E.totais.pv);
    const bonus = R.bonusPV(maestria, mod);
    return { bonus, maestria, mod, atributo: atr,
      linha: maestria ? `Maestria do PV: ${maestria} × ${R.ATRIBUTOS[atr]} ${mod < 1 ? `${fmtS(mod)} (conta +1)` : fmtS(mod)} = ${fmtS(bonus)}` : "" };
  }
  function pm() {
    const maestria = num(E.totais.pm), g = R.grauDe(E.totais.iluminacao);
    const bonus = R.bonusPM(maestria, g.grau);
    return { bonus, maestria, grau: g.grau, valor: g.valor,
      linha: maestria ? `Maestria do PM ${maestria} × Iluminação ${g.grau ? `${g.romano} (${g.valor})` : "— (0)"} = ${fmtS(bonus)}` : "" };
  }

  /* ---------- carregar ---------- */
  async function carregar(forcar) {
    const alvo = alvoAtual();
    if (!alvo || E.carregando) return;
    const mudou = !E.alvo || E.alvo.tipo !== alvo.tipo || E.alvo.id !== alvo.id;
    if (!mudou && !forcar) return;
    E.carregando = true;
    try {
      const c = await cliente();
      if (!c) return;
      const antes = JSON.stringify(E.totais);
      const { data, error } = await c.rpc("maestria_totais", { p_tipo: alvo.tipo, p_id: alvo.id });
      // sem a função (ou fora do ar): segue sem maestria e não fica tentando a cada 2 s
      if (error) { console.warn("maestria:", error.message); E.alvo = alvo; E.carregado = true; return; }
      E.alvo = alvo;
      E.carregado = true;
      E.totais = { pv: num(data?.pv), pm: num(data?.pm), iluminacao: num(data?.iluminacao), atributo_pv: data?.atributo_pv || "con" };
      const { data: s } = await c.auth.getSession();
      if (s?.session) {
        const [m, r] = await Promise.all([
          c.rpc("eh_mestre"),
          c.from("maestria_registro").select("id,tipo,categoria,pontos,grau,motivo,jogo_data,criado_em,origem")
            .eq("alvo_tipo", alvo.tipo).eq("alvo_id", alvo.id).order("criado_em", { ascending: false })
        ]);
        E.mestre = !!m.data;
        E.registros = r.error ? null : r.data || [];
      } else { E.mestre = false; E.registros = null; }
      if (!E.hoje) {
        const { data: tl } = await c.from("timelines").select("configuracao").eq("slug", "publica").maybeSingle();
        const h = tl?.configuracao?.hoje;
        if (h && Number.isFinite(+h.d)) { E.hoje = { d: +h.d, m: +h.m, y: +h.y }; if (!E.form.jogo) E.form.jogo = { ...E.hoje }; }
      }
      if (JSON.stringify(E.totais) !== antes) aplicarNaFicha();
      desenhar();
    } catch (e) { console.warn("maestria:", e); }
    finally { E.carregando = false; }
  }

  function aplicarNaFicha() {
    try { if (typeof updateSheet === "function") updateSheet(); } catch (e) { console.warn(e); }
    try { window.PMFicha?.recalcular(); window.PMFicha?.desenhar(); } catch (e) { console.warn(e); }
  }

  /* ---------- aba ---------- */
  function criarAba() {
    if (document.getElementById("maestria")) return true;
    const abas = document.querySelector(".tabs");
    const ultima = [...document.querySelectorAll("section.tab-panel")].pop();
    if (!abas || !ultima) return false;
    const b = document.createElement("button");
    b.className = "tab-button"; b.dataset.tab = "maestria"; b.type = "button"; b.textContent = "Maestria";
    b.addEventListener("click", () => {
      if (typeof openTab === "function") openTab("maestria");
      if (!s.classList.contains("mt-ja-viu")) { s.classList.add("mt-ja-viu"); E.entrada = true; desenhar(); }
      carregar(true);
    });
    abas.append(b);
    const s = document.createElement("section");
    s.id = "maestria"; s.className = "tab-panel";
    ultima.after(s);
    return true;
  }

  function cartaoCategorias(lista, unidade) {
    return lista.map(c => `<details class="mt-cat"><summary><b>${esc(c.nome)}</b><span class="mt-pts">+${c.pontos} ${unidade}</span></summary>
      <p>${esc(c.texto)}</p><p class="mt-ex"><i>Exemplos:</i> ${esc(c.exemplos)}</p></details>`).join("");
  }

  function desenhar() {
    const s = document.getElementById("maestria");
    if (!s) return;
    const p = pv(), m = pm(), g = R.grauDe(E.totais.iluminacao);
    const atrNome = R.ATRIBUTOS[p.atributo];
    const linkMestre = E.mestre && E.alvo
      ? `<a class="mt-btn" href="gerenciador_maestria.html?alvo=${encodeURIComponent(E.alvo.tipo + ":" + E.alvo.id)}">⚜ Gerenciador de Maestria (todos)</a>` : "";

    const edita = podeEditar();
    let hist;
    if (E.registros === null) hist = `<p class="mt-mudo">${ehNpc ? "Entre como Mestre (acima) para ver o histórico deste NPC." : "Entre na sua conta para ver o histórico."}</p>`;
    else if (!E.registros.length) hist = `<p class="mt-mudo">Nenhuma maestria registrada ainda. Todo personagem começa com 0.</p>`;
    else hist = `<ol class="mt-hist">${E.registros.map((r, i) => `<li class="mt-${r.tipo}${E.idsVistos && !E.idsVistos.has(r.id) ? " mt-recem" : ""}" data-mt-id="${esc(r.id)}" style="--i:${Math.min(i, 12)}">
        <div class="mt-h-top"><b>${esc(R.descreverRegistro(r))}</b><span>${esc(R.dataReal(r.criado_em))}${r.jogo_data ? ` · ${esc(R.dataJogo(r.jogo_data))}` : ""}${r.origem === "jogador" ? ` · <i>pelo jogador</i>` : ""}${edita ? ` <button type="button" class="mt-x" data-mt-apagar="${esc(r.id)}" title="Excluir este registro (a maestria sai junto)">✕ Excluir</button>` : ""}</span></div>
        <div class="mt-h-motivo">${esc(r.motivo)}</div></li>`).join("")}</ol>`;

    s.innerHTML = `
      <div class="mt-wrap${E.entrada ? " mt-entrando" : ""}">
        <div class="mt-resumo">
          <div class="mt-card mt-card-pv${mudouV("pv", p.maestria)}" style="--i:0">
            <div class="mt-rot">Maestria do PV</div>
            <div class="mt-num" data-mt-de="${anterior("pv", p.maestria)}" data-mt-para="${p.maestria}">${p.maestria}</div>
            <div class="mt-efeito">${fmtS(p.bonus)} PV máximo</div>
            <div class="mt-conta">${p.maestria} × ${esc(atrNome)} ${fmtS(p.mod)}${p.mod < 1 ? " (mínimo 1: conta +1)" : ""}</div>
          </div>
          <div class="mt-card mt-card-pm${mudouV("pm", m.maestria)}" style="--i:1">
            <div class="mt-rot">Maestria do PM</div>
            <div class="mt-num" data-mt-de="${anterior("pm", m.maestria)}" data-mt-para="${m.maestria}">${m.maestria}</div>
            <div class="mt-efeito">${fmtS(m.bonus)} PM máximo</div>
            <div class="mt-conta">${m.maestria} × Iluminação ${g.grau ? g.romano : "—"} (${g.valor})</div>
          </div>
          <div class="mt-card mt-card-il${g.grau ? " mt-acesa" : ""}${mudouV("il", g.grau)}" style="--i:2">
            <div class="mt-rot">Iluminação</div>
            <div class="mt-num">${g.grau ? g.romano : "—"}</div>${g.grau ? `<span class="mt-faiscas" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>` : ""}
            <div class="mt-efeito">${esc(g.nome)}</div>
            <div class="mt-conta">${g.grau ? `${esc(g.grauNome)} · vale ${g.valor}` : "multiplica a Maestria do PM por 0"}</div>
          </div>
        </div>
        ${linkMestre ? `<div class="mt-acoes">${linkMestre}</div>` : ""}
        ${edita ? formulario() : (ehNpc && E.alvo && !E.mestre ? loginNpc() : "")}

        <div class="mt-bloco">
          <h2>Histórico</h2>
          ${hist}
        </div>

        <div class="mt-bloco">
          <h2>Como funciona</h2>
          <p>Maestria é o quanto as experiências marcantes transformaram o personagem. Não vem de nível: vem de viver algo que o obrigou a ir além. Quando isso acontece, o Mestre (ou o próprio jogador, na ficha) registra uma experiência e diz de que porte ela foi. Cada experiência <b>soma</b> pontos, então várias se acumulam. Há duas maestrias que evoluem separadas, e todo personagem começa com <b>0</b> nas duas.</p>
          <div class="mt-formulas">
            <div><b>PV máximo</b> = PV + (bônus de ${esc(atrNome)} × Maestria do PV)</div>
            <div><b>PM máximo</b> = PM + (Maestria do PM × Nível de Iluminação)</div>
          </div>
          <p class="mt-mudo">O valor entra direto no máximo de PV e PM da ficha (aparece na explicação do PV máximo e na conta do PM). O bônus do atributo vale no mínimo 1: com 0 ou menos, soma só a própria Maestria do PV. Na ficha a Maestria do PM só vale algo depois do primeiro grau de Iluminação.</p>

          <h3>Maestria do PV</h3>
          <p class="mt-mudo">Resistência, disciplina e controle que o corpo e o espírito ganham ao atravessar provações.</p>
          ${cartaoCategorias(R.PV, "de maestria")}

          <h3>Maestria do PM</h3>
          <p class="mt-mudo">Compreensão e domínio da própria energia.</p>
          ${cartaoCategorias(R.PM, "de maestria")}

          <h3>Iluminação</h3>
          <p class="mt-mudo">Não soma: é um grau. Cada grau multiplica a Maestria do PM pelo valor dele.</p>
          ${R.ILUMINACAO.filter(x => x.grau).map(x => `<details class="mt-cat${x.grau === g.grau ? " mt-atual" : ""}"><summary><b>${x.romano}. ${esc(x.nome)}</b><span class="mt-pts">${esc(x.grauNome)} · ×${x.valor}</span></summary>
            <p>${esc(x.texto)}</p><p class="mt-ex"><i>${esc(x.frase)}</i></p></details>`).join("")}
        </div>
      </div>`;
    depoisDeDesenhar(s, p, m, g);
  }

  /* ---------- animação ---------- */
  const semMovimento = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  // valor mostrado antes (para contar até o novo e acender o cartão que mudou)
  const anterior = (k, v) => (E.visto && k in E.visto ? E.visto[k] : v);
  const mudouV = (k, v) => (E.visto && k in E.visto && E.visto[k] !== v ? " mt-mudou" : "");
  function depoisDeDesenhar(s, p, m, g) {
    if (E.alvo) {
      E.visto = { pv: p.maestria, pm: m.maestria, il: g.grau };
      if (E.registros) E.idsVistos = new Set(E.registros.map(r => r.id));
    }
    // a entrada em cascata só na primeira vez que a aba aparece
    if (E.entrada && s.classList.contains("active")) E.entrada = false;
    if (semMovimento()) return;
    s.querySelectorAll("[data-mt-para]").forEach(el => {
      const de = num(el.dataset.mtDe), para = num(el.dataset.mtPara);
      if (de === para) return;
      const t0 = performance.now(), dur = Math.min(1400, 450 + Math.sqrt(Math.abs(para - de)) * 90);
      const passo = t => {
        const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
        el.textContent = Math.round(de + (para - de) * e);
        if (k < 1) requestAnimationFrame(passo);
      };
      el.textContent = de; requestAnimationFrame(passo);
    });
  }
  // some com o registro antes de tirar da lista
  function sumir(id) {
    const li = document.querySelector(`#maestria [data-mt-id="${CSS.escape(id)}"]`);
    if (!li || semMovimento()) return Promise.resolve();
    li.style.height = li.offsetHeight + "px";
    li.classList.add("mt-saindo");
    return new Promise(r => setTimeout(r, 420));
  }

  /* ---------- registrar pela ficha ---------- */
  // dono da ficha de jogador ou Mestre (o banco confere de novo)
  function podeEditar() {
    if (!E.alvo || E.registros === null) return false;
    if (E.mestre) return true;
    return E.alvo.tipo === "jogador" && typeof isOwner !== "undefined" && !!isOwner;
  }
  function lerForm() {
    const F = E.form;
    if (F.tipo === "iluminacao") {
      const grau = F.grau == null ? Math.min(5, num(E.totais.iluminacao) + 1) : F.grau;
      return { tipo: "iluminacao", categoria: null, pontos: 0, grau, motivo: F.motivo.trim(), jogo_data: F.jogo };
    }
    const c = R.categoria(F.tipo, F.cat) || (F.tipo === "pm" ? R.PM : R.PV)[0];
    return { tipo: F.tipo, categoria: c.id, pontos: c.pontos, grau: null, motivo: F.motivo.trim(), jogo_data: F.jogo };
  }
  function previa() {
    const f = lerForm(), t = E.totais;
    if (f.tipo === "iluminacao") return `Iluminação: ${R.grauDe(t.iluminacao).romano} → <b>${f.grau ? R.grauDe(f.grau).romano + " " + esc(R.grauDe(f.grau).nome) : "—"}</b> · PM ${fmtS(R.bonusPM(t.pm, t.iluminacao))} → <b>${fmtS(R.bonusPM(t.pm, f.grau))}</b>`;
    if (f.tipo === "pm") return `Maestria do PM: ${t.pm} → <b>${t.pm + f.pontos}</b> · PM ${fmtS(R.bonusPM(t.pm, t.iluminacao))} → <b>${fmtS(R.bonusPM(t.pm + f.pontos, t.iluminacao))}</b>${t.iluminacao ? "" : " (sem Iluminação: vale 0 até o grau I)"}`;
    const p = pv();
    return `Maestria do PV: ${t.pv} → <b>${t.pv + f.pontos}</b> · PV ${fmtS(p.bonus)} → <b>${fmtS(R.bonusPV(t.pv + f.pontos, p.mod))}</b>`;
  }
  function formulario() {
    const F = E.form, f = lerForm();
    const opcoes = F.tipo === "iluminacao"
      ? R.ILUMINACAO.map(g => `<option value="${g.grau}"${g.grau === f.grau ? " selected" : ""}>${g.grau ? `${g.romano}. ${esc(g.nome)} (×${g.valor})` : "Sem Iluminação (voltar a 0)"}${g.grau === num(E.totais.iluminacao) ? " · atual" : ""}</option>`).join("")
      : (F.tipo === "pm" ? R.PM : R.PV).map(c => `<option value="${c.id}"${c.id === f.categoria ? " selected" : ""}>${esc(c.nome)} (+${c.pontos})</option>`).join("");
    const j = F.jogo || { d: "", m: 0, y: "" };
    return `<div class="mt-bloco mt-form">
      <h2>Registrar experiência</h2>
      <div class="mt-tipos" role="group" aria-label="O que evolui">
        ${[["pv", "Maestria do PV"], ["pm", "Maestria do PM"], ["iluminacao", "Iluminação"]].map(([k, n]) => `<button type="button" class="mt-tipo mt-tipo-${k}" data-mt-tipo="${k}" aria-pressed="${F.tipo === k}">${n}</button>`).join("")}
      </div>
      <div class="mt-linha">
        <label>${F.tipo === "iluminacao" ? "Grau" : "Porte da experiência"}<select data-mt-campo="${F.tipo === "iluminacao" ? "grau" : "cat"}">${opcoes}</select></label>
        <label>Dia<input type="number" min="1" max="30" data-mt-campo="d" value="${esc(j.d)}"></label>
        <label>Mês<select data-mt-campo="m">${R.MESES.map((n, i) => `<option value="${i}"${i === num(j.m) ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        <label>Ano (DE)<input type="number" min="1" data-mt-campo="y" value="${esc(j.y)}"></label>
      </div>
      <label class="mt-motivo">Motivo: o que aconteceu<textarea data-mt-campo="motivo" maxlength="4000" rows="3" placeholder="Ex.: sobreviveu ao duelo contra o Arauto de Cinzas sem fugir.">${esc(F.motivo)}</textarea></label>
      <div class="mt-previa" data-mt-previa>${previa()}</div>
      <div class="mt-acoes"><button type="button" class="mt-btn mt-pri" data-mt-registrar${E.salvando ? " disabled" : ""}>Registrar</button></div>
    </div>`;
  }
  function loginNpc() {
    return `<form class="mt-bloco mt-login" data-mt-login>
      <h2>Registrar maestria deste NPC</h2>
      <p class="mt-mudo">Só o Mestre. Entre com a conta de Mestre do site dos jogadores:</p>
      <div class="mt-linha"><label>Usuário<input type="text" name="u" autocomplete="username" required></label>
      <label>Senha<input type="password" name="s" autocomplete="current-password" required></label></div>
      <div class="mt-acoes"><button type="submit" class="mt-btn">Entrar</button><span class="mt-erro" data-mt-erro></span></div>
    </form>`;
  }
  function avisar(t, erro) {
    if (typeof Som !== "undefined" && !erro) try { Som.tocar("papel"); } catch {}
    const el = document.querySelector("#maestria [data-mt-previa]");
    if (el) { el.innerHTML = esc(t); el.classList.toggle("mt-erro", !!erro); } else if (erro) alert(t);
  }
  function ligarEventos(s) {
    s.addEventListener("click", async ev => {
      const tipo = ev.target.closest("[data-mt-tipo]");
      if (tipo) { E.form.tipo = tipo.dataset.mtTipo; E.form.cat = "relevante"; E.form.grau = null; desenhar(); return; }
      if (ev.target.closest("[data-mt-registrar]")) return registrar();
      const x = ev.target.closest("[data-mt-apagar]");
      if (x) return apagar(x.dataset.mtApagar);
    });
    s.addEventListener("input", ev => {
      const el = ev.target.closest("[data-mt-campo]"); if (!el) return;
      const k = el.dataset.mtCampo, F = E.form;
      if (k === "motivo") F.motivo = el.value;
      else if (k === "cat") F.cat = el.value;
      else if (k === "grau") F.grau = num(el.value);
      else { F.jogo = { ...(F.jogo || { d: 1, m: 0, y: 5001 }), [k]: num(el.value) }; }
      const p = s.querySelector("[data-mt-previa]"); if (p) { p.classList.remove("mt-erro"); p.innerHTML = previa(); }
    });
    s.addEventListener("submit", async ev => {
      const form = ev.target.closest("[data-mt-login]"); if (!form) return;
      ev.preventDefault();
      const nome = form.u.value.trim().toLowerCase(), senha = form.s.value;
      const c = window.supabase.createClient(URL_PLAYERS, KEY_PLAYERS);
      let ok = false;
      for (const email of nome.includes("@") ? [nome] : [`${nome}@mestre.rpg`, `${nome}@players.rpg`]) {
        const { error } = await c.auth.signInWithPassword({ email, password: senha });
        if (!error) { ok = true; break; }
      }
      if (!ok) { form.querySelector("[data-mt-erro]").textContent = "Usuário ou senha incorretos."; return; }
      cli = c; carregar(true);
    });
  }
  async function registrar() {
    const f = lerForm();
    if (!f.motivo) { avisar("Escreva o motivo antes de registrar.", true); return; }
    const j = f.jogo_data;
    if (j && !(j.d >= 1 && j.d <= 30 && j.y >= 1)) f.jogo_data = null;
    if (!confirm(`Registrar?\n\n${R.descreverRegistro(f)}\n${f.motivo}`)) return;
    E.salvando = true; desenhar();
    try {
      const c = await cliente();
      const nome = (typeof npcAtual !== "undefined" && npcAtual?.nome) || document.getElementById("configName")?.value || document.getElementById("characterName")?.textContent || "";
      const { error } = await c.from("maestria_registro").insert({ alvo_tipo: E.alvo.tipo, alvo_id: E.alvo.id, alvo_nome: String(nome).trim().slice(0, 120), ...f });
      if (error) { E.salvando = false; desenhar(); avisar("Não deu para registrar: " + error.message, true); return; }
      E.form.motivo = ""; E.form.grau = null;
    } finally { E.salvando = false; }
    await carregar(true);
    avisar("Registrado.");
  }
  async function apagar(id) {
    const r = (E.registros || []).find(x => x.id === id); if (!r) return;
    if (!confirm(`Excluir este registro? A maestria dele sai junto.\n\n${R.descreverRegistro(r)}\n${r.motivo}`)) return;
    const c = await cliente();
    const { data, error } = await c.from("maestria_registro").delete().eq("id", id).select("id");
    if (error || !data?.length) { avisar("Não deu para excluir" + (error ? ": " + error.message : " (sem permissão)."), true); return; }
    await sumir(id);
    await carregar(true);
    avisar("Registro excluído.");
  }

  const css = document.createElement("style");
  css.id = "maestria-ficha-style";
  css.textContent = `
#maestria .mt-wrap{display:grid;gap:16px}
#maestria .mt-resumo{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px}
#maestria .mt-card{background:var(--panel-strong,#fbf3e2);border:1px solid var(--line,#c9a96b);border-radius:14px;padding:14px 16px;box-shadow:var(--shadow,0 6px 16px rgba(50,32,14,.12));border-top:5px solid var(--gold,#b48a3c)}
#maestria .mt-card-pv{border-top-color:#9b3b2e}#maestria .mt-card-pm{border-top-color:#2f5a8a}#maestria .mt-card-il{border-top-color:#c49a2c}
#maestria .mt-rot{font-size:.78rem;font-weight:bold;letter-spacing:.08em;text-transform:uppercase;color:var(--muted,#7d684d)}
#maestria .mt-num{font-size:2.3rem;font-weight:bold;line-height:1.1;color:var(--sand-5,#3d2b1d)}
#maestria .mt-efeito{font-weight:bold;color:var(--sand-4,#705233)}
#maestria .mt-conta{font-size:.82rem;color:var(--muted,#7d684d);font-style:italic}
#maestria .mt-acoes{display:flex;gap:8px;flex-wrap:wrap}
#maestria .mt-btn{display:inline-block;border:1px solid var(--line,#c9a96b);background:var(--sand-1,#ead8ad);color:var(--sand-5,#3d2b1d);border-radius:999px;padding:6px 14px;font-weight:bold;text-decoration:none}
#maestria .mt-btn:hover{background:var(--sand-0,#f6edd7)}
#maestria .mt-bloco{background:var(--panel,#f6edd7);border:1px solid var(--line,#c9a96b);border-radius:14px;padding:14px 18px}
#maestria .mt-bloco h2{margin:0 0 8px;font-size:1.2rem;color:var(--sand-5,#3d2b1d)}
#maestria .mt-bloco h3{margin:16px 0 4px;font-size:1.02rem;color:var(--sand-5,#3d2b1d)}
#maestria .mt-bloco p{margin:6px 0}
#maestria .mt-mudo{color:var(--muted,#7d684d);font-size:.92rem}
#maestria .mt-formulas{display:grid;gap:4px;background:var(--sand-0,#f6edd7);border:1px dashed var(--line,#c9a96b);border-radius:10px;padding:8px 12px;margin:8px 0}
#maestria details.mt-cat{border:1px solid var(--line,#c9a96b);border-left:4px solid var(--gold,#b48a3c);border-radius:10px;margin:6px 0;background:var(--panel-strong,#fbf3e2)}
#maestria details.mt-cat.mt-atual{border-left-color:#c49a2c;box-shadow:0 0 0 2px rgba(196,154,44,.35)}
#maestria details.mt-cat summary{cursor:pointer;padding:8px 12px;display:flex;justify-content:space-between;gap:10px}
#maestria details.mt-cat p{padding:0 12px}
#maestria details.mt-cat .mt-ex{color:var(--muted,#7d684d);font-size:.9rem;padding-bottom:8px}
#maestria .mt-pts{font-size:.85rem;color:var(--muted,#7d684d);white-space:nowrap}
#maestria .mt-hist{list-style:none;margin:0;padding:0;display:grid;gap:8px}
#maestria .mt-hist li{border:1px solid var(--line,#c9a96b);border-left:4px solid var(--gold,#b48a3c);border-radius:10px;padding:8px 12px;background:var(--panel-strong,#fbf3e2)}
#maestria .mt-hist li.mt-pv{border-left-color:#9b3b2e}#maestria .mt-hist li.mt-pm{border-left-color:#2f5a8a}#maestria .mt-hist li.mt-iluminacao{border-left-color:#c49a2c}
#maestria .mt-h-top{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
#maestria .mt-h-top span{font-size:.82rem;color:var(--muted,#7d684d)}
#maestria .mt-h-motivo{white-space:pre-wrap;margin-top:3px}
#maestria .mt-x{font:inherit;font-size:.78rem;margin-left:6px;border:1px solid #d7a094;background:#fbe9e3;color:#8e2a1f;border-radius:999px;padding:1px 9px;cursor:pointer}
#maestria .mt-tipos{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-bottom:10px}
#maestria .mt-tipo{font:inherit;font-weight:bold;border:1px solid var(--line,#c9a96b);background:var(--sand-0,#f6edd7);border-radius:10px;padding:7px;cursor:pointer;color:var(--sand-5,#3d2b1d)}
#maestria .mt-tipo-pv[aria-pressed="true"]{background:#9b3b2e;color:#fff3e0;border-color:#9b3b2e}
#maestria .mt-tipo-pm[aria-pressed="true"]{background:#2f5a8a;color:#fff3e0;border-color:#2f5a8a}
#maestria .mt-tipo-iluminacao[aria-pressed="true"]{background:#b8891f;color:#fff3e0;border-color:#b8891f}
#maestria .mt-linha{display:flex;flex-wrap:wrap;gap:8px 12px;align-items:flex-end}
#maestria .mt-form label,#maestria .mt-login label{display:grid;gap:3px;font-size:.8rem;font-weight:bold;color:var(--sand-5,#3d2b1d)}
#maestria .mt-form select,#maestria .mt-form input,#maestria .mt-form textarea,#maestria .mt-login input{font:inherit;font-weight:normal;padding:5px 8px;border-radius:8px;border:1px solid var(--line,#c9a96b);background:#fffaf0}
#maestria .mt-form input[type=number]{width:90px}
#maestria .mt-motivo{margin-top:10px}#maestria .mt-motivo textarea{width:100%;resize:vertical;box-sizing:border-box}
#maestria .mt-previa{margin:10px 0;padding:7px 12px;border:1px dashed var(--line,#c9a96b);border-radius:10px;background:var(--sand-0,#f6edd7);font-size:.92rem}
#maestria .mt-previa.mt-erro,#maestria .mt-erro{color:#8e2a1f}
#maestria .mt-pri{background:#8e2a1f;color:#fff3e0;border-color:#6b1d15;cursor:pointer}
#maestria .mt-pri:disabled{opacity:.6;cursor:wait}
/* animação */
#maestria .mt-card{position:relative;overflow:hidden;transition:transform .25s ease,box-shadow .25s ease}
#maestria .mt-card:hover{transform:translateY(-3px);box-shadow:0 10px 22px rgba(50,32,14,.18)}
#maestria .mt-card::after{content:"";position:absolute;inset:0;pointer-events:none;background:linear-gradient(110deg,transparent 35%,rgba(255,255,255,.55) 50%,transparent 65%);transform:translateX(-120%)}
#maestria .mt-card.mt-mudou{animation:mtBrilho 1.6s ease}
#maestria .mt-card.mt-mudou::after{animation:mtVarre 1.1s ease .15s}
#maestria .mt-card.mt-mudou .mt-num{animation:mtSalto .7s cubic-bezier(.3,1.6,.5,1)}
#maestria .mt-card-pv.mt-mudou{--mt-cor:155,59,46}#maestria .mt-card-pm.mt-mudou{--mt-cor:47,90,138}#maestria .mt-card-il.mt-mudou{--mt-cor:196,154,44}
#maestria .mt-card-il.mt-acesa{background:radial-gradient(120% 90% at 50% 0%,rgba(255,226,140,.45),transparent 60%),var(--panel-strong,#fbf3e2)}
#maestria .mt-card-il.mt-acesa .mt-num{color:#9a6c0e;text-shadow:0 0 12px rgba(255,205,90,.75);animation:mtPulsa 3.2s ease-in-out infinite}
#maestria .mt-faiscas{position:absolute;inset:0;pointer-events:none}
#maestria .mt-faiscas i{position:absolute;bottom:-6px;width:5px;height:5px;border-radius:50%;background:radial-gradient(circle,#fff6cf,#e0b03c 60%,transparent 70%);opacity:0;animation:mtSobe 4.5s linear infinite}
#maestria .mt-faiscas i:nth-child(1){left:18%;animation-delay:0s}#maestria .mt-faiscas i:nth-child(2){left:38%;animation-delay:1.1s}
#maestria .mt-faiscas i:nth-child(3){left:58%;animation-delay:2.3s}#maestria .mt-faiscas i:nth-child(4){left:76%;animation-delay:.6s}#maestria .mt-faiscas i:nth-child(5){left:88%;animation-delay:3.1s}
#maestria .mt-entrando .mt-card,#maestria .mt-entrando .mt-bloco,#maestria .mt-entrando .mt-acoes{animation:mtEntra .55s cubic-bezier(.2,.8,.3,1) backwards;animation-delay:calc(var(--i,3) * 90ms)}
#maestria .mt-entrando .mt-hist li{animation:mtEntra .5s ease backwards;animation-delay:calc(250ms + var(--i,0) * 60ms)}
#maestria .mt-hist li{transition:background .2s ease,transform .2s ease}
#maestria .mt-hist li:hover{transform:translateX(3px)}
#maestria .mt-hist li.mt-recem{animation:mtChega .8s cubic-bezier(.2,.9,.3,1.2),mtRealce 2.4s ease}
#maestria .mt-hist li.mt-saindo{overflow:hidden;animation:mtSai .42s ease forwards}
#maestria .mt-tipo{transition:background .2s ease,color .2s ease,transform .15s ease,box-shadow .2s ease}
#maestria .mt-tipo:hover{transform:translateY(-2px)}
#maestria .mt-tipo[aria-pressed="true"]{box-shadow:0 4px 12px rgba(50,32,14,.25)}
#maestria .mt-pri{transition:transform .15s ease,box-shadow .2s ease}
#maestria .mt-pri:hover:not(:disabled){transform:translateY(-2px);box-shadow:0 6px 14px rgba(142,42,31,.35)}
#maestria .mt-previa{transition:background .3s ease}
#maestria details.mt-cat summary{transition:background .2s ease}
#maestria details.mt-cat summary:hover{background:rgba(180,138,60,.1)}
#maestria details.mt-cat[open] > p{animation:mtAbre .35s ease}
@keyframes mtEntra{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}
@keyframes mtBrilho{0%{box-shadow:0 0 0 0 rgba(var(--mt-cor),.0)}25%{box-shadow:0 0 0 4px rgba(var(--mt-cor),.45),0 0 26px rgba(var(--mt-cor),.45)}100%{box-shadow:var(--shadow,0 6px 16px rgba(50,32,14,.12))}}
@keyframes mtVarre{to{transform:translateX(120%)}}
@keyframes mtSalto{0%{transform:scale(1)}40%{transform:scale(1.25)}100%{transform:scale(1)}}
@keyframes mtPulsa{0%,100%{text-shadow:0 0 8px rgba(255,205,90,.5)}50%{text-shadow:0 0 18px rgba(255,205,90,.95)}}
@keyframes mtSobe{0%{transform:translateY(0);opacity:0}15%{opacity:.9}100%{transform:translateY(-130px);opacity:0}}
@keyframes mtChega{from{opacity:0;transform:translateY(-12px) scale(.97)}to{opacity:1;transform:none}}
@keyframes mtRealce{0%,30%{background:#fff1cc}100%{background:var(--panel-strong,#fbf3e2)}}
@keyframes mtSai{to{opacity:0;transform:translateX(30px);height:0;padding-top:0;padding-bottom:0;margin:0;border-width:0}}
@keyframes mtAbre{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){#maestria *,#maestria *::after{animation:none!important;transition:none!important}}
`;
  document.head.append(css);

  function ligar() {
    criarAba();
    const sec = document.getElementById("maestria");
    if (sec) ligarEventos(sec);
    desenhar();
    // a ficha descobre o próprio id depois de carregar: confere de tempos em tempos
    setInterval(() => carregar(false), 2000);
    carregar(false);
    // registros novos do Mestre aparecem ao voltar para a aba do navegador
    document.addEventListener("visibilitychange", () => { if (!document.hidden) carregar(true); });
  }

  window.MaestriaFicha = { pv, pm, carregado: () => !!E.carregado, recarregar: () => carregar(true) };
  if (document.readyState !== "loading") ligar(); else document.addEventListener("DOMContentLoaded", ligar);
})();
