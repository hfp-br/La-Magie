/* Maestria — regras e textos compartilhados pela aba da ficha (maestria-ficha.js)
   e pelo Gerenciador de Maestria (gerenciador_maestria.html).

   PV máximo = PV + (bônus do atributo × Maestria do PV)   atributo padrão: Constituição
              (bônus mínimo 1: com 0 ou menos soma só a maestria; o Mestre pode trocar o atributo)
   PM máximo = PM + (Maestria do PM × Nível de Iluminação)
   Todo personagem começa com 0 de Maestria do PV, 0 de Maestria do PM e sem Iluminação. */
(function () {
  const PV = [
    { id: "relevante", nome: "Relevante", pontos: 2,
      texto: "Experiência que exige comprometimento significativo e testa capacidades já desenvolvidas. O personagem precisa ir além de seus métodos habituais e adquire um avanço perceptível de resistência, disciplina, compreensão ou controle.",
      exemplos: "Concluir treinamento rigoroso com mestre experiente; sobreviver a uma masmorra perigosa; dominar parcialmente uma energia antes incontrolável; superar limitação importante; enfrentar adversário que exige grande parte de suas capacidades." },
    { id: "extraordinaria", nome: "Extraordinária", pontos: 9,
      texto: "Experiência incomum que confronta os próprios limites do personagem. Requer esforço excepcional, aprendizado profundo, determinação ou sobrevivência a circunstâncias que excedem as possibilidades de aventureiros comuns. É um marco pessoal.",
      exemplos: "Sobreviver a um confronto contra adversário muito superior; concluir formação rigorosa de uma organização rara; dominar técnica ancestral; retornar de região da qual poucos regressam; superar provação que questiona sua identidade; adaptar-se a uma energia sobrenatural hostil." },
    { id: "epica", nome: "Épica", pontos: 38,
      texto: "Experiência de proporções excepcionais que estabelece uma divisão marcante entre quem o personagem era e quem se tornou. Pode envolver grande dificuldade, responsabilidade, aprendizado ou contato com forças extraordinárias e marcar a história de uma organização, cidade, povo ou região. A simples presença não é suficiente: é necessário participar significativamente e ser transformado.",
      exemplos: "Liderar a defesa de uma cidade durante uma invasão; desempenhar papel decisivo em guerra devastadora; concluir jornada com uma entidade ancestral; dominar técnica considerada quase impossível; contribuir decisivamente para derrotar criatura lendária; reconquistar território perdido; superar provação capaz de destruir sua identidade." },
    { id: "lendaria", nome: "Lendária", pontos: 111,
      texto: "Experiência raríssima de transformação profunda e excepcional. Pode envolver a superação de limites tidos como inalcançáveis, feitos aparentemente impossíveis ou conhecimentos que transcendem capacidades ordinárias. Pode alterar o destino de civilizações, mas também ser uma conquista íntima que ninguém mais testemunhou.",
      exemplos: "Impedir catástrofe continental; desempenhar papel decisivo contra uma entidade que ameaça uma civilização; sobreviver a uma provação divina e retornar transformado; desenvolver técnica inédita que rompe limites conhecidos; dominar fenômeno considerado impossível; alcançar compreensão extraordinária de si após décadas de dedicação." }
  ];
  const PM = [
    { id: "relevante", nome: "Relevante", pontos: 1,
      texto: "Experiência que proporciona um avanço perceptível na compreensão ou utilização da própria energia. O indivíduo desenvolve maior familiaridade com suas propriedades, aperfeiçoa uma técnica ou compreende aspectos que anteriormente lhe eram desconhecidos.",
      exemplos: "Dominar uma técnica de circulação energética; compreender uma propriedade da própria mana; estabelecer uma conexão mais consciente com sua fonte de poder; concluir um treinamento especializado." },
    { id: "extraordinaria", nome: "Extraordinária", pontos: 2,
      texto: "Experiência que exige um aprofundamento significativo na relação com a energia. O indivíduo precisa superar limitações anteriores, desenvolver novas formas de manifestação ou compreender aspectos que antes estavam além de sua capacidade.",
      exemplos: "Dominar parcialmente uma energia anteriormente instável; desenvolver uma técnica própria; superar uma limitação importante na manipulação energética; estabelecer uma conexão espiritual mais profunda." },
    { id: "epica", nome: "Épica", pontos: 3,
      texto: "Experiência que provoca uma transformação significativa na compreensão e no domínio da própria força. O indivíduo alcança conhecimentos ou capacidades que representam uma ruptura com seu desenvolvimento anterior.",
      exemplos: "Dominar uma técnica ancestral; assimilar uma fonte de energia sobrenatural incompatível com sua constituição anterior; desenvolver um método inteiramente novo de manipulação energética; estabelecer uma conexão profunda com uma entidade extraordinária." },
    { id: "lendaria", nome: "Lendária", pontos: 5,
      texto: "Experiência raríssima que transforma profundamente a relação do indivíduo com sua fonte de energia. Representa uma realização excepcional, dificilmente reproduzível, capaz de alterar permanentemente suas capacidades e sua compreensão do sobrenatural.",
      exemplos: "Alcançar uma compreensão inédita de sua própria natureza energética; dominar uma força considerada impossível de assimilar; estabelecer uma conexão permanente com uma entidade primordial; desenvolver uma manifestação que rompe os limites conhecidos de sua tradição." }
  ];
  // grau 0 = ainda sem Iluminação (vale 0)
  const ILUMINACAO = [
    { grau: 0, romano: "—", nome: "Sem Iluminação", valor: 0, grauNome: "", texto: "O indivíduo ainda não reconheceu a dimensão além dos sentidos comuns.", frase: "" },
    { grau: 1, romano: "I", nome: "Sensibilidade", valor: 1, grauNome: "Primeiro Grau",
      texto: "O indivíduo ultrapassa a percepção ordinária e reconhece a existência de uma dimensão que anteriormente lhe era inacessível. Passa a perceber manifestações que não podem ser explicadas pelos sentidos comuns e reconhece, pela primeira vez, a verdadeira natureza de sua própria energia.",
      frase: "A descoberta de que existe algo além daquilo que os sentidos podem alcançar." },
    { grau: 2, romano: "II", nome: "Afinidade", valor: 2, grauNome: "Segundo Grau",
      texto: "O indivíduo deixa de ser um mero observador e estabelece uma relação profunda com a força que reconheceu. A superação dos limites da própria compreensão e da natureza que antes o definia. Sua compreensão ultrapassa o conhecimento teórico e passa a envolver uma experiência íntima de sua natureza, suas propriedades e suas leis.",
      frase: "A compreensão de que aquilo que existe além também possui uma relação com sua própria existência." },
    { grau: 3, romano: "III", nome: "Condução", valor: 3, grauNome: "Terceiro Grau",
      texto: "O indivíduo alcança uma compreensão que lhe permite intervir conscientemente na manifestação de sua energia. Não depende mais apenas de técnicas convencionais ou métodos aprendidos. Sua percepção alcança os princípios que governam sua força, permitindo-lhe compreender e direcionar suas manifestações a partir de sua própria vontade.",
      frase: "O conhecimento deixa de ser contemplativo e passa a permitir a intervenção sobre aquilo que foi compreendido." },
    { grau: 4, romano: "IV", nome: "Integração", valor: 5, grauNome: "Quarto Grau",
      texto: "A distinção entre o indivíduo e a força que cultiva começa a perder seu significado. Sua compreensão alcança uma profundidade na qual corpo, consciência e essência passam a manifestar uma mesma natureza. A energia já não é percebida como algo externo ou simplesmente possuído, mas como parte inseparável de sua existência.",
      frase: "A compreensão de que aquele que conhece e aquilo que é conhecido não são inteiramente separados." },
    { grau: 5, romano: "V", nome: "Transcendência", valor: 7, grauNome: "Quinto Grau",
      texto: "O indivíduo alcança uma realização que ultrapassa os limites conhecidos da existência. Sua compreensão da força cultivada atinge profundidades que não podem ser transmitidas por ensinamentos convencionais. As distinções entre energia, essência e realidade assumem um significado inteiramente diferente.",
      frase: "Sua existência passa a expressar uma condição que poucos indivíduos poderiam conceber, quanto mais alcançar." }
  ];
  const ATRIBUTOS = { str: "Força", dex: "Destreza", con: "Constituição", int: "Inteligência", wis: "Sabedoria", cha: "Carisma" };
  const MESES = ["Caravana", "Pomo", "Keenvia", "Sirravia", "Vigília", "Prussvia", "Ceifa", "Contenda", "Clausura", "Pharstyth", "Véu", "Pyra"];

  const num = (v, p = 0) => { const n = Number(v); return Number.isFinite(n) ? n : p; };
  const grauDe = g => ILUMINACAO[Math.max(0, Math.min(5, Math.trunc(num(g))))];
  const categoria = (tipo, id) => (tipo === "pm" ? PM : PV).find(c => c.id === id) || null;

  // bônus vindo da maestria, dado o total do banco e o modificador do atributo
  const bonusPV = (maestria, mod) => Math.max(1, num(mod)) * Math.max(0, num(maestria));
  const bonusPM = (maestria, grau) => Math.max(0, num(maestria)) * grauDe(grau).valor;

  const dataJogo = j => (j && MESES[j.m] != null ? `${j.d} de ${MESES[j.m]} de ${j.y} DE` : "");
  const dataReal = iso => { try { return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }); } catch { return ""; } };

  function descreverRegistro(r) {
    if (r.tipo === "iluminacao") { const g = grauDe(r.grau); return g.grau ? `Iluminação ${g.romano} · ${g.nome}` : "Iluminação retirada"; }
    const c = categoria(r.tipo, r.categoria);
    return `${r.tipo === "pm" ? "Maestria do PM" : "Maestria do PV"} · ${c ? c.nome : r.categoria} +${num(r.pontos)}`;
  }

  window.MaestriaRegras = { PV, PM, ILUMINACAO, ATRIBUTOS, MESES, grauDe, categoria, bonusPV, bonusPM, dataJogo, dataReal, descreverRegistro };
})();
