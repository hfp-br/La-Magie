/* Campos de vida que crescem com o número (index.html e npcsync.html).
   Os campos de PV têm largura fixa (62 px na aba de status, 50 px no combate). Com vida de 4 dígitos ou mais
   o número ficava apertado ou cortado. Aqui cada campo ganha a largura dos dígitos que tem, nunca menos que a
   original, e o quadro em volta acompanha (a grade e os chips já se ajustam ao conteúdo).
   O valor também muda por código (sincronização, dano, descanso), sem evento de input, por isso a checagem
   periódica, que é barata: só mexe no estilo quando a quantidade de caracteres muda. */
(function () {
  const IDS = ["hpCurrent", "hpTemp", "combatHP", "combatTempHP"];
  const base = new Map();   // largura original de cada campo, em px
  const vista = new Map();  // último comprimento aplicado

  function ajusta(el) {
    if (!el) return;
    if (!base.has(el)) {
      const w = el.getBoundingClientRect().width;
      if (!w) return;                       // aba escondida: mede quando aparecer
      base.set(el, w);
    }
    const n = String(el.value ?? "").length;
    if (vista.get(el) === n) return;
    vista.set(el, n);
    const cs = getComputedStyle(el);
    const ctx = ajusta.ctx || (ajusta.ctx = document.createElement("canvas").getContext("2d"));
    ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    const txt = (el.value || "0") + "0";    // um dígito de folga para o cursor
    const pad = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) + 4;
    const quer = Math.ceil(ctx.measureText(txt).width + pad);
    el.style.width = quer > base.get(el) ? quer + "px" : "";
  }

  function tudo() { IDS.forEach(id => ajusta(document.getElementById(id))); }

  document.addEventListener("input", e => { if (IDS.includes(e.target.id)) ajusta(e.target); });
  document.addEventListener("change", e => { if (IDS.includes(e.target.id)) ajusta(e.target); });
  window.addEventListener("load", tudo);
  setInterval(tudo, 500);
})();
