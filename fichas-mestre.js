/* Mestre na ficha de jogador (index_beta.html): seletor com todas as fichas.

   A conta de Mestre não tem ficha própria. Ao entrar, vê a lista das fichas dos
   jogadores e abre qualquer uma em index_beta.html?ficha=<id>, só para leitura: quem
   decide o que cada conta lê é o banco (policy fichas_mestre_ler), e a edição
   continua só do dono (isOwner). Trocar de ficha recarrega a página, para nada
   de uma ficha (condições, maestria, PM) sobrar na outra.

   Carregado no <head>: a ficha já consulta window.FichasMestre ao iniciar. */
(function () {
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const idNaUrl = () => new URLSearchParams(location.search).get("ficha") || "";
  const inicio = () => location.pathname;
  const api = { ativo: false, ehMestre, fichaPedida, abrirSeletor, voltarAoLogin };

  async function ehMestre(sb) {
    const { data, error } = await sb.rpc("eh_mestre");
    if (error) console.warn("eh_mestre:", error.message);
    return !error && data === true;
  }

  // id da ficha que o Mestre pediu pela URL; null para jogador (a URL é ignorada)
  async function fichaPedida(sb) {
    const id = idNaUrl();
    if (!id || !(await ehMestre(sb))) return null;
    api.ativo = true;
    document.body.classList.add("ficha-do-mestre");
    criarVoltar();
    return id;
  }

  // sair da conta: página limpa, sem ?ficha= nem o seletor
  function voltarAoLogin() { location.replace(inicio()); }

  function criarVoltar() {
    const controle = document.querySelector(".edit-mode-control");
    if (!controle || document.getElementById("voltarFichas")) return;
    const a = document.createElement("a");
    a.id = "voltarFichas";
    a.className = "logout-button";
    a.href = inicio();
    a.title = "Voltar à lista de fichas";
    a.textContent = "← Fichas";
    const aviso = document.createElement("span");
    aviso.id = "fichaSoLeitura";
    aviso.textContent = "Só leitura";
    controle.prepend(a);
    controle.append(aviso);
  }

  function cartao(f) {
    const nome = (f.nome_personagem || "").trim() || f.id;
    const detalhe = [f.classe_nome, f.raca_nome].map(t => (t || "").trim()).filter(Boolean).join(" · ");
    const retrato = /^(https?:|data:image\/)/i.test(f.retrato_url || "") ? f.retrato_url : "";
    return `<li><a href="?ficha=${encodeURIComponent(f.id)}">
      <span class="fm-retrato" aria-hidden="true">${esc(nome[0].toUpperCase())}${retrato ? `<img src="${esc(retrato)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>
      <span class="fm-texto"><strong>${esc(nome)}</strong>${detalhe ? `<span>${esc(detalhe)}</span>` : ""}<span>Nível ${esc(f.nivel ?? 1)}</span></span></a></li>`;
  }

  async function abrirSeletor(sb) {
    api.ativo = true;
    let tela = document.getElementById("fichasMestre");
    if (!tela) {
      tela = document.createElement("div");
      tela.id = "fichasMestre";
      tela.innerHTML = `<main><header><h1>Fichas dos jogadores</h1><button type="button" data-sair>Sair</button></header>
        <p class="fm-estado" role="status"></p><ul></ul></main>`;
      document.body.append(tela);
      document.body.classList.add("escolhendo-ficha");
      tela.querySelector("[data-sair]").addEventListener("click", async () => {
        const { error } = await sb.auth.signOut();
        if (error) { estado.textContent = "Não foi possível sair. Tente de novo."; return; }
        voltarAoLogin();
      });
    }
    const estado = tela.querySelector(".fm-estado"), ul = tela.querySelector("ul");
    estado.textContent = "Carregando…";
    const { data, error } = await sb.from("fichas").select("id,nome_personagem,classe_nome,raca_nome,nivel,retrato_url");
    if (error) {
      console.error("Lista de fichas:", error);
      estado.innerHTML = `Não foi possível carregar as fichas. <button type="button">Tentar de novo</button>`;
      estado.querySelector("button").addEventListener("click", () => abrirSeletor(sb));
      return;
    }
    const nome = f => (f.nome_personagem || "").trim() || f.id;
    const fichas = [...(data || [])].sort((a, b) => nome(a).localeCompare(nome(b), "pt-BR"));
    const sumiu = idNaUrl() && !fichas.some(f => f.id === idNaUrl());
    estado.textContent = sumiu ? "A ficha desse link não existe mais. Escolha outra." : fichas.length ? "" : "Nenhuma ficha cadastrada.";
    ul.innerHTML = fichas.map(cartao).join("");
  }

  const css = document.createElement("style");
  css.textContent = `
#voltarFichas{order:-1;text-decoration:none}
#fichaSoLeitura{padding:7px 11px;border-radius:20px;background:#2a2018e6;color:#f3ead6;font-size:12px;font-weight:bold;white-space:nowrap}
.ficha-do-mestre .edit-switch{display:none}
body.escolhendo-ficha{overflow:hidden}
#fichasMestre{position:fixed;inset:0;z-index:3000;overflow-y:auto;padding:48px 20px 96px;background:linear-gradient(180deg,#221a12 0,#14120f 420px);color:#f1e8d6;font:400 17px/1.4 'Alegreya Sans',system-ui,sans-serif}
#fichasMestre main{max-width:940px;margin:0 auto}
#fichasMestre header{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:24px}
#fichasMestre h1{margin:0;font:600 clamp(24px,4vw,34px)/1.15 Cinzel,Georgia,serif;color:#f1e8d6}
#fichasMestre button{min-height:44px;padding:0 18px;font:600 14px Cinzel,Georgia,serif;color:#f3d6a0;background:transparent;border:1px solid #8a6e4a;border-radius:999px;cursor:pointer}
#fichasMestre button:hover{background:#d9b9821f}
#fichasMestre .fm-estado{margin:0 0 16px;color:#c9bba3}
#fichasMestre .fm-estado:empty{display:none}
#fichasMestre ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(min(280px,100%),1fr));gap:12px}
#fichasMestre li a{display:flex;align-items:center;gap:14px;height:100%;padding:12px;color:inherit;text-decoration:none;background:#221d17;border:1px solid #5e4c3666;border-radius:14px;transition:background .2s,border-color .2s}
#fichasMestre li a:hover{background:#2b241c;border-color:#d9b982}
#fichasMestre a:focus-visible,#fichasMestre button:focus-visible{outline:2px solid #f3d6a0;outline-offset:2px}
#fichasMestre .fm-retrato{position:relative;flex:none;width:72px;height:72px;display:grid;place-items:center;overflow:hidden;border-radius:10px;background:#14120f;color:#d9b982;font:600 28px Cinzel,Georgia,serif}
#fichasMestre .fm-retrato img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 30%}
#fichasMestre .fm-texto{min-width:0;display:grid;gap:2px;color:#c9bba3;font-size:15px}
#fichasMestre .fm-texto strong{color:#f1e8d6;font:600 17px/1.2 Cinzel,Georgia,serif;overflow-wrap:anywhere}`;
  document.head.append(css);

  window.FichasMestre = api;
})();
