/* Exportar a ficha — jogador (index.html) e NPC (npcsync.html): JSON (backup) ou PDF.

   Só lê: nada é gravado na ficha nem no banco.
   - JSON do jogador: a linha da ficha no banco + o que está na tela agora.
   - JSON do NPC: todas as formas e imagens, no formato de "Exportar tudo" da
     biblioteca, então "Importar backup" aceita o arquivo.
   - PDF: abre a ficha diagramada para papel numa aba nova e chama a impressão
     do navegador ("Salvar como PDF"). Assim o retrato entra mesmo quando está
     num site que bloqueia download por script (Pinterest, por exemplo) e o
     texto do PDF continua selecionável. */
(function () {
  const controle = document.querySelector(".edit-mode-control");
  if (!controle) return;

  const ehNpc = typeof NPC_ID !== "undefined";
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const el = id => document.getElementById(id);
  const texto = id => (el(id)?.textContent || "").trim();
  const valor = id => String(el(id)?.value ?? "").trim();
  const lista = v => (Array.isArray(v) ? v : []);
  const numero = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
  const decimal = v => numero(v).toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const nomeFicha = () => texto("charName") || valor("configName") || "Personagem";
  const hoje = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  };
  const nomeArquivo = () => {
    const nome = nomeFicha().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/['’]/g, "")
      .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "personagem";
    return `la-magie-${ehNpc ? "npc" : "ficha"}-${nome}-${hoje()}`;
  };

  /* ---------- JSON ---------- */
  function dadosNpc() {
    if (!npcAtual) throw new Error("O NPC ainda não carregou.");
    const npc = structuredClone(npcAtual);
    npc.ficha = capturarFichaAtual();   // inclui o que acabou de ser digitado
    const forma = lista(npc.formas).find(f => f.id === npc.formaAtivaId);
    if (forma) forma.ficha = npc.ficha;
    return { formato: "la-magie-npcs", versao: 1, exportadoEm: new Date().toISOString(), pastas: [], npcs: [npc] };
  }

  async function dadosJogador() {
    const { data, error } = await sb.from("fichas").select("*").eq("id", FICHA_ID).single();
    if (error) throw error;
    const { owner_id, ...ficha } = data;   // o id da conta não vai no arquivo

    // edições feitas há instantes podem ainda não ter chegado ao banco: vale a tela
    Object.entries(FIELD_MAP).forEach(([id, campo]) => {
      const campoTela = el(id);
      if (!campoTela || !(campo in ficha)) return;
      const atual = getElementValue(campoTela);
      const vazio = ficha[campo] == null && !atual;
      if (!vazio && String(atual) !== String(ficha[campo] ?? "")) ficha[campo] = atual;
    });
    ficha.proficiencias = typeof listaProficiencias === "function" ? listaProficiencias() : [...document.querySelectorAll(".skill")]
      .filter(linha => linha.querySelector(".skill-prof")?.checked).map(linha => linha.dataset.name);
    ficha.conteudo_dinamico = { ...ficha.conteudo_dinamico, ...conteudo };

    return { formato: "la-magie-ficha", versao: 1, exportadoEm: new Date().toISOString(), ficha };
  }

  async function exportarJson() {
    const dados = ehNpc ? dadosNpc() : await dadosJogador();
    const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `${nomeArquivo()}.json`;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  /* ---------- PDF: dados ---------- */
  const ATRIBUTOS = [["str", "FOR"], ["dex", "DES"], ["con", "CON"], ["int", "INT"], ["wis", "SAB"], ["cha", "CAR"]];

  // cor da ficha, escurecida o bastante para ler sobre papel claro
  function corTinta() {
    const m = /^#?([0-9a-f]{6})$/i.exec(conteudo.theme?.baseColor || "");
    const [r, g, b] = (m ? m[1] : "b8955f").match(/../g).map(h => parseInt(h, 16) / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (d < 0.03) return { h: 30, s: 30, l: 26 };
    const s = d / (1 - Math.abs(2 * l - 1));
    const h = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
    return { h: Math.round(h), s: Math.round(Math.min(s, 0.62) * 100), l: Math.round(Math.max(0.18, Math.min(l, 0.28)) * 100) };
  }

  // texto colado de livro vem com quebra no meio da frase: se a linha não fecha em
  // pontuação e a próxima começa em minúscula, é a mesma frase
  const paragrafos = t => String(t || "").trim().replace(/([^\s.!?:;])[ \t]*\n[ \t]*(?=[a-zà-ÿ(])/g, "$1 ").split(/\n\s*\n/).filter(Boolean)
    .map(p => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
  const secao = (titulo, corpo, classe = "") => (corpo ? `<section class="${classe}"><h2>${esc(titulo)}</h2>${corpo}</section>` : "");
  const par = (rotulo, v) => (v && v !== "—" ? `<div><dt>${esc(rotulo)}</dt><dd>${esc(v)}</dd></div>` : "");

  // mesma conta de updateAttacks(), mas sem depender dos cards (que somem no modo edição)
  function ataque(a, mods, nivel) {
    const hitStat = a.stat || "str", danoStat = a.damageStat || hitStat;
    const modDano = danoStat === "none" ? 0 : numero(mods[danoStat]);
    const efeitos = getAttackEffects(a);
    const acerto = efeitos.reduce((t, e) => t + numero(e.bonusHit), getAttackSkillBonus(a.skill, hitStat, mods, nivel));
    let dano = (a.die || "—") + (modDano > 0 ? `+${modDano}` : modDano < 0 ? modDano : "");
    efeitos.forEach(e => {
      const b = String(e.bonusDamage || "").trim();
      if (b) dano += /^[+-]/.test(b) ? b : `+${b}`;
    });
    const margem = Math.max(1, Math.min(20, numero(a.critMargin ?? 20) - efeitos.reduce((t, e) => t + numero(e.bonusCritMargin), 0)));
    const detalhes = [a.subtitle, a.type, a.weaponRange && `alcance ${a.weaponRange}`, a.weaponAmmo && `munição: ${a.weaponAmmo}`,
      a.weaponReload && `recarga: ${a.weaponReload}`, a.weaponProperties].filter(Boolean).join(" · ");
    return `<tr><td><strong>${esc(a.name || "Ataque")}</strong>${detalhes ? `<small>${esc(detalhes)}</small>` : ""}</td>
      <td class="n">${fmt(acerto)}</td><td class="n dano">${dano.split(/(?=[+-])/).map(p => `<span>${esc(p)}</span>`).join("<wbr>")}</td><td class="n">${margem === 20 ? "20" : `${margem}–20`}/×${numero(a.critMultiplier ?? 2)}</td></tr>`;
  }

  const caracteristica = f => `<article><h3>${esc(f.name || "Sem nome")}</h3>${f.subtitle ? `<p class="sub">${esc(f.subtitle)}</p>` : ""}${paragrafos(f.description)}</article>`;

  function magia(m) {
    const nivel = numero(m.level);
    const dados = [nivel ? `${nivel}º nível` : "Truque", m.school, m.castingTime, m.range && `alcance ${m.range}`, m.duration,
      m.concentration && !/concentra/i.test(m.duration || "") && "concentração"].filter(Boolean).join(" · ");
    return `<article><h3>${esc(m.name || "Sem nome")}</h3><p class="sub">${esc(dados)}</p>${paragrafos(formatarTextoMagia(m.description || m.quickText))}</article>`;
  }

  function item(i) {
    const qtd = numero(i.quantidade), peso = numero(i.peso);
    const estado = i.estado === "broken" ? "quebrado" : i.estado === "disabled" ? "desativado" : "";
    const extras = [i.categoria, i.subtipo, estado, i.defenses?.resistances && `resistências: ${i.defenses.resistances}`,
      i.defenses?.immunities && `imunidades: ${i.defenses.immunities}`,
      ...lista(i.resources).map(r => `${r.name}: ${r.current}${r.max != null ? `/${r.max}` : ""}`)].filter(Boolean).join(" · ");
    return `<tr><td class="n">${decimal(qtd)}</td><td><strong>${esc(i.nome || "Item")}</strong>${extras ? ` <span class="sub">${esc(extras)}</span>` : ""}${i.descricao ? `<small>${esc(i.descricao).replace(/\n+/g, "<br>")}</small>` : ""}</td>
      <td class="n">${peso ? `${decimal(qtd * peso)} kg` : "—"}</td></tr>`;
  }

  /* ---------- PDF: página ---------- */
  function montarPagina() {
    const c = conteudo, nivel = Math.max(1, num("level")), mods = getMods(), cor = corTinta();
    // NPC: o retrato e o ajuste vêm da imagem principal da galeria
    const imagem = ehNpc ? obterImagemPrincipal() : null;
    const nome = nomeFicha(), urlRetrato = ehNpc ? imagem?.url || "" : valor("configPortraitUrl");
    const forma = ehNpc && lista(npcAtual?.formas).length > 1 ? obterFormaAtiva()?.nome : "";
    const retrato = /^(https?:|data:image\/)/i.test(urlRetrato) ? urlRetrato : "";
    const ajuste = imagem ? { x: imagem.portraitX, y: imagem.portraitY, zoom: imagem.portraitZoom } : c.portrait || {}, zoom = Math.max(1, 1 + numero(ajuste.zoom) / 100);
    const pvTemp = num("hpTemp");

    const vitais = [
      ["PV", `${num("hpCurrent")}<i>/${esc(texto("hpMax"))}</i>`, pvTemp ? `+${pvTemp} temp.` : ""],
      ["CA", esc(texto("armorClass"))], ["Iniciativa", esc(texto("initiative"))],
      ["Movimento", esc(texto("movementDisplay")).replace(/ ?m$/, "<i> m</i>")], ["Percepção", esc(texto("passivePerception")), "passiva"],
      ["Proficiência", esc(texto("profBonusTop"))]
    ].map(([r, v, n]) => `<div><span>${r}</span><b>${v}</b>${n ? `<em>${esc(n)}</em>` : ""}</div>`).join("");

    const atributos = ATRIBUTOS.map(([id, sigla]) =>
      `<div><span>${sigla}</span><b>${fmt(mods[id])}</b><em>${esc(getAttributeScore(id))}</em></div>`).join("");

    const pericias = [...document.querySelectorAll(".skill")].map(linha => {
      const treinada = linha.querySelector(".skill-prof")?.checked;
      const especializada = typeof periciaEspecializada === "function" && periciaEspecializada(linha.dataset.name);
      return `<li class="${treinada ? "t" : ""}"><i></i><span>${esc(linha.dataset.name)}${especializada ? " ★" : ""} <small>${esc(linha.querySelector(".skill-attr")?.textContent.trim())}</small></span><b>${esc(linha.querySelector(".skill-total")?.textContent.trim())}</b></li>`;
    }).join("");

    const ativos = lista(c.togglesCombate).filter(t => t.active).map(t => t.name).filter(Boolean);
    const ataques = lista(c.ataques).length ? `<table><thead><tr><th>Ataque</th><th class="n">Acerto</th><th class="n">Dano</th><th class="n">Crítico</th></tr></thead>
      <tbody>${c.ataques.map(a => ataque(a, mods, nivel)).join("")}</tbody></table>${ativos.length ? `<p class="nota">Valores com estes modificadores ligados: ${esc(ativos.join(", "))}.</p>` : ""}` : "";

    const recursos = lista(c.recursos).map(r => par(r.name || "Recurso",
      `${numero(r.current)}${r.max != null ? ` / ${r.max}` : ""}${numero(r.temp) ? ` (+${r.temp} temp.)` : ""}`)).join("");

    const conjura = Boolean(c.spellcasting?.enabled);
    const espacos = conjura ? getSpellSlotsForLevel(nivel).map((max, i) =>
      (max ? par(`Espaços de ${i + 1}º nível`, `${numero(c.spellcasting.currentSlots?.[i])} / ${max}`) : "")).join("") : "";
    const conjuracao = conjura ? par("CD de magia", texto("spellDC")) + par("Ataque mágico", texto("spellAttack")) + par("Atributo", texto("spellcastingAttribute")) + espacos : "";

    const grupo = (titulo, itens) => secao(titulo, lista(itens).map(caracteristica).join(""), "colunas");
    const moedas = [["T$", "moneyT"], ["PL", "moneyPL"], ["PO", "moneyPO"], ["PP", "moneyPP"], ["PC", "moneyPC"]]
      .map(([s, id]) => `<div><dt>${s}</dt><dd>${decimal(valor(id))}</dd></div>`).join("");
    const inventario = lista(c.inventario).length ? `<table class="itens"><thead><tr><th class="n">Qtd.</th><th>Item</th><th class="n">Peso</th></tr></thead><tbody>${c.inventario.map(item).join("")}</tbody></table>` : "";
    const magias = [...lista(c.magias)].sort((a, b) => numero(a.level) - numero(b.level));
    const acoes = lista(c.acoesCombate).map(a => par(a.name, a.type || "Ação")).join("");
    const lembretes = lista(c.lembretesCombate).filter(l => l.text).map(l => `<li>${esc(l.text)}</li>`).join("");

    return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(nomeArquivo())}</title>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=Alegreya+Sans:ital,wght@0,400;0,500;0,700;1,400&display=swap">
<style>
:root{--cor:hsl(${cor.h} ${cor.s}% ${cor.l}%);--fio:hsl(${cor.h} ${Math.round(cor.s * .6)}% 62%);--leve:hsl(${cor.h} ${Math.round(cor.s * .7)}% 92%);--tinta:#2a2018;--apagado:#665541}
@page{size:A4;margin:14mm 13mm 16mm;background:#fdfaf2;
  @bottom-left{content:${JSON.stringify(nome).replace(/</g, "\\3c ")};font:500 8.5pt "Alegreya Sans",sans-serif;color:#665541}
  @bottom-right{content:counter(page) " / " counter(pages);font:500 8.5pt "Alegreya Sans",sans-serif;color:#665541}}
*{box-sizing:border-box}
html{-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;color:var(--tinta);font:400 10.5pt/1.38 "Alegreya Sans",system-ui,sans-serif;font-variant-numeric:lining-nums}
h1,h2,h3,p,dl,dd,ul{margin:0;padding:0}
h1,h2,h3{font-family:Cinzel,Georgia,serif;color:var(--cor);break-after:avoid}
.topo{display:flex;gap:7mm;align-items:stretch;margin-bottom:6mm}
.topo>.quem{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center}
.retrato{flex:none;width:46mm;height:56mm;overflow:hidden;border:1.2pt solid var(--cor);outline:.5pt solid var(--fio);outline-offset:1.2mm;margin:1.4mm}
.retrato img{width:100%;height:100%;display:block;object-fit:cover}
h1{font-size:25pt;line-height:1.1;font-weight:700;overflow-wrap:anywhere}
.titulo{font-size:12pt;color:var(--apagado);margin:1.5mm 0 4mm}
.identidade{display:grid;grid-template-columns:repeat(3,1fr);gap:2.5mm 5mm;border-top:.8pt solid var(--cor);padding-top:3mm}
dt{font-size:8.5pt;color:var(--apagado)}
dd{font-weight:700;font-size:11pt;overflow-wrap:anywhere}
.caixas{display:grid;grid-template-columns:repeat(6,1fr);gap:2.5mm;margin-bottom:3mm}
.caixas div{display:flex;flex-direction:column;align-items:center;padding:2mm 1mm;border:.7pt solid var(--fio);border-radius:1.6mm;text-align:center;break-inside:avoid}
.caixas span{font-size:8.5pt;color:var(--apagado)}
.caixas b{font:600 16pt/1.25 Cinzel,Georgia,serif;white-space:nowrap}
.caixas b i{font:500 11pt "Alegreya Sans",sans-serif;color:var(--apagado)}
.caixas em{font-style:normal;font-size:8.5pt;color:var(--apagado)}
.vitais div{background:var(--leve)}
section{margin-top:6mm}
h2{font-size:13pt;font-weight:600;padding-bottom:1mm;margin-bottom:2.5mm;border-bottom:.8pt solid var(--cor)}
.pericias{list-style:none;columns:3;column-gap:7mm}
.pericias li{break-inside:avoid;display:flex;align-items:center;gap:2mm;padding:.55mm 0;border-bottom:.4pt solid var(--leve)}
.pericias i{flex:none;width:2.2mm;height:2.2mm;border:.7pt solid var(--cor);border-radius:50%}
.pericias .t i{background:var(--cor)}.pericias .t span{font-weight:700}
.pericias span{flex:1}.pericias small{font-size:8pt;font-weight:400;color:var(--apagado)}
table{width:100%;border-collapse:collapse}
thead{display:table-header-group}
th{font-size:8.5pt;font-weight:500;color:var(--apagado);text-align:left;padding:0 1.5mm 1mm}
td{vertical-align:top;padding:1.2mm 1.5mm;border-top:.4pt solid var(--fio)}
tr{break-inside:avoid}
.n{text-align:right;white-space:nowrap;font-variant-numeric:lining-nums tabular-nums}td.n{font-weight:700}
.n.dano{width:44mm}td.dano{white-space:normal}td.dano span{white-space:nowrap}
td small{display:block;font-size:9pt;line-height:1.3;color:var(--apagado)}
.itens th:first-child,.itens td:first-child{width:12mm}
.itens td:last-child{font-weight:400}
.nota{font-size:9pt;color:var(--apagado);margin-top:1.5mm}
.fichas{display:grid;grid-template-columns:repeat(4,1fr);gap:2.5mm 4mm}.fichas div{break-inside:avoid}
.lembretes{padding-left:4mm}
.colunas{columns:2;column-gap:8mm}
.colunas h2{column-span:all}
article{margin-bottom:4mm}
article h3{font-size:11pt;font-weight:600;line-height:1.25}
article p{orphans:3;widows:3;overflow-wrap:anywhere}
article p+p{margin-top:1.4mm}
article .sub{break-after:avoid}
.sub{color:var(--apagado);font-size:9.5pt}
.moedas{display:flex;flex-wrap:wrap;gap:3mm 8mm;margin-top:4mm;break-inside:avoid}
.notas p+p{margin-top:1.5mm}
.barra{display:none}
@media screen{
  html{background:#14120f}
  body{max-width:210mm;margin:76px auto 32px;padding:14mm 13mm;background:#fdfaf2}
  .barra{position:fixed;inset:0 0 auto;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:10px 16px;background:#1b1713;color:#f1e8d6;border-bottom:1px solid #8a6e4a;font-size:15px}
  .barra button{flex:none;min-height:44px;padding:0 20px;border:1px solid #f3d6a0;border-radius:8px;background:#d9b982;color:#20170c;font:600 14px Cinzel,Georgia,serif;cursor:pointer}
  .barra button:hover{background:#f3d6a0}
  .barra button:focus-visible{outline:2px solid #f3d6a0;outline-offset:3px}
}
@media screen and (max-width:700px){
  body{padding:20px 16px}
  .colunas{columns:1}.pericias{columns:1}
  .caixas{grid-template-columns:repeat(3,1fr)}.identidade,.fichas{grid-template-columns:repeat(2,1fr)}
  .topo{flex-direction:column}
}
</style></head><body>
<div class="barra"><span>Na janela de impressão, escolha <strong>Salvar como PDF</strong>.</span><button type="button" onclick="window.print()">Salvar PDF</button></div>
<header class="topo"><div class="quem"><h1>${esc(nome)}</h1><p class="titulo">${esc([valor("configSubtitle"), forma].filter(Boolean).join(" · "))}</p>
<dl class="identidade">${par("Nível", String(nivel))}${par("Classe", valor("configClassName"))}${par("Raça", valor("configRaceName"))}${par("Antecedente", valor("configBackgroundName"))}${par("Origem", valor("configOriginName") || c.origemNome)}${par("Experiência", decimal(num("xp")))}</dl></div>
${retrato ? `<div class="retrato"><img src="${esc(retrato)}" alt="Retrato de ${esc(nome)}" onerror="this.parentNode.remove()" style="object-position:${numero(ajuste.x ?? 50)}% ${numero(ajuste.y ?? 30)}%;transform-origin:${numero(ajuste.x ?? 50)}% ${numero(ajuste.y ?? 30)}%;transform:scale(${zoom})"></div>` : ""}</header>
<div class="caixas vitais">${vitais}</div><div class="caixas">${atributos}</div>
${secao("Perícias", `<ul class="pericias">${pericias}</ul><p class="nota">Círculo cheio: treinada. ★: especializada.</p>`)}
${secao("Ataques", ataques)}${secao("Recursos", recursos && `<dl class="fichas">${recursos}</dl>`)}${secao("Conjuração", conjuracao && `<dl class="fichas">${conjuracao}</dl>`)}${secao("Ações de combate", acoes && `<dl class="fichas">${acoes}</dl>`)}${secao("Lembretes", lembretes && `<ul class="lembretes">${lembretes}</ul>`)}
${secao("Magias", magias.map(magia).join(""), "colunas")}
${grupo(valor("configClassName") || "Classe", c.classe)}${grupo(valor("configRaceName") || "Raça", c.raca)}${grupo("Talentos", c.talentos)}${grupo("Obsidiana", c.obsidiana)}${grupo("Origem", c.origem)}${grupo("Antecedente", c.antecedente)}
${secao("Equipamento", `${inventario}<dl class="moedas">${moedas}<div><dt>Peso</dt><dd>${esc(decimal(calcularPesoInventario()))} kg de ${esc(texto("weightLimit").replace(/(\d)\.(\d)/, "$1,$2"))}</dd></div></dl>`)}
${secao("Notas", paragrafos(valor("normalNotes")), "notas")}${secao("Notas de combate", paragrafos(valor("combatNotes")), "notas")}
<script>
/* imprime só depois de carregar fontes e retrato (no máximo 8 s de espera) */
(async () => {
  const pausa = new Promise(ok => setTimeout(ok, 8000));
  const carregou = new Promise(ok => (document.readyState === "complete" ? ok() : addEventListener("load", ok, { once: true })));
  await Promise.race([carregou.then(() => document.fonts.ready), pausa]);
  window.print();
})();
<\/script></body></html>`;
  }

  function exportarPdf() {
    if (ehNpc && !npcAtual) throw new Error("O NPC ainda não carregou.");
    const url = URL.createObjectURL(new Blob([montarPagina()], { type: "text/html;charset=utf-8" }));
    const aba = window.open(url, "_blank");   // no próprio clique, senão o navegador bloqueia
    if (!aba) {
      URL.revokeObjectURL(url);
      throw new Error("O navegador bloqueou a aba nova. Permita pop-ups neste site e tente de novo.");
    }
  }

  /* ---------- botão e janela ---------- */
  const css = document.createElement("style");
  css.textContent = `
/* no celular, Exportar + Sair + Edição ficam acima das abas, sem cobri-las */
@media(max-width:700px){body{padding-top:104px!important}}
${ehNpc ? `/* a ficha de NPC tem mais botões: duas linhas */
@media(max-width:700px){body{padding-top:148px!important}.edit-mode-control{left:18px;flex-wrap:wrap;justify-content:flex-end}.edit-mode-control .logout-button{white-space:nowrap}}` : ""}
#exportarFicha:hover{color:var(--sand-5,#3d2b1d);border-color:var(--sand-5,#3d2b1d)}
#exportarFichaJanela{width:min(420px,calc(100% - 32px));padding:22px;color:#f1e8d6;background:#221d17;border:1px solid #8a6e4a;border-radius:16px;box-shadow:0 24px 60px #000a;font:400 16px/1.45 'Alegreya Sans',system-ui,sans-serif}
#exportarFichaJanela::backdrop{background:#14120fb3}
#exportarFichaJanela h2{margin:0 0 14px;font:600 21px/1.2 Cinzel,Georgia,serif;color:#f1e8d6}
#exportarFichaJanela button{font:inherit;color:inherit;cursor:pointer;border:1px solid #6b5640;border-radius:10px;background:#2b241c;transition:background .2s,border-color .2s}
#exportarFichaJanela button:hover{background:#3a3025;border-color:#d9b982}
#exportarFichaJanela button:focus-visible{outline:2px solid #f3d6a0;outline-offset:2px}
#exportarFichaJanela button:disabled{opacity:.6;cursor:wait}
#exportarFichaJanela [data-formato]{display:block;width:100%;margin-bottom:10px;padding:12px 14px;text-align:left}
#exportarFichaJanela [data-formato] strong{display:block;color:#f3d6a0;font-size:17px}
#exportarFichaJanela [data-formato] span{color:#c9bba3;font-size:15px}
#exportarFichaJanela .erro{margin:0 0 10px;color:#ffb2a6}
#exportarFichaJanela .erro:empty{display:none}
#exportarFichaJanela .fechar{min-height:44px;padding:0 18px;background:transparent}`;
  document.head.append(css);

  const botao = document.createElement("button");
  botao.id = "exportarFicha";
  botao.type = "button";
  botao.className = "logout-button";
  botao.textContent = "Exportar";
  controle.prepend(botao);

  const janela = document.createElement("dialog");
  janela.id = "exportarFichaJanela";
  janela.setAttribute("aria-labelledby", "exportarFichaTitulo");
  janela.innerHTML = `<h2 id="exportarFichaTitulo">Exportar ficha</h2>
    <button type="button" data-formato="pdf"><strong>PDF</strong><span>Ficha completa, pronta para ler ou imprimir</span></button>
    <button type="button" data-formato="json"><strong>JSON</strong><span>${ehNpc ? "Backup com todas as formas; dá para importar na lista de NPCs" : "Backup com todos os dados da ficha"}</span></button>
    <p class="erro" role="alert"></p>
    <button type="button" class="fechar">Fechar</button>`;
  document.body.append(janela);

  const erro = janela.querySelector(".erro");
  botao.addEventListener("click", () => { erro.textContent = ""; janela.showModal(); });
  janela.querySelector(".fechar").addEventListener("click", () => janela.close());
  janela.addEventListener("click", e => { if (e.target === janela) janela.close(); });
  janela.querySelectorAll("[data-formato]").forEach(opcao => opcao.addEventListener("click", async () => {
    erro.textContent = "";
    opcao.disabled = true;
    try {
      await (opcao.dataset.formato === "pdf" ? exportarPdf() : exportarJson());
      janela.close();
    } catch (e) {
      console.error("Exportar ficha:", e);
      erro.textContent = `Não foi possível exportar. ${e?.message || "Tente de novo."}`;
    } finally {
      opcao.disabled = false;
    }
  }));
})();
