/* Timeline.html → "Timelines dos jogadores": lista as timelines pessoais que os jogadores
   enviaram (Edge Function timeline-sync, só para o mestre) e abre cada uma, só para leitura,
   na Timeline Individual (?jogador=<id>). */
(function () {
  const FN = "https://drkcfrhjgkztdtneuofr.supabase.co/functions/v1/timeline-sync";
  const KEY = "sb_publishable_qza2ryuCGa1OznotsuKjUw_i2uH1IlY";
  const $ = s => document.querySelector(s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  async function abrir() {
    const dlg = $("#jogadoresDlg"), box = $("#jogadoresLista");
    box.innerHTML = '<p class="tj-vazio">Carregando…</p>';
    dlg.showModal();
    const s = (await sb.auth.getSession()).data.session;
    if (!s) { box.innerHTML = '<p class="tj-vazio">Entre com a conta do mestre.</p>'; return; }
    try {
      const r = await fetch(FN + "?lista=1", { headers: { "Authorization": `Bearer ${s.access_token}`, "apikey": KEY } });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `HTTP ${r.status}`);
      if (!d.timelines.length) { box.innerHTML = '<p class="tj-vazio">Nenhum jogador enviou a timeline ainda. Ela chega quando o jogador entra com a conta na Timeline Individual.</p>'; return; }
      box.innerHTML = d.timelines.map(t => `
        <a class="tj-item" href="Timeline Individual.html?jogador=${encodeURIComponent(t.id)}" target="_blank" rel="noopener">
          <b>${esc(t.personagens.length ? t.personagens.join(", ") : t.usuario)}</b>
          <small>${esc(t.usuario)}, ${t.eventos} evento(s), atualizada em ${esc(new Date(t.atualizadoEm).toLocaleString("pt-BR"))}</small>
        </a>`).join("");
    } catch (e) {
      console.error("timelines-jogadores:", e);
      box.innerHTML = `<p class="tj-vazio">${esc(e.message)}</p>`;
    }
  }

  $("#jogadoresBtn").onclick = abrir;
  $("#jogadoresFechar").onclick = () => $("#jogadoresDlg").close();
})();
