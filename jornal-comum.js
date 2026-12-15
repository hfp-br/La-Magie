/* Jornais: monta a folha a partir das peças que o Mestre escreveu,
   e prepara as imagens (gravura a traço). Usa faccoes-comum.js (conta, datas, símbolos). */
(function () {
  const F = window.Faccoes, esc = F.esc;
  const ESTILOS = { arauto: "Arauto: letras góticas e capitulares vermelhas", gazeta: "Gazeta: fina, de corte e de comércio", pasquim: "Pasquim: folha barata de taverna" };
  const TIPOS = { manchete: "Manchete", destaque: "Destaque", noticia: "Notícia", boato: "Boato", procurado: "Procurado", anuncio: "Anúncio" };
  const CAMPOS = ["titulo", "linha", "texto", "assina", "legenda", "recompensa"];
  const ICONES = new URL("img/icones/", document.currentScript?.src || location.href).href;
  const imagemOk = s => typeof s === "string" && /^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(s);
  // imagem guardada no próprio site (as do manual)
  const arquivoOk = s => typeof s === "string" && /^img\/jornal\/[a-z0-9-]+\.webp$/.test(s);
  const simboloOk = s => (F.SIMBOLOS.includes(s) ? s : "");
  const txt = v => (typeof v === "string" ? v : "");

  // só passa adiante o que a folha conhece
  function normalizar(c) {
    c = c && typeof c === "object" ? c : {};
    return { estilo: ESTILOS[c.estilo] ? c.estilo : "arauto", lema: txt(c.lema), local: txt(c.local), preco: txt(c.preco), simbolo: simboloOk(c.simbolo),
      pecas: (Array.isArray(c.pecas) ? c.pecas : []).filter(p => p && TIPOS[p.tipo]).map(p => {
        const o = { id: txt(p.id).replace(/[^\w-]/g, "") || crypto.randomUUID(), tipo: p.tipo };
        CAMPOS.forEach(k => (o[k] = txt(p[k])));
        o.img = imagemOk(p.img) || arquivoOk(p.img) ? p.img : ""; o.retrato = !!p.retrato; o.simb = simboloOk(p.simb);
        return o;
      }) };
  }

  const linha = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\*(.+?)\*/g, "<i>$1</i>");
  const paragrafos = t => t.trim().split(/\n\s*\n/).filter(Boolean).map(p => `<p>${linha(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
  const simb = (s, cls) => `<span class="${cls}" style="--ico:url('${ICONES}${s}.svg')" aria-hidden="true"></span>`;
  const figura = p => (p.img ? `<figure class="fig${p.retrato ? " retrato" : ""}"><img src="${p.img}" alt="${esc(p.legenda || p.titulo)}">${p.legenda ? `<figcaption>${linha(p.legenda)}</figcaption>` : ""}</figure>`
    : p.simb ? `<figure class="fig vinheta">${simb(p.simb, "tinta")}${p.legenda ? `<figcaption>${linha(p.legenda)}</figcaption>` : ""}</figure>` : "");

  /* A folha: cabeçalho, manchetes de lado a lado, destaques em pares,
     colunas corridas (notícias, boatos, procurados) e a faixa de anúncios. */
  function folha(ed, { recortar = false } = {}) {
    const c = normalizar(ed.conteudo), de = t => c.pecas.filter(p => p.tipo === t);
    const tesoura = p => (recortar ? `<button class="recortar" type="button" data-recortar="${p.id}"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="5" cy="5" r="2.4"/><circle cx="5" cy="15" r="2.4"/><path d="M7 6.5 18 15M7 13.5 18 5"/></svg>Recortar</button>` : "");
    const materia = p => {
      const dentro = p.tipo === "noticia", deLado = p.tipo === "manchete" && p.img && p.retrato && p.texto.length < 1300, curta = p.tipo === "noticia" && !p.img && p.texto.length < 420;
      return `<article class="peca ${p.tipo}${curta ? " curta" : ""}${deLado ? ` de-lado${p.texto.length < 650 ? " breve" : ""}` : ""}" data-peca="${p.id}">${p.titulo ? `<h2>${linha(p.titulo)}</h2>` : ""}${p.linha ? `<p class="linha-fina">${linha(p.linha)}</p>` : ""}
        ${dentro ? "" : figura(p)}<div class="corpo">${dentro ? figura(p) : ""}${paragrafos(p.texto)}${p.assina ? `<p class="assina">${linha(p.assina)}</p>` : ""}</div>${tesoura(p)}</article>`;
    };
    const procurado = p => `<article class="peca procurado" data-peca="${p.id}"><p class="grito">Procura-se</p>${figura(p)}${p.titulo ? `<h2>${linha(p.titulo)}</h2>` : ""}${p.linha ? `<p class="linha-fina">${linha(p.linha)}</p>` : ""}
      ${paragrafos(p.texto)}${p.recompensa ? `<p class="recompensa"><span>Recompensa</span>${linha(p.recompensa)}</p>` : ""}${tesoura(p)}</article>`;
    const anuncio = p => `<article class="peca anuncio" data-peca="${p.id}">${figura(p)}${p.titulo ? `<h2>${linha(p.titulo)}</h2>` : ""}${paragrafos(p.texto)}${p.linha ? `<p class="linha-fina">${linha(p.linha)}</p>` : ""}${tesoura(p)}</article>`;
    const boatos = de("boato"), colunas = [...de("noticia").map(materia)];
    if (boatos.length) colunas.splice(Math.min(1, colunas.length), 0, `<section class="boatos"><h3>Dizem por aí</h3>${boatos.map(p => `<div class="peca boato" data-peca="${p.id}">${paragrafos(p.texto)}${tesoura(p)}</div>`).join("")}</section>`);
    colunas.push(...de("procurado").map(procurado));
    const destaques = de("destaque"), anuncios = de("anuncio"), data = F.dataJogo(ed.jogo_data);
    return `<div class="folha ${c.estilo}" lang="pt-BR"><div class="miolo">
      <header class="cabecalho">
        <div class="tira"><span>Nº ${esc(ed.numero)}</span><span>${esc([c.local, data].filter(Boolean).join(", "))}</span><span>${esc(c.preco)}</span></div>
        <div class="nome">${c.simbolo ? simb(c.simbolo, "tinta") : ""}<h1>${esc(ed.jornal)}</h1>${c.simbolo ? simb(c.simbolo, "tinta") : ""}</div>
        ${c.lema ? `<p class="lema">${linha(c.lema)}</p>` : ""}
      </header>
      ${de("manchete").map(materia).join("")}
      ${destaques.length ? `<div class="destaques">${destaques.map(materia).join("")}</div>` : ""}
      ${colunas.length ? `<div class="colunas n3">${colunas.join("")}</div>` : ""}
      ${anuncios.length ? `<div class="anuncios n${Math.min(3, anuncios.length)}">${anuncios.map(anuncio).join("")}</div>` : ""}
      ${c.pecas.length ? "" : `<p class="em-branco">A prensa espera a primeira notícia.</p>`}
    </div></div>`;
  }

  // usa quantas colunas o texto enche: nenhuma fica vazia à direita
  const larguras = new WeakMap();
  function colunar(raiz) {
    const c = raiz.querySelector(".colunas"); if (!c) return;
    for (let n = 3; n > 0; n--) {
      c.className = `colunas n${n}`;
      const r = c.getBoundingClientRect(), fim = Math.max(...[...c.children].flatMap(e => [...e.getClientRects()].map(x => x.right)));
      if (r.right - fim < 30) break;
    }
  }
  const vigia = new ResizeObserver(l => l.forEach(({ target: t, contentRect: r }) => { if (larguras.get(t) !== r.width) { larguras.set(t, r.width); colunar(t); } }));
  function imprimir(raiz, ed, opcoes) {
    raiz.innerHTML = folha(ed, opcoes); colunar(raiz); vigia.observe(raiz);
    document.fonts.ready.then(() => colunar(raiz));
    raiz.querySelectorAll("img").forEach(i => i.decode().then(() => colunar(raiz), () => {}));
  }

  // o que a banca mostra sem abrir a edição inteira
  function resumo(conteudo) {
    const p = normalizar(conteudo).pecas, m = p.find(x => x.tipo === "manchete" && x.titulo) || p.find(x => x.titulo && x.tipo !== "anuncio") || p.find(x => x.titulo);
    const limpo = s => s.replace(/\*/g, "").replace(/\s+/g, " ").trim();
    return { manchete: limpo(m?.titulo || "").slice(0, 300), chamada: limpo(m?.linha || m?.texto || "").slice(0, 240) };
  }

  /* ---------- imagens ---------- */
  const carregar = src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("Não consegui ler essa imagem.")); i.src = src; });
  async function abrirImagem(origem) {
    if (typeof origem === "string") return carregar(origem);
    const url = URL.createObjectURL(origem);
    try { return await carregar(url); } finally { URL.revokeObjectURL(url); }
  }
  function tela(img, lado) {
    const k = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d", { willReadFrequently: true });
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return [c, g];
  }
  // talho-doce: a sombra vira a grossura de linhas levemente onduladas
  function gravar(c, g) {
    const { width: w, height: h } = c, d = g.getImageData(0, 0, w, h), px = d.data, luz = new Float32Array(w * h), hist = new Uint32Array(256);
    for (let i = 0; i < luz.length; i++) { luz[i] = .299 * px[i * 4] + .587 * px[i * 4 + 1] + .114 * px[i * 4 + 2]; hist[luz[i] | 0]++; }
    let a = 0, b = 255, s = 0; const corte = luz.length * .02;
    while (a < 254 && (s += hist[a]) < corte) a++;
    s = 0; while (b > a + 1 && (s += hist[b]) < corte) b--;
    const P = 5;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, v = Math.min(1, Math.max(0, (luz[i] - a) / (b - a)));
      const fase = (((y + Math.sin(x / 38) * 4 + x * .12) % P) + P) % P, meia = Math.pow(1 - v, 1.15) * P * .56;
      // contorno: diferença com o vizinho reforça o traço
      const borda = Math.abs(luz[i] - luz[i + (x < w - 2 ? 2 : 0)]) + Math.abs(luz[i] - luz[i + (y < h - 2 ? 2 * w : 0)]);
      const tinta = Math.min(1, Math.max(0, meia - Math.abs(fase - P / 2) + .5)) * (v > .93 ? 0 : 1) + (borda > 46 ? .6 : 0);
      const t = Math.round(255 - Math.min(1, tinta) * 225);
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = t; px[i * 4 + 3] = 255;
    }
    g.putImageData(d, 0, 0);
  }
  // devolve data URL até `limite` caracteres, baixando qualidade e tamanho se precisar
  async function prepararImagem(origem, { lado = 900, gravura = false, limite = 260000 } = {}) {
    const img = await abrirImagem(origem);
    for (let l = lado; l >= 160; l = Math.round(l * .8)) {
      const [c, g] = tela(img, l);
      if (gravura) gravar(c, g);
      for (const q of [.78, .6, .45]) {
        let s = c.toDataURL("image/webp", q);
        if (!s.startsWith("data:image/webp")) s = c.toDataURL("image/jpeg", q);
        if (s.length <= limite) return { src: s, retrato: c.height > c.width * 1.05 };
      }
    }
    throw new Error("A imagem ficou grande demais.");
  }

  window.Jornal = { ESTILOS, TIPOS, normalizar, folha, imprimir, resumo, prepararImagem, imagemOk, ICONES };
})();
