/* Crepúsculo nas fichas (jogador e NPC). Precisa de crepusculo-cena.js antes.
   Consulta de tempos em tempos se o Mestre iniciou o evento (crepusculo_estado).
   - Começou: o sangue cobre a tela, a ficha fica vermelha, a música entra e a
     aba "Crepúsculo" aparece. Quem recarrega no meio não vê o sangue de novo.
   - Acabou: tudo volta e a aba some da página.
   O jogador escolhe na aba uma frente para ajudar (vantagem no teste dela).
   Nada é gravado na ficha. */
(function () {
  const C = window.CrepusculoCena;
  if (!C) { console.warn("crepusculo-ficha.js: falta crepusculo-cena.js"); return; }
  const URL_REST = "https://drkcfrhjgkztdtneuofr.supabase.co/rest/v1/crepusculo_estado?select=ativo,evento,rodada,setores,resultado&limit=1";
  const KEY = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const VISTO = "laMagie.crepusculo.visto";
  const ehNpc = typeof NPC_ID !== "undefined" && !!NPC_ID;
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const E = { est: null, ajudas: [], ocupado: false, erro: "", lendo: false, html: "" };
  const secao = () => document.getElementById("crepusculo");
  const ficha = () => (!ehNpc && typeof FICHA_ID !== "undefined" && FICHA_ID ? String(FICHA_ID) : null);
  const dono = () => !!ficha() && typeof isOwner !== "undefined" && !!isOwner;

  // com a tela de login aberta, o evento espera a ficha aparecer
  function fichaAberta() {
    const o = document.getElementById("loginOverlay");
    return (ehNpc || !!ficha()) && (!o || getComputedStyle(o).display === "none");
  }

  async function ler() {
    if (E.lendo || E.ocupado || document.hidden || !fichaAberta()) return;
    E.lendo = true;
    try {
      const r = await fetch(URL_REST, { headers: { apikey: KEY }, cache: "no-store" });
      if (!r.ok) return; // fora do ar: fica como está
      const est = (await r.json())[0]; if (!est) return;
      let ajudas = [];
      if (est.ativo && ficha() && typeof sb !== "undefined") {
        const { data, error } = await sb.from("crepusculo_ajudas").select("ficha_id,nome,frente").eq("evento", est.evento).eq("rodada", est.rodada);
        ajudas = error ? E.ajudas : data || [];
      }
      if (E.ocupado) return;
      E.est = est; E.ajudas = ajudas;
      if (est.ativo && !C.ativa()) {
        let visto = ""; try { visto = localStorage.getItem(VISTO) || ""; localStorage.setItem(VISTO, est.evento); } catch {}
        C.iniciar({ animar: visto !== est.evento, aoCobrir: criarAba });
      } else if (!est.ativo && C.ativa()) C.encerrar({ aoTrocar: tirarAba, outraTela: !!secao()?.classList.contains("active") });
      desenhar();
    } catch (e) { console.warn("crepúsculo:", e); }
    finally { E.lendo = false; }
  }

  function criarAba() {
    const abas = document.querySelector(".tabs"), ultima = [...document.querySelectorAll("section.tab-panel")].pop();
    if (!abas || !ultima || secao()) return;
    const b = document.createElement("button");
    b.className = "tab-button crep-aba"; b.dataset.tab = "crepusculo"; b.type = "button"; b.textContent = "Crepúsculo";
    b.addEventListener("click", () => { openTab("crepusculo"); ler(); });
    abas.prepend(b);
    abas.scrollLeft = 0;
    const s = document.createElement("section");
    s.id = "crepusculo"; s.className = "tab-panel";
    ultima.after(s);
    s.addEventListener("click", ev => { const x = ev.target.closest("[data-crep-ajudar]"); if (x) ajudar(x.dataset.crepAjudar); });
    E.html = "";
    desenhar();
  }
  function tirarAba() {
    const s = secao(); if (!s) return;
    if (s.classList.contains("active")) openTab("normal");
    s.remove(); document.querySelector(".crep-aba")?.remove();
  }

  async function ajudar(frente) {
    const id = ficha(), est = E.est;
    if (E.ocupado || !dono() || !est?.ativo) return;
    E.ocupado = true; E.erro = ""; desenhar();
    const atual = E.ajudas.find(a => a.ficha_id === id)?.frente;
    const nome = (document.getElementById("configName")?.value || document.getElementById("characterName")?.textContent || "").trim().slice(0, 120);
    try {
      if (atual) {
        const { data, error } = await sb.from("crepusculo_ajudas").delete().eq("evento", est.evento).eq("rodada", est.rodada).eq("ficha_id", id).select("ficha_id");
        if (error) throw error;
        if (!data?.length) throw new Error("essa frente já rolou nesta rodada.");
      }
      if (atual !== frente) {
        const { error } = await sb.from("crepusculo_ajudas").insert({ evento: est.evento, rodada: est.rodada, ficha_id: id, nome, frente });
        if (error) throw error.code === "42501" ? new Error("a rodada já andou. Escolha de novo.") : error;
      }
    } catch (e) { E.erro = "Não deu: " + e.message; }
    E.ocupado = false;
    await ler(); desenhar();
  }

  function desenhar() {
    const s = secao(), est = E.est; if (!s || !est) return;
    const minha = E.ajudas.find(a => a.ficha_id === ficha())?.frente;
    const cen = C.cenarioDe(est.setores);
    const setores = cen.setores.map(([id, nome, efeito]) => {
      const n = Math.max(0, Math.min(2, Number(est.setores?.[id]) || 0));
      return `<li class="crep-n${n}"><b>${nome}</b><strong>${C.ESTADOS[n]}</strong><span>${efeito[n]}</span></li>`;
    }).join("");
    const frentes = C.FRENTES.map(([id, nome, dica]) => {
      const r = est.resultado?.[id], quem = E.ajudas.filter(a => a.frente === id).map(a => esc(a.nome || "Alguém")).join(", ");
      const travada = E.ocupado || !!r || (minha && est.resultado?.[minha]);
      return `<li class="${r ? (r.ok ? "crep-ok" : "crep-falha") : ""}"><b>${nome}</b><span>${dica}</span>
        <strong>${r ? `${r.ok ? "Resistiu" : "Cedeu"} (${esc(r.total)})` : "Aguardando o teste"}</strong>
        ${quem ? `<em>Com vantagem: ${quem}</em>` : ""}
        ${dono() ? `<button type="button" data-crep-ajudar="${id}" aria-pressed="${minha === id}"${travada ? " disabled" : ""}>${minha === id ? "Você está aqui (sair)" : "Ajudar esta frente"}</button>` : ""}</li>`;
    }).join("");
    const html = `<div class="crep-wrap"><header><h2>O Crepúsculo</h2><p>Rodada ${esc(est.rodada)}</p></header>
      <h3>As frentes</h3>
      ${dono() ? `<p>Abra mão de parte ou de toda a sua ação para dar vantagem a uma frente nesta rodada.</p>` : ""}
      <ul class="crep-frentes">${frentes}</ul>
      <p class="crep-erro" role="alert">${esc(E.erro)}</p>
      ${setores ? `<h3>${cen.titulo}</h3><ul class="crep-setores">${setores}</ul>` : ""}
      ${ehNpc ? `<p><a href="crepusculo.html">Abrir o painel do Mestre</a></p>` : ""}</div>`;
    if (html === E.html) return; // nada mudou: não mexe no foco
    const foco = document.activeElement?.dataset?.crepAjudar;
    E.html = s.innerHTML = html;
    if (foco) s.querySelector(`[data-crep-ajudar="${foco}"]`)?.focus();
  }

  const css = document.createElement("style"); css.id = "crepFichaCss";
  css.textContent = `
.tabs .tab-button.crep-aba{background:#180104!important;color:#ffb3a6!important;border-color:#ff3b2f!important;animation:crepAba 1.5s ease-in-out infinite}
@keyframes crepAba{0%,50%,100%{box-shadow:0 0 6px #ff1e12}14%{box-shadow:0 0 26px 5px #ff1e12}30%{box-shadow:0 0 14px 2px #ff1e12}}
#crepusculo .crep-wrap{padding:24px;border-radius:14px;background:radial-gradient(ellipse at 50% 0,#4a0a0d,#140203 70%);color:#f7ded8;border:1px solid #a3261f}
#crepusculo header{text-align:center;margin-bottom:18px}
#crepusculo h2{margin:0;font:700 clamp(28px,5vw,46px)/1.1 'Cinzel',Georgia,serif;letter-spacing:.06em;color:#ffcfc6}
#crepusculo h3{margin:18px 0 8px;font:600 20px 'Cinzel',Georgia,serif;color:#ffcfc6}
#crepusculo p{margin:6px 0}#crepusculo a{color:#ffcfc6}
#crepusculo ul{list-style:none;margin:0;padding:0;display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr))}
#crepusculo li{display:grid;gap:6px;align-content:start;padding:14px;border-radius:10px;background:#0d0102b3;border:1px solid #6d2420}
#crepusculo li b{font-size:18px}#crepusculo li span,#crepusculo li em{font-size:15px;color:#e6bdb5}
#crepusculo .crep-ok{border-color:#e8c27a}#crepusculo .crep-ok strong{color:#ffe0a0}
#crepusculo :is(.crep-falha,.crep-n2){border-color:#ff4a3c;background:#4d0508}
#crepusculo .crep-n1{border-color:#d9803f}#crepusculo .crep-n1 strong{color:#ffbf85}
#crepusculo li button{min-height:44px;margin-top:4px;font:inherit;font-weight:bold;color:#fff1ed;background:#8d1a16;border:1px solid #ff7d6e;border-radius:8px;cursor:pointer}
#crepusculo li button[aria-pressed=true]{background:#ffe0d8;color:#3a0305}
#crepusculo li button:disabled{opacity:.5;cursor:default}
#crepusculo .crep-erro{color:#ffd0a0;font-weight:bold}#crepusculo .crep-erro:empty{display:none}
@media(prefers-reduced-motion:reduce){.tabs .tab-button.crep-aba{animation:none;box-shadow:0 0 14px 2px #ff1e12}}`;
  document.head.append(css);

  setInterval(ler, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ler(); });
  // logo depois do login, sem esperar os 5 s
  const cedo = setInterval(() => { if (fichaAberta()) { clearInterval(cedo); ler(); } }, 500);
})();
