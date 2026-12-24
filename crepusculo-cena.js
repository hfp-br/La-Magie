/* Cena do Crepúsculo: sangue que cobre a tela, tema carmesim e música.
   Usada pelas fichas (crepusculo-ficha.js) e pelo painel do Mestre (prévia).

     CrepusculoCena.iniciar({ animar })  animar=false: já entra vermelho, sem o sangue
     CrepusculoCena.encerrar({ aoTrocar })

   A música é sintetizada aqui (Web Audio), sem arquivo. Segue o volume e o mudo
   do painel de Som. O navegador só solta o som depois do primeiro clique.
   Com "reduzir movimento" no sistema, não há sangue escorrendo nem pulso. */
(function () {
  if (window.CrepusculoCena) return;
  // Cenários do Crepúsculo. Cada setor: [id, nome, [efeito Estável, Danificado, Destruído]].
  // Cenário com "setores" vazio aparece no seletor como "em breve"; basta preencher para liberar.
  // Os ids (de cenário e de setor) vão para o banco: não renomear.
  const CENARIOS = {
    barco: { nome: "Barco", titulo: "O navio", setores: [
      ["canhoes", "Canhões", ["Operacionais.", "O apoio ao Ataque caiu.", "Fora de uso até o reparo."]],
      ["leme", "Leme", ["O navio responde.", "Manobras prejudicadas.", "Navio quase sem direção."]],
      ["casco", "Casco", ["Firme.", "Água entrando.", "Risco de afundar."]],
      ["mastro", "Mastro e velas", ["Navegando normalmente.", "Navio mais lento.", "Quase sem navegação."]]
    ] },
    cidade: { nome: "Cidade", titulo: "A cidade", setores: [] },
    casa: { nome: "Casa", titulo: "A casa", setores: [] },
    fortaleza: { nome: "Fortaleza", titulo: "A fortaleza", setores: [] },
    acampamento: { nome: "Acampamento", titulo: "O acampamento", setores: [] }
  };
  // o cenário fica junto dos setores: { "cenario": "barco", "leme": 0, ... }; sem ele, é barco
  const cenarioDe = setores => CENARIOS[setores?.cenario] || CENARIOS.barco;
  const ESTADOS = ["Estável", "Danificado", "Destruído"];
  const FRENTES = [
    ["ataque", "Ataque", "Elimina ou contém os inimigos."],
    ["defesa", "Defesa", "Impede que a ameaça cause novos danos."],
    ["reparos", "Reparos/Controle", "Recupera danos que já ocorreram."]
  ];
  const calmo = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let ativa = false, quadro = 0, tela = null, titulo = null;

  /* ---------- sangue ---------- */
  // massa de sangue presa no alto, com a borda de baixo ondulada
  function massa(L, borda) {
    let d = `M-20 -40V${borda(-20).toFixed(1)}`;
    for (let x = -12; x <= L + 20; x += 8) d += `L${x} ${borda(x).toFixed(1)}`;
    return d + "V-40Z";
  }
  // um filete: sai da massa em curva, afina no gargalo e termina numa gota redonda
  function gota(x, borda, compr, w) {
    const f = v => v.toFixed(1), aba = w * 2.8, y0 = borda(x), ponta = y0 + compr;
    const e = borda(x - aba), d = borda(x + aba);
    // a curva sai na mesma inclinação da borda, senão fica uma quina na emenda
    const alca = aba * .55, ie = e + (borda(x - aba + 2) - e) / 2 * alca, id = d + (borda(x + aba - 2) - d) / 2 * alca;
    const r = Math.min(w, compr * .5), g = r * .58; // gota e gargalo
    const ombro = y0 + Math.min(compr * .45, w * 4), colo = Math.max(ombro, ponta - r * 3.4), meio = ponta - r;
    return `M${f(x - aba)} ${f(e)}C${f(x - aba + alca)} ${f(ie)} ${f(x - g)} ${f(y0 + (ombro - y0) * .3)} ${f(x - g)} ${f(ombro)}V${f(colo)}`
      + `C${f(x - g)} ${f(colo + r * 1.1)} ${f(x - r)} ${f(meio - r * .9)} ${f(x - r)} ${f(meio)}A${f(r)} ${f(r)} 0 0 0 ${f(x + r)} ${f(meio)}`
      + `C${f(x + r)} ${f(meio - r * .9)} ${f(x + g)} ${f(colo + r * 1.1)} ${f(x + g)} ${f(colo)}V${f(ombro)}`
      + `C${f(x + g)} ${f(y0 + (ombro - y0) * .3)} ${f(x + aba - alca)} ${f(id)} ${f(x + aba)} ${f(d)}V${f(Math.min(e, d) - 30)}H${f(x - aba)}Z`;
  }
  const T_DESCE = 5200, T_COBRE = 2600, T_ESCOA = 4200;
  function sangue(aoCobrir) {
    pararSangue();
    tela = document.createElement("canvas");
    tela.id = "crepSangue"; tela.setAttribute("aria-hidden", "true");
    document.body.append(tela);
    const c = tela.getContext("2d");
    const L = innerWidth, A = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    tela.width = L * dpr; tela.height = A * dpr; c.scale(dpr, dpr);

    // cada filete: posição, largura, quando começa a descer e a pressa
    const n = Math.max(10, Math.round(L / 44));
    const filetes = Array.from({ length: n }, (_, i) => ({
      x: ((i + .5 + (Math.random() - .5) * .8) / n) * L,
      w: 5 + Math.random() ** 2 * 11,
      atraso: Math.random() * .42, forca: .55 + Math.random() * .75
    }));
    const lento = k => k * k * (3 - 2 * k);
    // desenho do sangue para um avanço k de 0 a 1: a massa e os filetes que saem dela
    function forma(k) {
      const base = lento(k) ** 2.2 * (A + 160) - 16;
      const borda = x => base + Math.sin(x * .011 + 1) * 9 + Math.sin(x * .027) * 6;
      const p = new Path2D(massa(L, borda)), pontas = [];
      for (const f of filetes) {
        const a = Math.max(0, (k - f.atraso) / (1 - f.atraso)), compr = a ** 1.6 * A * f.forca * 1.15;
        if (compr < 1) continue;
        p.addPath(new Path2D(gota(f.x, borda, compr, f.w)));
        pontas.push([f, borda(f.x), borda(f.x) + compr]);
      }
      return { p, pontas };
    }
    const g = c.createLinearGradient(0, 0, 0, A);
    g.addColorStop(0, "#2a0003"); g.addColorStop(.5, "#5c0208"); g.addColorStop(1, "#8d0710");
    function pintar(k, escoando) {
      c.clearRect(0, 0, L, A); c.fillStyle = g;
      if (escoando) { // o mesmo desenho, agora abrindo a tela de cima para baixo
        c.fillRect(0, 0, L, A);
        c.globalCompositeOperation = "destination-out"; c.fillStyle = "#000"; c.fill(forma(k).p); c.globalCompositeOperation = "source-over";
        return;
      }
      const { p, pontas } = forma(k);
      c.fill(p);
      // brilho molhado: um fio claro à esquerda de cada filete e um reflexo na ponta
      c.lineCap = "round";
      for (const [f, de, ate] of pontas) {
        if (ate - de < f.w * 4) continue;
        const cima = Math.max(de, ate - 240), b = c.createLinearGradient(0, cima, 0, ate);
        b.addColorStop(0, "rgba(255,110,100,0)"); b.addColorStop(1, "rgba(255,110,100,.4)");
        c.strokeStyle = b; c.lineWidth = Math.max(1, f.w * .2);
        c.beginPath(); c.moveTo(f.x - f.w * .3, cima); c.lineTo(f.x - f.w * .3, ate - f.w * 2.6); c.stroke();
        c.fillStyle = "rgba(255,175,165,.5)";
        c.beginPath(); c.ellipse(f.x - f.w * .42, ate - f.w * 1.15, f.w * .16, f.w * .38, .25, 0, 6.3); c.fill();
      }
    }
    const t0 = performance.now(); let cobriu = false;
    const cobrir = () => { if (!cobriu) { cobriu = true; aoCobrir(); mostrarTitulo("O Crepúsculo chegou", T_COBRE + 1500); } };
    function animar(t) {
      const d = t - t0;
      if (d < T_DESCE) pintar(d / T_DESCE);
      else if (d < T_DESCE + T_COBRE) { cobrir(); c.fillStyle = g; c.fillRect(0, 0, L, A); }
      else if (d < T_DESCE + T_COBRE + T_ESCOA) { cobrir(); pintar((d - T_DESCE - T_COBRE) / T_ESCOA, true); }
      else { pararSangue(); return; }
      quadro = requestAnimationFrame(animar);
    }
    quadro = requestAnimationFrame(animar);
    // aba do navegador em segundo plano congela o rAF: garante o vermelho mesmo assim
    setTimeout(() => { if (ativa) { cobrir(); } }, T_DESCE + 400);
  }
  function pararSangue() { cancelAnimationFrame(quadro); tela?.remove(); tela = null; }

  function mostrarTitulo(texto, dura) {
    titulo?.remove();
    const el = titulo = document.createElement("div");
    el.id = "crepTitulo"; el.setAttribute("role", "status"); el.textContent = texto;
    document.body.append(el);
    setTimeout(() => el.classList.add("sai"), dura);
    setTimeout(() => el.remove(), dura + 2700);
  }

  /* ---------- tema carmesim ----------
     Cada ficha tem o tema que o jogador escolheu, mais cores fixas no CSS. Em vez de
     um filtro por cima, lê as regras de cor da página e gera as mesmas regras em
     carmesim, valendo só com html.crepusculo: fundo vira escuro, texto vira claro,
     borda vira vinho ou ouro. Sair do evento é só tirar a folha gerada. */
  const FAMILIA = /^(color|background|border|outline|box-shadow|text-shadow|caret-color|-webkit-text-fill-color|--)/;
  const COR = /#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^()]*\)|\b(?:white|black|ivory|beige|gray|grey|red)\b/gi;
  const FUNDOS = /^--(page-bg|texture|sand-[0-2]|panel|shadow|bg|papel|paper|fundo|lm-(bg|painel|papel))/;
  const lapis = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  const memoria = new Map();
  function hsla(txt) {
    if (memoria.has(txt)) return memoria.get(txt);
    let v = null;
    if (txt && CSS.supports("color", txt)) {
      lapis.clearRect(0, 0, 1, 1); lapis.fillStyle = "#000"; lapis.fillStyle = txt;
      const n = lapis.fillStyle; // "#rrggbb" ou "rgba(r, g, b, a)"
      const q = n[0] === "#" ? [1, 3, 5].map(i => parseInt(n.slice(i, i + 2), 16)) : n.match(/[\d.]+/g).map(Number);
      const [R, G, B] = q.map(x => x / 255), a = q[3] ?? 1, M = Math.max(R, G, B), m = Math.min(R, G, B), d = M - m, l = (M + m) / 2;
      const h = !d ? 0 : M === R ? ((G - B) / d + 6) % 6 : M === G ? (B - R) / d + 2 : (R - G) / d + 4;
      v = { h: h * 60, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, a };
    }
    memoria.set(txt, v); return v;
  }
  const PAPEL = {
    fundo({ h, s, l, a }) {
      if (l < .12) return `hsla(352,60%,3%,${a})`;
      if (l > .5) return `hsla(352,72%,${(9.5 + (1 - l) * 15).toFixed(1)}%,${a})`;
      const fria = s > .2 && h > 60 && h < 320; // verde, azul e roxo continuam reconhecíveis
      return fria ? `hsla(${h.toFixed(0)},32%,17%,${a})` : `hsla(353,${s > .4 ? 74 : 58}%,${(19 + Math.min(9, s * 14)).toFixed(1)}%,${a})`;
    },
    texto({ h, s, l, a }) {
      const op = a > 0 ? Math.max(a, .8) : 0, claro = (l < .5 ? 93 - l * 42 : 90).toFixed(1);
      if (s > .3 && l > .15 && l < .85) {
        if (h < 14 || h > 335) return `hsla(4,92%,76%,${op})`;
        if (h > 60) return `hsla(${h.toFixed(0)},48%,76%,${op})`;
        if (s > .45) return `hsla(38,78%,74%,${op})`;
      }
      return `hsla(14,42%,${claro}%,${op})`;
    },
    borda({ h, s, a }) {
      if (a < .04) return `hsla(354,50%,36%,${a})`;
      return s > .38 && h > 22 && h < 55 ? `hsla(36,52%,46%,${Math.max(a, .6)})` : `hsla(354,52%,36%,${Math.max(a, .6)})`;
    }
  };
  // cor de base do tema do personagem (azul, verde...): fica só a claridade dela
  const ACENTO = /^--(green|red|gold|danger)$/;
  const semMatiz = (nome, v) => v && v.h > 60 && !ACENTO.test(nome) ? { ...v, h: 20, s: Math.min(v.s, .15) } : v;
  const papelDe = prop => prop.startsWith("--") ? (FUNDOS.test(prop) ? "fundo" : /^--(line|linha|borda|border)/.test(prop) ? "borda" : "texto")
    : /^(color|caret|-webkit-text)/.test(prop) ? "texto" : /^(border|outline)/.test(prop) ? "borda" : "fundo";
  // corta em "sep" só fora de parênteses e aspas
  function partes(txt, sep) {
    const o = []; let n = 0, asp = "", ini = 0;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (c === "\\") { i++; continue; }
      if (asp) { if (c === asp) asp = ""; } else if (c === '"' || c === "'") asp = c;
      else if (c === "(" || c === "[") n++; else if (c === ")" || c === "]") n--;
      else if (c === sep && !n) { o.push(txt.slice(ini, i)); ini = i + 1; }
    }
    o.push(txt.slice(ini)); return o.map(x => x.trim()).filter(Boolean);
  }
  function traduzir(declaracoes, raiz) {
    const saida = [];
    for (const d of partes(declaracoes, ";")) {
      const i = d.indexOf(":"), prop = d.slice(0, i).trim(); let valor = d.slice(i + 1).trim();
      if (!FAMILIA.test(prop)) continue;
      const papel = PAPEL[papelDe(prop)];
      // a mesma variável serve de fundo aqui e de texto ali: troca pelo valor antes de traduzir
      if (!prop.startsWith("--")) for (let n = 0; n < 4 && valor.includes("var("); n++) {
        valor = valor.replace(/var\(\s*(--[\w-]+)\s*(?:,[^()]*(?:\([^()]*\)[^()]*)*)?\)/g, (tudo, nome) => {
          const v = semMatiz(nome, hsla(raiz.getPropertyValue(nome).trim()));
          return v ? `hsla(${v.h.toFixed(1)},${(v.s * 100).toFixed(1)}%,${(v.l * 100).toFixed(1)}%,${v.a})` : tudo.replace("var(", "var\u0001(");
        });
      }
      valor = valor.replaceAll("\u0001", "");
      const novo = partes(valor, " ").some(x => /^url\(/.test(x)) && !COR.test(valor.replace(/url\([^)]*\)/g, "")) ? valor
        : valor.replace(/url\([^)]*\)|"[^"]*"/g, m => m.replace(/#/g, "\u0002")).replace(COR, c => { const v = hsla(c); return v ? papel(v) : c; }).replaceAll("\u0002", "#");
      COR.lastIndex = 0;
      saida.push(`${prop}:${novo}`);
    }
    return saida.join(";");
  }
  const prefixar = sel => partes(sel, ",").map(x => /^html\b/.test(x) ? x.replace(/^html/, "html.crepusculo") : /^(:root|\.lm-mundo)\b/.test(x) ? "html.crepusculo" + x : "html.crepusculo " + x).join(",");
  function regras(lista, raiz) {
    let o = "";
    for (const g of lista) {
      if (g.selectorText !== undefined) { const t = traduzir(g.style.cssText, raiz); if (t) o += `${prefixar(g.selectorText)}{${t}}\n`; }
      else if (g.styleSheet) { try { o += regras(g.styleSheet.cssRules, raiz); } catch {} }
      else if (g.media || g instanceof CSSSupportsRule) {
        const dentro = regras(g.cssRules, raiz);
        if (dentro) o += `@${g.media ? "media" : "supports"} ${g.media ? g.media.mediaText : g.conditionText}{${dentro}}\n`;
      }
    }
    return o;
  }
  let vigia = null, refazer = 0;
  function tingir(sim) {
    document.getElementById("crepTema")?.remove();
    clearTimeout(refazer);
    if (!sim) { vigia?.disconnect(); vigia = null; return; }
    const raiz = getComputedStyle(document.documentElement);
    let css = "";
    for (const f of document.styleSheets) {
      if (/^crep/.test(f.ownerNode?.id || "") || f.media.mediaText === "print") continue;
      try { css += regras(f.cssRules, raiz); } catch {} // folha de outro site (fontes)
    }
    // variáveis: o tema do personagem fica escrito direto no <html>, por isso o !important
    const vars = [...document.documentElement.style].filter(n => n.startsWith("--"))
      .map(n => [n, semMatiz(n, hsla(document.documentElement.style.getPropertyValue(n).trim()))]).filter(x => x[1])
      .map(([n, v]) => `${n}:${PAPEL[papelDe(n)](v)}!important`).join(";");
    const el = document.createElement("style"); el.id = "crepTema"; el.media = "screen";
    el.textContent = `html.crepusculo{color-scheme:dark;${vars}}\n:where(html.crepusculo) :where(input,select,textarea,button){background-color:#1d0408;color:#f3ddd6;border:1px solid #8c2c36}\n${css}\nhtml.crepusculo .edit-mode-control input + *{background-color:#5e1019}html.crepusculo .edit-mode-control input + *::before{background-color:#f3d3a0}`;
    document.head.append(el);
    // janelas da ficha que só criam o próprio estilo ao abrir
    if (!vigia) {
      vigia = new MutationObserver(ms => {
        if (ms.some(m => [...m.addedNodes].some(n => /^(STYLE|LINK)$/.test(n.nodeName) && !/^crep/.test(n.id)))) { clearTimeout(refazer); refazer = setTimeout(() => ativa && tingir(true), 150); }
      });
      vigia.observe(document.head, { childList: true }); vigia.observe(document.body, { childList: true });
    }
  }

  /* ---------- borda da tela ---------- */
  function avermelhar(sim) {
    tingir(false); // lê as cores originais antes de trocar
    if (sim) tingir(true);
    document.documentElement.classList.toggle("crepusculo", sim);
    let v = document.getElementById("crepVeu");
    if (sim && !v) {
      v = document.createElement("div"); v.id = "crepVeu"; v.setAttribute("aria-hidden", "true");
      v.innerHTML = "<b></b>"; franja(v);
      document.body.append(v);
      requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add("on")));
    } else if (!sim && v) { v.classList.remove("on"); setTimeout(() => { if (!ativa) v.remove(); }, 2600); }
  }
  // sangue que ficou preso no alto da tela, desenhado no tamanho real (esticar deforma as gotas)
  function franja(v) {
    v.querySelector("svg")?.remove();
    const L = innerWidth, borda = x => 6 + Math.sin(x * .013) * 2.5 + Math.sin(x * .031 + 2) * 1.8;
    let d = massa(L, borda), luz = "";
    for (let x = 10 + Math.random() * 20; x < L; x += 22 + Math.random() * 54) {
      const w = 2.6 + Math.random() ** 2 * 4, compr = 7 + Math.random() ** 2.2 * 34;
      d += gota(x, borda, compr, w);
      if (compr > w * 3) luz += `<ellipse cx="${(x - w * .38).toFixed(1)}" cy="${(borda(x) + compr - w * 1.15).toFixed(1)}" rx="${(w * .17).toFixed(2)}" ry="${(w * .4).toFixed(2)}"/>`;
    }
    v.insertAdjacentHTML("beforeend", `<svg width="${L}" height="60" viewBox="0 0 ${L} 60"><defs><linearGradient id="crepTinta" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="46"><stop stop-color="#3a0005"/><stop offset="1" stop-color="#a30b16"/></linearGradient></defs><path fill="url(#crepTinta)" d="${d}"/><g fill="#ffb3a8" opacity=".55">${luz}</g></svg>`);
  }
  let medida = 0;
  addEventListener("resize", () => { clearTimeout(medida); medida = setTimeout(() => { const v = document.getElementById("crepVeu"); if (v && v.querySelector("svg")?.getAttribute("width") !== String(innerWidth)) franja(v); }, 200); });

  /* ---------- música ---------- */
  let ctx = null, mestre = null, vozes = null, relogio = 0, espera = null;
  const volume = () => { const p = window.Som?.prefs; return p ? (p.mudo ? 0 : p.musica) : .35; };
  function ruido(c, seg) {
    const b = c.createBuffer(1, c.sampleRate * seg, c.sampleRate), d = b.getChannelData(0);
    let a = 0; for (let i = 0; i < d.length; i++) { a = (a + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = a * 3.5; }
    return b;
  }
  // monta a trilha num contexto qualquer (o teste usa um OfflineAudioContext)
  function montarTrilha(c, saida) {
    const nos = [], t = c.currentTime;
    const som = (tipo, freq, ganho, destino) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = tipo; o.frequency.value = freq; g.gain.value = ganho;
      o.connect(g).connect(destino); o.start(t); nos.push(o); return { o, g };
    };
    const lfo = (freq, prof, param) => { const o = c.createOscillator(), g = c.createGain(); o.frequency.value = freq; g.gain.value = prof; o.connect(g).connect(param); o.start(t); nos.push(o); };
    // drone grave, com trítono e batimento lento
    const filtro = c.createBiquadFilter(); filtro.type = "lowpass"; filtro.frequency.value = 260; filtro.Q.value = 3; filtro.connect(saida);
    lfo(.05, 130, filtro.frequency);
    som("sawtooth", 55, .2, filtro); som("sawtooth", 55.6, .2, filtro); som("sawtooth", 77.8, .1, filtro); som("sine", 41.2, .3, saida);
    // vozes agudas que incham e somem
    for (const [f, r] of [[466.2, .031], [493.9, .043], [698.5, .023]]) { const v = som("sine", f, .008, saida); lfo(r, .011, v.g.gain); lfo(.21, 5, v.o.frequency); }
    // vento
    const v = c.createBufferSource(), vf = c.createBiquadFilter(), vg = c.createGain();
    v.buffer = ruido(c, 5); v.loop = true; vf.type = "bandpass"; vf.frequency.value = 420; vf.Q.value = 1.4; vg.gain.value = .3;
    v.connect(vf).connect(vg).connect(saida); v.start(t); nos.push(v); lfo(.07, 230, vf.frequency);
    return { parar: () => nos.forEach(n => { try { n.stop(); } catch {} }) };
  }
  function batida(c, saida, t, forca) {
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(78, t); o.frequency.exponentialRampToValueAtTime(36, t + .16);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(forca, t + .015); g.gain.exponentialRampToValueAtTime(.0001, t + .34);
    o.connect(g).connect(saida); o.start(t); o.stop(t + .4);
  }
  function sino(c, saida, t, forca = .3) {
    [[1, 1], [1.19, .5], [2, .45], [2.74, .3], [4.1, .14]].forEach(([m, f]) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = 98 * m;
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(forca * f, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + 6.5 / Math.sqrt(m));
      o.connect(g).connect(saida); o.start(t); o.stop(t + 7);
    });
  }
  function tocar() {
    if (!ativa || vozes) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    try { ctx = ctx || new C(); } catch { return; }
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    if (ctx.state !== "running") {
      if (!espera) {
        espera = () => { ctx?.resume().then(() => { soltarEspera(); tocar(); }).catch(() => {}); };
        for (const e of ["pointerdown", "keydown"]) addEventListener(e, espera, true);
        ctx.addEventListener("statechange", () => { if (ctx.state === "running") { soltarEspera(); tocar(); } });
      }
      return;
    }
    mestre = ctx.createGain(); mestre.gain.value = 0;
    const lim = ctx.createDynamicsCompressor(); mestre.connect(lim).connect(ctx.destination);
    vozes = montarTrilha(ctx, mestre);
    let prox = ctx.currentTime + .3, proxSino = ctx.currentTime + .2;
    relogio = setInterval(() => {
      if (!mestre) return;
      mestre.gain.setTargetAtTime(document.hidden ? 0 : volume(), ctx.currentTime, .9);
      if (prox < ctx.currentTime) prox = ctx.currentTime + .05; // voltou de segundo plano
      while (prox < ctx.currentTime + 1.5) { batida(ctx, mestre, prox, .9); batida(ctx, mestre, prox + .3, .6); prox += 1.5; }
      if (ctx.currentTime > proxSino) { sino(ctx, mestre, ctx.currentTime + .05); proxSino = ctx.currentTime + 17 + Math.random() * 14; }
    }, 300);
  }
  function soltarEspera() { if (espera) for (const e of ["pointerdown", "keydown"]) removeEventListener(e, espera, true); espera = null; }
  function calar() {
    soltarEspera(); clearInterval(relogio);
    const v = vozes, m = mestre; vozes = mestre = null;
    if (m) { m.gain.setTargetAtTime(0, ctx.currentTime, .6); setTimeout(() => { v.parar(); m.disconnect(); }, 3500); }
  }

  /* ---------- entrada e saída ---------- */
  function iniciar({ animar = true, aoCobrir } = {}) {
    if (ativa) return;
    ativa = true;
    const chegar = () => { if (ativa) { avermelhar(true); aoCobrir?.(); } };
    tocar();
    if (!animar) chegar();
    else if (calmo()) { chegar(); mostrarTitulo("O Crepúsculo chegou", 3500); }
    else sangue(chegar);
  }
  // aoTrocar: o que mais muda na página junto com as cores (a ficha tira a aba)
  // outraTela: o conteúdo também muda, então passa pelo escuro em vez de sobrepor os textos
  function encerrar({ aoTrocar, outraTela } = {}) {
    if (!ativa) return;
    ativa = false; calar();
    const trocar = () => {
      if (!ativa) { pararSangue(); avermelhar(false); document.getElementById("crepVeu")?.remove(); aoTrocar?.(); mostrarTitulo("O Crepúsculo passou", 2600); }
    };
    // o navegador funde a página carmesim com a normal (degradês inclusive);
    // sem esse recurso, uma cortina escura cobre a troca
    if (document.startViewTransition && !document.hidden) {
      document.documentElement.classList.add("crep-saindo", ...(outraTela ? ["crep-outra"] : []));
      const t = document.startViewTransition(trocar);
      t.ready.catch(() => {});
      t.finished.catch(() => {}).then(() => document.documentElement.classList.remove("crep-saindo", "crep-outra"));
      return;
    }
    const cortina = document.createElement("div"); cortina.id = "crepCortina"; document.body.append(cortina);
    cortina.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, fill: "forwards" }).finished.then(() => {
      trocar(); return cortina.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1800, easing: "ease-in-out", fill: "forwards" }).finished;
    }).catch(trocar).then(() => cortina.remove());
  }

  const css = document.createElement("style"); css.id = "crepCenaCss";
  css.textContent = `
#crepSangue{position:fixed;inset:0;width:100%;height:100%;z-index:200000;pointer-events:none}
#crepTitulo{position:fixed;inset:0;z-index:200001;display:grid;place-items:center;padding:24px;pointer-events:none;text-align:center;
  font:700 clamp(34px,8vw,104px)/1.1 'Cinzel',Georgia,serif;letter-spacing:.06em;color:#f7d9d2;text-shadow:0 0 34px #000,0 3px 12px #000;animation:crepSurge 1.8s ease both}
#crepTitulo.sai{animation:crepDesfaz 2.6s ease-in forwards}
@keyframes crepDesfaz{0%{opacity:1;color:#f7d9d2;filter:blur(0);transform:none}40%{opacity:.95;color:#d3271f;filter:blur(.5px);transform:translateY(6px) scaleY(1.04)}100%{opacity:0;color:#5c0208;filter:blur(14px);transform:translateY(70px) scaleY(1.35)}}
@keyframes crepSurge{from{opacity:0;letter-spacing:.3em}to{opacity:1;letter-spacing:.06em}}
html.crep-saindo::view-transition{pointer-events:none}
html.crep-saindo::view-transition-old(root),html.crep-saindo::view-transition-new(root){animation-duration:3.2s;animation-timing-function:ease-in-out}
html.crep-outra::view-transition{background:#1c0205}
html.crep-outra::view-transition-old(root){animation:crepSome 1.2s ease-in both;mix-blend-mode:normal}
html.crep-outra::view-transition-new(root){animation:crepSome 2.2s 1s ease-out reverse both;mix-blend-mode:normal}
@keyframes crepSome{to{opacity:0}}
#crepCortina{position:fixed;inset:0;z-index:199999;background:#1c0205;pointer-events:none}
#crepVeu,#crepVeu>*{position:fixed;inset:0;pointer-events:none}
#crepVeu{z-index:190000;opacity:0;transition:opacity 2.4s}
#crepVeu.on{opacity:1}
#crepVeu>b{background:radial-gradient(ellipse at 50% 45%,transparent 62%,#7a000a38 88%,#a8000f70 112%);animation:crepPulso 1.5s ease-in-out infinite}
#crepVeu>svg{inset:0 auto auto 0;filter:drop-shadow(0 2px 2px #0007)}
@keyframes crepPulso{0%,45%,100%{opacity:.72}12%{opacity:1}28%{opacity:.86}}
@media(prefers-reduced-motion:reduce){#crepVeu>b,#crepTitulo{animation:none}#crepTitulo.sai{animation:none;opacity:0;transition:opacity 2s}}
@media print{#crepSangue,#crepTitulo,#crepVeu{display:none}}`;
  document.head.append(css);

  window.CrepusculoCena = { iniciar, encerrar, ativa: () => ativa, tocando: () => !!vozes, CENARIOS, cenarioDe, ESTADOS, FRENTES, _trilha: { montarTrilha, batida, sino } };
})();
