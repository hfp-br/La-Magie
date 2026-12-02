/* Som do La Magie: música de fundo e efeitos, com volume ajustável.
   Carregado em todas as páginas (como portal-link.js). Funciona em qualquer pasta:
   os caminhos são calculados a partir deste arquivo.

   Música: som/musicas.json diz qual faixa toca em cada página. Se a página não
   tiver faixa própria, toca a faixa do clima dela (taverna, calmo, tenso, mistério).
   Os arquivos ficam em som/musica/. Sem arquivo configurado, não toca nada.
   O navegador só deixa tocar música depois do primeiro clique ou tecla.

   Efeitos: som/efeitos/ (Kenney RPG Audio, CC0).
   - Todo botão e link faz um "toque" baixinho.
   - data-som="nome" num elemento troca o som do clique; data-som="nenhum" silencia.
   - Abrir um <dialog> faz som de papel.
   - Outras páginas chamam window.Som.tocar("moedas") etc.

   Preferências (volume, mudo) ficam em localStorage e valem para todas as páginas. */
(function () {
  if (window.Som) return;
  const RAIZ = new URL("./", document.currentScript?.src || location.href);
  const CHAVE = "laMagie.som";
  const CHAVE_POS = "laMagie.som.posicao";
  const prefs = Object.assign({ musica: 0.35, efeitos: 0.6, mudo: false }, ler(CHAVE));
  function ler(k) { try { return JSON.parse(localStorage.getItem(k) || "{}") || {}; } catch { return {}; } }
  function salvar() { try { localStorage.setItem(CHAVE, JSON.stringify(prefs)); } catch {} }

  /* ---------- efeitos ---------- */
  const VARIANTES = {
    toque: ["toque", "toque2"], papel: ["papel1", "papel2", "papel3"], porta: ["porta1", "porta2"],
    "porta-fechar": ["porta-fechar"], livro: ["livro-abrir"], "livro-fechar": ["livro-fechar"],
    bau: ["bau"], trinco: ["trinco"], moedas: ["moedas1", "moedas2"], couro: ["couro"], pano: ["pano"],
    espada: ["espada"], selo: ["selo"], batida: ["batida"]
  };
  // volume relativo de cada efeito (o toque é discreto)
  const PESO = { toque: 0.35, papel: 0.7, pano: 0.7, porta: 0.6, "porta-fechar": 0.5 };
  const teste = document.createElement("audio");
  const EXT = teste.canPlayType && teste.canPlayType('audio/ogg; codecs="vorbis"') ? "ogg" : "mp3";
  const urlEfeito = arquivo => new URL(`som/efeitos/${arquivo}.${EXT}`, RAIZ).href;
  const ARQUIVOS = [...new Set(Object.values(VARIANTES).flat())];

  // Efeitos sem atraso: os arquivos (~0,5 MB no total) são baixados e decodificados
  // assim que a página abre (Web Audio). O navegador só solta o som depois do
  // primeiro clique, mas aí o efeito já está pronto na memória.
  let ctx = null;
  const buffers = {};
  function contexto() {
    if (!ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C(); } catch { return null; }
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }
  function decodificarUm(c, bytes) {
    return new Promise(res => {
      try {
        const p = c.decodeAudioData(bytes, res, () => res(null));
        if (p && p.then) p.then(res, () => res(null));
      } catch { res(null); }
    });
  }
  const efeitosProntos = (async () => {
    const c = contexto();
    if (!c) return;
    await Promise.all(ARQUIVOS.map(async a => {
      try {
        const r = await fetch(urlEfeito(a));
        if (!r.ok) return;
        const buf = await decodificarUm(c, await r.arrayBuffer());
        if (buf) buffers[a] = buf;
      } catch {}
    }));
  })();
  const ultimo = {};
  function tocar(nome, volume = 1) {
    const lista = VARIANTES[nome];
    if (!lista || prefs.mudo || prefs.efeitos <= 0) return;
    const agora = performance.now();
    if (agora - (ultimo[nome] || 0) < 70) return;
    ultimo[nome] = agora;
    const arquivo = lista[Math.floor(Math.random() * lista.length)];
    const v = Math.max(0, Math.min(1, prefs.efeitos * (PESO[nome] ?? 1) * volume));
    const c = contexto(), buf = buffers[arquivo];
    if (c && buf) {
      const fonte = c.createBufferSource(), ganho = c.createGain();
      fonte.buffer = buf; ganho.gain.value = v;
      fonte.connect(ganho).connect(c.destination);
      fonte.start();
      return;
    }
    // efeito ainda chegando (conexão lenta): toca assim que estiver pronto
    efeitosProntos.then(() => {
      const b = buffers[arquivo], cc = contexto();
      if (!b || !cc) return;
      const fonte = cc.createBufferSource(), ganho = cc.createGain();
      fonte.buffer = b; ganho.gain.value = v;
      fonte.connect(ganho).connect(cc.destination);
      fonte.start();
    });
  }

  // clique: som do elemento (data-som) ou um toque discreto em botões e links
  document.addEventListener("click", ev => {
    const alvo = ev.target.closest?.("[data-som]");
    if (alvo) { if (alvo.dataset.som !== "nenhum") tocar(alvo.dataset.som); return; }
    const el = ev.target.closest?.("button, a[href], [role=button], summary");
    if (!el || el.disabled || el.closest("#laMagieSomPainel")) return;
    tocar("toque");
  }, true);

  // abrir janela (dialog): papel
  if (window.HTMLDialogElement) {
    for (const metodo of ["showModal", "show"]) {
      const original = HTMLDialogElement.prototype[metodo];
      if (!original) continue;
      HTMLDialogElement.prototype[metodo] = function (...args) {
        if (!this.open && this.dataset.som !== "nenhum") tocar(this.dataset.som || "papel");
        return original.apply(this, args);
      };
    }
  }

  /* ---------- música ----------
     Mesma faixa de uma página para outra: continua do ponto em que estava
     (contando o tempo que a página levou para abrir). O navegador costuma deixar
     tocar sozinho depois que a pessoa já clicou no site; se não deixar, toca no
     primeiro clique.
     Faixa diferente: ao clicar num link do site, a música atual some em ~0,6 s
     antes de trocar de página, e a nova entra subindo devagar. */
  let cfg = null, musica = null, faixa = null, nomeFaixa = "", fade = 0, semMusica = false, saindo = false;
  const chavePagina = url => {
    let p = decodeURIComponent(url.pathname);
    const r = decodeURIComponent(RAIZ.pathname);
    if (!p.startsWith(r)) return null;
    p = p.slice(r.length);
    if (p === "" || p.endsWith("/")) p += "index.html";
    return p;
  };
  const pagina = () => chavePagina(location) || location.pathname.split("/").pop();
  // arquivo de música de uma página: própria > clima > clima padrão; "nenhuma" = silêncio
  function faixaDe(p) {
    if (!cfg || !p) return { arquivo: null };
    const propria = cfg.paginas?.[p];
    if (propria === "nenhuma") return { arquivo: null, silencio: true };
    const clima = cfg.clima_das_paginas?.[p] || cfg.clima_padrao;
    const arquivo = propria || (clima && cfg.climas?.[clima]) || null;
    return { arquivo, clima: propria ? null : clima };
  }
  const urlMusica = arquivo => new URL(`som/musica/${arquivo}`, RAIZ).href;
  const cfgPronta = fetch(new URL("som/musicas.json", RAIZ).href, { cache: "no-cache" })
    .then(r => (r.ok ? r.json() : null)).catch(() => null)
    .then(c => {
      cfg = c;
      const f = faixaDe(pagina());
      semMusica = !!f.silencio;
      if (f.arquivo) { faixa = urlMusica(f.arquivo); nomeFaixa = f.clima ? `${f.arquivo} (clima ${f.clima})` : f.arquivo; }
    });

  const alvoVolume = () => (prefs.mudo ? 0 : prefs.musica);
  function rampa(fim, dur, depois) {
    if (!musica) return;
    cancelAnimationFrame(fade);
    const ini = musica.volume, t0 = performance.now();
    if (dur <= 0) { musica.volume = fim; depois?.(); return; }
    const passo = t => {
      const k = Math.min(1, (t - t0) / dur);
      musica.volume = Math.max(0, Math.min(1, ini + (fim - ini) * k));
      if (k < 1) fade = requestAnimationFrame(passo); else depois?.();
    };
    fade = requestAnimationFrame(passo);
  }
  const aplicarVolume = suave => rampa(alvoVolume(), suave ? 1600 : 0);
  function guardarPosicao() {
    if (!musica || !faixa || musica.paused) return;
    try { sessionStorage.setItem(CHAVE_POS, JSON.stringify({ faixa, t: musica.currentTime, em: Date.now() })); } catch {}
  }
  function prepararMusica() {
    if (!faixa || musica || prefs.musica <= 0) return;
    musica = new Audio();
    musica.loop = true;
    musica.preload = "auto";
    musica.volume = 0;
    let continua = false;
    try {
      const pos = JSON.parse(sessionStorage.getItem(CHAVE_POS) || "null");
      if (pos && pos.faixa === faixa && pos.t >= 0) {
        continua = true;
        // posição de quando a página anterior saiu + o tempo que esta levou para abrir
        const alvo = pos.t + Math.max(0, (Date.now() - (pos.em || Date.now())) / 1000);
        musica.addEventListener("loadedmetadata", () => {
          const d = musica.duration;
          try { musica.currentTime = Number.isFinite(d) && d > 0 ? alvo % d : alvo; } catch {}
        }, { once: true });
      }
    } catch {}
    musica.dataset.continua = continua ? "1" : "";
    musica.addEventListener("error", () => { nomeFaixa = "não achei o arquivo da música"; musica = null; desenharPainel(); }, { once: true });
    musica.src = faixa;
  }
  function tocarMusica() {
    if (!musica || saindo || document.hidden || prefs.mudo || prefs.musica <= 0) return Promise.resolve(false);
    if (!musica.paused) return Promise.resolve(true);   // já tocando: não mexe na subida de volume
    return musica.play().then(() => {
      // mesma faixa da página anterior: volta rápido; faixa nova: entra devagar
      rampa(alvoVolume(), musica.dataset.continua ? 450 : 1800);
      return true;
    }).catch(() => false);
  }
  // tenta tocar já (vale quando a pessoa já clicou no site antes); senão espera um clique
  function liberar() {
    contexto();
    cfgPronta.then(() => { prepararMusica(); tocarMusica(); });
  }
  addEventListener("pointerdown", liberar, { capture: true });
  addEventListener("keydown", liberar, { capture: true });
  cfgPronta.then(() => { prepararMusica(); tocarMusica(); if (typeof desenharPainel === "function") desenharPainel(); });

  // sair por um link do site: se a próxima página tem outra música, some antes de ir
  addEventListener("click", ev => {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const a = ev.target.closest?.("a[href]");
    if (!a || (a.target && a.target !== "_self") || a.hasAttribute("download")) return;
    let url;
    try { url = new URL(a.href, location.href); } catch { return; }
    if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash)) return;
    guardarPosicao();
    if (!musica || musica.paused || musica.volume <= 0.01) return;
    const proxima = faixaDe(chavePagina(url)).arquivo;
    if (proxima && urlMusica(proxima) === faixa) return;   // mesma música: segue direto
    ev.preventDefault();
    saindo = true;
    try { sessionStorage.removeItem(CHAVE_POS); } catch {}
    rampa(0, 550, () => { location.href = url.href; });
    setTimeout(() => { location.href = url.href; }, 900);   // garantia
  });

  document.addEventListener("visibilitychange", () => {
    if (!musica) return;
    if (document.hidden) { guardarPosicao(); musica.pause(); } else tocarMusica();
  });
  addEventListener("pagehide", guardarPosicao);
  addEventListener("pageshow", ev => { if (ev.persisted) { saindo = false; tocarMusica(); } });
  setInterval(guardarPosicao, 1000);

  /* ---------- painel ---------- */
  const css = document.createElement("style");
  css.textContent = `
/* mesmo lugar em todos os sites: canto de baixo à esquerda, logo acima do botão "Portal" */
#laMagieSomBtn{position:fixed;bottom:56px;left:12px;z-index:9991;display:inline-flex;align-items:center;gap:7px;height:36px;padding:0 15px 0 12px;
  font:600 14px/1 Georgia,"Times New Roman",serif;letter-spacing:.03em;color:#2a1b0d;background:linear-gradient(180deg,#f6d590,#d9a54c);
  border:1px solid #8b6326;border-radius:999px;cursor:pointer;box-shadow:0 3px 0 #6b4a1b,0 6px 16px rgba(30,18,8,.4);transition:transform .15s,filter .15s}
#laMagieSomBtn:hover,#laMagieSomBtn:focus-visible,#laMagieSomBtn[aria-expanded="true"]{filter:brightness(1.07);transform:translateY(-1px)}
#laMagieSomBtn:focus-visible{outline:2px solid #fff3d0;outline-offset:2px}
#laMagieSomBtn.mudo{background:linear-gradient(180deg,#5a3d20,#3b2714);color:#f6e7c4;border-color:#b8863b;box-shadow:0 3px 0 #1f140a,0 6px 16px rgba(30,18,8,.4)}
#laMagieSomBtn svg{width:18px;height:18px;flex:none}
#laMagieSomPainel{position:fixed;bottom:102px;left:12px;z-index:9992;width:min(280px,calc(100vw - 24px));padding:14px 16px 12px;border-radius:12px;
  background:linear-gradient(180deg,#f4e7cb,#e3cfa5);color:#2b2018;border:1px solid #b8863b;box-shadow:0 12px 30px rgba(20,12,5,.45);font:15px Georgia,"Times New Roman",serif}
#laMagieSomPainel h2{margin:0 0 8px;font:600 17px Georgia,serif;letter-spacing:.02em}
#laMagieSomPainel label{display:grid;grid-template-columns:70px 1fr 38px;align-items:center;gap:8px;margin:6px 0}
#laMagieSomPainel input[type=range]{width:100%;accent-color:#8e2a1f}
#laMagieSomPainel output{text-align:right;font-variant-numeric:tabular-nums;color:#5c4a38}
#laMagieSomPainel .mudo{display:flex;gap:8px;align-items:center;margin-top:8px;grid-template-columns:none}
#laMagieSomPainel .faixa{margin:8px 0 0;font-style:italic;font-size:13px;color:#5c4a38}
@media print{#laMagieSomBtn,#laMagieSomPainel{display:none}}
@media(prefers-reduced-motion:reduce){#laMagieSomBtn{transition:none}}
@media(max-width:520px){#laMagieSomBtn{height:34px;padding:0 12px 0 10px}}`;
  const ICONE_SOM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const ICONE_MUDO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16.5 9.5l5 5m0-5l-5 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  let btn, painel;
  function montar() {
    document.head.append(css);
    btn = document.createElement("button");
    btn.id = "laMagieSomBtn"; btn.type = "button";
    btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "laMagieSomPainel");
    btn.dataset.som = "nenhum";
    painel = document.createElement("section");
    painel.id = "laMagieSomPainel"; painel.hidden = true; painel.setAttribute("aria-label", "Som");
    painel.innerHTML = `<h2>Som</h2>
      <label>Música<input type="range" min="0" max="100" step="1" data-k="musica"><output></output></label>
      <label>Efeitos<input type="range" min="0" max="100" step="1" data-k="efeitos"><output></output></label>
      <label class="mudo"><input type="checkbox" data-k="mudo"> Silenciar tudo</label>
      <p class="faixa"></p>`;
    document.body.append(btn, painel);
    btn.addEventListener("click", () => { painel.hidden = !painel.hidden; btn.setAttribute("aria-expanded", String(!painel.hidden)); desenharPainel(); });
    // clicar fora fecha. composedPath() guarda o caminho do clique mesmo se o botão
    // já trocou o ícone/texto de dentro (ev.target pode ter saído da página)
    document.addEventListener("click", ev => {
      if (painel.hidden) return;
      const caminho = ev.composedPath ? ev.composedPath() : [ev.target];
      if (caminho.includes(painel) || caminho.includes(btn)) return;
      painel.hidden = true; btn.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("keydown", ev => { if (ev.key === "Escape" && !painel.hidden) { painel.hidden = true; btn.setAttribute("aria-expanded", "false"); btn.focus(); } });
    painel.querySelectorAll("input[type=range]").forEach(r => r.addEventListener("input", () => {
      prefs[r.dataset.k] = Number(r.value) / 100; salvar(); desenharPainel();
      if (r.dataset.k === "musica") { if (!musica) prepararMusica(); aplicarVolume(false); tocarMusica(); }
    }));
    painel.querySelectorAll("input[type=range]").forEach(r => r.addEventListener("change", () => { if (r.dataset.k === "efeitos") tocar("moedas"); }));
    painel.querySelector("[data-k=mudo]").addEventListener("change", e => {
      prefs.mudo = e.target.checked; salvar(); desenharPainel();
      if (prefs.mudo) musica?.pause(); else { if (!musica) prepararMusica(); aplicarVolume(false); tocarMusica(); }
    });
    desenharPainel();
  }
  function desenharPainel() {
    if (!btn) return;
    // só troca o miolo do botão quando muda (som ligado/desligado)
    const miolo = (prefs.mudo ? ICONE_MUDO : ICONE_SOM) + `<span>${prefs.mudo ? "Som desligado" : "Som"}</span>`;
    if (btn.dataset.miolo !== String(!!prefs.mudo)) { btn.innerHTML = miolo; btn.dataset.miolo = String(!!prefs.mudo); }
    btn.classList.toggle("mudo", !!prefs.mudo);
    btn.title = prefs.mudo ? "Som desligado (clique para ajustar)" : "Volume da música e dos efeitos";
    btn.setAttribute("aria-label", btn.title);
    painel.querySelectorAll("input[type=range]").forEach(r => { r.value = Math.round(prefs[r.dataset.k] * 100); r.nextElementSibling.textContent = `${r.value}%`; });
    painel.querySelector("[data-k=mudo]").checked = prefs.mudo;
    painel.querySelector(".faixa").textContent = faixa ? `Música desta página: ${nomeFaixa}`
      : semMusica ? "Esta página fica sem música, só efeitos." : "Esta página ainda não tem música.";
  }

  const pronto = () => { montar(); cfgPronta.then(desenharPainel); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", pronto); else pronto();

  // estado(): só leitura, para conferir o que está tocando (console: Som.estado())
  const estado = () => ({ pagina: pagina(), faixa: nomeFaixa || null, tocando: !!musica && !musica.paused,
    tempo: musica ? Math.round(musica.currentTime * 10) / 10 : null, volume: musica ? Math.round(musica.volume * 100) / 100 : null,
    efeitosProntos: Object.keys(buffers).length });
  window.Som = { tocar, prefs, pagina, estado };
})();
