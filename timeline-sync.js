/* Timeline Individual: cópia da timeline pessoal para o mestre, em segundo plano.
   A timeline continua salva no navegador (IndexedDB). Com a conta logada, cada mudança também
   vai para a Edge Function timeline-sync, que grava timelines/<id da conta>.json na branch
   "timelines-jogadores" do repositório privado La-Magie-segredos. Cada conta só grava o próprio
   arquivo (a função tira o caminho do login). O mestre vê todas em Timeline.html → "Timelines
   dos jogadores", que abre esta página com ?jogador=<id> só para leitura.
   Usa os globais da página: sb, loadLocalEvents, loadLocalConfig, replaceLocalEvents,
   saveLocalConfig, LOCAL_TIMELINE, timelines, currentTimeline, switchTimeline, setSync. */
(function () {
  const FN = "https://drkcfrhjgkztdtneuofr.supabase.co/functions/v1/timeline-sync";
  const KEY = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const BASE_KEY = "laMagie.timelineSync.base"; // {conta, atualizadoEm} da última cópia que este navegador conhece
  const ESPERA = 4000;
  let timer = null, enviando = false, pendente = false, sessao = null, estado = "";

  const $ = s => document.querySelector(s);
  const base = () => { try { return JSON.parse(localStorage.getItem(BASE_KEY) || "null"); } catch { return null; } };
  const guardarBase = (atualizadoEm) => { try { localStorage.setItem(BASE_KEY, JSON.stringify({ conta: sessao?.user?.id, atualizadoEm })); } catch {} };

  async function chamar(metodo, query = "", corpo, keepalive = false) {
    const r = await fetch(FN + query, {
      method: metodo, keepalive,
      headers: { "Authorization": `Bearer ${sessao.access_token}`, "apikey": KEY, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(d.error || `HTTP ${r.status}`); e.status = r.status; throw e; }
    return d;
  }

  function mostrar(texto, tipo = "") {
    estado = texto;
    const el = $("#syncMestre");
    if (!el) return;
    el.textContent = texto;
    el.className = `b sync-mestre ${tipo}`.trim();
    el.title = sessao ? `Cópia para o mestre · conta ${sessao.user.email}` : "Entre com sua conta para o mestre ver sua timeline";
  }

  // sempre do IndexedDB (nunca do que está na tela, que pode ser a timeline pública)
  async function snapshot() {
    const [eventos, configuracao] = await Promise.all([loadLocalEvents(), loadLocalConfig()]);
    return { timeline: { configuracao: configuracao || LOCAL_TIMELINE.configuracao || {} }, eventos };
  }

  async function enviar(keepalive = false) {
    if (!sessao) return;
    if (enviando) { pendente = true; return; }
    enviando = true; pendente = false;
    mostrar("Enviando ao mestre…", "busy");
    try {
      const d = await chamar("POST", "", await snapshot(), keepalive);
      guardarBase(d.atualizadoEm);
      mostrar("Mestre vê · em dia", "ok");
    } catch (e) {
      console.error("timeline-sync:", e);
      mostrar(e.status === 401 ? "Entre de novo para enviar" : "Não enviou · tenta de novo", "err");
      if (e.status !== 401) { clearTimeout(timer); timer = setTimeout(enviar, 30000); }
    } finally {
      enviando = false;
      if (pendente) agendar();
    }
  }

  function agendar() {
    if (!sessao) return;
    mostrar("Mudanças a enviar…", "busy");
    clearTimeout(timer);
    timer = setTimeout(enviar, ESPERA);
  }

  // fechou/escondeu a aba com mudança esperando: manda já
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && timer && !enviando) { clearTimeout(timer); timer = null; enviar(true); }
  });

  // a cópia online mudou em outro navegador (ou este está vazio): pergunta qual vale
  async function conferirOnline() {
    let online;
    try { online = (await chamar("GET", "?minha=1")).timeline; }
    catch (e) {
      if (e.status !== 404) throw e;
      // ainda não há cópia online: só cria quando houver algo para mostrar ao mestre
      if ((await loadLocalEvents()).length) await enviar(); else mostrar("Mestre vê · em dia", "ok");
      return;
    }
    const b = base();
    if (b && b.conta === sessao.user.id && b.atualizadoEm === online.atualizadoEm) { await enviar(); return; }
    const locais = await loadLocalEvents();
    const chave = l => JSON.stringify([...l].map(e => [e.id, e.name, e.desc || "", Number(e.t), e.tags || []]).sort((a, b) => a[3] - b[3] || String(a[0]).localeCompare(b[0])));
    if (chave(locais) === chave(online.eventos)) { guardarBase(online.atualizadoEm); await enviar(); return; }
    const quando = new Date(online.atualizadoEm).toLocaleString("pt-BR");
    const trazer = online.eventos.length && confirm(
      `Sua timeline online (${online.eventos.length} evento(s), de ${quando}) é diferente da deste navegador (${locais.length} evento(s)).\n\n` +
      "OK: trazer a online para este navegador.\nCancelar: manter a deste navegador (ela vira a online).");
    if (trazer) {
      await replaceLocalEvents(online.eventos);
      if (online.configuracao) { await saveLocalConfig(online.configuracao); LOCAL_TIMELINE.configuracao = online.configuracao; }
      guardarBase(online.atualizadoEm);
      if (currentTimeline?.slug === "local") await switchTimeline("local");
      mostrar("Mestre vê · em dia", "ok");
    } else {
      await enviar();
    }
  }

  async function entrar() {
    const u = String($("#tsUser").value || "").trim().toLowerCase(), senha = $("#tsSenha").value;
    if (!u || !senha) { $("#tsErro").textContent = "Preencha usuário e senha."; return; }
    $("#tsErro").textContent = "Entrando…";
    const emails = u.includes("@") ? [u] : [`${u}@players.rpg`, `${u}@mestre.rpg`];
    for (const email of emails) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: senha });
      if (!error) {
        sessao = data.session; $("#tsLogin").close();
        if (window.TimelineSync.jogador) await abrirJogador(window.TimelineSync.jogador); else await iniciarJogador();
        return;
      }
    }
    $("#tsErro").textContent = "Usuário ou senha inválidos.";
  }

  async function iniciarJogador() {
    if (!sessao) { mostrar("Entrar para o mestre ver"); return; }
    try { await conferirOnline(); }
    catch (e) { console.error("timeline-sync:", e); mostrar("Cópia do mestre indisponível", "err"); }
  }

  // ?jogador=<id>: o mestre lendo a timeline de alguém (nada aqui grava no IndexedDB)
  async function abrirJogador(id) {
    if (!sessao) { setSync("Entre com a conta do mestre para ver timelines de jogadores", "err"); mostrar("Entrar"); return false; }
    setSync("Carregando timeline do jogador…", "busy");
    try {
      const [{ timeline: t }, lista] = await Promise.all([chamar("GET", `?id=${encodeURIComponent(id)}`), chamar("GET", "?lista=1").catch(() => ({ timelines: [] }))]);
      const info = lista.timelines.find(x => x.id === id);
      const nome = info?.personagens?.length ? info.personagens.join(", ") : (info?.usuario || t.dono.email);
      const remota = { id: `jogador:${id}`, slug: `jogador:${id}`, nome: `Timeline de ${nome}`, remota: true, configuracao: t.configuracao, eventos: t.eventos, atualizadoEm: t.atualizadoEm };
      timelines.splice(0, timelines.length, ...timelines.filter(x => x.slug === "publica"), remota);
      await switchTimeline(remota.slug);
      setSync(`Somente leitura · atualizada em ${new Date(t.atualizadoEm).toLocaleString("pt-BR")}`, "ok");
      const el = $("#syncMestre"); if (el) el.hidden = true;
      document.title = `${remota.nome} · La Magie`;
      return true;
    } catch (e) {
      console.error("timeline-sync:", e);
      setSync(e.status === 403 ? "Só o mestre vê timelines de jogadores" : "Não foi possível abrir esta timeline", "err");
      return false;
    }
  }

  window.TimelineSync = {
    jogador: new URLSearchParams(location.search).get("jogador"),
    mudou: agendar,
    async iniciar() {
      sessao = (await sb.auth.getSession()).data.session;
      sb.auth.onAuthStateChange((_ev, s) => { sessao = s; });
      $("#syncMestre").onclick = () => {
        if (!sessao) { $("#tsErro").textContent = ""; $("#tsLogin").showModal(); setTimeout(() => $("#tsUser").focus(), 0); }
        else if (!this.jogador) enviar();
      };
      $("#tsCancelar").onclick = () => $("#tsLogin").close();
      $("#tsEntrar").onclick = entrar;
      $("#tsSenha").addEventListener("keydown", e => { if (e.key === "Enter") entrar(); });
      if (this.jogador) return abrirJogador(this.jogador);
      await iniciarJogador();
    },
  };
})();
