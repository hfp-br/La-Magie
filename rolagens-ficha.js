/* Rolagens no Discord: publica na tabela ficha_rolagens os totais que esta ficha já mostra
   (perícias, atributos, ataque mágico e ataques). Não altera a ficha.
   Quem lê é o bot Mini-Mestre. Só o dono da ficha publica. */
(() => {
  const ATRIBUTOS = { str: "Força", dex: "Destreza", con: "Constituição", int: "Inteligência", wis: "Sabedoria", cha: "Carisma" };
  const texto = el => String(el?.textContent ?? "").trim();
  const numero = t => { const m = String(t ?? "").replace(/[−–]/g, "-").match(/[+-]?\d+/); return m ? Number(m[0]) : null; };
  let ultimo = "", timer = null;

  function ataque(a) {
    const card = [...document.querySelectorAll("#attacks [data-attack-id]")].find(el => el.dataset.attackId === String(a.id));
    const acerto = numero(texto(card?.querySelector(".attack-hit")));
    // no modo edição o card vira formulário e não mostra totais
    if (acerto === null) return null;
    const dado = String(a.die ?? "").trim();
    const dano = texto(card.querySelector(".attack-damage"));
    const critico = texto(card.querySelector(".attack-critical")).match(/^(\d+).*×(\d+)/);
    return {
      nome: String(a.name ?? "").trim(), acerto, dado,
      // o que a ficha soma depois do dado da arma; separado porque o crítico só multiplica o dado
      bonusDano: dano.startsWith(dado) ? dano.slice(dado.length) : "",
      tipo: String(a.type ?? "").trim(),
      margem: critico ? Number(critico[1]) : 20, multiplicador: critico ? Number(critico[2]) : 2
    };
  }

  function coletar() {
    const ataques = (conteudo?.ataques ?? []).map(ataque);
    if (ataques.includes(null)) return null;
    const testes = [...document.querySelectorAll(".skill")]
      .map(l => ({ nome: l.dataset.name, tipo: "pericia", bonus: numero(texto(l.querySelector(".skill-total"))) }));
    for (const [id, nome] of Object.entries(ATRIBUTOS))
      testes.push({ nome, tipo: "atributo", bonus: numero(texto(document.getElementById(`${id}Mod`))) });
    testes.push({ nome: "Ataque mágico", tipo: "magia", bonus: numero(texto(document.getElementById("spellAttack"))) });
    if (testes.some(t => !t.nome || t.bonus === null)) return null;
    return { versao: 1, nome: texto(document.getElementById("charName")), testes, ataques: ataques.filter(a => a.nome) };
  }

  async function publicar() {
    const id = typeof FICHA_ID !== "undefined" ? FICHA_ID : null;
    if (!id || !isOwner) return;
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return;
    const dados = coletar();
    if (!dados || id !== FICHA_ID || !isOwner) return;
    const assinatura = id + JSON.stringify(dados);
    if (assinatura === ultimo) return;
    const { error } = await sb.from("ficha_rolagens")
      .upsert({ ficha_id: id, dados, atualizado_em: new Date().toISOString() }, { onConflict: "ficha_id" });
    if (error) { console.warn("Rolagens do Discord não publicadas:", error.message); return; }
    ultimo = assinatura;
  }

  // junta mudanças seguidas numa publicação só; sem mudança, nada é enviado
  const agendar = () => { clearTimeout(timer); timer = setTimeout(() => publicar().catch(e => console.warn("Rolagens do Discord:", e)), 3000); };
  setInterval(agendar, 15000);
  agendar();
})();
