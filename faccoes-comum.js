/* Facções e Reputação: o que as duas páginas compartilham.
   Login com as contas do Projeto Players (mesmo usuário e senha da ficha),
   brasões, tipos, seções das anotações, escala de reputação e datas. */
(function () {
  const sb = supabase.createClient("https://drkcfrhjgkztdtneuofr.supabase.co", "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY");
  const ICONES = new URL("img/icones/brasoes/", document.currentScript?.src || location.href).href;

  const TIPOS = { faccao: "Facção", imperio: "Império", reino: "Reino", organizacao: "Organização", guilda: "Guilda", culto: "Culto", ordem: "Ordem", cla: "Clã", outro: "Outro" };
  const SECOES = { geral: "Visão geral", lideres: "Líderes e figuras", territorios: "Territórios e sedes", membros: "Membros conhecidos",
    objetivos: "Objetivos e crenças", relacoes: "Relações e rivalidades", rumores: "Rumores", outros: "Outros" };
  const BRASOES = ["coroa", "castelo", "espadas", "dragao", "capuz", "chave", "flor-de-lis", "caveira", "torre", "lobo", "sol", "lua",
    "olho", "bigorna", "arvore", "leao", "corvo", "serpente", "balanca", "mao", "estrela", "aguia", "rosa", "tridente", "lanterna",
    "machado", "portao", "ankh", "lotus", "escudo-partido"];
  const CORES = ["#8e2a1f", "#b5562a", "#b8891f", "#d9b44a", "#5d7a2e", "#2f6b54", "#2e5f73", "#2f4a8a", "#5b3a87", "#7a2f5f", "#4a4038", "#1f1b18", "#c9b48a", "#e9e1cf"];

  /* ---------- brasão montável ----------
     emblema = { b: bandeira, d: divisão, c1, c2, s: [{ i: símbolo, x: 0..100, y: 0..120, t: tamanho %, r: giro, c: tinta }] }
     Medidas na grade 100×120 do desenho. */
  const BANDEIRAS = {
    escudo: { nome: "Escudo", d: "M2 2H98V62C98 92 74 108 50 118C26 108 2 92 2 62Z" },
    "escudo-reto": { nome: "Escudo pontudo", d: "M2 2H98V68L50 118L2 68Z" },
    redondo: { nome: "Escudo redondo", d: "M2 2H98V68A48 50 0 0 1 2 68Z" },
    tarja: { nome: "Tarja", d: "M20 2H80L98 30V90L80 118H20L2 90V30Z" },
    estandarte: { nome: "Estandarte", d: "M8 2H92V118L50 94L8 118Z" },
    flamula: { nome: "Flâmula", d: "M8 2H92V118L71 100L50 118L29 100L8 118Z" },
    bandeira: { nome: "Bandeira", d: "M2 14H98V106H2Z" },
    losango: { nome: "Losango", d: "M50 2L98 60L50 118L2 60Z" },
    selo: { nome: "Selo", d: "M50 12A48 48 0 1 1 49.9 12Z" } };
  const r = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`;
  const DIVISOES = {
    liso: { nome: "Liso", g: () => "" },
    partido: { nome: "Partido", g: () => r(50, 0, 50, 120) },
    cortado: { nome: "Cortado", g: () => r(0, 60, 100, 60) },
    esquartelado: { nome: "Esquartelado", g: () => r(50, 0, 50, 60) + r(0, 60, 50, 60) },
    chefe: { nome: "Chefe", g: () => r(0, 0, 100, 36) },
    pala: { nome: "Pala", g: () => r(36, 0, 28, 120) },
    faixa: { nome: "Faixa", g: () => r(0, 46, 100, 28) },
    banda: { nome: "Banda", g: () => `<polygon points="0,0 24,0 100,96 100,120 76,120 0,24"/>` },
    barra: { nome: "Barra", g: () => `<polygon points="100,0 76,0 0,96 0,120 24,120 100,24"/>` },
    cruz: { nome: "Cruz", g: () => r(40, 0, 20, 120) + r(0, 46, 100, 20) },
    aspa: { nome: "Aspa", g: () => `<polygon points="0,0 16,0 100,104 100,120 84,120 0,16"/><polygon points="100,0 84,0 0,104 0,120 16,120 100,16"/>` },
    chevron: { nome: "Asna", g: () => `<polygon points="50,40 100,92 100,120 50,68 0,120 0,92"/>` },
    listrado: { nome: "Listrado", g: () => [1, 3, 5].map(k => r(k * 100 / 6, 0, 100 / 6, 120)).join("") },
    xadrez: { nome: "Xadrez", g: () => { let o = ""; for (let y = 0; y < 6; y++) for (let x = 0; x < 5; x++) if ((x + y) % 2) o += r(x * 20, y * 20, 20, 20); return o; } },
    bordadura: { nome: "Bordadura", g: b => `<path d="${b}" fill="none" stroke-width="18"/>` } };
  const TINTAS = {
    ouro: { nome: "Ouro", v: "linear-gradient(165deg,#fff1c4,#e2b25e 55%,#9a6b2c)" },
    prata: { nome: "Prata", v: "linear-gradient(165deg,#ffffff,#c9cfd6 55%,#7d858f)" },
    pergaminho: { nome: "Pergaminho", v: "linear-gradient(170deg,#fff4d6,#e9cf98)" },
    preto: { nome: "Negro", v: "linear-gradient(170deg,#3a322b,#0f0c0a)" },
    sangue: { nome: "Sangue", v: "linear-gradient(170deg,#d0533f,#7a1a12)" },
    c1: { nome: "Cor principal", v: null }, c2: { nome: "Cor secundária", v: null } };
  // símbolos: os do portal e da guilda, mais os brasões
  const SIMBOLOS = ["coroa", "vela", "guilda", "mapa", "codice", "livro", "cronicas", "timeline", "combate", "escudo", "arma", "armadura",
    "monstros", "npcs", "equipes", "maestria", "magico", "pocao", "joia", "tesouro", "moedas", "cofre", "pergaminho", "missoes", "fichas",
    "gestao", "ferramenta", "instrumento", "montaria", "veiculo", "municao", "comida", "pao", "quarto", "vestuario", "equipamento", "item",
    "servico", "armazem", "despensa"].concat(BRASOES.map(b => "brasoes/" + b));
  const ICONES_RAIZ = new URL("img/icones/", document.currentScript?.src || location.href).href;
  const hex = c => (/^#[0-9a-f]{6}$/i.test(c) ? c : null);
  const num = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
  // aceita só o que conhece: o JSON vem do banco e qualquer conta escreve
  function emblemaDe(f) {
    const e = f?.emblema && typeof f.emblema === "object" ? f.emblema : null;
    if (!e) return { b: "escudo-reto", d: "liso", c1: hex(f?.cor) || "#8e2a1f", c2: "#c9b48a",
      s: [{ i: "brasoes/" + (BRASOES.includes(f?.brasao) ? f.brasao : "escudo-partido"), x: 50, y: 50, t: 56, r: 0, c: "pergaminho" }] };
    return { b: BANDEIRAS[e.b] ? e.b : "escudo", d: DIVISOES[e.d] ? e.d : "liso", c1: hex(e.c1) || "#8e2a1f", c2: hex(e.c2) || "#c9b48a",
      s: (Array.isArray(e.s) ? e.s : []).filter(x => x && SIMBOLOS.includes(x.i)).slice(0, 4).map(x => ({
        i: x.i, x: num(x.x, 0, 100, 50), y: num(x.y, 0, 120, 55), t: num(x.t, 8, 100, 45), r: num(x.r, -180, 180, 0), c: TINTAS[x.c] ? x.c : "ouro" })) };
  }
  let seq = 0;
  function desenharEmblema(e, px = 64) {
    const id = "em" + (++seq), b = BANDEIRAS[e.b].d;
    const tinta = c => c === "c1" ? `linear-gradient(170deg,color-mix(in srgb,${e.c1} 80%,#fff),${e.c1})` : c === "c2" ? `linear-gradient(170deg,color-mix(in srgb,${e.c2} 80%,#fff),${e.c2})` : TINTAS[c].v;
    return `<span class="escudo" style="--px:${px}px" aria-hidden="true"><svg viewBox="0 0 100 120">
      <defs><clipPath id="${id}"><path d="${b}"/></clipPath><clipPath id="${id}b" clipPathUnits="objectBoundingBox"><path d="${b}" transform="scale(.01 .008333)"/></clipPath>
        <linearGradient id="${id}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".38"/></linearGradient></defs>
      <g clip-path="url(#${id})"><rect width="100" height="120" fill="${e.c1}"/><g fill="${e.c2}" stroke="${e.c2}">${DIVISOES[e.d].g(b)}</g>
        <rect width="100" height="120" fill="url(#${id}l)"/><path d="${b}" fill="none" stroke="rgba(255,235,190,.4)" stroke-width="5"/></g>
      <path d="${b}" fill="none" stroke="rgba(20,12,6,.6)" stroke-width="2.4"/></svg>
      <span class="simb" style="clip-path:url(#${id}b)">${e.s.map((s, k) => `<i data-k="${k}" style="left:${s.x}%;top:${(s.y / 1.2).toFixed(2)}%;width:${s.t}%;--r:${s.r}deg;--t:${tinta(s.c)};--ico:url('${ICONES_RAIZ}${s.i}.svg')"></i>`).join("")}</span></span>`;
  }
  const sortear = a => a[Math.floor(Math.random() * a.length)];
  function emblemaAleatorio() {
    const c1 = sortear(CORES); let c2 = sortear(CORES); while (c2 === c1) c2 = sortear(CORES);
    const b = sortear(Object.keys(BANDEIRAS)), d = Math.random() < .3 ? "liso" : sortear(Object.keys(DIVISOES));
    // tinta que contrasta com a cor principal (símbolo claro em fundo escuro e vice-versa)
    const luz = c => { const n = parseInt(c.slice(1), 16); return (0.299 * (n >> 16) + 0.587 * (n >> 8 & 255) + 0.114 * (n & 255)) / 255; };
    const tinta = luz(c1) > .55 ? sortear(["preto", "sangue"]) : sortear(luz(c1) > .4 ? ["prata", "pergaminho", "preto"] : ["ouro", "prata", "pergaminho"]);
    const s = [{ i: sortear(SIMBOLOS), x: 50, y: b === "bandeira" || b === "selo" || b === "losango" ? 60 : 52, t: 50, r: 0, c: tinta }];
    if (Math.random() < .3) { s[0].t = 34; s[0].y += 8; s.push({ i: sortear(SIMBOLOS), x: 50, y: 22, t: 22, r: 0, c: s[0].c }); }
    return { b, d, c1, c2, s };
  }
  // -3..3: como o personagem acha que está com a facção
  const NIVEIS = [
    { n: -3, nome: "Inimigo jurado", cor: "#7d1f17" }, { n: -2, nome: "Hostil", cor: "#a8442f" }, { n: -1, nome: "Desconfiado", cor: "#b07a3a" },
    { n: 0, nome: "Neutro", cor: "#7d7262" }, { n: 1, nome: "Amistoso", cor: "#6f8f4a" }, { n: 2, nome: "Aliado", cor: "#3f8065" },
    { n: 3, nome: "Venerado", cor: "#c99a2e" }];
  const nivel = n => NIVEIS.find(x => x.n === Number(n)) || NIVEIS[3];
  const MESES = ["Caravana", "Pomo", "Keenvia", "Sirravia", "Vigília", "Prussvia", "Ceifa", "Contenda", "Clausura", "Pharstyth", "Véu", "Pyra"];

  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  // brasão da facção (montado, ou o antigo brasao/cor)
  const escudo = (f, px = 64) => desenharEmblema(emblemaDe(f), px);
  const dataJogo = j => (j && MESES[j.m] != null ? `${j.d} de ${MESES[j.m]} de ${j.y} DE` : "");
  const dataReal = iso => { try { return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch { return ""; } };
  // texto com quebras de linha e **negrito** simples
  const textoRico = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");

  /* ---------- conta ---------- */
  const conta = { user: null, mestre: false, nome: "", fichas: [] };
  async function entrar(usuario, senha) {
    const u = usuario.trim().toLowerCase();
    const emails = u.includes("@") ? [u] : [`${u}@players.rpg`, `${u}@mestre.rpg`];
    for (const email of emails) { const { error } = await sb.auth.signInWithPassword({ email, password: senha }); if (!error) return true; }
    return false;
  }
  async function carregarConta() {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return null;
    conta.user = session.user;
    const [m, f] = await Promise.all([sb.rpc("eh_mestre"), sb.from("fichas").select("id,nome,nome_personagem,owner_id").order("nome_personagem")]);
    conta.mestre = !!m.data;
    conta.fichas = (f.data || []).map(x => ({ id: x.id, nome: (x.nome_personagem || "").trim() || x.nome || x.id, minha: x.owner_id === session.user.id }));
    const minhas = conta.fichas.filter(x => x.minha);
    conta.nome = conta.mestre ? "Mestre" : minhas.map(x => x.nome).join(", ") || session.user.email.split("@")[0];
    return conta;
  }
  async function sair() { await sb.auth.signOut(); location.reload(); }
  async function hojeMalkharya() {
    const { data } = await sb.from("timelines").select("configuracao").eq("slug", "publica").maybeSingle();
    const h = data?.configuracao?.hoje;
    return h && Number.isFinite(+h.d) ? { d: +h.d, m: +h.m, y: +h.y } : null;
  }
  const podeMexer = autor => conta.mestre || (conta.user && autor === conta.user.id);

  function avisar(t, erro = false) {
    let el = document.getElementById("toast");
    if (!el) { el = document.createElement("div"); el.id = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
    el.textContent = t; el.className = erro ? "on erro" : "on";
    clearTimeout(avisar.t); avisar.t = setTimeout(() => (el.className = ""), erro ? 6000 : 3200);
    if (!erro) window.Som?.tocar("papel", 0.5); else window.Som?.tocar("batida", 0.4);
  }
  async function rodar(p, ok) {
    const { data, error } = await p;
    if (error) {
      console.warn(error);
      avisar(/row-level security|permission denied/i.test(error.message) ? "Sua conta não tem permissão para isso." : error.message, true);
      return null;
    }
    if (ok) avisar(ok);
    return data ?? true;
  }

  window.Faccoes = { sb, TIPOS, SECOES, BRASOES, CORES, NIVEIS, nivel, MESES, esc, norm, escudo, dataJogo, dataReal, textoRico,
    conta, entrar, carregarConta, sair, hojeMalkharya, podeMexer, avisar, rodar, ICONES,
    BANDEIRAS, DIVISOES, TINTAS, SIMBOLOS, emblemaDe, desenharEmblema, emblemaAleatorio };
})();
