/* Aviso de mantimentos da Base da Equipe na Timeline (só para Mestres).

   Usa a data "hoje" da timeline aberta (cfg.hoje de Timeline.html). Quando o
   Mestre avança a data e algum mantimento passa do limite calculado
   (quantidade ÷ consumo por pessoa × pessoas, a partir da última contagem),
   aparece um quadro no canto com o link para a aba Mantimentos da base.
   A conta é a mesma de base.html. Não escreve nada no banco. */
(function () {
  const MES = ["Caravana","Pomo","Keenvia","Sirravia","Vigília","Prussvia","Ceifa","Contenda","Clausura","Pharstyth","Véu","Pyra"];
  const idx = p => p && Number.isFinite(+p.d) ? +p.y * 360 + +p.m * 30 + +p.d - 1 : null;
  const partes = i => { const y = Math.floor(i / 360), r = i - y * 360; return { y, m: Math.floor(r / 30), d: r % 30 + 1 }; };
  const fd = p => `${p.d} de ${MES[p.m]} de ${p.y}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const LINK_BASE = new URL("base.html#mantimentos", document.currentScript?.src || location.href).href;
  const cliente = () => (typeof sb !== "undefined" ? sb : null);
  const hojeAtual = () => (typeof cfg !== "undefined" && cfg?.hoje ? cfg.hoje : null);

  let mestre = null, dados = [], fechadoChave = "", ultimaBusca = 0;

  async function ehMestre() {
    const c = cliente(); if (!c) return false;
    const { data: { session } } = await c.auth.getSession();
    if (!session) { mestre = null; return false; }
    if (mestre === null) { const { data } = await c.rpc("eh_mestre"); mestre = !!data; }
    return mestre;
  }

  async function buscar() {
    const c = cliente();
    const [m, b] = await Promise.all([
      c.from("base_mantimentos").select("id,base_id,nome,quantidade,consumo_pessoa_dia,pessoas,contado_em"),
      c.from("bases").select("id,equipe_nome")
    ]);
    if (m.error || b.error) return;
    const nomes = Object.fromEntries((b.data || []).map(x => [x.id, x.equipe_nome]));
    dados = (m.data || []).map(t => ({ ...t, baseNome: nomes[t.base_id] || "Base" }));
    ultimaBusca = Date.now();
  }

  function calcular() {
    const h = idx(hojeAtual());
    if (h == null) return [];
    return dados.flatMap(t => {
      const consumo = num(t.consumo_pessoa_dia) * num(t.pessoas), c = idx(t.contado_em);
      if (!(consumo > 0) || c == null) return [];
      const fim = c + Math.floor(num(t.quantidade) / consumo), restam = fim - h;
      if (restam > 3) return [];
      return [{ t, fim, restam, acabou: restam < 0 }];
    }).sort((a, b) => a.restam - b.restam);
  }

  function painel() {
    let p = document.getElementById("baseAvisosMant");
    if (p) return p;
    p = document.createElement("aside");
    p.id = "baseAvisosMant";
    p.setAttribute("role", "status");
    p.style.cssText = "position:fixed;right:14px;bottom:14px;z-index:9995;max-width:min(360px,calc(100vw - 28px));padding:12px 14px 12px 16px;" +
      "border-radius:12px;background:#fbe9e3;color:#5e1a12;border:1px solid #d7a094;box-shadow:0 10px 28px rgba(30,18,8,.3);font:14px/1.45 Georgia,serif";
    document.body.append(p);
    return p;
  }

  function desenhar() {
    const lista = calcular();
    const chave = lista.map(x => `${x.t.id}:${x.acabou}`).join("|");
    const p = document.getElementById("baseAvisosMant");
    if (!lista.length || chave === fechadoChave) { if (p) p.remove(); return; }
    const el = p || painel();
    const acabou = lista.some(x => x.acabou);
    el.innerHTML = `<button type="button" aria-label="Fechar" style="float:right;border:0;background:none;font-size:18px;line-height:1;cursor:pointer;color:inherit">×</button>
      <strong>${acabou ? "⚠ Mantimentos esgotados" : "⏳ Mantimentos acabando"}</strong>
      <ul style="margin:6px 0 8px;padding-left:18px">${lista.map(x => `<li>${esc(x.t.nome)} <span style="opacity:.75">(${esc(x.t.baseNome)})</span>: ${x.acabou ? `acabou em ${fd(partes(x.fim + 1))}` : `dura até ${fd(partes(x.fim))}`}</li>`).join("")}</ul>
      <a href="${LINK_BASE}" style="color:#8e2a1f;font-weight:600">Abrir a base →</a>`;
    el.querySelector("button").onclick = () => { fechadoChave = chave; el.remove(); };
  }

  async function verificar() {
    try {
      if (!(await ehMestre())) return;
      if (Date.now() - ultimaBusca > 60000) await buscar();
      desenhar();
    } catch (e) { console.warn("Avisos da base:", e); }
  }

  // a data muda pelo formulário da Timeline: confere logo depois de mexer nela
  document.addEventListener("input", ev => { if (["hd", "hm", "hy"].includes(ev.target?.id)) setTimeout(desenhar, 50); }, true);
  setTimeout(verificar, 3000);
  setInterval(verificar, 15000);
})();
