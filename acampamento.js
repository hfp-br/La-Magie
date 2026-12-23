/* ==========================================================================
   GERADOR DE ACAMPAMENTOS — La Magie
   Tudo é calculado em quadrados (1 quadrado = 1,5 m) e só depois desenhado na
   escala pedida. Por isso a prévia e o PNG final mostram exatamente o mesmo mapa.
   window.Acampamento = { BIOMAS, TAMANHOS, montar(opcoes), desenhar(modelo, canvas, pxPorQuadrado) }
   ========================================================================== */
(function () {
  'use strict';
  const TAU = Math.PI * 2;

  /* ---------- sorte (sempre a mesma para a mesma semente) ---------- */
  function hashStr(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) { h = Math.imul(h ^ s.charCodeAt(i), 3432918353); h = h << 13 | h >>> 19; }
    h = Math.imul(h ^ h >>> 16, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909);
    return (h ^ h >>> 16) >>> 0;
  }
  function mulberry(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      let t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  /* cada parte do mapa tem a sua própria sorte: mudar o número de tendas não troca as árvores de lugar */
  function sorte(semente, nome) {
    const r = mulberry(hashStr(semente + '|' + nome));
    const f = () => r();
    f.entre = (a, b) => a + (b - a) * r();
    f.int = (a, b) => Math.floor(a + (b - a + 1) * r());
    f.um = arr => arr[Math.floor(r() * arr.length)];
    f.peso = pares => { let s = 0; for (const p of pares) s += p[1]; let x = r() * s; for (const p of pares) { x -= p[1]; if (x <= 0) return p[0]; } return pares[pares.length - 1][0]; };
    f.sinal = () => (r() < 0.5 ? -1 : 1);
    return f;
  }

  /* ---------- ruído suave ---------- */
  function ruido(semente) {
    const r = mulberry(hashStr(semente + '|ruido'));
    const p = new Uint16Array(512), v = new Float32Array(256), q = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; }
    for (let i = 0; i < 512; i++) p[i] = q[i & 255];
    for (let i = 0; i < 256; i++) v[i] = r();
    const n = (x, y) => {
      const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
      const u = xf * xf * (3 - 2 * xf), w = yf * yf * (3 - 2 * yf);
      const a = v[p[p[X] + Y]], b = v[p[p[X + 1] + Y]], c = v[p[p[X] + Y + 1]], d = v[p[p[X + 1] + Y + 1]];
      return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
    };
    const fbm = (x, y, o = 4) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(x * f + i * 17.3, y * f - i * 9.1); t += a; a *= 0.5; f *= 2.03; } return s / t; };
    return { n, fbm };
  }

  /* ---------- cores ---------- */
  function rgb(h) { if (Array.isArray(h)) return h; h = h.replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  function mix(a, b, t) { const A = rgb(a), B = rgb(b); return [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]; }
  function css(c, al = 1) { c = rgb(c); return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${al})`; }
  /* k > 0 clareia, k < 0 escurece */
  function tom(c, k, al = 1) { return css(k >= 0 ? mix(c, [255, 249, 236], k) : mix(c, [14, 11, 8], -k), al); }
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  /* ---------- biomas ---------- */
  const COPAS = {
    folhosa: [['#2c4a1e', '#3f6b2a', '#5f8e3a', '#8fb85a'], ['#2f4d22', '#46722f', '#6a9a42', '#9cc466'], ['#33501f', '#4d7a2c', '#73a03f', '#a6c95e'], ['#2a4426', '#3c6235', '#5a8a4a', '#86b26c']],
    conifera: [['#17331f', '#24492d', '#35653f', '#548a5a'], ['#1a3628', '#285240', '#3a7054', '#5c9474'], ['#1d3a22', '#2b5531', '#3e7244', '#629960']],
    tropical: [['#163a14', '#24581d', '#377d2a', '#64a83e'], ['#123620', '#1f552f', '#2f7a3f', '#58a85a'], ['#1d4012', '#2f621b', '#468a28', '#7bb446']],
    outono: [['#6b2d12', '#a2461c', '#d46e2a', '#f0a04a'], ['#6e4a10', '#a8741c', '#d9a330', '#f2cc63'], ['#5e1f16', '#8f2f1f', '#c2482c', '#e57a4a'], ['#4a4a1a', '#6f7022', '#98942f', '#c4bd52']],
    salgueiro: [['#38471f', '#53672c', '#7a9042', '#a8bb66'], ['#3e4a24', '#5b6a33', '#82924d', '#afbc78']],
    palmeira: [['#2a5220', '#3f742c', '#62a03f', '#9cc96a'], ['#30561d', '#4b7d27', '#73a83a', '#a8cf62']],
    morta: [['#3e352d', '#5d5044', '#837261', '#a69582'], ['#3a3530', '#574f47', '#7a7066', '#9e958a']],
    cacto: [['#24492e', '#3a6b45', '#58905e', '#c9dcaa']],
  };
  const BIOMAS = {
    floresta: { nome: 'Floresta', amostra: '#4f6e2d', chao: ['#4b6629', '#55702f', '#62803a', '#6f8b40'], seco: '#8b8a4c', terra: '#76603f', terraClara: '#93795a', margem: '#5f6a3c', agua: 'rio', arvores: [['folhosa', 0.6], ['conifera', 0.4]], dens: 1.25, arbustos: 1, pedras: 0.35, tufo: 'grama', flores: ['#efe3a0', '#f4f1e8', '#c7a2df', '#e58f7a'], cores: { agua: ['#1b3437', '#34574f', '#b4cbc4'] } },
    campos: { nome: 'Campos', amostra: '#8fa64e', chao: ['#7a9443', '#86a04b', '#93aa55', '#a4b363'], seco: '#b8b06a', terra: '#8a7148', terraClara: '#a88d64', margem: '#6f7c45', agua: 'riacho', arvores: [['folhosa', 1]], dens: 0.16, arbustos: 0.7, pedras: 0.25, tufo: 'grama', flores: ['#f3dc62', '#f6f2ea', '#d98bd0', '#e97060', '#9fb7ef'], muitasFlores: true, cores: { agua: ['#2a5466', '#4a8094', '#9cc4c6'] } },
    neve: { nome: 'Neve', amostra: '#dbe4ee', chao: ['#cdd8e3', '#dce4ec', '#e9eef4', '#f6f8fb'], seco: '#c3cfdc', terra: '#8c8378', terraClara: '#aaa39a', margem: '#b9c8d6', agua: 'lago', gelo: true, arvores: [['conifera', 1]], neveNasCopas: true, dens: 0.75, arbustos: 0.3, pedras: 0.45, tufo: 'neve', flores: [], cores: { agua: ['#8fb0c6', '#b6d0e0', '#e4f0f7'] } },
    deserto: { nome: 'Deserto', amostra: '#dcb978', chao: ['#cfa868', '#d9b679', '#e2c088', '#e8cc98'], seco: '#c99a5c', terra: '#b08350', terraClara: '#c49866', margem: '#8d8a4c', agua: 'oasis', arvores: [['palmeira', 0.75], ['cacto', 0.25]], dens: 0.1, arbustos: 0.35, pedras: 0.5, tufo: 'duna', flores: [], palmasNaAgua: true, cores: { agua: ['#1f5b64', '#2f8a8e', '#8fd0c2'] } },
    pantano: { nome: 'Pântano', amostra: '#56603a', chao: ['#3f4a2c', '#4a5330', '#56603a', '#605f3c'], seco: '#6b6640', terra: '#55452f', terraClara: '#6d5a3e', margem: '#3e4428', agua: 'pocas', arvores: [['salgueiro', 0.4], ['morta', 0.25], ['folhosa', 0.35]], dens: 0.65, arbustos: 1.1, pedras: 0.15, tufo: 'junco', flores: ['#d8d39a', '#e8e4d0'], lirios: true, cores: { agua: ['#2c3626', '#465238', '#7f8c5e'] } },
    selva: { nome: 'Selva', amostra: '#3c5a24', chao: ['#344f1e', '#3e5a26', '#46662b', '#527232'], seco: '#5f7230', terra: '#6a5235', terraClara: '#866a46', margem: '#45572a', agua: 'rio', arvores: [['tropical', 0.8], ['palmeira', 0.2]], dens: 1.45, arbustos: 1.6, pedras: 0.25, tufo: 'samambaia', flores: ['#f06a6a', '#f4d35e', '#f7f1ff'], cores: { agua: ['#3a4f3a', '#5c7650', '#a3b58c'] } },
    montanha: { nome: 'Montanha', amostra: '#857f6e', chao: ['#6c675a', '#7b7566', '#8a8473', '#958e7b'], seco: '#7d7b62', terra: '#6d5f4c', terraClara: '#8d7e69', margem: '#6a6a5c', agua: 'riacho', arvores: [['conifera', 1]], dens: 0.35, arbustos: 0.45, pedras: 2.4, tufo: 'cascalho', flores: ['#efe8d8'], cores: { agua: ['#2c4c5c', '#4a7d90', '#a5c9cf'] } },
    litoral: { nome: 'Litoral', amostra: '#ddc996', chao: ['#7f9446', '#8aa04f', '#a3ad62', '#bdb87a'], seco: '#d3c28e', terra: '#a58a60', terraClara: '#c2a87c', margem: '#e3cf9e', agua: 'mar', arvores: [['palmeira', 0.6], ['folhosa', 0.4]], dens: 0.3, arbustos: 0.7, pedras: 0.4, tufo: 'grama', flores: ['#f4ecd4', '#f2c95e'], cores: { agua: ['#164f6e', '#2f84a0', '#a6dbd6'] } },
    outono: { nome: 'Outono', amostra: '#a5622a', chao: ['#6e6a34', '#7a7a3a', '#8a7f3e', '#958540'], seco: '#a58a46', terra: '#76603f', terraClara: '#96795a', margem: '#5e6234', agua: 'rio', arvores: [['outono', 0.8], ['conifera', 0.2]], dens: 0.95, arbustos: 0.8, pedras: 0.35, tufo: 'grama', flores: [], folhasCaidas: true, cores: { agua: ['#2b4a55', '#46717c', '#93b2b0'] } },
  };
  const TAMANHOS = { p: [26, 20], m: [34, 26], g: [44, 34], gg: [58, 44] };
  const TENDAS = {
    pequena: { w: 1.5, l: 2.1, pessoas: 2 },
    media: { w: 2.4, l: 3.0, pessoas: 4 },
    redonda: { w: 4.0, l: 4.0, pessoas: 8 },
    comando: { w: 4.2, l: 5.2, pessoas: 6 },
  };
  const LONAS = ['#d8c8a4', '#cdb98f', '#c2b08a', '#e0d3b5', '#d2c09a', '#bba67e'];
  const TINTAS = ['#8c3b2f', '#3e5a7a', '#4f6b3a', '#9a7b3a', '#6b4a6e', '#7a5232'];

  /* ---------- geometria ---------- */
  function dentro(px, py, pol) {
    let c = false;
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const xi = pol[i][0], yi = pol[i][1], xj = pol[j][0], yj = pol[j][1];
      if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function distSeg(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1;
    const t = clamp(((px - ax) * dx + (py - ay) * dy) / l, 0, 1);
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  function distLinha(px, py, pts) { let m = 1e9; for (let i = 1; i < pts.length; i++) m = Math.min(m, distSeg(px, py, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1])); return m; }
  /* distância de cada célula até a mais próxima marcada (duas passadas) */
  function distancia(mask, w, h) {
    const INF = 1e9, d = new Float32Array(w * h), D = Math.SQRT2;
    for (let i = 0; i < w * h; i++) d[i] = mask[i] ? 0 : INF;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; let v = d[i]; if (v === 0) continue;
      if (x > 0) v = Math.min(v, d[i - 1] + 1);
      if (y > 0) { v = Math.min(v, d[i - w] + 1); if (x > 0) v = Math.min(v, d[i - w - 1] + D); if (x < w - 1) v = Math.min(v, d[i - w + 1] + D); }
      d[i] = v;
    }
    for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x; let v = d[i]; if (v === 0) continue;
      if (x < w - 1) v = Math.min(v, d[i + 1] + 1);
      if (y < h - 1) { v = Math.min(v, d[i + w] + 1); if (x < w - 1) v = Math.min(v, d[i + w + 1] + D); if (x > 0) v = Math.min(v, d[i + w - 1] + D); }
      d[i] = v;
    }
    return d;
  }
  function blob(cx, cy, r, R, N, pontos = 40, aspecto = 1) {
    const f = R.entre(0, 100), pol = [];
    for (let i = 0; i < pontos; i++) {
      const a = i / pontos * TAU, k = 0.78 + 0.42 * N.fbm(Math.cos(a) * 1.3 + f, Math.sin(a) * 1.3 + f, 3);
      pol.push([cx + Math.cos(a) * r * k * aspecto, cy + Math.sin(a) * r * k]);
    }
    return pol;
  }

  /* ======================================================================
     1. MONTAR: decide onde fica cada coisa (sem desenhar nada ainda)
     ====================================================================== */
  function montar(o) {
    const semente = String(o.semente || 'acampamento');
    const B = BIOMAS[o.bioma] || BIOMAS.floresta;
    const [W, H] = TAMANHOS[o.tamanho] || TAMANHOS.m;
    const N = ruido(semente);
    const M = { o, W, H, B, N, semente, agua: [], tendas: [], fogueiras: [], props: [], trilhas: [], carrocas: [], cavalos: [], estacas: [], portao: [], arvores: [], arbustos: [], pedras: [], tocos: [], miudos: [], juncos: [], lirios: [], luzes: [] };

    /* tipos de tenda pedidos */
    const Rt = sorte(semente, 'tipos');
    const n = clamp(Math.round(o.tendas || 0), 0, 80);
    const tipos = [];
    if (o.comando && n >= 1) tipos.push('comando');
    while (tipos.length < n) {
      const t = o.mistura === 'pequenas' ? 'pequena' : o.mistura === 'grandes' ? Rt.peso([['media', 0.55], ['redonda', 0.45]]) : Rt.peso([['pequena', 0.55], ['media', 0.33], ['redonda', 0.12]]);
      tipos.push(t);
    }
    const lista = tipos.map((t, i) => {
      const d = TENDAS[t], forma = t === 'media' && Rt() < 0.45 ? 'piramide' : t === 'pequena' || t === 'media' ? 'cume' : t;
      const w = forma === 'piramide' ? 2.8 : d.w, l = forma === 'piramide' ? 2.8 : d.l;
      const rr = forma === 'redonda' ? w / 2 + 0.55 : 0.5 * Math.hypot(w, l) * 0.9 + 0.45;
      return { tipo: t, forma, w, l, rr, pessoas: d.pessoas, i };
    });
    const areaTendas = lista.reduce((s, t) => s + (t.rr * 2 + 1.1) ** 2, 0);
    const Rest = Math.sqrt(areaTendas / Math.PI) * 1.05 + 3.5;

    /* centro do acampamento */
    const Rc = sorte(semente, 'centro');
    const C = { x: W / 2 + Rc.entre(-1.5, 1.5), y: H / 2 + Rc.entre(-1.2, 1.2) };
    M.C = C;

    /* ---- água ---- */
    const Ra = sorte(semente, 'agua');
    let tipoAgua = o.agua && o.agua !== 'auto' ? o.agua : B.agua;
    if (tipoAgua === 'oasis' && o.agua !== 'auto' && o.agua) tipoAgua = 'lago';
    M.tipoAgua = tipoAgua;
    M.margemLarg = { rio: 1.4, riacho: 0.9, lago: 1.3, oasis: 2.2, mar: 4.2, pocas: 0.9, nenhuma: 1 }[tipoAgua] || 1;
    if (tipoAgua === 'rio' || tipoAgua === 'riacho') {
      const horiz = W >= H ? Ra() < 0.7 : Ra() < 0.3;
      const comp = horiz ? W : H, larg = horiz ? H : W, cc = horiz ? C.y : C.x, cl = horiz ? C.x : C.y;
      const lado = Ra.sinal(), base = tipoAgua === 'rio' ? Ra.entre(2.2, 3.4) : Ra.entre(0.9, 1.3);
      let off = cc + lado * (Rest + 1.5 + base / 2);
      off = clamp(off, 1.5, larg - 1.5);
      const A = Ra.entre(1, 2.6), fr = Ra.entre(0.12, 0.22), ph = Ra.entre(0, TAU), sem = Ra.entre(0, 99);
      const meio = [], wid = [];
      for (let t = -3; t <= comp + 3; t += 0.35) {
        /* o rio se afasta um pouco do acampamento no trecho perto dele */
        const perto = Math.exp(-((t - cl) ** 2) / (2 * (Rest * 0.9) ** 2));
        const c = off + A * Math.sin(t * fr + ph) * (1 - perto * 0.6) + 2.4 * (N.fbm(t * 0.12 + sem, sem, 3) - 0.5) + lado * perto * 0.8;
        meio.push(horiz ? [t, c] : [c, t]);
        wid.push(base * (0.78 + 0.5 * N.fbm(t * 0.2 - sem, 3.3, 2)));
      }
      const esq = [], dir = [];
      for (let i = 0; i < meio.length; i++) {
        const a = meio[Math.max(0, i - 1)], b = meio[Math.min(meio.length - 1, i + 1)];
        let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
        esq.push([meio[i][0] - ty * wid[i] / 2, meio[i][1] + tx * wid[i] / 2]);
        dir.push([meio[i][0] + ty * wid[i] / 2, meio[i][1] - tx * wid[i] / 2]);
      }
      M.agua.push({ tipo: tipoAgua, pol: esq.concat(dir.reverse()), meio, fluxo: true });
    } else if (tipoAgua === 'lago' || tipoAgua === 'oasis') {
      const lr = tipoAgua === 'oasis' ? Ra.entre(2.4, 3.6) : Ra.entre(3.2, 5.4), ang = Ra.entre(0, TAU);
      let lx = C.x + Math.cos(ang) * (Rest + lr + 1.2), ly = C.y + Math.sin(ang) * (Rest + lr + 1.2);
      lx = clamp(lx, lr * 0.4, W - lr * 0.4); ly = clamp(ly, lr * 0.4, H - lr * 0.4);
      M.agua.push({ tipo: tipoAgua, pol: blob(lx, ly, lr, Ra, N, 48, Ra.entre(1, 1.5)) });
    } else if (tipoAgua === 'mar') {
      const lado = Ra.int(0, 3), horiz = lado % 2 === 0, comp = horiz ? W : H, prof = (horiz ? H : W) * Ra.entre(0.16, 0.22), sem = Ra.entre(0, 99);
      const linha = [];
      for (let t = -2; t <= comp + 2; t += 0.4) linha.push(prof + 3 * (N.fbm(t * 0.08 + sem, sem, 4) - 0.5) + 0.8 * Math.sin(t * 0.3 + sem));
      const pts = linha.map((d, i) => { const t = -2 + i * 0.4; return lado === 0 ? [t, d] : lado === 2 ? [t, H - d] : lado === 1 ? [W - d, t] : [d, t]; });
      const fora = lado === 0 ? [[comp + 2, -5], [-2, -5]] : lado === 2 ? [[comp + 2, H + 5], [-2, H + 5]] : lado === 1 ? [[W + 5, comp + 2], [W + 5, -2]] : [[-5, comp + 2], [-5, -2]];
      M.agua.push({ tipo: 'mar', pol: pts.concat(fora), costa: pts, lado });
      /* acampamento longe da arrebentação */
      const longe = prof + M.margemLarg * 0.6 + Rest * 0.85;
      if (lado === 0) C.y = Math.max(C.y, longe); if (lado === 2) C.y = Math.min(C.y, H - longe);
      if (lado === 3) C.x = Math.max(C.x, longe); if (lado === 1) C.x = Math.min(C.x, W - longe);
      C.x = clamp(C.x, 3, W - 3); C.y = clamp(C.y, 3, H - 3);
    } else if (tipoAgua === 'pocas') {
      const q = Ra.int(5, 9) + Math.round(W * H / 500);
      for (let k = 0, tent = 0; k < q && tent < 200; tent++) {
        const x = Ra.entre(1, W - 1), y = Ra.entre(1, H - 1);
        if (Math.hypot(x - C.x, y - C.y) < Rest + 2) continue;
        M.agua.push({ tipo: 'pocas', pol: blob(x, y, Ra.entre(0.9, 2.4), Ra, N, 26, Ra.entre(0.9, 1.7)) }); k++;
      }
    }
    /* máscara da água (4 células por quadrado) e distâncias */
    const Q = 4, mw = W * Q, mh = H * Q, mask = new Uint8Array(mw * mh);
    for (const a of M.agua) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const p of a.pol) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
      for (let j = Math.max(0, Math.floor(y0 * Q)); j < Math.min(mh, Math.ceil(y1 * Q)); j++)
        for (let i = Math.max(0, Math.floor(x0 * Q)); i < Math.min(mw, Math.ceil(x1 * Q)); i++)
          if (dentro((i + 0.5) / Q, (j + 0.5) / Q, a.pol)) mask[j * mw + i] = 1;
    }
    const dA = distancia(mask, mw, mh), inv = mask.map(v => 1 - v), dT = distancia(inv, mw, mh);
    const amostra = (d, x, y) => {
      const fx = clamp(x * Q - 0.5, 0, mw - 1.001), fy = clamp(y * Q - 0.5, 0, mh - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * mw + i;
      return ((d[k] * (1 - u) + d[k + 1] * u) * (1 - v) + (d[k + mw] * (1 - u) + d[k + mw + 1] * u) * v) / Q;
    };
    M.distAgua = (x, y) => (x < 0 || y < 0 || x > W || y > H ? (M.agua.length ? amostra(dA, x, y) : 1e9) : amostra(dA, x, y));
    M.fundo = (x, y) => amostra(dT, x, y);
    M.temAgua = M.agua.length > 0;

    /* ---- estrada: sai do centro para a borda que não cruza água ---- */
    const Re = sorte(semente, 'estrada');
    const borda = ang => {
      const dx = Math.cos(ang), dy = Math.sin(ang);
      const tx = dx > 0 ? (W - C.x) / dx : dx < 0 ? -C.x / dx : 1e9, ty = dy > 0 ? (H - C.y) / dy : dy < 0 ? -C.y / dy : 1e9;
      return Math.min(tx, ty);
    };
    let melhor = null;
    const base0 = Re.entre(0, TAU);
    for (let k = 0; k < 8; k++) {
      let ang = o.arranjo === 'militar' ? k % 4 * Math.PI / 2 : base0 + k * TAU / 8;
      const L = borda(ang); let molhado = 0;
      for (let s = 1; s < L + 2; s += 0.5) if (M.distAgua(C.x + Math.cos(ang) * s, C.y + Math.sin(ang) * s) < 1.2) molhado++;
      const nota = molhado * 10 + L * 0.15 + Re() * 1.5;
      if (!melhor || nota < melhor.nota) melhor = { ang, L, nota };
    }
    const angE = melhor.ang, LE = melhor.L + 3, ux = Math.cos(angE), uy = Math.sin(angE);
    const estrada = [];
    for (let s = 0; s <= LE; s += 0.5) {
      const amp = suave(2, Rest + 6, s) * 1.6, d = amp * (N.fbm(s * 0.09 + 7, 3.1, 3) - 0.5) * 2;
      estrada.push([C.x + ux * s - uy * d, C.y + uy * s + ux * d]);
    }
    M.estrada = estrada; M.angEstrada = angE;
    const segE = [C.x + ux * 2.5, C.y + uy * 2.5, C.x + ux * LE, C.y + uy * LE];

    /* ---- colisão ---- */
    const obs = [];
    const colide = (x, y, r, folga = 0.35) => {
      if (x - r < 0.4 || y - r < 0.4 || x + r > W - 0.4 || y + r > H - 0.4) return true;
      if (M.temAgua && M.distAgua(x, y) < r * 0.8 + 0.35) return true;
      if (distSeg(x, y, segE[0], segE[1], segE[2], segE[3]) < r + 0.9) return true;
      for (const b of obs) if (Math.hypot(x - b.x, y - b.y) < r + b.r + folga) return true;
      return false;
    };
    const ocupa = (x, y, r) => obs.push({ x, y, r });

    /* ---- fogueiras e tendas ---- */
    const Rp = sorte(semente, 'tendas');
    const fogo = (x, y, grande) => { const f = { x, y, r: grande ? 0.62 : 0.45, grande }; M.fogueiras.push(f); ocupa(x, y, grande ? 2.3 : 1.5); return f; };
    const fPrincipal = fogo(C.x, C.y, true);
    const virada = (x, y, alvo) => Math.atan2(-(alvo.x - x), alvo.y - y); // a porta (+y local) olha para o alvo
    const poe = (t, x, y, a, alvo) => { t.x = x; t.y = y; t.a = a; t.fogo = alvo; M.tendas.push(t); ocupa(x, y, t.rr); };
    let fila = lista.slice();
    /* a tenda do comando fica de frente para a fogueira, do lado oposto à estrada */
    if (fila[0] && fila[0].tipo === 'comando') {
      const t = fila.shift();
      for (let d = 4.6; d < 14; d += 0.5) {
        let ok = false;
        for (const da of [0, 0.35, -0.35, 0.7, -0.7]) {
          const a = angE + Math.PI + da, x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d;
          if (!colide(x, y, t.rr)) { poe(t, x, y, virada(x, y, C), fPrincipal); ok = true; break; }
        }
        if (ok) break;
      }
    }
    /* anéis em volta de um ponto */
    const anel = (tendas, cx, cy, r0, rmax, alvo) => {
      const sobra = [];
      let R = r0, th = angE + Rp.entre(0.3, 0.6), voltas = 0, rodado = 0;
      for (const t of tendas) {
        let ok = false;
        while (R < rmax) {
          const larg = (2 * t.rr + 0.35) / R;
          const a = th + larg / 2, x = cx + Math.cos(a) * (R + t.rr * 0.3), y = cy + Math.sin(a) * (R + t.rr * 0.3);
          if (!colide(x, y, t.rr)) {
            poe(t, x, y, virada(x, y, alvo) + Rp.entre(-0.12, 0.12), alvo);
            th += larg; rodado += larg; ok = true;
          } else { th += 0.3 / R; rodado += 0.3 / R; }
          if (rodado > TAU - 0.1) { R += 1.9 + Rp.entre(0, 0.5); rodado = 0; th = angE + Rp.entre(0.2, 0.9); voltas++; }
          if (ok) break;
        }
        if (!ok) sobra.push(t);
      }
      return sobra;
    };
    const arr = o.arranjo || 'roda';
    if (arr === 'roda') {
      fila.sort((a, b) => b.rr - a.rr);
      fila = anel(fila, C.x, C.y, 3.6, Math.max(W, H), fPrincipal);
    } else if (arr === 'grupos') {
      const k = Math.max(1, Math.round(fila.length / 6)), grupos = Array.from({ length: k }, () => []);
      fila.forEach((t, i) => grupos[i % k].push(t));
      const fogos = []; let Rg = 6 + k * 0.55;
      for (let g = 0, tent = 0; g < k && tent < 400; tent++) {
        const a = angE + (g + 0.5) / k * TAU + Rp.entre(-0.2, 0.2) + Math.floor(tent / k) * 0.17, rr = Rg + Math.floor(tent / (k * 6)) * 1.5;
        const x = C.x + Math.cos(a) * rr, y = C.y + Math.sin(a) * rr;
        if (!colide(x, y, 2.4, 1)) { fogos.push(fogo(x, y, false)); g++; }
      }
      const sobra = [];
      grupos.forEach((gr, i) => { const f = fogos[i] || fPrincipal; sobra.push(...anel(gr, f.x, f.y, 2.2, 9, f)); });
      fila = anel(sobra, C.x, C.y, Rg + 4, Math.max(W, H), fPrincipal);
    } else if (arr === 'militar') {
      /* fileiras viradas para corredores paralelos à estrada */
      const vx = -uy, vy = ux, cel = Math.max(...fila.map(t => Math.max(t.w, t.l)), 2.1);
      const passoU = cel + 0.9, passoV = cel + 2.2, pos = [];
      for (let iu = -14; iu <= 14; iu++) for (let iv = -12; iv <= 12; iv++) {
        if (iv === 0) continue;
        const bu = iu * passoU, bv = iv * passoV * 0.5 + Math.sign(iv) * 1.2;
        if (Math.abs(bu) < 4.2 && Math.abs(bv) < 4.2) continue;
        if (bu > 1 && Math.abs(bv) < 3) continue; // corredor da estrada
        pos.push({ x: C.x + ux * bu + vx * bv, y: C.y + uy * bu + vy * bv, d: Math.hypot(bu * 0.9, bv), porta: (Math.abs(iv) % 2 === 1 ? 1 : -1) * Math.sign(iv) });
      }
      pos.sort((a, b) => a.d - b.d);
      const sobra = [];
      for (const t of fila) {
        let ok = false;
        for (const p of pos) {
          if (p.usado || colide(p.x, p.y, t.rr * 0.92, 0.15)) continue;
          /* a porta olha para o corredor mais próximo */
          const ang = Math.atan2(vy, vx) * 0 + Math.atan2(-(vx * -p.porta), vy * -p.porta);
          poe(t, p.x, p.y, ang, fPrincipal); p.usado = ok = true; break;
        }
        if (!ok) sobra.push(t);
      }
      fila = sobra;
    } else {
      /* espalhado: algumas fogueiras pequenas e tendas soltas entre elas */
      const extras = clamp(Math.round(fila.length / 8), 1, 4);
      for (let k = 0, tent = 0; k < extras && tent < 200; tent++) {
        const a = Rp.entre(0, TAU), d = Rp.entre(5, Rest + 2), x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d;
        if (!colide(x, y, 2, 1.5)) { fogo(x, y, false); k++; }
      }
      const sobra = [];
      for (const t of fila) {
        let ok = false;
        for (let tent = 0; tent < 260 && !ok; tent++) {
          const d = 3.4 + Math.sqrt(Rp()) * (Rest + 2 + tent * 0.04), a = Rp.entre(0, TAU), x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d;
          if (colide(x, y, t.rr, 0.9)) continue;
          let f = fPrincipal, md = 1e9; for (const ff of M.fogueiras) { const dd = Math.hypot(ff.x - x, ff.y - y); if (dd < md) { md = dd; f = ff; } }
          poe(t, x, y, virada(x, y, f) + Rp.entre(-0.5, 0.5), f); ok = true;
        }
        if (!ok) sobra.push(t);
      }
      fila = sobra;
    }
    M.naoCouberam = fila.length;

    /* raio do acampamento */
    let raio = 4;
    for (const t of M.tendas) raio = Math.max(raio, Math.hypot(t.x - C.x, t.y - C.y) + t.rr);
    for (const f of M.fogueiras) raio = Math.max(raio, Math.hypot(f.x - C.x, f.y - C.y) + 2);
    M.raio = raio;

    /* ---- coisas em volta das tendas e das fogueiras ---- */
    const Rq = sorte(semente, 'coisas');
    const pondo = (tipo, x, y, r, extra = {}) => { if (colide(x, y, r, 0.12)) return false; const p = Object.assign({ tipo, x, y, r, a: Rq.entre(0, TAU) }, extra); M.props.push(p); ocupa(x, y, r); return true; };
    for (const f of M.fogueiras) {
      const bancos = f.grande ? Rq.int(3, 4) : Rq.int(1, 2), a0 = Rq.entre(0, TAU), rb = f.grande ? 1.75 : 1.3;
      for (let k = 0; k < bancos; k++) {
        const a = a0 + k / bancos * TAU + Rq.entre(-0.25, 0.25), x = f.x + Math.cos(a) * rb, y = f.y + Math.sin(a) * rb;
        M.props.push({ tipo: 'tronco', x, y, r: 0.3, a: a + Math.PI / 2, comp: Rq.entre(1.3, 1.9) });
      }
      if (f.grande) {
        f.panela = true;
        const a = a0 + Math.PI / bancos;
        pondo('lenha', f.x + Math.cos(a) * 2.9, f.y + Math.sin(a) * 2.9, 0.6);
      }
    }
    for (const t of M.tendas) {
      const c = Math.cos(t.a), s = Math.sin(t.a), q = Rq.int(0, t.tipo === 'pequena' ? 2 : 3);
      const mundo = (lx, ly) => [t.x + lx * c - ly * s, t.y + lx * s + ly * c];
      for (let k = 0; k < q; k++) {
        const lado = Rq.sinal(), lx = lado * (t.w / 2 + Rq.entre(0.35, 0.7)), ly = t.l / 2 * Rq.entre(-0.2, 1.05);
        const [x, y] = mundo(lx, ly), tipo = Rq.peso([['caixote', 3], ['barril', 2], ['saco', 2], ['esteira', 1.4], ['lanterna', 0.6]]);
        const r = { caixote: 0.4, barril: 0.32, saco: 0.3, esteira: 0.42, lanterna: 0.18 }[tipo];
        if (pondo(tipo, x, y, r, { cor: Rq.um(['#6b3b2e', '#3f5468', '#5c6b3a', '#7a6a4a', '#8a5a2a']) }) && tipo === 'lanterna') M.luzes.push({ x, y, r: 2.3, f: 0.6 });
      }
      if (Rq() < 0.25) M.luzes.push(Object.assign({ r: 1.8, f: 0.4 }, (() => { const [x, y] = mundo(0, t.l / 2 + 0.35); return { x, y }; })()));
      /* trilha até a fogueira */
      const [px, py] = mundo(0, t.l / 2 + 0.3), f = t.fogo || fPrincipal, mx = (px + f.x) / 2 + Rq.entre(-0.6, 0.6), my = (py + f.y) / 2 + Rq.entre(-0.6, 0.6);
      if (Rq() < 0.6) M.trilhas.push([[px, py], [mx + Rq.entre(-1, 1), my + Rq.entre(-1, 1)], [f.x, f.y]]);
    }
    if (arr === 'grupos') for (const f of M.fogueiras) if (!f.grande) M.trilhas.push([[f.x, f.y], [(f.x + C.x) / 2 + Rq.entre(-1, 1), (f.y + C.y) / 2 + Rq.entre(-1, 1)], [C.x, C.y]]);

    /* ---- carroças e cavalos, perto da estrada ---- */
    if (o.carrocas && M.tendas.length) {
      const Rw = sorte(semente, 'carrocas'), q = clamp(Math.ceil(M.tendas.length / 7), 1, 6), vx = -uy, vy = ux;
      let s = raio + 0.5, feitas = 0;
      for (let k = 0; k < 40 && feitas < q; k++) {
        const lado = feitas % 2 ? -1 : 1, off = lado * Rw.entre(2.1, 2.7), x = C.x + ux * s + vx * off, y = C.y + uy * s + vy * off;
        if (!colide(x, y, 1.75, 0.3)) { M.carrocas.push({ x, y, a: angE - Math.PI / 2 + Rw.entre(-0.25, 0.25) + (Rw() < 0.3 ? Math.PI : 0), coberta: Rw() < 0.6, cor: Rw.um(LONAS) }); ocupa(x, y, 1.75); feitas++; if (lado < 0) s += 2.2; }
        else s += 0.7;
      }
      const qc = clamp(feitas * 2, 2, 8);
      for (let s2 = raio + 1; s2 < raio + 12; s2 += 0.8) {
        const lado = -Rw.sinal(), off = lado * Rw.entre(4.2, 5.2), comp = qc * 0.95 + 0.6;
        const cx = C.x + ux * s2 + vx * off, cy = C.y + uy * s2 + vy * off, a1 = [cx - ux * comp / 2, cy - uy * comp / 2], a2 = [cx + ux * comp / 2, cy + uy * comp / 2];
        let ok = true; for (let k = 0; k <= 4; k++) { const t = k / 4; if (colide(a1[0] + (a2[0] - a1[0]) * t, a1[1] + (a2[1] - a1[1]) * t, 1.1, 0.2)) { ok = false; break; } }
        if (!ok) continue;
        M.corda = [a1, a2];
        for (let k = 0; k < qc; k++) {
          const t = (k + 0.5) / qc, x = a1[0] + (a2[0] - a1[0]) * t + vx * lado * 0.9, y = a1[1] + (a2[1] - a1[1]) * t + vy * lado * 0.9;
          M.cavalos.push({ x, y, a: Math.atan2(-vy * lado, -vx * lado) + Rw.entre(-0.35, 0.35), cor: Rw.peso([['#6b4428', 3], ['#4a2e1c', 2], ['#2a211c', 1], ['#8a7a68', 1], ['#d8cfc0', 0.6], ['#a0602e', 2]]) });
        }
        for (let k = 0; k <= 4; k++) { const t = k / 4; ocupa(a1[0] + (a2[0] - a1[0]) * t + vx * lado * 0.5, a1[1] + (a2[1] - a1[1]) * t + vy * lado * 0.5, 1.1); }
        break;
      }
      let raio2 = raio; for (const c of M.carrocas) raio2 = Math.max(raio2, Math.hypot(c.x - C.x, c.y - C.y) + 1.8);
      for (const c of M.cavalos) raio2 = Math.max(raio2, Math.hypot(c.x - C.x, c.y - C.y) + 1.2);
      M.raioCarga = raio2;
    }

    /* ---- paliçada ---- */
    M.raioCerca = 0;
    if (o.palicada && M.tendas.length) {
      const Rf = Math.max(raio + 1.8, (M.raioCarga || 0) + 0.8), sem = sorte(semente, 'cerca').entre(0, 99), porta = 1.7 / Rf;
      M.raioCerca = Rf;
      const passos = Math.ceil(TAU * Rf / 0.46);
      for (let k = 0; k < passos; k++) {
        const a = k / passos * TAU, rr = Rf + 0.9 * (N.fbm(Math.cos(a) * 1.5 + sem, Math.sin(a) * 1.5 + sem, 3) - 0.5) * 2, x = C.x + Math.cos(a) * rr, y = C.y + Math.sin(a) * rr;
        let dif = Math.abs(((a - angE) % TAU + TAU) % TAU); dif = Math.min(dif, TAU - dif);
        if (dif < porta) { if (dif > porta - 0.46 / Rf) M.portao.push({ x, y }); continue; }
        if (x < 0.2 || y < 0.2 || x > W - 0.2 || y > H - 0.2) continue;
        if (M.temAgua && M.distAgua(x, y) < 0.35) continue;
        M.estacas.push({ x, y, r: 0.2 + 0.05 * Math.sin(k * 7.1) });
      }
      for (const p of M.portao) M.luzes.push({ x: p.x, y: p.y, r: 3, f: 0.75 });
    }
    for (const f of M.fogueiras) M.luzes.push({ x: f.x, y: f.y, r: f.grande ? 8 : 5.5, f: 1 });

    /* ---- chão pisoteado (8 células por quadrado) ---- */
    const G = 8, gw = W * G, gh = H * G, T = new Float32Array(gw * gh);
    const marca = (x, y, r0, r1, v = 1) => {
      for (let j = Math.max(0, Math.floor((y - r1) * G)); j < Math.min(gh, Math.ceil((y + r1) * G)); j++)
        for (let i = Math.max(0, Math.floor((x - r1) * G)); i < Math.min(gw, Math.ceil((x + r1) * G)); i++) {
          const d = Math.hypot((i + 0.5) / G - x, (j + 0.5) / G - y), t = v * (1 - suave(r0, r1, d)), k = j * gw + i;
          if (t > T[k]) T[k] = t;
        }
    };
    for (const t of M.tendas) marca(t.x, t.y, t.rr * 0.55, t.rr + 1.4, 0.85);
    for (const f of M.fogueiras) marca(f.x, f.y, f.grande ? 2.4 : 1.6, f.grande ? 4.4 : 3, 1);
    for (const c of M.carrocas) marca(c.x, c.y, 1.2, 2.8, 0.75);
    for (const c of M.cavalos) marca(c.x, c.y, 0.6, 1.8, 0.8);
    for (let k = 0; k < estrada.length; k += 2) marca(estrada[k][0], estrada[k][1], 0.6, 1.9, 0.75);
    for (const tr of M.trilhas) for (let k = 0; k < 8; k++) { const t = k / 7, p = curva(tr, t); marca(p[0], p[1], 0.2, 1, 0.3); }
    if (M.raioCerca) for (let k = 0; k < 90; k++) { const a = k / 90 * TAU; marca(C.x + Math.cos(a) * (M.raioCerca - 0.6), C.y + Math.sin(a) * (M.raioCerca - 0.6), 0.2, 1.1, 0.3); }
    M.T = T; M.G = G;
    const pis = (x, y) => {
      const fx = clamp(x * G - 0.5, 0, gw - 1.001), fy = clamp(y * G - 0.5, 0, gh - 1.001), i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, k = j * gw + i;
      return (T[k] * (1 - u) + T[k + 1] * u) * (1 - v) + (T[k + gw] * (1 - u) + T[k + gw + 1] * u) * v;
    };
    M.pisoteado = pis;

    /* ---- árvores, arbustos, pedras, tocos ---- */
    const Rv = sorte(semente, 'mato'), veg = clamp(o.vegetacao ?? 1, 0, 2);
    const limpo = Math.max(M.raioCerca ? M.raioCerca + 1.4 : 0, (M.raioCarga || raio) + 1.2);
    const grade = new Map(), chave = (x, y) => (Math.floor(x / 3) << 16) ^ Math.floor(y / 3);
    const perto = (x, y, r, fator) => {
      const gx = Math.floor(x / 3), gy = Math.floor(y / 3);
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const l = grade.get(((gx + a) << 16) ^ (gy + b)); if (l) for (const q of l) if (Math.hypot(q.x - x, q.y - y) < (q.r + r) * fator) return true; }
      return false;
    };
    const guarda = q => { const k = chave(q.x, q.y); if (!grade.has(k)) grade.set(k, []); grade.get(k).push(q); };
    for (const t of M.tendas) guarda({ x: t.x, y: t.y, r: t.rr });
    for (const b of obs) guarda({ x: b.x, y: b.y, r: b.r * 0.8 });
    const dens = (x, y) => {
      const dc = Math.hypot(x - C.x, y - C.y);
      if (dc < limpo) return 0;
      let d = suave(limpo, limpo + 5, dc);
      const mancha = N.fbm(x * 0.07 + 31, y * 0.07 - 17, 3);
      d *= 0.15 + 1.25 * suave(0.36, 0.62, mancha);
      if (pis(x, y) > 0.12) return 0;
      if (distLinha(x, y, estrada) < 1.6) return 0;
      if (M.temAgua) { const da = M.distAgua(x, y); if (da < 0.45) return 0; if (B.palmasNaAgua) d = Math.max(d, 1.6 * (1 - suave(0.5, 4.5, da))); }
      return d;
    };
    const tiposArv = B.arvores;
    const alvoArv = W * H * 0.11 * B.dens * veg;
    for (let k = 0; k < alvoArv * 6 && M.arvores.length < alvoArv; k++) {
      const x = Rv.entre(-1, W + 1), y = Rv.entre(-1, H + 1), d = dens(clamp(x, 0, W), clamp(y, 0, H));
      if (Rv() > d) continue;
      let tipo = Rv.peso(tiposArv);
      if (B.palmasNaAgua && M.temAgua && M.distAgua(x, y) < 4) tipo = 'palmeira';
      const r = tipo === 'cacto' ? Rv.entre(0.45, 0.8) : tipo === 'morta' ? Rv.entre(0.9, 1.7) : tipo === 'palmeira' ? Rv.entre(1.1, 1.8) : tipo === 'conifera' ? Rv.entre(0.85, 1.7) : tipo === 'tropical' ? Rv.entre(1.4, 2.6) : Rv.entre(1.1, 2.2);
      if (perto(x, y, r, tipo === 'conifera' ? 0.62 : 0.72)) continue;
      const q = { x, y, r, tipo, v: Rv.int(0, 5) };
      M.arvores.push(q); guarda(q);
    }
    const alvoArb = W * H * 0.07 * B.arbustos * veg;
    for (let k = 0; k < alvoArb * 5 && M.arbustos.length < alvoArb; k++) {
      const x = Rv.entre(0, W), y = Rv.entre(0, H), dc = Math.hypot(x - C.x, y - C.y);
      if (dc < limpo - 1 || pis(x, y) > 0.2 || distLinha(x, y, estrada) < 1.3 || (M.temAgua && M.distAgua(x, y) < 0.3)) continue;
      if (Rv() > 0.35 + 0.65 * N.fbm(x * 0.1 + 5, y * 0.1 + 5, 2) + suave(limpo, limpo + 3, dc) * 0.3) continue;
      const r = Rv.entre(0.35, 0.75); if (perto(x, y, r, 0.9)) continue;
      const q = { x, y, r, v: Rv.int(0, 5) }; M.arbustos.push(q); guarda(q);
    }
    const alvoPed = W * H * 0.014 * B.pedras;
    for (let k = 0; k < alvoPed * 6 && M.pedras.length < alvoPed; k++) {
      const x = Rv.entre(0, W), y = Rv.entre(0, H), dc = Math.hypot(x - C.x, y - C.y);
      if (dc < limpo - 1.5 || pis(x, y) > 0.3 || distLinha(x, y, estrada) < 1.4) continue;
      const grande = B.pedras > 1 && Rv() < 0.25, r = grande ? Rv.entre(1, 2.2) : Rv.entre(0.25, 0.7);
      if (M.temAgua && M.distAgua(x, y) < r * 0.5) continue;
      if (perto(x, y, r, 0.95)) continue;
      const q = { x, y, r, s: Rv.int(0, 999) }; M.pedras.push(q); guarda(q);
      if (grande) for (let j = 0; j < 3; j++) { const a = Rv.entre(0, TAU), x2 = x + Math.cos(a) * r * 1.3, y2 = y + Math.sin(a) * r * 1.3, r2 = Rv.entre(0.2, 0.5); if (!perto(x2, y2, r2, 0.9)) { const q2 = { x: x2, y: y2, r: r2, s: Rv.int(0, 999) }; M.pedras.push(q2); guarda(q2); } }
    }
    if (B.dens > 0.2 && tiposArv.some(t => t[0] !== 'cacto')) {
      const q = Math.round(4 + raio * 0.6);
      for (let k = 0, tent = 0; k < q && tent < 300; tent++) {
        const a = Rv.entre(0, TAU), d = limpo + Rv.entre(-0.5, 4), x = C.x + Math.cos(a) * d, y = C.y + Math.sin(a) * d, r = Rv.entre(0.3, 0.5);
        if (x < 0.5 || y < 0.5 || x > W - 0.5 || y > H - 0.5 || perto(x, y, r, 1) || distLinha(x, y, estrada) < 1.2 || (M.temAgua && M.distAgua(x, y) < 0.6)) continue;
        const t = { x, y, r, s: Rv.int(0, 999), machado: k === 0 }; M.tocos.push(t); guarda(t); k++;
      }
    }

    /* ---- miudezas do chão ---- */
    const Rm = sorte(semente, 'miudos');
    const alvoMiu = W * H * (B.tufo === 'duna' ? 0.5 : 3);
    for (let k = 0; k < alvoMiu; k++) {
      const x = Rm.entre(0, W), y = Rm.entre(0, H), p = pis(x, y);
      if (M.temAgua && M.distAgua(x, y) < 0.15) continue;
      if (p > 0.3 && Rm() < 0.9) continue;
      M.miudos.push({ x, y, s: Rm.entre(0.6, 1.25), v: Rm(), p });
    }
    if (M.temAgua && (B.tufo === 'junco' || M.tipoAgua === 'rio' || M.tipoAgua === 'riacho' || M.tipoAgua === 'lago' || M.tipoAgua === 'pocas')) {
      const alvo = (B.tufo === 'junco' ? 2.2 : 0.7) * W * H * 0.05;
      for (let k = 0, tent = 0; k < alvo && tent < alvo * 30; tent++) {
        const x = Rm.entre(0, W), y = Rm.entre(0, H), d = M.distAgua(x, y), f = M.fundo(x, y);
        if (B.gelo) break;
        if ((d > 0 && d < 0.7) || (d === 0 && f < 0.45)) { if (pis(x, y) > 0.2 || Math.hypot(x - C.x, y - C.y) < raio) continue; M.juncos.push({ x, y, s: Rm.entre(0.7, 1.3), v: Rm() }); k++; }
      }
    }
    if (M.temAgua && (B.lirios || M.tipoAgua === 'lago') && !B.gelo) {
      const alvo = W * H * 0.03 * (B.lirios ? 2 : 0.6);
      for (let k = 0, tent = 0; k < alvo && tent < alvo * 40; tent++) {
        const x = Rm.entre(0, W), y = Rm.entre(0, H);
        if (M.distAgua(x, y) > 0 || M.fundo(x, y) < 0.4) continue;
        M.lirios.push({ x, y, r: Rm.entre(0.14, 0.3), a: Rm.entre(0, TAU), flor: Rm() < 0.18 }); k++;
      }
    }

    /* resumo para a página */
    M.resumo = {
      W, H, pedidas: lista.length, colocadas: M.tendas.length,
      pessoas: M.tendas.reduce((s, t) => s + t.pessoas, 0),
      porTipo: M.tendas.reduce((m, t) => (m[t.tipo] = (m[t.tipo] || 0) + 1, m), {}),
    };
    return M;
  }

  /* ponto numa curva suave de 3 pontos */
  function curva(p, t) { const u = 1 - t; return [u * u * p[0][0] + 2 * u * t * p[1][0] + t * t * p[2][0], u * u * p[0][1] + 2 * u * t * p[1][1] + t * t * p[2][1]]; }

  /* ======================================================================
     2. DESENHAR
     ====================================================================== */
  const LUZ = { x: -0.56, y: -0.83 };                 // a luz vem de cima, à esquerda
  const SOMBRA = { x: 0.34, y: 0.46 };                // e as sombras caem para baixo, à direita
  function brilho(nx, ny, a) { const c = Math.cos(a), s = Math.sin(a); return (nx * c - ny * s) * LUZ.x + (nx * s + ny * c) * LUZ.y; }

  function desenhar(M, cv, S, rec) {
    const { W, H, B, N } = M;
    const HQ = !!(rec && rec.ok && rec.bioma === M.o.bioma && rec.h);
    cv.width = Math.round(W * S); cv.height = Math.round(H * S);
    const g = cv.getContext('2d');
    const R = sorte(M.semente, 'pincel');            // só para o pincel: não muda a posição de nada
    const px = 1 / S;
    const cacheMancha = new Map();
    const mancha = cor => {
      if (cacheMancha.has(cor)) return cacheMancha.get(cor);
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
      const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, css(cor, 1)); gr.addColorStop(0.55, css(cor, 0.55)); gr.addColorStop(1, css(cor, 0));
      x.fillStyle = gr; x.fillRect(0, 0, 64, 64); cacheMancha.set(cor, c); return c;
    };
    const carimbo = (x, y, r, cor, al) => { g.globalAlpha = al; g.drawImage(mancha(cor), x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
    const pincel = (pts, r, cor, al, passo = 0.32) => {
      for (let i = 1; i < pts.length; i++) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], l = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(l / (r * passo)));
        for (let k = 0; k < n; k++) { const t = k / n; carimbo(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, cor, al); }
      }
    };
    const caminho = pol => { g.beginPath(); pol.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); };

    /* --- 1. chão --- */
    if (HQ) chaoHQ(g, cv, S, M, rec, pincel);
    else {
    if (!M.chao) M.chao = pintarChao(M);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(M.chao, 0, 0, cv.width, cv.height);
    g.setTransform(S, 0, 0, S, 0, 0);
    /* pinceladas largas, para o chão não parecer liso */
    const Rb = sorte(M.semente, 'pinceladas');
    for (let k = 0, q = W * H * 0.9; k < q; k++) {
      const x = Rb.entre(0, W), y = Rb.entre(0, H), r = Rb.entre(0.4, 1.4), claro = Rb() < 0.5;
      carimbo(x, y, r, claro ? '#fff6dc' : '#1c1a0c', claro ? 0.045 : 0.06);
    }
    /* grão fino */
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.22;
    g.fillStyle = g.createPattern(grao(M.semente), 'repeat'); g.fillRect(0, 0, cv.width, cv.height);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
    }
    g.setTransform(S, 0, 0, S, 0, 0);
    g.lineCap = 'round'; g.lineJoin = 'round';

    /* --- 2. miudezas baixas (dunas, cascalho, flores, folhas) --- */
    const P = B.chao, escuroChao = tom(P[0], -0.3), claroChao = tom(P[3], 0.18);
    if (B.tufo === 'duna' && !HQ) {
      for (const m of M.miudos) {
        const comp = 1.6 * m.s, a = N.fbm(m.x * 0.05, m.y * 0.05, 2) * 2.2 - 0.4, c = Math.cos(a), s = Math.sin(a);
        g.lineWidth = 0.05;
        for (let k = 0; k < 3; k++) {
          const ox = -s * k * 0.22, oy = c * k * 0.22;
          g.strokeStyle = tom(P[1], -0.22, 0.32); g.beginPath();
          g.moveTo(m.x + ox - c * comp, m.y + oy - s * comp);
          g.quadraticCurveTo(m.x + ox - s * 0.25, m.y + oy + c * 0.25, m.x + ox + c * comp, m.y + oy + s * comp); g.stroke();
          g.strokeStyle = tom(P[3], 0.35, 0.3); g.beginPath();
          g.moveTo(m.x + ox - c * comp, m.y + oy - s * comp + 0.06);
          g.quadraticCurveTo(m.x + ox - s * 0.25, m.y + oy + c * 0.25 + 0.06, m.x + ox + c * comp, m.y + oy + s * comp + 0.06); g.stroke();
        }
      }
    }
    if ((B.tufo === 'cascalho' || B.tufo === 'duna') && !HQ) {
      for (let k = 0, q = W * H * 1.6; k < q; k++) {
        const x = R.entre(0, W), y = R.entre(0, H), r = R.entre(0.03, 0.11);
        if (M.temAgua && M.distAgua(x, y) < 0.1) continue;
        g.fillStyle = tom(R() < 0.5 ? '#8a8578' : '#6d675c', R.entre(-0.2, 0.3), 0.75);
        g.beginPath(); g.ellipse(x, y, r, r * 0.75, R.entre(0, 3), 0, TAU); g.fill();
      }
    }
    if (B.folhasCaidas) {
      for (const a of M.arvores) for (let k = 0; k < 14; k++) {
        const d = Math.sqrt(R()) * a.r * 1.9, an = R.entre(0, TAU), x = a.x + Math.cos(an) * d, y = a.y + Math.sin(an) * d;
        g.fillStyle = css(R.um(COPAS.outono)[R.int(1, 3)], 0.8); g.beginPath(); g.ellipse(x, y, 0.09, 0.05, R.entre(0, 3), 0, TAU); g.fill();
      }
    }

    /* --- 3. estrada e trilhas --- */
    const terra = B.terra, terraC = B.terraClara;
    if (!HQ) {
    pincel(M.estrada, 1.25, terra, 0.22, 0.25);
    pincel(M.estrada, 0.85, terraC, 0.18, 0.25);
    }
    g.lineWidth = 0.12; g.strokeStyle = tom(terra, -0.3, HQ ? 0.12 : 0.28);
    for (const lado of [-0.38, 0.38]) {
      g.beginPath();
      for (let i = 0; i < M.estrada.length; i++) {
        const a = M.estrada[Math.max(0, i - 1)], b = M.estrada[Math.min(M.estrada.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const x = M.estrada[i][0] - (b[1] - a[1]) / l * lado, y = M.estrada[i][1] + (b[0] - a[0]) / l * lado;
        i > 2 ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
    if (!HQ) for (const tr of M.trilhas) { const pts = []; for (let k = 0; k <= 10; k++) pts.push(curva(tr, k / 10)); pincel(pts, 0.4, terra, 0.07, 0.3); }

    /* --- 4. água --- */
    if (!HQ) for (const a of M.agua) aguaDesenho(g, a, M, R, caminho, pincel);
    /* juncos e lírios */
    if (HQ) {
      const J = rec.h.juncos;
      if (J.length) for (const j of M.juncos) sprite(g, rec, J[Math.floor(j.v * 997) % J.length], j.x, j.y, j.v * 40, 0.5 + j.s * 0.35);
      for (const l of M.lirios) sprite(g, rec, l.flor ? 'lirio_a' : 'lirio_b', l.x, l.y, l.a, l.r / 0.3);
    }
    for (const l of (HQ ? [] : M.lirios)) {
      g.fillStyle = tom('#4f7a35', R.entre(-0.15, 0.15)); g.beginPath(); g.moveTo(l.x, l.y);
      g.arc(l.x, l.y, l.r, l.a, l.a + TAU - 0.6); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(20,40,10,.4)'; g.lineWidth = 0.02; g.stroke();
      if (l.flor) { g.fillStyle = '#f4d8e8'; g.beginPath(); g.arc(l.x + 0.05, l.y - 0.04, 0.08, 0, TAU); g.fill(); g.fillStyle = '#f2d06a'; g.beginPath(); g.arc(l.x + 0.05, l.y - 0.04, 0.03, 0, TAU); g.fill(); }
    }
    for (const j of (HQ ? [] : M.juncos)) {
      const n = 5 + Math.floor(j.v * 5);
      for (let k = 0; k < n; k++) {
        const a = -Math.PI / 2 + (k / n - 0.5) * 1.6 + (j.v - 0.5) * 0.4, l = 0.35 * j.s * (0.6 + 0.4 * Math.sin(k * 3.1 + j.v * 9));
        g.strokeStyle = tom(k % 2 ? '#5a6b34' : '#77863f', (j.v - 0.5) * 0.3); g.lineWidth = 0.035;
        g.beginPath(); g.moveTo(j.x, j.y); g.lineTo(j.x + Math.cos(a) * l, j.y + Math.sin(a) * l); g.stroke();
        if (k === 1 && j.v > 0.5) { g.fillStyle = '#5b3a22'; g.beginPath(); g.ellipse(j.x + Math.cos(a) * l, j.y + Math.sin(a) * l, 0.03, 0.07, a + Math.PI / 2, 0, TAU); g.fill(); }
      }
    }

    /* --- 5. tufos de grama, neve, samambaias, flores --- */
    if (HQ) detalhesHQ(g, M, rec);
    if (HQ) detritosHQ(g, M, rec);
    for (const m of (HQ ? [] : M.miudos)) {
      if (B.tufo === 'duna') continue;
      const lim = m.p > 0.3 ? 0.4 : 1;
      if (B.tufo === 'grama' || B.tufo === 'junco' || B.tufo === 'samambaia' || B.tufo === 'cascalho') {
        if (B.tufo === 'cascalho' && m.v < 0.6) continue;
        const n = 4 + Math.floor(m.v * 4), base = m.v < 0.5 ? P[0] : P[3];
        g.lineWidth = 0.028;
        for (let k = 0; k < n; k++) {
          const a = -Math.PI / 2 + (k / (n - 1) - 0.5) * 1.5 + Math.sin(m.x * 3 + k) * 0.15, l = 0.17 * m.s * (0.7 + 0.3 * Math.sin(k * 2.3 + m.v * 7)) * lim;
          g.strokeStyle = k % 2 ? tom(base, -0.28, 0.55) : tom(base, 0.22, 0.55);
          g.beginPath(); g.moveTo(m.x, m.y); g.quadraticCurveTo(m.x + Math.cos(a) * l * 0.5, m.y + Math.sin(a) * l * 0.6, m.x + Math.cos(a) * l, m.y + Math.sin(a) * l); g.stroke();
        }
        if (B.tufo === 'samambaia' && m.v > 0.72) folhaSamambaia(g, m.x, m.y, 0.45 * m.s, m.v * 9, tom(P[3], 0.1), tom(P[0], -0.2));
      } else if (B.tufo === 'neve') {
        if (m.v < 0.35) { g.strokeStyle = 'rgba(120,145,175,.22)'; g.lineWidth = 0.05; g.beginPath(); g.arc(m.x, m.y, 0.35 * m.s, 0.3, 1.9); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(m.x, m.y - 0.05, 0.35 * m.s, 0.4, 1.8); g.stroke(); }
        else if (m.v > 0.93) { g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(m.x, m.y, 0.035, 0, TAU); g.fill(); }
        else if (m.v > 0.86 && m.p < 0.2) { g.strokeStyle = 'rgba(70,80,60,.55)'; g.lineWidth = 0.025; for (let k = 0; k < 3; k++) { const a = -1.9 + k * 0.4; g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.x + Math.cos(a) * 0.15, m.y + Math.sin(a) * 0.15); g.stroke(); } }
      }
      if (B.flores.length && m.p < 0.15 && m.v > (B.muitasFlores ? 0.8 : 0.93)) {
        const cor = B.flores[Math.floor(m.v * 997) % B.flores.length];
        for (let k = 0; k < 3; k++) { g.fillStyle = cor; g.beginPath(); g.arc(m.x + Math.cos(k * 2.1 + m.v) * 0.09, m.y + Math.sin(k * 2.1 + m.v) * 0.09 - 0.1, 0.045, 0, TAU); g.fill(); }
      }
    }

    /* --- 6. sombras do que fica no chão --- */
    const sombra = (fn, al = 0.3) => { g.save(); g.translate(SOMBRA.x * 0.55, SOMBRA.y * 0.55); g.fillStyle = `rgba(10,8,4,${al})`; fn(); g.restore(); };
    if (HQ) {
      const pedras = rec.h.ped;
      for (const p of M.pedras) { const nome = pedras[p.s % pedras.length], sp = rec.spr[nome]; sprite(g, rec, nome, p.x, p.y, p.s, 2 * p.r / (sp ? sp.d : 1.5) * 1.15); }
      for (const t of M.tocos) { sprite(g, rec, 'toco', t.x, t.y, t.s, 2 * t.r * 1.25); if (t.machado) sprite(g, rec, 'machado', t.x + t.r * 0.2, t.y - t.r * 0.1, t.s * 0.37, 1.1); }
    } else {
    for (const p of M.pedras) sombra(() => { g.beginPath(); g.ellipse(p.x + p.r * 0.25, p.y + p.r * 0.25, p.r * 1.02, p.r * 0.92, 0.4, 0, TAU); g.fill(); }, 0.28);
    for (const t of M.tocos) sombra(() => { g.beginPath(); g.arc(t.x + 0.1, t.y + 0.1, t.r, 0, TAU); g.fill(); }, 0.28);
    for (const p of M.pedras) pedra(g, p, B);
    for (const t of M.tocos) toco(g, t);
    }

    /* --- 7. fogueiras, coisas, tendas, carroças, cavalos --- */
    if (!HQ) for (const f of M.fogueiras) fogueira(g, f, R, 'base');
    if (HQ) {
      for (const f of M.fogueiras) sprite(g, rec, f.panela ? 'fogueira_panela' : 'fogueira', f.x, f.y, 0, f.grande && !f.panela ? 1.3 : 1);
      for (const p of M.props) {
        const e = { tronco: ['tronco', p.comp / 1.6], lenha: ['lenha', 1], caixote: ['caixote', 1], barril: ['barril', 1], saco: ['saco', 1], esteira: [['esteira', 'esteira2', 'esteira3'][Math.floor(p.a * 10) % 3], 1] }[p.tipo];
        if (!e || !sprite(g, rec, e[0], p.x, p.y, p.a, e[1])) coisa(g, p, R);
      }
    } else
    for (const p of M.props) coisa(g, p, R);
    const lona = sorte(M.semente, 'lona');
    for (const t of M.tendas) {
      if (!t.cor) {
        const eq = M.o.corEquipe || '#7a2e2a', modo = M.o.lona || 'natural', natural = lona.um(LONAS);
        t.cor = modo === 'colorida' && lona() < 0.45 ? css(mix(lona.um(TINTAS), natural, 0.25)) : modo === 'equipe' && lona() < 0.45 ? css(mix(eq, natural, 0.2)) : natural;
        t.faixa = modo === 'natural' ? lona.um(TINTAS) : modo === 'equipe' ? eq : lona.um(TINTAS);
        if (t.tipo === 'comando') t.faixa = modo === 'natural' ? '#7a2e2a' : t.faixa;
      }
      const nomeT = t.forma === 'cume' ? t.tipo : t.forma;
      if (!(HQ && sprite(g, rec, nomeT, t.x, t.y, t.a, 1, { lona: t.cor, faixa: t.faixa }))) tenda(g, t, M, R);
    }
    if (M.corda && !HQ) {
      const [a, b] = M.corda;
      for (const p of [a, b]) { sombra(() => { g.beginPath(); g.arc(p[0], p[1], 0.14, 0, TAU); g.fill(); }); g.fillStyle = '#5b4128'; g.beginPath(); g.arc(p[0], p[1], 0.12, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(70,50,30,.9)'; g.lineWidth = 0.035; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke();
      pincel([a, b], 0.45, '#6a5a2a', 0.08);
    }
    if (HQ) {
      for (const c of M.carrocas) sprite(g, rec, c.coberta ? 'carroca' : 'carroca_aberta', c.x, c.y, c.a, 1, c.coberta ? { lona: c.cor } : null);
      for (const e of M.estacas) sprite(g, rec, 'estaca', e.x, e.y, 0, e.r / 0.21);
      for (const p of M.portao) sprite(g, rec, 'estaca', p.x, p.y, 0, 1.45);
      for (const f of M.fogueiras) chama(g, f);
    } else {
    for (const c of M.cavalos) cavalo(g, c);
    for (const c of M.carrocas) carroca(g, c);
    for (const e of M.estacas) estaca(g, e);
    for (const p of M.portao) { estaca(g, { x: p.x, y: p.y, r: 0.3 }); g.fillStyle = '#3a2a1a'; g.beginPath(); g.arc(p.x, p.y, 0.08, 0, TAU); g.fill(); }
    for (const f of M.fogueiras) fogueira(g, f, R, 'fogo');
    }

    /* --- 8. árvores e arbustos (sombras primeiro) --- */
    if (HQ) {
      const arvs = M.arbustos.map(a => Object.assign({ tipo: 'arbusto' }, a)).concat(M.arvores).sort((a, b) => a.r - b.r);
      const nomes = Object.assign({ arbusto: rec.h.arb }, rec.h.arv);
      /* troncos caídos entre as árvores da borda */
      const Rt = sorte(M.semente, 'toras');
      if (rec.h.toras) for (let k = 0, q = Math.round(M.arvores.length / 45); k < q; k++) { const a = Rt.um(M.arvores); sprite(g, rec, rec.h.tora, a.x + Rt.entre(-1, 1) * a.r, a.y + Rt.entre(-1, 1) * a.r, Rt.entre(0, TAU), Rt.entre(0.8, 1.1)); }
      for (const a of arvs) {
        const l = nomes[a.tipo] || nomes.folhosa, nome = l[a.v % l.length], sp = rec.spr[nome];
        sprite(g, rec, nome, a.x, a.y, a.x * 7.3 + a.y * 3.1, 2 * a.r / (sp ? sp.d : 3) * (a.tipo === 'arbusto' ? 1.35 : 1.3));
      }
    } else {
    const sprites = cacheArvores(M, S);
    const arvs = M.arbustos.map(a => Object.assign({ tipo: 'arbusto' }, a)).concat(M.arvores).sort((a, b) => a.r - b.r);
    for (const a of arvs) {
      const sp = sprites.get(a.tipo === 'arbusto' ? 'arbusto' : a.tipo);
      const img = sp.sombras[a.v % sp.sombras.length], d = a.r * sp.escala, off = a.tipo === 'cacto' ? 0.25 : a.tipo === 'arbusto' ? 0.25 : 0.5;
      g.globalAlpha = a.tipo === 'morta' ? 0.22 : 0.34;
      g.drawImage(img, a.x - d + SOMBRA.x * a.r * off, a.y - d + SOMBRA.y * a.r * off, d * 2, d * 2);
      g.globalAlpha = 1;
    }
    for (const a of arvs) {
      const sp = sprites.get(a.tipo === 'arbusto' ? 'arbusto' : a.tipo), img = sp.imgs[a.v % sp.imgs.length], d = a.r * sp.escala;
      g.save(); g.translate(a.x, a.y); g.rotate((a.v * 1.7 + a.x) % TAU * (a.tipo === 'palmeira' || a.tipo === 'conifera' || a.tipo === 'morta' ? 1 : 0));
      g.drawImage(img, -d, -d, d * 2, d * 2); g.restore();
    }
    }

    /* --- 9. luz do dia, entardecer ou noite --- */
    const hora = M.o.hora || 'dia';
    if (hora !== 'dia') {
      const L = document.createElement('canvas'); L.width = cv.width; L.height = cv.height; const l = L.getContext('2d');
      l.setTransform(S, 0, 0, S, 0, 0);
      l.fillStyle = hora === 'noite' ? 'rgba(8,14,34,.62)' : 'rgba(70,30,40,.16)'; l.fillRect(0, 0, W, H);
      l.globalCompositeOperation = 'destination-out';
      for (const z of M.luzes) {
        const r = z.r * (hora === 'noite' ? 1 : 0.6), gr = l.createRadialGradient(z.x, z.y, 0, z.x, z.y, r);
        gr.addColorStop(0, `rgba(0,0,0,${0.95 * z.f})`); gr.addColorStop(0.45, `rgba(0,0,0,${0.55 * z.f})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
        l.fillStyle = gr; l.beginPath(); l.arc(z.x, z.y, r, 0, TAU); l.fill();
      }
      g.setTransform(1, 0, 0, 1, 0, 0);
      if (hora === 'tarde') { g.globalCompositeOperation = 'multiply'; const gr = g.createLinearGradient(0, 0, cv.width, cv.height); gr.addColorStop(0, 'rgba(255,196,140,.55)'); gr.addColorStop(1, 'rgba(214,128,110,.5)'); g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height); g.globalCompositeOperation = 'source-over'; }
      g.drawImage(L, 0, 0);
      g.setTransform(S, 0, 0, S, 0, 0);
    }
    g.globalCompositeOperation = 'lighter';
    for (const z of M.luzes) {
      const r = z.r * (hora === 'noite' ? 0.75 : hora === 'tarde' ? 0.5 : 0.3), gr = g.createRadialGradient(z.x, z.y, 0, z.x, z.y, r), k = hora === 'noite' ? 0.42 : hora === 'tarde' ? 0.25 : 0.12;
      gr.addColorStop(0, `rgba(255,170,70,${k * z.f})`); gr.addColorStop(0.5, `rgba(230,110,40,${k * 0.35 * z.f})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(z.x, z.y, r, 0, TAU); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    if (hora === 'noite') { // estrelinhas de vaga-lume longe do fogo
      const Rn = sorte(M.semente, 'vagalumes');
      for (let k = 0, q = W * H * 0.03; k < q; k++) { const x = Rn.entre(0, W), y = Rn.entre(0, H); if (Math.hypot(x - M.C.x, y - M.C.y) < M.raio + 3) continue; carimbo(x, y, 0.22, '#e8f28a', 0.35); g.fillStyle = 'rgba(250,255,190,.9)'; g.beginPath(); g.arc(x, y, 0.025, 0, TAU); g.fill(); }
    }

    /* --- 9b. acabamento --- */
    if (HQ) acabamento(g, cv);

    /* --- 10. grade --- */
    const gr = +M.o.grade || 0;
    if (gr > 0) {
      g.setTransform(1, 0, 0, 1, 0, 0); g.lineWidth = Math.max(1, S / 70); g.strokeStyle = `rgba(16,12,6,${gr})`;
      g.beginPath();
      for (let i = 1; i < W; i++) { const x = Math.round(i * S) + 0.5; g.moveTo(x, 0); g.lineTo(x, cv.height); }
      for (let j = 1; j < H; j++) { const y = Math.round(j * S) + 0.5; g.moveTo(0, y); g.lineTo(cv.width, y); }
      g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return M.resumo;
  }

  /* sombras frias e luzes quentes, contraste leve e vinheta: o mesmo acabamento do gerador de battlemaps */
  function acabamento(g, cv) {
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    const w = cv.width, h = cv.height, faixa = 256;
    for (let y0 = 0; y0 < h; y0 += faixa) {
      const hh = Math.min(faixa, h - y0), im = g.getImageData(0, y0, w, hh), d = im.data;
      for (let k = 0; k < d.length; k += 4) {
        let r = d[k] / 255, gg = d[k + 1] / 255, b = d[k + 2] / 255;
        const Y = r * 0.3 + gg * 0.59 + b * 0.11, ws = Y < 0.45 ? 1 - Y / 0.45 : 0, wl = Y > 0.5 ? (Y - 0.5) / 0.5 : 0;
        r *= 1 + 0.5 * (ws * -0.08 + wl * 0.06); gg *= 1 + 0.5 * (ws * -0.03); b *= 1 + 0.5 * (ws * 0.08 + wl * -0.08);
        r = (r - 0.5) * 1.06 + 0.5; gg = (gg - 0.5) * 1.06 + 0.5; b = (b - 0.5) * 1.06 + 0.5;
        d[k] = r * 255; d[k + 1] = gg * 255; d[k + 2] = b * 255;
      }
      g.putImageData(im, 0, y0);
    }
    const v = g.createRadialGradient(w / 2, h / 2, Math.hypot(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
    v.addColorStop(0, 'rgba(20,14,8,0)'); v.addColorStop(1, 'rgba(20,14,8,.32)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    g.restore();
  }

  /* ---------- modo com texturas e peças renderizadas ---------- */
  /* o que cada bioma usa no modo realista: texturas do chão e listas de peças renderizadas */
  const GR = ['gra_large_a', 'gra_mid_a', 'gra_tall_a', 'gra_small_a', 'gra_large_c', 'gra_2a', 'gra_2b', 'gra_2c'];
  const GR_S = ['gra_large_a_s', 'gra_mid_a_s', 'gra_tall_a_s', 'gra_small_a_s', 'gra_2a_s', 'gra_2b_s'];
  const FL = [['flo_ca', 'flo_cb', 'flo_cc'], ['flo_da', 'flo_db', 'flo_dc'], ['flo_p1', 'flo_p3', 'flo_p5'], ['flo_sa', 'flo_sb']];
  const FL_D = [['flo_ga', 'flo_gb', 'flo_gc'], ['flo_ua', 'flo_ub']];
  const ER = ['erv_nm', 'erv_ns', 'erv_wa', 'erv_wb'], SAM = ['sam_a', 'sam_b', 'sam_c', 'sam_d'];
  const GAL = ['gal_a', 'gal_b', 'gal_c', 'cas_a', 'cas_b'], MUDAS = ['bro_fa', 'bro_fb', 'bro_pa'];
  const ARB = ['arb_small', 'arb_medium', 'arb_large', 'arb_2a', 'arb_2b', 'arb_3a', 'arb_3b', 'arb_4'];
  const PED = ['ped_a', 'ped_n', 'ped_m1', 'ped_m2', 'ped_m3', 'ped_m4', 'ped_m5', 'ped_m6', 'ped_m7b', 'ped_m8b', 'ped_m9b'];
  const TROPICAL = ['tro_pa', 'tro_pb', 'tro_pc', 'tro_na', 'tro_nb'];
  const ARV = {
    folhosa: ['fol_a', 'fol_b', 'fol_c', 'fol_d'], conifera: ['con_fa', 'con_fb', 'con_fc', 'con_pa', 'con_pb', 'con_pc'],
    palmeira: ['palmeira_a', 'palmeira_b', 'palmeira_c'], cacto: ['cacto_a', 'cacto_b', 'cacto_bola', 'ali_a', 'ali_b'],
    salgueiro: ['fol_a_s', 'fol_b_s', 'fol_c_s', 'fol_d_s'], morta: ['morta_a', 'morta_b'], tropical: ['tro_b', 'tro_c', 'tro_d', 'fol_c'],
    outono: ['a', 'b', 'c', 'd'].flatMap(l => ['o1', 'o2', 'o3'].map(o => `fol_${l}_${o}`)),
  };
  const CHAO = { base: 'grama', base2: 'grama2', manchas: 'musgo', mata: 'mata', terra: 'terra', estrada: 'estrada', margem: 'lama' };
  const DET = { grama: GR, densGrama: 0.34, flores: FL, densFlor: 1, ervas: ER, galhos: GAL, mudas: MUDAS, pedrinha: 'ped_s' };
  const HQ = {
    floresta: {},
    campos: { chao: { base: 'campos-base', base2: 'campos-base2', manchas: 'campos-manchas', mata: 'grama2' }, arb: ['arb_small', 'arb_medium', 'arb_large', 'arb_4'], det: { flores: [FL[1], FL[2], FL_D[0], FL_D[1]], densFlor: 1.4, mudas: [] }, toras: false },
    neve: { chao: { base: 'neve-base', base2: 'neve-base2', manchas: 'neve-mata', mata: 'neve-mata', terra: 'neve-terra', estrada: 'neve-terra', margem: 'neve-base2' },
      arv: { conifera: ARV.conifera.map(n => n + '_n') }, arb: ['arb_small_n', 'arb_medium_n', 'arb_large_n'], ped: ['ped_a_n', 'ped_n_n', 'ped_m1_n', 'ped_m3_n', 'ped_m5_n'],
      det: { grama: GR_S, densGrama: 0.07, flores: [], ervas: [], galhos: ['gal_a_n', 'gal_b_n', 'gal_c_n'], mudas: [], pedrinha: 'ped_s_n' }, juncos: [] },
    deserto: { chao: { base: 'deserto-base', base2: 'deserto-base2', manchas: 'deserto-manchas', mata: 'deserto-manchas', terra: 'deserto-terra', estrada: 'deserto-terra', margem: 'campos-base2', margem2: 'lama' },
      arb: ['des_r0', 'des_r1', 'des_d', 'des_oa', 'des_ob'], ped: ['ped_d0', 'ped_d1', 'ped_d2', 'ped_d3', 'ped_n'], dunas: true, toras: false,
      det: { grama: GR_S, densGrama: 0.1, flores: FL_D, densFlor: 0.25, ervas: ['suc_a', 'suc_b', 'suc_c'], galhos: ['gal_q'], mudas: ['cacto_bola'] }, juncos: SAM },
    pantano: { chao: { base: 'pantano-manchas', base2: 'pantano-base', manchas: 'pantano-base2', terra: 'pantano-lama', estrada: 'pantano-lama', margem: 'pantano-lama' },
      arb: ARB.concat(ER), det: { densGrama: 0.3, flores: [FL[0]], densFlor: 0.3, ervas: ER.concat(['gra_tall_a', 'gra_2a']) }, juncos: ['gra_tall_a', 'gra_2a', 'gra_2b', 'erv_nm'], tora: 'tora_s' },
    selva: { chao: { base: 'selva-base', base2: 'selva-base2', manchas: 'pantano-base2', mata: 'selva-base2' },
      arb: TROPICAL.concat(SAM, ['arb_2a']), det: { grama: SAM.concat(TROPICAL), densGrama: 0.32, flores: [FL[2], FL[3]], densFlor: 0.5, ervas: TROPICAL.concat(ER) } },
    montanha: { chao: { base: 'montanha-base', base2: 'montanha-base2', manchas: 'montanha-manchas', terra: 'montanha-terra', estrada: 'montanha-estrada', margem: 'montanha-manchas' },
      arb: ['arb_small', 'arb_medium', 'arb_4', 'bro_fa', 'bro_fb', 'bro_pa'], ped: PED.concat(['ped_r0', 'ped_d0', 'ped_d1']),
      det: { grama: GR_S.concat(GR), densGrama: 0.2, flores: [FL[0]], densFlor: 0.4, pedrasSoltas: 0.12 } },
    litoral: { chao: { base: 'grama', base2: 'litoral-base2', manchas: 'litoral-manchas', mata: 'grama2', margem: 'deserto-base', margem2: 'litoral-areia2' },
      arb: ['arb_2a', 'arb_3a', 'arb_4', 'gel_a', 'gel_b'], ped: ['ped_c0', 'ped_c1', 'ped_d2', 'ped_a', 'ped_m7b'], praia: ['concha', 'ped_s', 'gel_a'], toras: false,
      det: { flores: FL.concat([FL_D[0]]), densFlor: 0.8, ervas: ['gel_a', 'gel_b'].concat(ER), mudas: [] }, juncos: ['gra_2a', 'gra_2b'] },
    outono: { chao: { base: 'outono-base', base2: 'outono-base2', manchas: 'outono-manchas', mata: 'outono-mata' },
      arb: ['arb_small_o', 'arb_medium_o', 'arb_large_o', 'arb_4'], det: { grama: GR_S, densGrama: 0.25, flores: [], galhos: GAL.concat(GAL) } },
  };
  const hq = b => {
    const h = HQ[b]; if (!h) return null;
    return { chao: Object.assign({}, CHAO, h.chao), arv: Object.assign({}, ARV, h.arv), arb: h.arb || ARB, ped: h.ped || PED, det: Object.assign({}, DET, h.det),
      juncos: h.juncos || SAM, dunas: !!h.dunas, toras: h.toras !== false, tora: h.tora || 'tora', praia: h.praia || null };
  };
  const COMUNS = ['pequena', 'media', 'piramide', 'redonda', 'comando', 'carroca', 'carroca_aberta', 'fogueira', 'fogueira_panela', 'tronco', 'lenha', 'estaca', 'caixote',
    'esteira', 'esteira2', 'esteira3', 'saco', 'barril', 'balde', 'toco', 'machado', 'lirio_a', 'lirio_b'];
  const pecasDo = b => {
    const h = hq(b), d = h.det, l = new Set(COMUNS);
    for (const v of Object.values(h.arv)) v.forEach(n => l.add(n));
    [h.arb, h.ped, h.juncos, d.grama, d.ervas, d.galhos, d.mudas, h.praia || [], d.flores.flat(), [d.pedrinha, h.tora]].forEach(v => v.forEach(n => l.add(n)));
    return l;
  };
  const HQ_BIOMAS = HQ;
  const _rec = {};
  /* duas versões das peças: leve (prévia na tela) e em alta (PNG para baixar) */
  function carregar(bioma, alta, base) {
    if (!HQ_BIOMAS[bioma]) return Promise.resolve(null);
    const chave = bioma + (alta ? ':alta' : ':leve');
    if (_rec[chave]) return _rec[chave];
    base = base || 'img/acampamento/';
    const img = src => new Promise((ok, erro) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => erro(new Error('não carregou ' + src)); i.src = src; });
    const pasta = base + (alta ? 'pecas/' : 'pecas-leve/');
    _rec[chave] = (async () => {
      const meta = await (await fetch(base + 'pecas.json')).json(), tex = {}, spr = {}, h = hq(bioma), quero = pecasDo(bioma);
      await Promise.all([...new Set(Object.values(h.chao))].map(async n => { tex[n] = await img(base + 'chao/' + n + '.webp'); }));
      await Promise.all(Object.entries(meta).filter(([n]) => quero.has(n)).map(async ([n, m]) => {
        const s = Object.assign({ masc: {} }, m); s.p = alta ? m.p : m.pl; s.img = await img(pasta + n + '.webp');
        for (const k of m.masc || []) s.masc[k] = await img(pasta + n + '_' + k + '.webp');
        spr[n] = s;
      }));
      return { bioma, alta: !!alta, ok: true, tex, spr, h };
    })().catch(e => { delete _rec[chave]; throw e; });
    return _rec[chave];
  }
  /* desenha um quadro do atlas, escolhendo a rotação renderizada mais próxima (a luz fica sempre do mesmo lado) */
  function sprite(g, rec, nome, x, y, a, esc = 1, tintas = null) {
    const s = rec.spr[nome]; if (!s) return false;
    const arco = TAU * (s.arco || 1), passo = arco / s.n, i = Math.round((((a % arco) + arco) % arco) / passo) % s.n;
    let img = s.img, sx = (i % s.c) * s.p, sy = Math.floor(i / s.c) * s.p;
    if (tintas) {
      const ch = i + '|' + tintas.lona + '|' + tintas.faixa;
      s.tintas = s.tintas || new Map();
      let c = s.tintas.get(ch);
      if (!c) { c = tingir(s, sx, sy, tintas); s.tintas.set(ch, c); }
      img = c; sx = 0; sy = 0;
    }
    const q = s.q * esc;
    /* terra da cor da peça em volta da base: a peça parece assentada no chão, não colada por cima */
    const pe = peDe(nome);
    if (pe > 0) {
      s.pe = s.pe || new Map();
      let pc = s.pe.get(i);
      if (!pc) { pc = terraPe(s.img, (i % s.c) * s.p, Math.floor(i / s.c) * s.p, s.p); s.pe.set(i, pc); }
      const e = q * 1.1;
      g.globalAlpha = pe; g.drawImage(pc, x - e / 2, y - e / 2, e, e); g.globalAlpha = 1;
    }
    /* sombra suave de contato, embaixo e puxada para baixo-direita (o sol vem de cima-esquerda) */
    const forca = sombraDe(nome);
    if (forca > 0) {
      s.somb = s.somb || new Map();
      let sb = s.somb.get(i);
      if (!sb) { sb = borrada(s.img, (i % s.c) * s.p, Math.floor(i / s.c) * s.p, s.p); s.somb.set(i, sb); }
      const d = q * 0.035;
      g.globalAlpha = forca; g.drawImage(sb, x - q / 2 + d * 1.2, y - q / 2 + d * 0.6, q, q); g.globalAlpha = 1;
    }
    g.drawImage(img, sx, sy, s.p, s.p, x - q / 2, y - q / 2, q, q);
    return true;
  }
  const peDe = n => /^(flo|gra|erv|sam|fol|con|arb|bro|tro|palm|salg|morta|cacto|ali|des_|ped_s|gal|cas|gel|concha|suc)/.test(n) ? 0 : 0.5;
  /* silhueta borrada pintada com a cor média da peça, escurecida (a terra que a peça levanta em volta) */
  function terraPe(img, sx, sy, p) {
    const n = Math.max(8, Math.round(p / 6)), a = document.createElement('canvas'); a.width = a.height = n;
    const x = a.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(img, sx, sy, p, p, 0, 0, n, n);
    const d = x.getImageData(0, 0, n, n).data; let r = 0, gg = 0, b = 0, w = 0;
    for (let k = 0; k < d.length; k += 4) if (d[k + 3] > 200 && d[k] + d[k + 1] + d[k + 2] > 60) { r += d[k]; gg += d[k + 1]; b += d[k + 2]; w++; }
    const cor = w ? [r / w * 0.62, gg / w * 0.62, b / w * 0.62] : [70, 55, 38];
    x.globalCompositeOperation = 'source-in'; x.fillStyle = css(mix(cor, [92, 72, 48], 0.45)); x.fillRect(0, 0, n, n);
    const c = document.createElement('canvas'); c.width = c.height = n * 3; const y = c.getContext('2d');
    y.imageSmoothingEnabled = true; y.imageSmoothingQuality = 'high'; y.filter = 'blur(' + Math.max(1, n * 0.05).toFixed(1) + 'px)';
    y.drawImage(a, n * 0.1, n * 0.1, n * 2.8, n * 2.8);
    return c;
  }
  /* galhos, cascas e mudas ficam rentes ao chão: quase sem sombra de contato */
  const sombraDe = n => /^(flo|gra|erv|sam|suc)_/.test(n) ? 0 : /^(gal|cas|bro)_/.test(n) ? 0.12 : /^(fol|con|arb)_/.test(n) ? 0.22 : /^(ped|toco|tora)/.test(n) ? 0.5 : 0.38;
  /* silhueta preta borrada: reduz muito e amplia de novo (funciona em todo navegador, sem ctx.filter) */
  function borrada(img, sx, sy, p) {
    const n = Math.max(8, Math.round(p / 7)), a = document.createElement('canvas'); a.width = a.height = n;
    const x = a.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(img, sx, sy, p, p, 0, 0, n, n); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0c0a06'; x.fillRect(0, 0, n, n);
    const b = document.createElement('canvas'); b.width = b.height = n * 3; const y = b.getContext('2d');
    y.imageSmoothingEnabled = true; y.imageSmoothingQuality = 'high'; y.drawImage(a, 0, 0, n * 3, n * 3);
    return b;
  }
  /* flores, matinhos, galhos e mudas espalhados pelo chão */
  function detalhesHQ(g, M, rec) {
    const { N } = M, R = sorte(M.semente, 'detalhes'), D = rec.h.det, um = l => l.length ? R.um(l) : null;
    const GR = D.grama, FL = D.flores, ER = D.ervas, praia = rec.h.praia, ML = M.margemLarg || 1;
    /* grade para achar a árvore mais perto */
    const C = 4, grade = new Map(), k = (i, j) => i * 4096 + j;
    for (const a of M.arvores) { const c = k(Math.floor(a.x / C), Math.floor(a.y / C)); if (!grade.has(c)) grade.set(c, []); grade.get(c).push(a); }
    const perto = (x, y) => { let m = 1e9; const i0 = Math.floor(x / C), j0 = Math.floor(y / C); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) for (const a of grade.get(k(i, j)) || []) m = Math.min(m, Math.hypot(a.x - x, a.y - y) / a.r); return m; };
    const lista = [];
    for (const m of M.miudos) {
      if (m.p > 0.3) { if (m.v < 0.12) lista.push([D.pedrinha, m.x, m.y, m.v * 50, 0.5 + m.s * 0.4]); continue; }
      if (praia && M.temAgua && M.distAgua(m.x, m.y) < ML) { if (m.v < 0.1) lista.push([praia[Math.floor(m.v * 997) % praia.length], m.x, m.y, m.v * 90, 0.8 + m.s * 0.4]); continue; }
      const fl = N.fbm(m.x * 0.16 + 31, m.y * 0.16 - 7, 2), d = perto(m.x, m.y), lim = 0.55 - (D.densFlor - 1) * 0.06;
      if (FL.length && fl > lim && m.v < Math.min(0.4 * Math.min(1.5, D.densFlor), (fl - lim) * 2.2 * D.densFlor)) {
        const esp = FL[Math.floor(N.fbm(m.x * 0.05 + 70, m.y * 0.05 + 70, 2) * 7) % FL.length];
        lista.push([esp[Math.floor(m.v * 997) % esp.length], m.x, m.y, 0, m.s * 1.2]);
      } else if (d < 2 && m.v < 0.3) { const n = m.v < 0.02 ? um(D.mudas) : m.v < 0.06 ? um(D.galhos) : um(ER); if (n) lista.push([n, m.x, m.y, m.v * 80, m.s]); }
      else if (D.pedrasSoltas && m.v > 1 - D.pedrasSoltas) lista.push([D.pedrinha, m.x, m.y, m.v * 50, 0.6 + m.s * 0.6]);
      else if (m.v < D.densGrama - m.p) lista.push([GR[Math.floor(m.v * 9973) % GR.length], m.x, m.y, 0, m.s * (1 - m.p)]);
    }
    /* galhos caídos debaixo das árvores */
    for (const a of M.arvores) if (D.galhos.length && R() < 0.3) { const an = R.entre(0, TAU), dd = R.entre(0.6, 1.3) * a.r; lista.push([R.um(D.galhos), a.x + Math.cos(an) * dd, a.y + Math.sin(an) * dd, R.entre(0, TAU), R.entre(0.8, 1.2)]); }
    lista.sort((a, b) => a[2] - b[2]);
    for (const [n, x, y, a, e] of lista) sprite(g, rec, n, x, y, a, e);
  }
  /* sujeira de acampamento: galhos, lascas e pedrinhas em volta das tendas, da fogueira e na beira da estrada */
  function detritosHQ(g, M, rec) {
    const R = sorte(M.semente, 'detritos'), D = rec.h.det, gal = D.galhos || [], ped = D.pedrinha, l = [];
    const solta = (x, y, raio, q) => {
      for (let k = 0; k < q; k++) {
        const a = R.entre(0, TAU), d = raio * Math.sqrt(R.entre(0.55, 1.25)), px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
        if (px < 0.3 || py < 0.3 || px > M.W - 0.3 || py > M.H - 0.3) continue;
        if (M.temAgua && M.distAgua && M.distAgua(px, py) < 0.4) continue;
        if (gal.length && R() < 0.18) l.push([R.um(gal), px, py, R.entre(0, TAU), R.entre(0.3, 0.5)]);
        else if (ped) l.push([ped, px, py, R.entre(0, TAU), R.entre(0.25, 0.5)]);
      }
    };
    for (const t of M.tendas) solta(t.x, t.y, (t.rr || 2) * 0.95 + 0.3, R.int(3, 6));
    for (const f of M.fogueiras) solta(f.x, f.y, f.grande ? 2.4 : 1.8, R.int(4, 8));
    for (const c of M.carrocas) solta(c.x, c.y, 1.6, R.int(2, 4));
    l.sort((a, b) => a[2] - b[2]);
    for (const [n, x, y, a, e] of l) sprite(g, rec, n, x, y, a, e);
  }
  /* o pano foi renderizado branco: aqui ele ganha a cor da lona e das faixas, mantendo luz, sombra e dobras */
  function tingir(s, sx, sy, tintas) {
    const p = s.p, c = document.createElement('canvas'); c.width = c.height = p; const x = c.getContext('2d');
    x.drawImage(s.img, sx, sy, p, p, 0, 0, p, p);
    const m = document.createElement('canvas'); m.width = m.height = p; const y = m.getContext('2d');
    for (const k of ['lona', 'faixa']) {
      if (!tintas[k] || !s.masc[k]) continue;
      y.globalCompositeOperation = 'source-over'; y.clearRect(0, 0, p, p); y.drawImage(s.masc[k], sx, sy, p, p, 0, 0, p, p);
      y.globalCompositeOperation = 'source-in'; y.fillStyle = tintas[k]; y.fillRect(0, 0, p, p);
      x.globalCompositeOperation = 'multiply'; x.drawImage(m, 0, 0);
    }
    x.globalCompositeOperation = 'destination-in'; x.drawImage(s.img, sx, sy, p, p, 0, 0, p, p);
    return c;
  }
  function chama(g, f) {
    const r = f.r * (f.grande && !f.panela ? 1.3 : 1);
    g.save(); g.globalCompositeOperation = 'lighter';
    const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 0.75);
    gr.addColorStop(0, 'rgba(255,200,110,.5)'); gr.addColorStop(0.5, 'rgba(255,120,40,.18)'); gr.addColorStop(1, 'rgba(255,80,20,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, r * 0.75, 0, TAU); g.fill();
    g.restore();
  }
  /* chão feito de fotos de textura, em camadas, cada uma com sua máscara */
  function chaoHQ(g, cv, S, M, rec) {
    const { W, H, N } = M, G = 12, gw = W * G, gh = H * G, sm = suave, T = rec.h.chao;
    const nova = () => { const c = document.createElement('canvas'); c.width = gw; c.height = gh; return c; };
    const masc = fn => {
      const c = nova(), x = c.getContext('2d'), im = x.createImageData(gw, gh), d = im.data;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const o = (j * gw + i) * 4; d[o] = d[o + 1] = d[o + 2] = 255; d[o + 3] = clamp(fn((i + 0.5) / G, (j + 0.5) / G), 0, 1) * 255; }
      x.putImageData(im, 0, 0); return c;
    };
    const quebra = (c, esc, a, b) => { const x = c.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.drawImage(masc((px, py) => sm(a, b, N.fbm(px * esc + 9.3, py * esc - 4.1, 3))), 0, 0); return c; };
    const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; const t = tmp.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    const camada = (nome, tile, mascara, rot = 0, ox = 0, oy = 0, alfa = 1) => {
      const img = rec.tex[nome]; if (!img) return;
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height);
      const p = t.createPattern(img, 'repeat'); p.setTransform(new DOMMatrix().translate(ox * S, oy * S).rotate(rot).scale(tile * S / img.width));
      t.fillStyle = p; t.fillRect(0, 0, tmp.width, tmp.height);
      if (mascara) { t.globalCompositeOperation = 'destination-in'; t.imageSmoothingEnabled = true; t.imageSmoothingQuality = 'high'; t.drawImage(mascara, 0, 0, tmp.width, tmp.height); }
      g.globalAlpha = alfa; g.drawImage(tmp, 0, 0); g.globalAlpha = 1;
    };
    camada(T.base, 3.3, null);
    camada(T.base, 4.7, masc((x, y) => sm(0.44, 0.6, N.fbm(x * 0.12 + 3, y * 0.12 - 8, 3))), 37, 1.3, 0.7);
    camada(T.base2, 6.5, masc((x, y) => sm(0.5, 0.64, N.fbm(x * 0.07 + 50, y * 0.07 + 20, 4)) * 0.85));
    camada(T.manchas, 12, masc((x, y) => sm(0.57, 0.7, N.fbm(x * 0.05 - 40, y * 0.05 + 70, 4)) * 0.7));
    /* chão de mata perto das árvores */
    const mata = nova(), mx = mata.getContext('2d');
    for (const a of M.arvores) {
      const r = a.r * 1.8 * G, gr = mx.createRadialGradient(a.x * G, a.y * G, 0, a.x * G, a.y * G, r);
      gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.55, 'rgba(255,255,255,.5)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      mx.fillStyle = gr; mx.beginPath(); mx.arc(a.x * G, a.y * G, r, 0, TAU); mx.fill();
    }
    camada(T.mata, 4.2, quebra(mata, 0.45, 0.3, 0.6));
    /* terra pisada em volta das tendas e fogueiras */
    camada(T.terra, 3.6, masc((x, y) => { const T = M.pisoteado(x, y); if (T <= 0.01) return 0; return 0.85 * sm(0.36, 0.72, T * (0.7 + 0.9 * (N.fbm(x * 0.6 - 11, y * 0.6 + 5, 3) - 0.42)) + (N.fbm(x * 1.7, y * 1.7, 2) - 0.5) * 0.3); }));
    /* estrada e trilhas */
    const est = nova(), ex = est.getContext('2d'), ponto = document.createElement('canvas'); ponto.width = ponto.height = 64;
    { const p = ponto.getContext('2d'), gr = p.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); p.fillStyle = gr; p.fillRect(0, 0, 64, 64); }
    const risca = (pts, r, al) => { ex.globalAlpha = al; for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (r * 0.3))); for (let k = 0; k < n; k++) { const q = k / n; ex.drawImage(ponto, (x0 + (x1 - x0) * q - r) * G, (y0 + (y1 - y0) * q - r) * G, 2 * r * G, 2 * r * G); } } ex.globalAlpha = 1; };
    risca(M.estrada, 1.2, 0.35);
    for (const tr of M.trilhas) { const pts = []; for (let k = 0; k <= 10; k++) pts.push(curva(tr, k / 10)); risca(pts, 0.5, 0.12); }
    camada(T.estrada, 4.4, quebra(est, 0.8, 0.22, 0.5));
    const borda = (k, f) => masc((x, y) => { const d = M.distAgua(x, y), L = M.margemLarg * k * (0.8 + 0.6 * N.fbm(x * 0.3, y * 0.3, 2)); return d < L ? sm(0, 1, (1 - d / L) * f) * (0.8 + 0.5 * (N.fbm(x * 1.2, y * 1.2, 2) - 0.5)) : 0; });
    if (M.temAgua) { camada(T.margem, 3.2, borda(M.tipoAgua === 'mar' ? 1.7 : 1, M.tipoAgua === 'mar' ? 3 : 1)); if (T.margem2) camada(T.margem2, 3, borda(M.tipoAgua === 'mar' ? 0.35 : 0.45, 2)); }
    /* dunas: faixas largas de luz e sombra na areia */
    if (rec.h.dunas) for (const [cor, a, b, al] of [['#fff3dc', 0.62, 0.95, 0.16], ['#5a3a18', 0.05, 0.38, 0.16]]) {
      const dm = masc((x, y) => { const v = 0.5 + 0.5 * Math.sin((x * 0.42 + y * 0.18) + N.fbm(x * 0.05, y * 0.05, 3) * 9); return v > a && v < b ? Math.sin(Math.PI * (v - a) / (b - a)) : 0; });
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height); t.fillStyle = cor; t.fillRect(0, 0, tmp.width, tmp.height);
      t.globalCompositeOperation = 'destination-in'; t.drawImage(dm, 0, 0, tmp.width, tmp.height); g.globalAlpha = al; g.drawImage(tmp, 0, 0); g.globalAlpha = 1;
    }
    /* luz e sombra largas, para o chão não ficar uniforme */
    const luz = masc((x, y) => (N.fbm(x * 0.06 + 7, y * 0.06 + 7, 3) - 0.5) * 1.6 + 0.5);
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height); t.fillStyle = '#000'; t.fillRect(0, 0, tmp.width, tmp.height);
    t.globalCompositeOperation = 'destination-in'; t.drawImage(luz, 0, 0, tmp.width, tmp.height);
    g.globalAlpha = 0.22; g.drawImage(tmp, 0, 0); g.globalAlpha = 1;
    /* água: leito de lama, por cima a água mais funda no meio, reflexo do céu e espuma na beira */
    if (!M.temAgua) return;
    const [fundoC, rasoC, espuma] = M.B.cores.agua, gelo = M.B.gelo;
    /* a borda da água vem do contorno (vetor, com antisserrilhado), não da grade de distâncias: senão sai em degraus */
    const recorta = c => {
      const x = c.getContext('2d'); x.save(); x.globalCompositeOperation = 'destination-in'; x.setTransform(G, 0, 0, G, 0, 0);
      x.beginPath(); for (const a of M.agua) { a.pol.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.closePath(); }
      x.fillStyle = '#fff'; x.fill(); x.restore(); return c;
    };
    const prof = recorta(masc((x, y) => (gelo ? 0.8 : 0.42 + 0.55 * sm(0, 1.4, M.fundo(x, y)))));
    const so = recorta(masc(() => 1));
    camada(T.margem2 || T.margem, 2.6, so);
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height);
    const grd = t.createLinearGradient(0, 0, tmp.width * 0.4, tmp.height);
    grd.addColorStop(0, css(mix(fundoC, '#0c1a1c', 0.25))); grd.addColorStop(1, css(mix(fundoC, rasoC, 0.3)));
    t.fillStyle = grd; t.fillRect(0, 0, tmp.width, tmp.height);
    t.globalCompositeOperation = 'destination-in'; t.drawImage(prof, 0, 0, tmp.width, tmp.height);
    g.drawImage(tmp, 0, 0);
    /* reflexos largos do céu */
    t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, tmp.width, tmp.height); t.fillStyle = '#e8f4f6'; t.fillRect(0, 0, tmp.width, tmp.height);
    t.globalCompositeOperation = 'destination-in'; t.drawImage(recorta(masc((x, y) => sm(0.58, 0.85, N.fbm(x * 0.09 + 3, y * 0.09 + 1, 4)) * 0.5)), 0, 0, tmp.width, tmp.height);
    g.globalAlpha = 0.22; g.drawImage(tmp, 0, 0); g.globalAlpha = 1;
    g.setTransform(S, 0, 0, S, 0, 0);
    const R = sorte(M.semente, 'agua-hq');
    g.lineCap = 'round';
    if (!gelo) for (const a of M.agua) {
      g.save(); g.beginPath(); a.pol.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath(); g.clip();
      for (let k = 0, q = W * H * 0.5; k < q; k++) {
        const x = R.entre(0, W), y = R.entre(0, H);
        if (M.distAgua(x, y) > 0 || M.fundo(x, y) < 0.2) continue;
        let ang = 0;
        if (a.meio) { let md = 1e9, mi = 0; for (let i = 0; i < a.meio.length; i += 3) { const dd = Math.hypot(a.meio[i][0] - x, a.meio[i][1] - y); if (dd < md) { md = dd; mi = i; } } const p0 = a.meio[Math.max(0, mi - 1)], p1 = a.meio[Math.min(a.meio.length - 1, mi + 1)]; ang = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]); }
        else if (a.costa) ang = a.lado % 2 ? Math.PI / 2 : 0; else ang = R.entre(-0.4, 0.4);
        const l = R.entre(0.2, 0.6); g.strokeStyle = `rgba(235,248,250,${R.entre(0.05, 0.16)})`; g.lineWidth = R.entre(0.025, 0.05);
        g.beginPath(); g.moveTo(x - Math.cos(ang) * l, y - Math.sin(ang) * l); g.quadraticCurveTo(x + Math.sin(ang) * 0.05, y - Math.cos(ang) * 0.05, x + Math.cos(ang) * l, y + Math.sin(ang) * l); g.stroke();
      }
      g.restore();
      g.beginPath(); a.pol.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
      g.strokeStyle = css(espuma, 0.12); g.lineWidth = 0.22; g.stroke();
      g.strokeStyle = css(espuma, 0.35); g.lineWidth = 0.05; g.stroke();
    }
    /* gelo: borda nítida, com a neve um pouco escura por fora e uma linha clara de gelo por dentro */
    if (gelo) for (const a of M.agua) {
      g.beginPath(); a.pol.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
      g.strokeStyle = 'rgba(60,80,100,.18)'; g.lineWidth = 0.16; g.stroke();
      g.strokeStyle = 'rgba(245,250,255,.7)'; g.lineWidth = 0.05; g.stroke();
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---------- chão em baixa resolução, depois esticado com suavidade ---------- */
  function pintarChao(M) {
    const { W, H, B, N, G } = M, gw = W * G, gh = H * G;
    const c = document.createElement('canvas'); c.width = gw; c.height = gh;
    const x = c.getContext('2d'), im = x.createImageData(gw, gh), d = im.data;
    const P = B.chao.map(rgb), seco = rgb(B.seco), terra = rgb(B.terra), terraC = rgb(B.terraClara), margem = rgb(B.margem), molhado = mix(B.margem, '#2a2a20', 0.35);
    const ML = M.margemLarg, praia = M.tipoAgua === 'mar' || M.tipoAgua === 'oasis';
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const wx = (i + 0.5) / G, wy = (j + 0.5) / G;
      const a = N.fbm(wx * 0.085, wy * 0.085, 4), b = N.fbm(wx * 0.42 + 40, wy * 0.42 + 40, 3);
      const t = clamp((a * 0.72 + b * 0.28 - 0.3) * 2.5, 0, 0.999), k = t * (P.length - 1), i0 = Math.floor(k);
      let c0 = mix(P[i0], P[i0 + 1] || P[i0], k - i0);
      const s = N.fbm(wx * 0.18 + 90, wy * 0.18 - 30, 3);
      if (s > 0.56) c0 = mix(c0, seco, Math.min(1, (s - 0.56) * 5) * 0.5);
      if (M.temAgua) {
        const dw = M.distAgua(wx, wy), lar = ML * (0.75 + 0.5 * b);
        if (dw < lar) { const m = 1 - dw / lar, q = m * m * (3 - 2 * m); c0 = mix(c0, margem, q * (praia ? 0.95 : 0.8)); if (!praia || dw < 0.5) c0 = mix(c0, molhado, Math.max(0, 1 - dw / 0.5) * 0.45); }
      }
      const T = M.T[j * gw + i];
      if (T > 0) { const q = clamp(T * (0.6 + 0.9 * (N.fbm(wx * 0.6 - 11, wy * 0.6 + 5, 3) - 0.42)), 0, 0.92); c0 = mix(c0, mix(terra, terraC, b), q); }
      const o = (j * gw + i) * 4; d[o] = c0[0]; d[o + 1] = c0[1]; d[o + 2] = c0[2]; d[o + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return c;
  }
  function grao(semente) {
    const c = document.createElement('canvas'); c.width = c.height = 192; const x = c.getContext('2d'), im = x.createImageData(192, 192), r = mulberry(hashStr(semente + 'grao'));
    for (let i = 0; i < im.data.length; i += 4) { const v = 128 + (r() - 0.5) * 120; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }

  /* ---------- água ---------- */
  function aguaDesenho(g, a, M, R, caminho, pincel) {
    const B = M.B, [fundo, raso, espuma] = B.cores.agua, gelo = B.gelo;
    /* margem molhada */
    caminho(a.pol); g.strokeStyle = tom(B.margem, -0.35, 0.18);
    for (const lw of [1.1, 0.7, 0.4]) { g.lineWidth = lw; g.stroke(); }
    g.save(); caminho(a.pol); g.clip();
    g.fillStyle = fundo; g.fillRect(-5, -5, M.W + 10, M.H + 10);
    /* raso perto da borda, fundo no meio */
    caminho(a.pol); g.strokeStyle = css(mix(raso, fundo, 0.2), 0.4);
    for (const lw of a.tipo === 'mar' ? [4.5, 3, 1.8, 1] : [2.2, 1.4, 0.8]) { g.lineWidth = lw; g.stroke(); }
    g.strokeStyle = css(raso, 0.5); g.lineWidth = 0.45; g.stroke();
    if (gelo) {
      g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 0.03;
      for (let k = 0; k < 40; k++) {
        let x = R.entre(0, M.W), y = R.entre(0, M.H); if (M.distAgua(x, y) > 0) continue;
        g.beginPath(); g.moveTo(x, y);
        for (let s = 0; s < 4; s++) { x += R.entre(-0.9, 0.9); y += R.entre(-0.9, 0.9); g.lineTo(x, y); }
        g.stroke();
      }
      for (let k = 0; k < 30; k++) { const x = R.entre(0, M.W), y = R.entre(0, M.H); if (M.distAgua(x, y) > 0) continue; g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(x, y, R.entre(0.5, 1.6), R.entre(0.2, 0.5), R.entre(0, 3), 0, TAU); g.fill(); }
    } else {
      /* reflexos e correnteza */
      g.lineWidth = 0.05;
      for (let k = 0, q = M.W * M.H * 0.6; k < q; k++) {
        const x = R.entre(0, M.W), y = R.entre(0, M.H), dt = M.fundo(x, y);
        if (M.distAgua(x, y) > 0 || dt < 0.25) continue;
        let ang = 0;
        if (a.meio) { let md = 1e9, mi = 0; for (let i = 0; i < a.meio.length; i += 3) { const dd = Math.hypot(a.meio[i][0] - x, a.meio[i][1] - y); if (dd < md) { md = dd; mi = i; } } const p = a.meio[Math.max(0, mi - 1)], q2 = a.meio[Math.min(a.meio.length - 1, mi + 1)]; ang = Math.atan2(q2[1] - p[1], q2[0] - p[0]); }
        else if (a.costa) ang = a.lado % 2 ? Math.PI / 2 : 0;
        else ang = R.entre(-0.4, 0.4);
        const l = R.entre(0.25, 0.7);
        g.strokeStyle = css(espuma, R.entre(0.12, 0.3));
        g.beginPath(); g.moveTo(x - Math.cos(ang) * l, y - Math.sin(ang) * l); g.quadraticCurveTo(x + Math.sin(ang) * 0.06, y - Math.cos(ang) * 0.06, x + Math.cos(ang) * l, y + Math.sin(ang) * l); g.stroke();
      }
      if (a.costa) {
        /* ondas paralelas à praia */
        for (let k = 1; k <= 4; k++) {
          const off = k * 0.75, dir = a.lado === 0 ? [0, -1] : a.lado === 2 ? [0, 1] : a.lado === 1 ? [1, 0] : [-1, 0];
          g.strokeStyle = css(espuma, 0.32 / k); g.lineWidth = 0.08; g.setLineDash([R.entre(0.8, 2), R.entre(0.4, 1.2)]);
          g.beginPath(); a.costa.forEach((p, i) => { const x = p[0] + dir[0] * off + Math.sin(i * 0.7 + k) * 0.12, y = p[1] + dir[1] * off + Math.cos(i * 0.6 + k) * 0.12; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
          g.setLineDash([]);
        }
      }
    }
    g.restore();
    /* espuma na borda */
    caminho(a.pol); g.strokeStyle = css(espuma, gelo ? 0.7 : 0.55); g.lineWidth = gelo ? 0.08 : 0.06; g.stroke();
    if (!gelo) { g.setLineDash([0.5, 0.35]); g.strokeStyle = css(espuma, 0.3); g.lineWidth = 0.05; g.save(); g.translate(0.08, 0.08); caminho(a.pol); g.stroke(); g.restore(); g.setLineDash([]); }
  }

  /* ---------- pedras, tocos ---------- */
  function pedra(g, p, B) {
    const r = mulberry(p.s + 7), n = 7 + Math.floor(r() * 4), pts = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.4, k = p.r * (0.72 + r() * 0.3); pts.push([p.x + Math.cos(a) * k, p.y + Math.sin(a) * k * 0.9]); }
    const base = B.gelo ? '#8d949c' : B.tufo === 'duna' ? '#a08566' : r() < 0.5 ? '#86827a' : '#77716a';
    g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
    g.fillStyle = tom(base, -0.15); g.fill();
    g.save(); g.clip();
    g.fillStyle = tom(base, 0.12); g.beginPath(); g.ellipse(p.x - p.r * 0.18, p.y - p.r * 0.2, p.r * 0.7, p.r * 0.6, 0.3, 0, TAU); g.fill();
    g.fillStyle = tom(base, 0.32); g.beginPath(); g.ellipse(p.x - p.r * 0.3, p.y - p.r * 0.35, p.r * 0.32, p.r * 0.22, 0.5, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(30,25,20,.35)'; g.lineWidth = Math.max(0.02, p.r * 0.05);
    g.beginPath(); g.moveTo(p.x - p.r * 0.1, p.y - p.r * 0.1); g.lineTo(p.x + p.r * 0.3, p.y + p.r * 0.25); g.lineTo(p.x + p.r * 0.2, p.y + p.r * 0.6); g.stroke();
    if (B.gelo) { g.fillStyle = 'rgba(250,252,255,.85)'; g.beginPath(); g.ellipse(p.x - p.r * 0.2, p.y - p.r * 0.3, p.r * 0.55, p.r * 0.35, 0.2, 0, TAU); g.fill(); }
    if (B.tufo === 'grama' && r() < 0.5) { g.fillStyle = 'rgba(90,120,50,.45)'; g.beginPath(); g.ellipse(p.x + p.r * 0.3, p.y + p.r * 0.35, p.r * 0.35, p.r * 0.2, 0.5, 0, TAU); g.fill(); }
    g.restore();
    g.beginPath(); pts.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
    g.strokeStyle = 'rgba(28,24,20,.7)'; g.lineWidth = Math.max(0.025, p.r * 0.06); g.stroke();
  }
  function toco(g, t) {
    g.fillStyle = '#4e3823'; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.fill();
    g.fillStyle = '#c9a979'; g.beginPath(); g.arc(t.x, t.y, t.r * 0.8, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(110,75,40,.6)'; g.lineWidth = 0.02;
    for (let k = 1; k < 4; k++) { g.beginPath(); g.arc(t.x + 0.02, t.y + 0.01, t.r * 0.2 * k, 0, TAU); g.stroke(); }
    g.strokeStyle = 'rgba(40,25,10,.8)'; g.lineWidth = 0.035; g.beginPath(); g.arc(t.x, t.y, t.r, 0, TAU); g.stroke();
    if (t.machado) {
      g.save(); g.translate(t.x, t.y); g.rotate(0.6);
      g.strokeStyle = '#7a5530'; g.lineWidth = 0.07; g.beginPath(); g.moveTo(-0.1, 0); g.lineTo(0.75, 0); g.stroke();
      g.fillStyle = '#9aa0a6'; g.beginPath(); g.moveTo(-0.12, -0.05); g.lineTo(-0.02, -0.2); g.lineTo(0.12, -0.2); g.lineTo(0.1, 0.04); g.closePath(); g.fill();
      g.restore();
    }
  }

  /* ---------- fogueira ---------- */
  function fogueira(g, f, R, parte) {
    const r = f.r;
    if (parte === 'base') {
      const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 2.4);
      gr.addColorStop(0, 'rgba(30,22,16,.85)'); gr.addColorStop(0.5, 'rgba(55,45,38,.55)'); gr.addColorStop(1, 'rgba(70,60,50,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, r * 2.4, 0, TAU); g.fill();
      return;
    }
    const n = f.grande ? 12 : 9, rnd = mulberry(Math.floor(f.x * 100 + f.y * 7));
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r, s = r * (0.24 + rnd() * 0.08);
      g.fillStyle = 'rgba(10,8,4,.35)'; g.beginPath(); g.ellipse(x + 0.04, y + 0.05, s, s * 0.85, a, 0, TAU); g.fill();
      g.fillStyle = tom('#7f7a72', rnd() * 0.3 - 0.15); g.beginPath(); g.ellipse(x, y, s, s * 0.85, a, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,255,255,.18)'; g.beginPath(); g.ellipse(x - s * 0.25, y - s * 0.3, s * 0.45, s * 0.3, a, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(25,20,15,.6)'; g.lineWidth = 0.02; g.beginPath(); g.ellipse(x, y, s, s * 0.85, a, 0, TAU); g.stroke();
    }
    g.fillStyle = '#2a2420'; g.beginPath(); g.arc(f.x, f.y, r * 0.78, 0, TAU); g.fill();
    for (let k = 0; k < 4; k++) {
      const a = k * 0.8 + rnd(); g.save(); g.translate(f.x, f.y); g.rotate(a);
      g.fillStyle = '#5a3a22'; g.fillRect(-r * 0.75, -r * 0.09, r * 1.5, r * 0.18);
      g.fillStyle = '#1a1410'; g.fillRect(-r * 0.2, -r * 0.09, r * 0.4, r * 0.18);
      g.restore();
    }
    const gr = g.createRadialGradient(f.x, f.y, 0, f.x, f.y, r * 0.75);
    gr.addColorStop(0, 'rgba(255,240,170,1)'); gr.addColorStop(0.35, 'rgba(255,170,60,.95)'); gr.addColorStop(0.75, 'rgba(210,70,20,.55)'); gr.addColorStop(1, 'rgba(120,30,10,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(f.x, f.y, r * 0.75, 0, TAU); g.fill();
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU + rnd(), l = r * (0.35 + rnd() * 0.3);
      g.fillStyle = k % 2 ? 'rgba(255,214,110,.8)' : 'rgba(255,130,40,.7)';
      g.beginPath(); g.moveTo(f.x + Math.cos(a - 0.4) * r * 0.12, f.y + Math.sin(a - 0.4) * r * 0.12);
      g.quadraticCurveTo(f.x + Math.cos(a) * l * 0.6, f.y + Math.sin(a) * l * 0.6, f.x + Math.cos(a) * l, f.y + Math.sin(a) * l);
      g.quadraticCurveTo(f.x + Math.cos(a + 0.2) * l * 0.5, f.y + Math.sin(a + 0.2) * l * 0.5, f.x + Math.cos(a + 0.4) * r * 0.12, f.y + Math.sin(a + 0.4) * r * 0.12); g.fill();
    }
    if (f.panela) {
      g.strokeStyle = '#2b2520'; g.lineWidth = 0.05;
      for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + 0.5; g.beginPath(); g.moveTo(f.x, f.y); g.lineTo(f.x + Math.cos(a) * r * 1.35, f.y + Math.sin(a) * r * 1.35); g.stroke(); }
      g.fillStyle = 'rgba(10,8,4,.4)'; g.beginPath(); g.arc(f.x + 0.06, f.y + 0.08, r * 0.3, 0, TAU); g.fill();
      g.fillStyle = '#23201d'; g.beginPath(); g.arc(f.x, f.y, r * 0.28, 0, TAU); g.fill();
      g.fillStyle = '#7d5a3a'; g.beginPath(); g.arc(f.x, f.y, r * 0.2, 0, TAU); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 0.025; g.beginPath(); g.arc(f.x, f.y, r * 0.26, 3.6, 4.8); g.stroke();
    }
  }

  /* ---------- coisas pequenas ---------- */
  function coisa(g, p, R) {
    g.save(); g.translate(p.x, p.y); g.rotate(p.a);
    const sombraRet = (w, h) => { g.save(); g.rotate(-p.a); g.translate(0.09, 0.12); g.rotate(p.a); g.fillStyle = 'rgba(10,8,4,.3)'; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); };
    const contorno = 'rgba(35,24,14,.85)';
    if (p.tipo === 'tronco') {
      const l = p.comp, w = 0.42;
      sombraRet(l, w);
      g.fillStyle = '#6a4a2c'; g.beginPath(); g.roundRect(-l / 2, -w / 2, l, w, w / 2); g.fill();
      g.strokeStyle = 'rgba(40,25,12,.55)'; g.lineWidth = 0.02;
      for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(-l / 2 + 0.15 + k * l / 5, -w / 2 + 0.06); g.lineTo(-l / 2 + 0.35 + k * l / 5, -w / 2 + 0.12); g.stroke(); }
      g.fillStyle = 'rgba(255,230,190,.16)'; g.fillRect(-l / 2 + 0.1, -w / 2 + 0.05, l - 0.2, 0.1);
      g.fillStyle = '#b8935f'; g.beginPath(); g.ellipse(l / 2 - 0.05, 0, 0.07, w / 2 - 0.02, 0, 0, TAU); g.fill();
      g.strokeStyle = contorno; g.lineWidth = 0.03; g.beginPath(); g.roundRect(-l / 2, -w / 2, l, w, w / 2); g.stroke();
    } else if (p.tipo === 'lenha') {
      for (let k = 0; k < 7; k++) {
        const y = -0.45 + (k % 4) * 0.27 + (k > 3 ? 0.13 : 0), z = k > 3 ? -0.05 : 0;
        g.fillStyle = 'rgba(10,8,4,.25)'; g.fillRect(-0.55 + 0.06, y + 0.06 + z, 1.1, 0.24);
        g.fillStyle = k > 3 ? '#7a5634' : '#654428'; g.beginPath(); g.roundRect(-0.55, y + z, 1.1, 0.24, 0.1); g.fill();
        g.fillStyle = '#c9a26c'; g.beginPath(); g.ellipse(0.53, y + z + 0.12, 0.05, 0.1, 0, 0, TAU); g.fill();
        g.strokeStyle = contorno; g.lineWidth = 0.02; g.beginPath(); g.roundRect(-0.55, y + z, 1.1, 0.24, 0.1); g.stroke();
      }
    } else if (p.tipo === 'caixote') {
      const s = 0.62; sombraRet(s, s);
      g.fillStyle = '#9a7246'; g.fillRect(-s / 2, -s / 2, s, s);
      g.strokeStyle = 'rgba(60,40,20,.55)'; g.lineWidth = 0.02;
      for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo(-s / 2, -s / 2 + k * s / 4); g.lineTo(s / 2, -s / 2 + k * s / 4); g.stroke(); }
      g.strokeStyle = '#6e4e2c'; g.lineWidth = 0.06; g.strokeRect(-s / 2 + 0.03, -s / 2 + 0.03, s - 0.06, s - 0.06);
      g.beginPath(); g.moveTo(-s / 2 + 0.05, -s / 2 + 0.05); g.lineTo(s / 2 - 0.05, s / 2 - 0.05); g.stroke();
      g.strokeStyle = contorno; g.lineWidth = 0.025; g.strokeRect(-s / 2, -s / 2, s, s);
    } else if (p.tipo === 'barril') {
      const r = 0.29;
      g.fillStyle = 'rgba(10,8,4,.3)'; g.beginPath(); g.arc(0.08, 0.1, r, 0, TAU); g.fill();
      g.fillStyle = '#7d5a36'; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill();
      g.strokeStyle = '#3e3a36'; g.lineWidth = 0.05; g.beginPath(); g.arc(0, 0, r - 0.03, 0, TAU); g.stroke();
      g.strokeStyle = 'rgba(50,30,15,.55)'; g.lineWidth = 0.018;
      for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(k * 0.09, -Math.sqrt(Math.max(0, (r - 0.05) ** 2 - (k * 0.09) ** 2))); g.lineTo(k * 0.09, Math.sqrt(Math.max(0, (r - 0.05) ** 2 - (k * 0.09) ** 2))); g.stroke(); }
      g.fillStyle = 'rgba(255,235,200,.15)'; g.beginPath(); g.arc(-0.07, -0.08, r * 0.5, 0, TAU); g.fill();
    } else if (p.tipo === 'saco') {
      g.fillStyle = 'rgba(10,8,4,.28)'; g.beginPath(); g.ellipse(0.08, 0.1, 0.3, 0.24, 0, 0, TAU); g.fill();
      g.fillStyle = '#b9a27a'; g.beginPath(); g.ellipse(0, 0, 0.3, 0.24, 0, 0, TAU); g.fill();
      g.fillStyle = 'rgba(255,245,220,.25)'; g.beginPath(); g.ellipse(-0.07, -0.07, 0.15, 0.1, 0, 0, TAU); g.fill();
      g.fillStyle = '#8a7352'; g.beginPath(); g.arc(0.24, 0, 0.06, 0, TAU); g.fill();
      g.strokeStyle = contorno; g.lineWidth = 0.022; g.beginPath(); g.ellipse(0, 0, 0.3, 0.24, 0, 0, TAU); g.stroke();
    } else if (p.tipo === 'esteira') {
      const w = 0.5, l = 1.25; sombraRet(w, l);
      g.fillStyle = p.cor; g.beginPath(); g.roundRect(-w / 2, -l / 2, w, l, 0.12); g.fill();
      g.fillStyle = 'rgba(255,240,210,.25)'; for (let k = 0; k < 3; k++) g.fillRect(-w / 2, -l / 2 + 0.25 + k * 0.32, w, 0.06);
      g.fillStyle = '#e3d6bb'; g.beginPath(); g.roundRect(-w / 2 + 0.06, -l / 2 + 0.05, w - 0.12, 0.25, 0.08); g.fill();
      g.strokeStyle = contorno; g.lineWidth = 0.022; g.beginPath(); g.roundRect(-w / 2, -l / 2, w, l, 0.12); g.stroke();
    } else if (p.tipo === 'lanterna') {
      g.fillStyle = '#2b2622'; g.beginPath(); g.arc(0, 0, 0.12, 0, TAU); g.fill();
      g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(0, 0, 0.06, 0, TAU); g.fill();
    }
    g.restore();
  }

  /* ---------- tendas ---------- */
  function tenda(g, t, M, R) {
    const { x, y, a, w, l } = t, hw = w / 2, hl = l / 2, cor = t.cor, ri = mulberry(Math.floor(x * 131 + y * 17));
    g.save(); g.translate(x, y); g.rotate(a);
    /* sombra, deslocada no mundo */
    const so = 0.42 * (t.tipo === 'pequena' ? 0.8 : 1.15), c = Math.cos(-a), s = Math.sin(-a), sx = SOMBRA.x * so * c - SOMBRA.y * so * s, sy = SOMBRA.x * so * s + SOMBRA.y * so * c;
    const forma = (pad = 0) => {
      g.beginPath();
      if (t.forma === 'redonda') g.arc(0, 0, hw + pad, 0, TAU);
      else g.rect(-hw - pad, -hl - pad, w + pad * 2, l + pad * 2);
    };
    g.save(); g.translate(sx, sy); g.fillStyle = 'rgba(10,8,4,.22)'; forma(0.12); g.fill(); g.fillStyle = 'rgba(10,8,4,.2)'; forma(0); g.fill(); g.restore();
    /* cordas e estacas */
    const cordas = [];
    if (t.forma === 'redonda') for (let k = 0; k < 10; k++) { const an = k / 10 * TAU + 0.2; cordas.push([Math.cos(an) * hw * 0.98, Math.sin(an) * hw * 0.98, Math.cos(an) * (hw + 0.55), Math.sin(an) * (hw + 0.55)]); }
    else {
      const e = t.tipo === 'pequena' ? 0.4 : 0.55;
      for (const [sx2, sy2] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) cordas.push([sx2 * hw, sy2 * hl, sx2 * (hw + e * 0.7), sy2 * (hl + e * 0.7)]);
      if (t.forma === 'cume') { cordas.push([0, -hl, 0, -hl - e]); if (t.tipo !== 'pequena') { cordas.push([-hw, 0, -hw - e, 0]); cordas.push([hw, 0, hw + e, 0]); } }
      else { cordas.push([-hw, 0, -hw - e, 0]); cordas.push([hw, 0, hw + e, 0]); cordas.push([0, -hl, 0, -hl - e]); }
    }
    g.strokeStyle = 'rgba(60,45,28,.75)'; g.lineWidth = 0.022;
    for (const k of cordas) { g.beginPath(); g.moveTo(k[0], k[1]); g.lineTo(k[2], k[3]); g.stroke(); }
    g.fillStyle = '#3a2a18'; for (const k of cordas) { g.beginPath(); g.arc(k[2], k[3], 0.045, 0, TAU); g.fill(); }

    const face = (pts, nx, ny, base = cor) => {
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath();
      g.fillStyle = base; g.fill();
      const b = brilho(nx, ny, a);
      g.fillStyle = b > 0 ? `rgba(255,248,232,${b * 0.3})` : `rgba(24,14,6,${-b * 0.4})`; g.fill();
      return b;
    };
    const borda = 'rgba(48,32,18,.8)';
    const manchas = () => { for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(80,60,30,${0.05 + ri() * 0.05})`; g.beginPath(); g.ellipse((ri() - 0.5) * w * 0.8, (ri() - 0.5) * l * 0.8, 0.2 + ri() * 0.3, 0.1 + ri() * 0.2, ri() * 3, 0, TAU); g.fill(); } };
    if (t.forma === 'cume') {
      const ondula = 0.05;
      const L = [[-hw, -hl], [0, -hl], [0, hl], [-hw, hl]], Rr = [[0, -hl], [hw, -hl], [hw, hl], [0, hl]];
      face(L, -1, 0); face(Rr, 1, 0);
      g.save(); g.beginPath(); g.rect(-hw, -hl, w, l); g.clip(); manchas();
      g.strokeStyle = 'rgba(70,50,28,.22)'; g.lineWidth = 0.02;
      for (const f of [-1 / 3, 1 / 3]) { g.beginPath(); g.moveTo(-hw, f * l); g.lineTo(hw, f * l); g.stroke(); }
      if (t.tipo !== 'pequena') { g.fillStyle = css(t.faixa, 0.75); g.fillRect(-hw, hl - 0.28, w, 0.14); g.fillRect(-hw, -hl + 0.14, w, 0.14); }
      g.restore();
      /* lados caídos entre as estacas */
      g.strokeStyle = borda; g.lineWidth = 0.04;
      g.beginPath(); g.moveTo(-hw, -hl); g.quadraticCurveTo(-hw + ondula, 0, -hw, hl); g.lineTo(hw, hl); g.quadraticCurveTo(hw - ondula, 0, hw, -hl); g.closePath(); g.stroke();
      g.strokeStyle = 'rgba(40,26,14,.7)'; g.lineWidth = 0.05; g.beginPath(); g.moveTo(0, -hl); g.lineTo(0, hl); g.stroke();
      /* porta aberta na frente */
      g.fillStyle = '#2a1e14'; g.beginPath(); g.moveTo(-0.24, hl); g.lineTo(0.24, hl); g.lineTo(0, hl - 0.55); g.closePath(); g.fill();
      g.fillStyle = tom(cor, -0.12); g.beginPath(); g.moveTo(-0.24, hl); g.lineTo(-0.36, hl + 0.06); g.lineTo(-0.1, hl - 0.25); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(0.24, hl); g.lineTo(0.36, hl + 0.06); g.lineTo(0.1, hl - 0.25); g.closePath(); g.fill();
      g.fillStyle = '#3a2614'; for (const yy of [-hl, hl]) { g.beginPath(); g.arc(0, yy, 0.06, 0, TAU); g.fill(); }
    } else if (t.forma === 'piramide') {
      face([[-hw, -hl], [hw, -hl], [0, 0]], 0, -1); face([[hw, -hl], [hw, hl], [0, 0]], 1, 0);
      face([[hw, hl], [-hw, hl], [0, 0]], 0, 1); face([[-hw, hl], [-hw, -hl], [0, 0]], -1, 0);
      g.save(); g.beginPath(); g.rect(-hw, -hl, w, l); g.clip(); manchas(); g.restore();
      g.strokeStyle = 'rgba(48,32,18,.55)'; g.lineWidth = 0.03;
      for (const [px2, py2] of [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]]) { g.beginPath(); g.moveTo(0, 0); g.lineTo(px2, py2); g.stroke(); }
      escamas(g, [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]], t.faixa);
      g.strokeStyle = borda; g.lineWidth = 0.04; g.strokeRect(-hw, -hl, w, l);
      g.fillStyle = '#2a1e14'; g.beginPath(); g.moveTo(-0.28, hl); g.lineTo(0.28, hl); g.lineTo(0, hl - 0.6); g.closePath(); g.fill();
      g.fillStyle = '#c9a24a'; g.beginPath(); g.arc(0, 0, 0.1, 0, TAU); g.fill();
    } else if (t.forma === 'redonda') {
      const n = 14;
      for (let k = 0; k < n; k++) {
        const a0 = k / n * TAU, a1 = (k + 1) / n * TAU, am = (a0 + a1) / 2;
        face([[0, 0], [Math.cos(a0) * hw, Math.sin(a0) * hw], [Math.cos(a1) * hw, Math.sin(a1) * hw]], Math.cos(am), Math.sin(am), k % 2 ? cor : css(mix(t.faixa, cor, 0.15)));
      }
      g.strokeStyle = 'rgba(48,32,18,.4)'; g.lineWidth = 0.025;
      for (let k = 0; k < n; k++) { const an = k / n * TAU; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(an) * hw, Math.sin(an) * hw); g.stroke(); }
      /* barrado de bandeirolas */
      for (let k = 0; k < n * 2; k++) {
        const an = (k + 0.5) / (n * 2) * TAU;
        g.fillStyle = k % 2 ? css(t.faixa) : tom(cor, -0.08);
        g.beginPath(); g.arc(Math.cos(an) * hw, Math.sin(an) * hw, 0.17, an - Math.PI / 2, an + Math.PI / 2); g.fill();
      }
      g.strokeStyle = borda; g.lineWidth = 0.04;
      g.beginPath(); for (let k = 0; k <= n; k++) { const an = k / n * TAU; k ? g.lineTo(Math.cos(an) * hw, Math.sin(an) * hw) : g.moveTo(Math.cos(an) * hw, Math.sin(an) * hw); } g.stroke();
      g.fillStyle = '#2a1e14'; g.beginPath(); g.moveTo(-0.32, hw * 0.97); g.lineTo(0.32, hw * 0.97); g.lineTo(0, hw - 0.7); g.closePath(); g.fill();
      g.fillStyle = '#d2ad54'; g.beginPath(); g.arc(0, 0, 0.16, 0, TAU); g.fill(); g.strokeStyle = '#6e5320'; g.lineWidth = 0.03; g.stroke();
      flamula(g, 0, 0, a, t.faixa, 0.9);
    } else if (t.forma === 'comando') {
      const rid = Math.max(0.3, hl - hw);
      const faces = [
        [[[-hw, -hl], [0, -rid], [0, rid], [-hw, hl]], -1, 0, 'y'], [[[hw, -hl], [hw, hl], [0, rid], [0, -rid]], 1, 0, 'y'],
        [[[-hw, hl], [0, rid], [hw, hl]], 0, 1, 'x'], [[[-hw, -hl], [hw, -hl], [0, -rid]], 0, -1, 'x'],
      ];
      for (const [pts, nx, ny, eixo] of faces) {
        g.save(); g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]))); g.closePath(); g.clip();
        g.fillStyle = cor; g.fillRect(-hw - 1, -hl - 1, w + 2, l + 2);
        g.fillStyle = css(t.faixa, 0.9);
        const passo = 0.55;
        if (eixo === 'y') for (let yy = -hl; yy < hl; yy += passo * 2) g.fillRect(-hw - 1, yy, w + 2, passo);
        else for (let xx = -hw; xx < hw; xx += passo * 2) g.fillRect(xx, -hl - 1, passo, l + 2);
        const b = brilho(nx, ny, a); g.fillStyle = b > 0 ? `rgba(255,248,232,${b * 0.3})` : `rgba(24,14,6,${-b * 0.42})`; g.fillRect(-hw - 1, -hl - 1, w + 2, l + 2);
        manchas(); g.restore();
      }
      g.strokeStyle = 'rgba(48,32,18,.6)'; g.lineWidth = 0.035;
      g.beginPath(); g.moveTo(-hw, -hl); g.lineTo(0, -rid); g.lineTo(hw, -hl); g.moveTo(0, -rid); g.lineTo(0, rid); g.moveTo(-hw, hl); g.lineTo(0, rid); g.lineTo(hw, hl); g.stroke();
      escamas(g, [[-hw, -hl], [hw, -hl], [hw, hl], [-hw, hl]], t.faixa);
      g.strokeStyle = borda; g.lineWidth = 0.045; g.strokeRect(-hw, -hl, w, l);
      g.fillStyle = '#2a1e14'; g.fillRect(-0.45, hl - 0.06, 0.9, 0.12);
      g.fillStyle = tom(cor, -0.12); g.beginPath(); g.moveTo(-0.45, hl); g.lineTo(-0.65, hl + 0.12); g.lineTo(-0.3, hl - 0.2); g.closePath(); g.fill(); g.beginPath(); g.moveTo(0.45, hl); g.lineTo(0.65, hl + 0.12); g.lineTo(0.3, hl - 0.2); g.closePath(); g.fill();
      for (const yy of [-rid, rid]) { g.fillStyle = '#d2ad54'; g.beginPath(); g.arc(0, yy, 0.12, 0, TAU); g.fill(); }
      g.restore();
      /* estandartes na frente, balançando com o vento (no mundo, não na tenda) */
      for (const sx2 of [-1, 1]) {
        const lx = sx2 * (hw + 0.45), ly = hl + 0.5, wx = x + lx * Math.cos(a) - ly * Math.sin(a), wy = y + lx * Math.sin(a) + ly * Math.cos(a);
        g.fillStyle = 'rgba(10,8,4,.3)'; g.beginPath(); g.arc(wx + 0.12, wy + 0.16, 0.1, 0, TAU); g.fill();
        g.fillStyle = '#4a3420'; g.beginPath(); g.arc(wx, wy, 0.09, 0, TAU); g.fill();
        bandeira(g, wx, wy, t.faixa, M.o.corEquipe);
      }
      return;
    }
    g.restore();
  }
  function escamas(g, cantos, cor) {
    for (let i = 0; i < 4; i++) {
      const [ax, ay] = cantos[i], [bx, by] = cantos[(i + 1) % 4], l = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(l / 0.32)), nx = (by - ay) / l, ny = -(bx - ax) / l;
      for (let k = 0; k < n; k++) {
        const t0 = (k + 0.5) / n, cx = ax + (bx - ax) * t0, cy = ay + (by - ay) * t0, an = Math.atan2(ny, nx);
        g.fillStyle = k % 2 ? css(cor) : tom(cor, -0.25);
        g.beginPath(); g.arc(cx, cy, l / n / 2, an - Math.PI / 2, an + Math.PI / 2); g.fill();
      }
    }
  }
  function flamula(g, x, y, a, cor, l) { g.save(); g.rotate(-a); g.fillStyle = 'rgba(10,8,4,.25)'; g.beginPath(); g.moveTo(x + 0.2, y + 0.25); g.lineTo(x + l + 0.25, y + 0.3); g.lineTo(x + 0.2, y + 0.45); g.fill(); g.fillStyle = css(cor); g.beginPath(); g.moveTo(x, y - 0.06); g.quadraticCurveTo(x + l * 0.5, y - 0.12, x + l, y + 0.02); g.quadraticCurveTo(x + l * 0.5, y + 0.05, x, y + 0.14); g.closePath(); g.fill(); g.restore(); }
  function bandeira(g, x, y, cor, cor2) {
    const w = 1, h = 0.6;
    g.fillStyle = 'rgba(10,8,4,.25)'; g.beginPath(); g.moveTo(x + 0.15, y + 0.2); g.lineTo(x + w + 0.2, y + 0.25); g.lineTo(x + w * 0.8 + 0.2, y + h / 2 + 0.25); g.lineTo(x + w + 0.2, y + h + 0.2); g.lineTo(x + 0.15, y + h + 0.15); g.fill();
    g.fillStyle = css(cor); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w * 0.5, y - 0.08, x + w, y + 0.04); g.lineTo(x + w * 0.78, y + h / 2); g.lineTo(x + w, y + h); g.quadraticCurveTo(x + w * 0.5, y + h - 0.06, x, y + h * 0.95); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,240,200,.18)'; g.fillRect(x + 0.05, y + 0.08, w * 0.6, 0.1);
    g.fillStyle = tom(cor2 && cor2.toLowerCase() !== String(cor).toLowerCase() ? cor2 : '#e3c066', 0.25); g.beginPath(); g.arc(x + w * 0.38, y + h * 0.48, 0.13, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(40,20,10,.6)'; g.lineWidth = 0.025; g.stroke();
  }

  /* ---------- carroça e cavalo ---------- */
  function carroca(g, c) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    const w = 1.5, l = 2.6;
    g.save(); g.rotate(-c.a); g.translate(0.22, 0.3); g.rotate(c.a); g.fillStyle = 'rgba(10,8,4,.3)'; g.beginPath(); g.roundRect(-w / 2 - 0.2, -l / 2, w + 0.4, l, 0.15); g.fill(); g.restore();
    g.strokeStyle = '#4e3520'; g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.25, l / 2); g.lineTo(-0.15, l / 2 + 1.4); g.moveTo(0.25, l / 2); g.lineTo(0.15, l / 2 + 1.4); g.stroke();
    g.fillStyle = '#5a3d24'; g.fillRect(-0.3, l / 2 + 0.9, 0.6, 0.08);
    g.fillStyle = '#2e2218';
    for (const sx of [-1, 1]) for (const sy of [-0.62, 0.62]) { g.beginPath(); g.roundRect(sx * (w / 2 + 0.06) - 0.09, sy * l / 2 - 0.42, 0.18, 0.84, 0.05); g.fill(); }
    g.fillStyle = '#86603a'; g.fillRect(-w / 2, -l / 2, w, l);
    g.strokeStyle = 'rgba(50,30,15,.55)'; g.lineWidth = 0.025;
    for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(-w / 2 + k * w / 5, -l / 2); g.lineTo(-w / 2 + k * w / 5, l / 2); g.stroke(); }
    g.strokeStyle = '#5a3d22'; g.lineWidth = 0.08; g.strokeRect(-w / 2 + 0.04, -l / 2 + 0.04, w - 0.08, l - 0.08);
    if (c.coberta) {
      const cw = w + 0.12, cl = l * 0.82;
      const gr = g.createLinearGradient(-cw / 2, 0, cw / 2, 0);
      const b = Math.cos(c.a) * LUZ.x * -1 + Math.sin(c.a) * LUZ.y * -1;
      gr.addColorStop(0, tom(c.cor, b > 0 ? -0.22 : 0.16)); gr.addColorStop(0.5, tom(c.cor, 0.1)); gr.addColorStop(1, tom(c.cor, b > 0 ? 0.16 : -0.22));
      g.fillStyle = gr; g.beginPath(); g.roundRect(-cw / 2, -cl / 2, cw, cl, 0.25); g.fill();
      g.strokeStyle = 'rgba(70,50,30,.45)'; g.lineWidth = 0.03;
      for (let k = 0; k <= 4; k++) { const yy = -cl / 2 + 0.1 + k * (cl - 0.2) / 4; g.beginPath(); g.moveTo(-cw / 2, yy); g.quadraticCurveTo(0, yy - 0.08, cw / 2, yy); g.stroke(); }
      g.strokeStyle = 'rgba(48,32,18,.8)'; g.lineWidth = 0.035; g.beginPath(); g.roundRect(-cw / 2, -cl / 2, cw, cl, 0.25); g.stroke();
    } else {
      g.fillStyle = '#b9a27a'; g.beginPath(); g.ellipse(-0.25, -0.4, 0.3, 0.24, 0.3, 0, TAU); g.fill();
      g.fillStyle = '#9a7246'; g.fillRect(0.05, 0.1, 0.55, 0.55);
      g.fillStyle = '#7d5a36'; g.beginPath(); g.arc(-0.3, 0.6, 0.27, 0, TAU); g.fill();
    }
    g.restore();
  }
  function cavalo(g, c) {
    g.save(); g.translate(c.x, c.y); g.rotate(c.a);
    const cor = c.cor, esc = tom(cor, -0.35);
    g.save(); g.rotate(-c.a); g.translate(0.18, 0.24); g.rotate(c.a); g.fillStyle = 'rgba(10,8,4,.28)'; g.beginPath(); g.ellipse(0, 0, 0.36, 0.82, 0, 0, TAU); g.fill(); g.beginPath(); g.ellipse(0, -1.05, 0.17, 0.36, 0, 0, TAU); g.fill(); g.restore();
    g.strokeStyle = esc; g.lineWidth = 0.1; g.beginPath(); g.moveTo(0, 0.75); g.quadraticCurveTo(0.12, 1.05, 0.05, 1.25); g.stroke();
    const gr = g.createLinearGradient(-0.4, 0, 0.4, 0); gr.addColorStop(0, tom(cor, 0.18)); gr.addColorStop(1, tom(cor, -0.2));
    g.fillStyle = gr; g.beginPath(); g.ellipse(0, 0.05, 0.36, 0.78, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, -0.68, 0.2, 0.32, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(0, -1.02, 0.15, 0.32, 0, 0, TAU); g.fill();
    g.fillStyle = esc; g.beginPath(); g.ellipse(-0.08, -0.95, 0.04, 0.12, 0.3, 0, TAU); g.ellipse(0.08, -0.95, 0.04, 0.12, -0.3, 0, TAU); g.fill();
    g.strokeStyle = esc; g.lineWidth = 0.06; g.beginPath(); g.moveTo(0, -0.88); g.lineTo(0, -0.42); g.stroke();
    g.fillStyle = '#6b3b2e'; g.beginPath(); g.roundRect(-0.34, -0.25, 0.68, 0.5, 0.1); g.fill();
    g.strokeStyle = 'rgba(30,20,10,.6)'; g.lineWidth = 0.025; g.beginPath(); g.ellipse(0, 0.05, 0.36, 0.78, 0, 0, TAU); g.stroke();
    g.restore();
  }
  function estaca(g, e) {
    g.fillStyle = 'rgba(10,8,4,.32)'; g.beginPath(); g.ellipse(e.x + 0.25, e.y + 0.32, e.r * 1.1, e.r * 0.9, 0.6, 0, TAU); g.fill();
    const gr = g.createRadialGradient(e.x - e.r * 0.3, e.y - e.r * 0.3, 0, e.x, e.y, e.r);
    gr.addColorStop(0, '#c49a64'); gr.addColorStop(0.45, '#8a6038'); gr.addColorStop(1, '#4a3018');
    g.fillStyle = gr; g.beginPath(); g.arc(e.x, e.y, e.r, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(30,18,8,.8)'; g.lineWidth = 0.025; g.stroke();
    g.fillStyle = '#e0c08a'; g.beginPath(); g.arc(e.x - e.r * 0.15, e.y - e.r * 0.15, e.r * 0.2, 0, TAU); g.fill();
  }

  /* ---------- árvores (desenhadas uma vez por tipo, depois carimbadas) ---------- */
  function cacheArvores(M, S) {
    const chave = M.B.nome + '|' + S + '|' + M.semente;
    if (M._arv && M._arv.chave === chave) return M._arv.mapa;
    const mapa = new Map(), tipos = new Set(M.arvores.map(a => a.tipo)); tipos.add('arbusto');
    for (const tipo of tipos) {
      const R = sorte(M.semente, 'sprite-' + tipo), escala = 1.18, lado = Math.max(8, Math.ceil(2 * escala * (tipo === 'arbusto' ? 0.8 : tipo === 'tropical' ? 2.6 : 2.2) * S));
      const imgs = [], sombras = [];
      for (let v = 0; v < 6; v++) {
        const c = document.createElement('canvas'); c.width = c.height = lado; const x = c.getContext('2d');
        x.translate(lado / 2, lado / 2); x.scale(lado / (2 * escala), lado / (2 * escala)); x.lineCap = 'round'; x.lineJoin = 'round';
        const paleta = (tipo === 'arbusto' ? COPAS[M.B.arvores.some(a => a[0] === 'tropical') ? 'tropical' : M.B.arvores.some(a => a[0] === 'outono') ? 'folhosa' : 'folhosa'] : COPAS[tipo === 'outono' ? 'outono' : tipo]) || COPAS.folhosa;
        const cores = paleta[(v + R.int(0, 9)) % paleta.length], px = 1 / (lado / (2 * escala));
        if (tipo === 'conifera') pinheiro(x, cores, R, M.B.neveNasCopas, px);
        else if (tipo === 'palmeira') palmeira(x, cores, R, px);
        else if (tipo === 'morta') morta(x, cores, R, px);
        else if (tipo === 'cacto') cacto(x, cores, R, px);
        else if (tipo === 'salgueiro') copa(x, cores, R, px, { salgueiro: true });
        else if (tipo === 'arbusto') copa(x, cores.map(k => tom(k, -0.08)), R, px, { arbusto: true, neve: M.B.gelo });
        else copa(x, cores, R, px, { tropical: tipo === 'tropical', neve: M.B.gelo });
        imgs.push(c);
        const s = document.createElement('canvas'); s.width = s.height = lado; const y = s.getContext('2d');
        y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-in'; y.fillStyle = '#000'; y.fillRect(0, 0, lado, lado);
        sombras.push(s);
      }
      mapa.set(tipo, { imgs, sombras, escala });
    }
    M._arv = { chave, mapa };
    return mapa;
  }
  /* copa de folhas, raio 1 */
  function copa(x, cores, R, px, op = {}) {
    const [esc, base, claro, brilhoC] = cores, n = op.arbusto ? R.int(5, 7) : R.int(8, 12), lumps = [];
    for (let i = 0; i < n; i++) { const a = i / n * TAU + R.entre(-0.25, 0.25), d = R.entre(0.5, 0.66); lumps.push([Math.cos(a) * d, Math.sin(a) * d, R.entre(0.34, 0.46)]); }
    for (let i = 0; i < (op.arbusto ? 2 : 5); i++) { const a = R.entre(0, TAU), d = R.entre(0, 0.35); lumps.push([Math.cos(a) * d, Math.sin(a) * d, R.entre(0.32, 0.44)]); }
    x.fillStyle = esc; for (const [lx, ly, lr] of lumps) { x.beginPath(); x.arc(lx, ly, lr * 1.06, 0, TAU); x.fill(); }
    lumps.sort((a, b) => (a[0] + a[1]) - (b[0] + b[1])).reverse(); // de baixo-direita para cima-esquerda
    lumps.sort((a, b) => Math.hypot(b[0], b[1]) - Math.hypot(a[0], a[1]));
    for (const [lx, ly, lr] of lumps) {
      const gr = x.createRadialGradient(lx - lr * 0.35, ly - lr * 0.4, lr * 0.05, lx, ly, lr * 1.05);
      gr.addColorStop(0, claro); gr.addColorStop(0.55, base); gr.addColorStop(1, esc);
      x.fillStyle = gr; x.beginPath(); x.arc(lx, ly, lr, 0, TAU); x.fill();
      x.strokeStyle = css(esc, 0.55); x.lineWidth = Math.max(px * 1.2, 0.02); x.beginPath(); x.arc(lx, ly, lr, 0.2 * Math.PI, 1.05 * Math.PI); x.stroke();
    }
    /* textura de folhas */
    for (let k = 0; k < (op.arbusto ? 14 : 40); k++) {
      const a = R.entre(0, TAU), d = Math.sqrt(R()) * 0.85, lx = Math.cos(a) * d, ly = Math.sin(a) * d, cima = lx + ly < 0;
      x.fillStyle = cima ? css(brilhoC, 0.5) : css(esc, 0.35);
      x.beginPath(); x.ellipse(lx, ly, R.entre(0.04, 0.09), R.entre(0.025, 0.05), R.entre(0, 3), 0, TAU); x.fill();
    }
    if (op.tropical) {
      for (let k = 0; k < 6; k++) { const a = R.entre(0, TAU); x.save(); x.rotate(a); x.fillStyle = css(base); x.beginPath(); x.ellipse(0.82, 0, 0.26, 0.1, 0, 0, TAU); x.fill(); x.strokeStyle = css(esc, 0.6); x.lineWidth = 0.015; x.beginPath(); x.moveTo(0.58, 0); x.lineTo(1.06, 0); x.stroke(); x.restore(); }
    }
    if (op.salgueiro) {
      x.strokeStyle = css(brilhoC, 0.4); x.lineWidth = Math.max(px, 0.018);
      for (let k = 0; k < 70; k++) { const a = R.entre(0, TAU), d0 = R.entre(0.1, 0.5), d1 = d0 + R.entre(0.25, 0.5); x.beginPath(); x.moveTo(Math.cos(a) * d0, Math.sin(a) * d0); x.lineTo(Math.cos(a + 0.05) * d1, Math.sin(a + 0.05) * d1); x.stroke(); }
    }
    if (op.neve) { for (let k = 0; k < 9; k++) { const a = R.entre(Math.PI * 0.9, Math.PI * 1.7), d = R.entre(0.1, 0.6); x.fillStyle = 'rgba(250,252,255,.8)'; x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, R.entre(0.1, 0.22), R.entre(0.06, 0.12), a, 0, TAU); x.fill(); } }
    x.fillStyle = css(brilhoC, 0.35); x.beginPath(); x.ellipse(-0.25, -0.3, 0.22, 0.14, -0.6, 0, TAU); x.fill();
  }
  function pinheiro(x, cores, R, neve, px) {
    const [esc, base, claro, br] = cores, camadas = 5, rot0 = R.entre(0, TAU);
    for (let k = 0; k < camadas; k++) {
      const rr = 1 - k * 0.19, pts = 11 + k, rot = rot0 + k * 0.37, c = mix(esc, claro, k / (camadas - 1));
      x.beginPath();
      for (let i = 0; i < pts * 2; i++) { const a = i / (pts * 2) * TAU + rot, d = i % 2 ? rr * R.entre(0.62, 0.72) : rr * R.entre(0.92, 1); i ? x.lineTo(Math.cos(a) * d, Math.sin(a) * d) : x.moveTo(Math.cos(a) * d, Math.sin(a) * d); }
      x.closePath();
      const gr = x.createRadialGradient(-rr * 0.3, -rr * 0.3, 0, 0, 0, rr);
      gr.addColorStop(0, tom(c, 0.12)); gr.addColorStop(1, tom(c, -0.12));
      x.fillStyle = gr; x.fill();
      x.strokeStyle = css(esc, 0.55); x.lineWidth = Math.max(px, 0.016); x.stroke();
      if (neve) {
        x.save(); x.clip();
        x.fillStyle = 'rgba(248,251,255,.88)';
        for (let i = 0; i < 5; i++) { const a = R.entre(Math.PI * 0.85, Math.PI * 1.75), d = rr * R.entre(0.55, 0.9); x.beginPath(); x.ellipse(Math.cos(a) * d, Math.sin(a) * d, rr * 0.25, rr * 0.1, a + Math.PI / 2, 0, TAU); x.fill(); }
        x.restore();
      }
    }
    x.fillStyle = tom(br, 0.1); x.beginPath(); x.arc(0, 0, 0.07, 0, TAU); x.fill();
  }
  function palmeira(x, cores, R, px) {
    const [esc, base, claro, br] = cores, n = R.int(7, 9), r0 = R.entre(0, TAU);
    for (let k = 0; k < n; k++) {
      const a = r0 + k / n * TAU + R.entre(-0.15, 0.15), l = R.entre(0.8, 1), cv = R.entre(-0.25, 0.25);
      x.save(); x.rotate(a);
      x.fillStyle = 'rgba(0,0,0,0)';
      const gr = x.createLinearGradient(0, 0, l, 0); gr.addColorStop(0, esc); gr.addColorStop(0.5, base); gr.addColorStop(1, claro);
      x.fillStyle = gr;
      x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, -0.24 + cv, l, cv * 1.4); x.quadraticCurveTo(l * 0.5, 0.24 + cv, 0, 0); x.fill();
      x.strokeStyle = css(esc, 0.8); x.lineWidth = Math.max(px, 0.014);
      for (let i = 1; i < 9; i++) { const t = i / 9, cx = l * t, cy = cv * 1.4 * t * t; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + 0.06, cy - 0.17 * (1 - t) - 0.02); x.moveTo(cx, cy); x.lineTo(cx + 0.06, cy + 0.17 * (1 - t) + 0.02); x.stroke(); }
      x.strokeStyle = css(br, 0.7); x.lineWidth = Math.max(px, 0.02); x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.5, cv * 0.5, l, cv * 1.4); x.stroke();
      x.restore();
    }
    x.fillStyle = '#6b4a2a'; for (let k = 0; k < 4; k++) { x.beginPath(); x.arc(Math.cos(k * 1.6) * 0.07, Math.sin(k * 1.6) * 0.07, 0.07, 0, TAU); x.fill(); }
  }
  function morta(x, cores, R, px) {
    const [esc, base, claro] = cores;
    const galho = (x0, y0, a, l, w, n) => {
      const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l;
      x.strokeStyle = base; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo((x0 + x1) / 2 + R.entre(-0.08, 0.08), (y0 + y1) / 2 + R.entre(-0.08, 0.08), x1, y1); x.stroke();
      x.strokeStyle = css(claro, 0.5); x.lineWidth = w * 0.35; x.beginPath(); x.moveTo(x0 - w * 0.2, y0 - w * 0.2); x.lineTo(x1 - w * 0.2, y1 - w * 0.2); x.stroke();
      if (n > 0) { galho(x1, y1, a + R.entre(0.25, 0.6), l * 0.62, w * 0.65, n - 1); galho(x1, y1, a - R.entre(0.25, 0.6), l * 0.6, w * 0.65, n - 1); }
    };
    const q = R.int(5, 7);
    for (let k = 0; k < q; k++) galho(0, 0, k / q * TAU + R.entre(-0.3, 0.3), R.entre(0.38, 0.5), 0.09, 2);
    x.fillStyle = esc; x.beginPath(); x.arc(0, 0, 0.13, 0, TAU); x.fill(); x.fillStyle = base; x.beginPath(); x.arc(-0.02, -0.02, 0.09, 0, TAU); x.fill();
  }
  function cacto(x, cores, R, px) {
    const [esc, base, claro, esp] = cores;
    const corpo = (cx, cy, r) => {
      const gr = x.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r); gr.addColorStop(0, claro); gr.addColorStop(0.7, base); gr.addColorStop(1, esc);
      x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.fill();
      x.strokeStyle = css(esc, 0.7); x.lineWidth = Math.max(px, 0.02);
      for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; x.beginPath(); x.moveTo(cx + Math.cos(a) * r * 0.2, cy + Math.sin(a) * r * 0.2); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); }
      x.fillStyle = esp; for (let k = 0; k < 14; k++) { const a = R.entre(0, TAU), d = R.entre(0.3, 0.95) * r; x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 0.015, 0, TAU); x.fill(); }
      x.strokeStyle = css(esc, 0.9); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.stroke();
    };
    const bracos = R.int(0, 2);
    for (let k = 0; k < bracos; k++) { const a = R.entre(0, TAU); corpo(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.3); }
    corpo(0, 0, 0.55);
    x.fillStyle = '#f2b7c8'; if (R() < 0.5) { x.beginPath(); x.arc(-0.1, -0.12, 0.08, 0, TAU); x.fill(); }
  }
  function folhaSamambaia(g, x, y, l, sem, claro, esc) {
    for (let k = 0; k < 5; k++) {
      const a = sem + k / 5 * TAU;
      g.save(); g.translate(x, y); g.rotate(a);
      g.strokeStyle = esc; g.lineWidth = 0.02; g.beginPath(); g.moveTo(0, 0); g.lineTo(l, 0); g.stroke();
      g.fillStyle = claro;
      for (let i = 1; i < 6; i++) { const t = i / 6 * l, s = 0.08 * (1 - i / 7); g.beginPath(); g.ellipse(t, -s, s, s * 0.45, -0.6, 0, TAU); g.ellipse(t, s, s, s * 0.45, 0.6, 0, TAU); g.fill(); }
      g.restore();
    }
  }

  window.Acampamento = { BIOMAS, TAMANHOS, TENDAS, HQ_BIOMAS, montar, desenhar, carregar };
})();
