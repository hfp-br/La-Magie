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

  const E = { alvo: null, totais: { pv: 0, pm: 0, iluminacao: 0, atributo_pv: "con" }, registros: null, mestre: false, carregando: false };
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
          c.from("maestria_registro").select("id,tipo,categoria,pontos,grau,motivo,jogo_data,criado_em")
            .eq("alvo_tipo", alvo.tipo).eq("alvo_id", alvo.id).order("criado_em", { ascending: false })
        ]);
        E.mestre = !!m.data;
        E.registros = r.error ? null : r.data || [];
      } else { E.mestre = false; E.registros = null; }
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
    b.addEventListener("click", () => { if (typeof openTab === "function") openTab("maestria"); carregar(true); });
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
      ? `<a class="mt-btn" href="gerenciador_maestria.html?alvo=${encodeURIComponent(E.alvo.tipo + ":" + E.alvo.id)}">⚜ Registrar no Gerenciador de Maestria</a>` : "";

    let hist;
    if (E.registros === null) hist = `<p class="mt-mudo">${ehNpc ? "Entre como Mestre no Gerenciador de Combate ou de Maestria para ver o histórico deste NPC." : "Entre na sua conta para ver o histórico."}</p>`;
    else if (!E.registros.length) hist = `<p class="mt-mudo">Nenhuma maestria registrada ainda. Todo personagem começa com 0.</p>`;
    else hist = `<ol class="mt-hist">${E.registros.map(r => `<li class="mt-${r.tipo}">
        <div class="mt-h-top"><b>${esc(R.descreverRegistro(r))}</b><span>${esc(R.dataReal(r.criado_em))}${r.jogo_data ? ` · ${esc(R.dataJogo(r.jogo_data))}` : ""}</span></div>
        <div class="mt-h-motivo">${esc(r.motivo)}</div></li>`).join("")}</ol>`;

    s.innerHTML = `
      <div class="mt-wrap">
        <div class="mt-resumo">
          <div class="mt-card mt-card-pv">
            <div class="mt-rot">Maestria do PV</div>
            <div class="mt-num">${p.maestria}</div>
            <div class="mt-efeito">${fmtS(p.bonus)} PV máximo</div>
            <div class="mt-conta">${p.maestria} × ${esc(atrNome)} ${fmtS(p.mod)}${p.mod < 1 ? " (mínimo 1: conta +1)" : ""}</div>
          </div>
          <div class="mt-card mt-card-pm">
            <div class="mt-rot">Maestria do PM</div>
            <div class="mt-num">${m.maestria}</div>
            <div class="mt-efeito">${fmtS(m.bonus)} PM máximo</div>
            <div class="mt-conta">${m.maestria} × Iluminação ${g.grau ? g.romano : "—"} (${g.valor})</div>
          </div>
          <div class="mt-card mt-card-il">
            <div class="mt-rot">Iluminação</div>
            <div class="mt-num">${g.grau ? g.romano : "—"}</div>
            <div class="mt-efeito">${esc(g.nome)}</div>
            <div class="mt-conta">${g.grau ? `${esc(g.grauNome)} · vale ${g.valor}` : "multiplica a Maestria do PM por 0"}</div>
          </div>
        </div>
        ${linkMestre ? `<div class="mt-acoes">${linkMestre}</div>` : ""}

        <div class="mt-bloco">
          <h2>Histórico</h2>
          ${hist}
        </div>

        <div class="mt-bloco">
          <h2>Como funciona</h2>
          <p>Maestria é o quanto as experiências marcantes transformaram o personagem. Não vem de nível: vem de viver algo que o obrigou a ir além. Quando isso acontece, o Mestre registra uma experiência e diz de que porte ela foi. Cada experiência <b>soma</b> pontos, então várias se acumulam. Há duas maestrias que evoluem separadas, e todo personagem começa com <b>0</b> nas duas.</p>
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
`;
  document.head.append(css);

  function ligar() {
    criarAba();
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
