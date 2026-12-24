/* Cena do Crepúsculo: sangue que cobre a tela, véu vermelho e música.
   Usada pelas fichas (crepusculo-ficha.js) e pelo painel do Mestre (prévia).

     CrepusculoCena.iniciar({ animar })  animar=false: já entra vermelho, sem o sangue
     CrepusculoCena.encerrar()

   A música é sintetizada aqui (Web Audio), sem arquivo. Segue o volume e o mudo
   do painel de Som. O navegador só solta o som depois do primeiro clique.
   Com "reduzir movimento" no sistema, não há sangue escorrendo nem pulso. */
(function () {
  if (window.CrepusculoCena) return;
  const SETORES = [["canhoes", "Canhões"], ["leme", "Leme"], ["casco", "Casco"], ["mastro", "Mastro e velas"]];
  const EFEITO = {
    canhoes: ["Operacionais.", "O apoio ao Ataque caiu.", "Fora de uso até o reparo."],
    leme: ["O navio responde.", "Manobras prejudicadas.", "Navio quase sem direção."],
    casco: ["Firme.", "Água entrando.", "Risco de afundar."],
    mastro: ["Navegando normalmente.", "Navio mais lento.", "Quase sem navegação."]
  };
  const ESTADOS = ["Estável", "Danificado", "Destruído"];
  const FRENTES = [
    ["ataque", "Ataque", "Elimina ou contém os inimigos."],
    ["defesa", "Defesa", "Impede que a ameaça cause novos danos."],
    ["reparos", "Reparos/Controle", "Recupera danos que já ocorreram."]
  ];
  const calmo = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  let ativa = false, quadro = 0, tela = null, titulo = null;

  /* ---------- sangue ---------- */
  const T_DESCE = 5200, T_COBRE = 2600, T_ESCOA = 4200;
  function sangue(aoCobrir) {
    pararSangue();
    tela = document.createElement("canvas");
    tela.id = "crepSangue"; tela.setAttribute("aria-hidden", "true");
    document.body.append(tela);
    const c = tela.getContext("2d");
    const L = innerWidth, A = innerHeight, dpr = Math.min(devicePixelRatio || 1, 1.5);
    tela.width = L * dpr; tela.height = A * dpr; c.scale(dpr, dpr);

    // cada filete: posição, largura, quando começa a descer e a pressa
    const n = Math.max(12, Math.round(L / 34));
    const filetes = Array.from({ length: n }, (_, i) => ({
      x: ((i + .5 + (Math.random() - .5) * .9) / n) * L,
      w: 10 + Math.random() ** 2 * 18,
      atraso: Math.random() * .42, forca: .55 + Math.random() * .75, fase: Math.random() * 6.28
    }));
    const passo = 2, colunas = Math.ceil(L / passo) + 1;
    const lento = k => k * k * (3 - 2 * k);
    // borda do sangue em cada coluna, para um avanço k de 0 a 1
    function borda(k, folga) {
      const h = new Float32Array(colunas), base = lento(k) ** 2.2 * (A + 160);
      for (let i = 0; i < colunas; i++) { const x = i * passo; h[i] = base + Math.sin(x * .011 + 1) * 9 + Math.sin(x * .031) * 5 - 14; }
      for (const f of filetes) {
        const p = Math.max(0, (k - f.atraso * folga) / (1 - f.atraso * folga));
        const compr = p ** 1.6 * A * f.forca * 1.15;
        if (compr <= 0) continue;
        const largo = f.w * 2.6, de = Math.max(0, Math.floor((f.x - largo) / passo)), ate = Math.min(colunas - 1, Math.ceil((f.x + largo) / passo));
        for (let i = de; i <= ate; i++) {
          const d = Math.abs(i * passo - f.x) / f.w;
          // corpo fino com ponta redonda, abrindo em curva onde encontra a massa
          const corpo = d < 1 ? compr * (.86 + .14 * Math.sqrt(1 - d * d)) : 0;
          const colo = Math.min(compr, 46) * Math.exp(-((d / 1.25) ** 2));
          h[i] += Math.max(corpo, colo);
        }
      }
      return h;
    }
    function pintar(topo, baixo) {
      c.clearRect(0, 0, L, A);
      const g = c.createLinearGradient(0, 0, 0, A);
      g.addColorStop(0, "#2a0003"); g.addColorStop(.5, "#5c0208"); g.addColorStop(1, "#8d0710");
      c.beginPath();
      for (let i = 0; i < colunas; i++) c.lineTo(i * passo, topo ? topo[i] : -20);
      for (let i = colunas - 1; i >= 0; i--) c.lineTo(i * passo, baixo ? baixo[i] : A + 20);
      c.closePath(); c.fillStyle = g; c.fill();
      // brilho molhado: um fio claro à esquerda de cada filete e na ponta
      if (!baixo) return;
      c.save(); c.clip(); c.lineCap = "round";
      for (const f of filetes) {
        const y = baixo[Math.min(colunas - 1, Math.round(f.x / passo))];
        if (y < 30) continue;
        const b = c.createLinearGradient(0, y - 260, 0, y);
        b.addColorStop(0, "rgba(255,120,110,0)"); b.addColorStop(1, "rgba(255,120,110,.42)");
        c.strokeStyle = b; c.lineWidth = Math.max(1.2, f.w * .16);
        c.beginPath(); c.moveTo(f.x - f.w * .45, y - 260); c.lineTo(f.x - f.w * .45, y - f.w * .9); c.stroke();
        c.fillStyle = "rgba(255,170,160,.5)";
        c.beginPath(); c.ellipse(f.x - f.w * .3, y - f.w * .8, f.w * .13, f.w * .3, .3, 0, 6.3); c.fill();
      }
      c.restore();
    }
    const t0 = performance.now(); let cobriu = false;
    const cobrir = () => { if (!cobriu) { cobriu = true; aoCobrir(); mostrarTitulo("O Crepúsculo chegou", T_COBRE + 1500); } };
    function animar(t) {
      const d = t - t0;
      if (d < T_DESCE) pintar(null, borda(d / T_DESCE, 1));
      else if (d < T_DESCE + T_COBRE) { cobrir(); pintar(null, null); }
      else if (d < T_DESCE + T_COBRE + T_ESCOA) { cobrir(); pintar(borda((d - T_DESCE - T_COBRE) / T_ESCOA, 1), null); }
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

  /* ---------- véu ---------- */
  function avermelhar(sim) {
    document.documentElement.classList.toggle("crepusculo", sim);
    let v = document.getElementById("crepVeu");
    if (sim && !v) {
      v = document.createElement("div"); v.id = "crepVeu"; v.setAttribute("aria-hidden", "true");
      v.innerHTML = "<i></i><b></b>" + `<svg viewBox="0 0 1200 90" preserveAspectRatio="none"><path fill="#4a0207" d="${franja()}"/></svg>`;
      document.body.append(v);
      requestAnimationFrame(() => requestAnimationFrame(() => v.classList.add("on")));
    } else if (!sim && v) { v.classList.remove("on"); setTimeout(() => { if (!ativa) v.remove(); }, 2600); }
  }
  // sangue que ficou preso no alto da tela
  function franja() {
    let d = "M0 0H1200V10";
    for (let x = 1200; x > 0;) {
      const vao = 14 + Math.random() * 46, w = 5 + Math.random() * 8, h = 18 + Math.random() ** 2 * 62;
      d += `Q${x - vao / 2} ${4 + Math.random() * 5} ${x - vao} 10V${h}a${w / 2} ${w / 2} 0 0 1 ${-w} 0V10`;
      x -= vao + w;
    }
    return d + "H0Z";
  }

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
  function encerrar() {
    if (!ativa) return;
    ativa = false; pararSangue(); avermelhar(false); calar(); mostrarTitulo("O Crepúsculo passou", 2600);
  }

  const css = document.createElement("style");
  css.textContent = `
#crepSangue{position:fixed;inset:0;width:100%;height:100%;z-index:200000;pointer-events:none}
#crepTitulo{position:fixed;inset:0;z-index:200001;display:grid;place-items:center;padding:24px;pointer-events:none;text-align:center;
  font:700 clamp(34px,8vw,104px)/1.1 'Cinzel',Georgia,serif;letter-spacing:.06em;color:#f7d9d2;text-shadow:0 0 34px #000,0 3px 12px #000;animation:crepSurge 1.8s ease both}
#crepTitulo.sai{animation:crepDesfaz 2.6s ease-in forwards}
@keyframes crepDesfaz{0%{opacity:1;color:#f7d9d2;filter:blur(0);transform:none}40%{opacity:.95;color:#d3271f;filter:blur(.5px);transform:translateY(6px) scaleY(1.04)}100%{opacity:0;color:#5c0208;filter:blur(14px);transform:translateY(70px) scaleY(1.35)}}
@keyframes crepSurge{from{opacity:0;letter-spacing:.3em}to{opacity:1;letter-spacing:.06em}}
#crepVeu,#crepVeu>*{position:fixed;inset:0;pointer-events:none}
/* multiplicar deixa vermelho qualquer tema de ficha, com foto e tudo, sem apagar o texto */
#crepVeu{z-index:190000;mix-blend-mode:multiply;opacity:0;transition:opacity 2.4s}
#crepVeu.on{opacity:1}
#crepVeu>i{background:#f4483a}
#crepVeu>b{background:radial-gradient(ellipse at 50% 45%,transparent 52%,#7a0a10b0 92%,#2a0004 125%);animation:crepPulso 1.5s ease-in-out infinite}
#crepVeu>svg{inset:0 0 auto;width:100%;height:38px}
@keyframes crepPulso{0%,45%,100%{opacity:.72}12%{opacity:1}28%{opacity:.86}}
@media(prefers-reduced-motion:reduce){#crepVeu>b,#crepTitulo{animation:none}#crepTitulo.sai{animation:none;opacity:0;transition:opacity 2s}}
@media print{#crepSangue,#crepTitulo,#crepVeu{display:none}}`;
  document.head.append(css);

  window.CrepusculoCena = { iniciar, encerrar, ativa: () => ativa, tocando: () => !!vozes, SETORES, EFEITO, ESTADOS, FRENTES, _trilha: { montarTrilha, batida, sino } };
})();
