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
  const CORES = ["#8e2a1f", "#b5562a", "#b8891f", "#5d7a2e", "#2f6b54", "#2e5f73", "#2f4a8a", "#5b3a87", "#7a2f5f", "#4a4038", "#1f1b18", "#c9b48a"];
  // -3..3: como o personagem acha que está com a facção
  const NIVEIS = [
    { n: -3, nome: "Inimigo jurado", cor: "#7d1f17" }, { n: -2, nome: "Hostil", cor: "#a8442f" }, { n: -1, nome: "Desconfiado", cor: "#b07a3a" },
    { n: 0, nome: "Neutro", cor: "#7d7262" }, { n: 1, nome: "Amistoso", cor: "#6f8f4a" }, { n: 2, nome: "Aliado", cor: "#3f8065" },
    { n: 3, nome: "Venerado", cor: "#c99a2e" }];
  const nivel = n => NIVEIS.find(x => x.n === Number(n)) || NIVEIS[3];
  const MESES = ["Caravana", "Pomo", "Keenvia", "Sirravia", "Vigília", "Prussvia", "Ceifa", "Contenda", "Clausura", "Pharstyth", "Véu", "Pyra"];

  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const brasaoOk = b => (BRASOES.includes(b) ? b : "escudo-partido");
  // escudo: forma de brasão na cor da facção, desenho em pergaminho por cima
  const escudo = (f, px = 64) => `<span class="escudo" style="--cor:${esc(/^#[0-9a-f]{6}$/i.test(f?.cor) ? f.cor : "#8e2a1f")};--px:${px}px" aria-hidden="true">` +
    `<i style="--ico:url('${ICONES}${brasaoOk(f?.brasao)}.svg')"></i></span>`;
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
    conta, entrar, carregarConta, sair, hojeMalkharya, podeMexer, avisar, rodar, ICONES };
})();
