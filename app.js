'use strict';

/* =========================================================================
   CLIO - App de Estudos de História (PWA 100% offline)
   IndexedDB + navegação por telas + CRUD de anotações + resumidor local
   ========================================================================= */

/* ---------------------------------------------------------------------
   1. BANCO DE DADOS (IndexedDB)
   --------------------------------------------------------------------- */
const DB_NAME = 'clio-historia-db';
const DB_VERSION = 2;
const STORE_NOTAS = 'notas';
const STORE_RESUMOS = 'resumos';
const STORE_DOCUMENTOS = 'documentos';
const STORE_PLANILHAS = 'planilhas';

let dbInstance = null;

function abrirBanco() {
  return new Promise((resolve, reject) => {
    if (dbInstance) { resolve(dbInstance); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (evento) => {
      const db = evento.target.result;
      if (!db.objectStoreNames.contains(STORE_NOTAS)) {
        const notasStore = db.createObjectStore(STORE_NOTAS, { keyPath: 'id' });
        notasStore.createIndex('atualizadoEm', 'atualizadoEm', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_RESUMOS)) {
        const resumosStore = db.createObjectStore(STORE_RESUMOS, { keyPath: 'id' });
        resumosStore.createIndex('criadoEm', 'criadoEm', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DOCUMENTOS)) {
        const documentosStore = db.createObjectStore(STORE_DOCUMENTOS, { keyPath: 'id' });
        documentosStore.createIndex('atualizadoEm', 'atualizadoEm', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PLANILHAS)) {
        const planilhasStore = db.createObjectStore(STORE_PLANILHAS, { keyPath: 'id' });
        planilhasStore.createIndex('atualizadoEm', 'atualizadoEm', { unique: false });
      }
    };

    req.onsuccess = (evento) => {
      dbInstance = evento.target.result;
      resolve(dbInstance);
    };

    req.onerror = (evento) => {
      console.error('Erro ao abrir IndexedDB:', evento.target.error);
      reject(evento.target.error);
    };
  });
}

function transacao(nomeStore, modo) {
  return abrirBanco().then((db) => db.transaction(nomeStore, modo).objectStore(nomeStore));
}

function dbSalvar(nomeStore, objeto) {
  return transacao(nomeStore, 'readwrite').then((store) => new Promise((resolve, reject) => {
    const req = store.put(objeto);
    req.onsuccess = () => resolve(objeto);
    req.onerror = () => reject(req.error);
  }));
}

function dbExcluir(nomeStore, id) {
  return transacao(nomeStore, 'readwrite').then((store) => new Promise((resolve, reject) => {
    const req = store.delete(id);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error);
  }));
}

function dbListarTudo(nomeStore) {
  return transacao(nomeStore, 'readonly').then((store) => new Promise((resolve, reject) => {
    const req = store.getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = () => reject(req.error);
  }));
}

function gerarId() {
  return 'id-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
}

/* ---------------------------------------------------------------------
   2. DADOS LOCAIS DE REFERÊNCIA (temas de história, offline, sem API)
   --------------------------------------------------------------------- */
const TEMAS_HISTORIA = [
  { id: 't01', titulo: 'Pré-História', periodo: 'Até 4000 a.C.', texto: 'Período que vai do surgimento dos primeiros hominídeos até a invenção da escrita. Divide-se tradicionalmente em Paleolítico (Idade da Pedra Lascada), Mesolítico e Neolítico (Idade da Pedra Polida, com o surgimento da agricultura e da vida sedentária). A Revolução Agrícola, ocorrida no Neolítico, permitiu o surgimento das primeiras aldeias e, posteriormente, das cidades.' },
  { id: 't02', titulo: 'Mesopotâmia', periodo: 'c. 4000 a.C. - 539 a.C.', texto: 'Civilização desenvolvida na região entre os rios Tigre e Eufrates, no atual Iraque. Berço da escrita cuneiforme, do Código de Hamurabi e de importantes cidades-estado como Ur, Uruk e Babilônia. Sumérios, acádios, babilônios e assírios se sucederam no controle da região.' },
  { id: 't03', titulo: 'Egito Antigo', periodo: 'c. 3100 a.C. - 30 a.C.', texto: 'Civilização organizada às margens do rio Nilo, marcada pelo poder centralizado dos faraós, considerados deuses vivos. Destacam-se a construção das pirâmides, a escrita hieroglífica, a mumificação e a crença na vida após a morte. Dividida tradicionalmente em Antigo, Médio e Novo Império.' },
  { id: 't04', titulo: 'Grécia Antiga', periodo: 'c. 2000 a.C. - 146 a.C.', texto: 'Civilização organizada em cidades-estado (polis), como Atenas e Esparta. Atenas é referência na criação da democracia direta. Deixou legado fundamental em filosofia (Sócrates, Platão, Aristóteles), teatro, arquitetura, ciência e nos Jogos Olímpicos. Foi conquistada por Roma em 146 a.C.' },
  { id: 't05', titulo: 'Roma Antiga', periodo: '753 a.C. - 476 d.C.', texto: 'Civilização que passou por três fases políticas: Monarquia, República e Império. Expandiu-se por grande parte da Europa, norte da África e Oriente Médio. Deixou como herança o Direito Romano, a língua latina (base das línguas neolatinas) e obras de engenharia como estradas e aquedutos. O Império Romano do Ocidente caiu em 476 d.C.' },
  { id: 't06', titulo: 'Idade Média', periodo: '476 - 1453', texto: 'Período entre a queda do Império Romano do Ocidente e a queda de Constantinopla. Marcado pelo feudalismo, pela forte influência da Igreja Católica, pelas Cruzadas e pelo surgimento das primeiras universidades. Dividida em Alta Idade Média e Baixa Idade Média, esta última com o ressurgimento do comércio e das cidades.' },
  { id: 't07', titulo: 'Império Bizantino', periodo: '395 - 1453', texto: 'Continuação do Império Romano do Oriente, com capital em Constantinopla. Preservou grande parte da cultura greco-romana e desenvolveu a arte e arquitetura bizantinas, além do direito com o Código de Justiniano. Caiu em 1453 com a conquista otomana de Constantinopla.' },
  { id: 't08', titulo: 'Expansão do Islã', periodo: 'A partir de 622', texto: 'Iniciada por Maomé na Península Arábica, a expansão islâmica se espalhou rapidamente pelo Oriente Médio, norte da África e parte da Península Ibérica. Constituiu um vasto império com avanços em matemática, astronomia, medicina e filosofia, preservando e ampliando conhecimentos da Antiguidade.' },
  { id: 't09', titulo: 'Grandes Navegações', periodo: 'Séculos XV-XVI', texto: 'Movimento de expansão marítima liderado inicialmente por Portugal e Espanha, em busca de novas rotas comerciais para o Oriente e de metais preciosos. Resultou na chegada dos europeus à América (1492), na circunavegação do globo e no início do colonialismo europeu em diversos continentes.' },
  { id: 't10', titulo: 'Renascimento', periodo: 'Séculos XIV-XVI', texto: 'Movimento cultural, artístico e intelectual surgido na Itália, marcado pela valorização do humanismo, do racionalismo e da estética clássica greco-romana. Nomes como Leonardo da Vinci, Michelangelo e Rafael se destacaram nas artes; Galileu e Copérnico, nas ciências.' },
  { id: 't11', titulo: 'Reforma Protestante', periodo: 'A partir de 1517', texto: 'Movimento religioso iniciado por Martinho Lutero na Alemanha, que criticava práticas da Igreja Católica, como a venda de indulgências. Resultou na fragmentação do cristianismo ocidental, com o surgimento de igrejas protestantes (luteranismo, calvinismo, anglicanismo) e na Contrarreforma Católica.' },
  { id: 't12', titulo: 'Colonização da América', periodo: 'Séculos XVI-XIX', texto: 'Processo de ocupação, exploração e povoamento do continente americano por potências europeias (Espanha, Portugal, Inglaterra, França, Holanda). Envolveu a exploração de recursos naturais, o trabalho escravo indígena e africano, e a formação de sociedades coloniais profundamente desiguais.' },
  { id: 't13', titulo: 'Brasil Colônia', periodo: '1500 - 1822', texto: 'Período da história do Brasil sob domínio português, marcado pela economia agroexportadora (pau-brasil, cana-de-açúcar, mineração), pelo uso extensivo de mão de obra escravizada africana e indígena, e pela administração através do sistema de capitanias hereditárias e, depois, do governo-geral.' },
  { id: 't14', titulo: 'Iluminismo', periodo: 'Século XVIII', texto: 'Movimento intelectual europeu que defendia a razão, a ciência e os direitos individuais em oposição ao absolutismo e à influência religiosa na política. Pensadores como Voltaire, Montesquieu, Rousseau e Locke influenciaram diretamente a Revolução Francesa e a Independência dos Estados Unidos.' },
  { id: 't15', titulo: 'Revolução Industrial', periodo: 'A partir de 1760', texto: 'Iniciada na Inglaterra, transformou os processos produtivos com a introdução de máquinas movidas a vapor, gerando a produção em larga escala e o crescimento das cidades. Trouxe profundas mudanças sociais, como o surgimento do proletariado urbano e condições precárias de trabalho.' },
  { id: 't16', titulo: 'Revolução Francesa', periodo: '1789 - 1799', texto: 'Movimento revolucionário que derrubou a monarquia absolutista francesa, sob o lema "Liberdade, Igualdade, Fraternidade". Marcada pela Queda da Bastilha, pela Declaração dos Direitos do Homem e do Cidadão e pelo Período do Terror. Teve grande influência em movimentos políticos ao redor do mundo.' },
  { id: 't17', titulo: 'Independência do Brasil', periodo: '1822', texto: 'Processo político que rompeu os laços coloniais entre Brasil e Portugal, proclamado por Dom Pedro I em 7 de setembro de 1822. Não representou uma ruptura social profunda, mantendo estruturas como a escravidão e o poder das elites rurais.' },
  { id: 't18', titulo: 'Era Napoleônica', periodo: '1799 - 1815', texto: 'Período em que Napoleão Bonaparte governou a França, expandindo seu domínio por grande parte da Europa através de guerras e alianças. Instituiu o Código Civil Napoleônico e foi derrotado definitivamente na Batalha de Waterloo, em 1815.' },
  { id: 't19', titulo: 'Segundo Reinado', periodo: '1840 - 1889', texto: 'Período do governo de Dom Pedro II no Brasil, marcado pela expansão cafeeira, pela Guerra do Paraguai (1864-1870), pelo fim gradual da escravidão (culminando na Lei Áurea de 1888) e pelo crescimento de movimentos republicanos e abolicionistas.' },
  { id: 't20', titulo: 'Abolição da Escravidão no Brasil', periodo: '1888', texto: 'Processo que culminou com a assinatura da Lei Áurea em 13 de maio de 1888, pela Princesa Isabel, extinguindo formalmente a escravidão no Brasil, país que foi o último das Américas a abolir a prática. Não houve, no entanto, políticas efetivas de inclusão social para os libertos.' },
  { id: 't21', titulo: 'Proclamação da República', periodo: '1889', texto: 'Movimento político-militar que derrubou a monarquia brasileira, liderado por Marechal Deodoro da Fonseca em 15 de novembro de 1889. Deu início à República Velha, marcada pelo domínio das oligarquias rurais e pela política do "café com leite".' },
  { id: 't22', titulo: 'Primeira Guerra Mundial', periodo: '1914 - 1918', texto: 'Conflito global desencadeado após o assassinato do arquiduque Francisco Ferdinando, envolvendo as potências da Tríplice Entente e da Tríplice Aliança. Marcada pela guerra de trincheiras e por armas químicas, resultou em milhões de mortos e no redesenho do mapa político europeu pelo Tratado de Versalhes.' },
  { id: 't23', titulo: 'Revolução Russa', periodo: '1917', texto: 'Movimento revolucionário liderado pelos bolcheviques, sob comando de Lênin, que derrubou o governo czarista e, posteriormente, o governo provisório, instaurando o primeiro Estado socialista do mundo. Deu origem, anos depois, à União Soviética.' },
  { id: 't24', titulo: 'Crise de 1929', periodo: '1929', texto: 'Grande depressão econômica iniciada com a quebra da bolsa de valores de Nova York, que se espalhou globalmente, gerando desemprego em massa e falências. Levou à adoção de políticas intervencionistas, como o New Deal, nos Estados Unidos.' },
  { id: 't25', titulo: 'Era Vargas', periodo: '1930 - 1945', texto: 'Período em que Getúlio Vargas governou o Brasil, incluindo a fase ditatorial do Estado Novo (1937-1945). Marcado pela industrialização, pela criação de leis trabalhistas (CLT) e por forte centralização política e censura.' },
  { id: 't26', titulo: 'Segunda Guerra Mundial', periodo: '1939 - 1945', texto: 'Maior conflito armado da história, envolvendo os Aliados e as potências do Eixo (Alemanha nazista, Itália fascista e Japão imperial). Marcada pelo Holocausto, pelo uso de bombas atômicas sobre Hiroshima e Nagasaki, e por dezenas de milhões de mortos.' },
  { id: 't27', titulo: 'Guerra Fria', periodo: '1947 - 1991', texto: 'Período de disputa ideológica, política e militar entre Estados Unidos (capitalismo) e União Soviética (socialismo), sem confronto direto entre as potências. Marcada pela corrida armamentista e espacial, por conflitos indiretos (Coreia, Vietnã) e pela Queda do Muro de Berlim em 1989.' },
  { id: 't28', titulo: 'Ditadura Militar no Brasil', periodo: '1964 - 1985', texto: 'Período de regime autoritário instaurado após o golpe civil-militar de 1964, marcado pela censura, perseguição política, tortura e pela edição de Atos Institucionais, especialmente o AI-5 (1968). Encerrou-se com o processo de redemocratização e eleições diretas.' },
  { id: 't29', titulo: 'Descolonização da África e Ásia', periodo: 'Séculos XX', texto: 'Processo de independência de colônias africanas e asiáticas dominadas por potências europeias, intensificado após a Segunda Guerra Mundial. Envolveu, em muitos casos, longos conflitos armados e deixou heranças de fronteiras artificiais e instabilidade política.' },
  { id: 't30', titulo: 'Redemocratização do Brasil', periodo: '1985 - 1988', texto: 'Processo de transição do regime militar para a democracia, marcado pela eleição indireta de Tancredo Neves, pela promulgação da Constituição de 1988 (conhecida como "Constituição Cidadã") e pelas primeiras eleições diretas para presidente em 1989.' },
  { id: 't31', titulo: 'Globalização', periodo: 'A partir do final do século XX', texto: 'Processo de intensificação das relações econômicas, políticas e culturais entre países, impulsionado pelo avanço tecnológico, pelas telecomunicações e pela abertura de mercados. Trouxe maior interdependência global, mas também aprofundou desigualdades entre países e regiões.' },
];

/* ---------------------------------------------------------------------
   3. ESTADO GLOBAL DA UI
   --------------------------------------------------------------------- */
const estado = {
  telaAtual: 'inicio',
  notaEmEdicaoId: null,
  documentoEmEdicaoId: null,
  planilhaEmEdicaoId: null,
  dadosGridAtual: [], // matriz (array de arrays) usada durante a edição da planilha aberta
  ultimoResumoGerado: null, // { titulo, textoOriginal, textoResumo }
  abaExportar: 'notas',
  onConfirmar: null,
};

/* ---------------------------------------------------------------------
   4. UTILITÁRIOS DE UI
   --------------------------------------------------------------------- */
function $(seletor) { return document.querySelector(seletor); }
function $all(seletor) { return Array.from(document.querySelectorAll(seletor)); }

function mostrarToast(mensagem) {
  const toast = $('#toast');
  toast.textContent = mensagem;
  toast.classList.remove('hidden');
  clearTimeout(mostrarToast._timer);
  mostrarToast._timer = setTimeout(() => toast.classList.add('hidden'), 2400);
}

function escaparHtml(texto) {
  const div = document.createElement('div');
  div.textContent = texto == null ? '' : String(texto);
  return div.innerHTML;
}

function formatarData(iso) {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) +
      ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  } catch (e) {
    return '';
  }
}

function irParaTela(nomeTela) {
  estado.telaAtual = nomeTela;
  $all('.screen').forEach((el) => el.classList.remove('active'));
  const alvo = $('#screen-' + nomeTela);
  if (alvo) alvo.classList.add('active');

  $all('.nav-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.screen === nomeTela);
  });

  const titulos = {
    inicio: 'Clio',
    temas: 'Temas de História',
    anotacoes: 'Minhas Anotações',
    resumir: 'Resumir Texto',
    word: 'Documentos Word',
    excel: 'Planilhas Excel',
    exportar: 'Exportar / Compartilhar',
  };
  $('#header-title').textContent = titulos[nomeTela] || 'Clio';

  if (nomeTela === 'temas') renderizarTemas();
  if (nomeTela === 'anotacoes') renderizarNotas();
  if (nomeTela === 'word') renderizarDocumentos();
  if (nomeTela === 'excel') renderizarPlanilhas();
  if (nomeTela === 'exportar') renderizarExportar();
  if (nomeTela === 'inicio') atualizarEstatisticas();

  window.scrollTo(0, 0);
}

function abrirModal(idModal) { $('#' + idModal).classList.remove('hidden'); }
function fecharModal(idModal) { $('#' + idModal).classList.add('hidden'); }

function pedirConfirmacao(mensagem, aoConfirmar) {
  $('#modal-confirmar-texto').textContent = mensagem;
  estado.onConfirmar = aoConfirmar;
  abrirModal('modal-confirmar');
}

/* ---------------------------------------------------------------------
   5. TELA: TEMAS DE HISTÓRIA
   --------------------------------------------------------------------- */
function renderizarTemas() {
  const termo = $('#input-busca-temas').value.trim().toLowerCase();
  const lista = TEMAS_HISTORIA.filter((t) => {
    if (!termo) return true;
    return t.titulo.toLowerCase().includes(termo) ||
           t.periodo.toLowerCase().includes(termo) ||
           t.texto.toLowerCase().includes(termo);
  });

  const container = $('#lista-temas');
  container.innerHTML = '';

  $('#temas-vazio').classList.toggle('hidden', lista.length !== 0);

  lista.forEach((tema) => {
    const btn = document.createElement('button');
    btn.className = 'item-card';
    btn.innerHTML = `
      <span class="tag-badge">${escaparHtml(tema.periodo)}</span>
      <h4>${escaparHtml(tema.titulo)}</h4>
      <p class="preview">${escaparHtml(tema.texto)}</p>
    `;
    btn.addEventListener('click', () => abrirDetalheTema(tema.id));
    container.appendChild(btn);
  });
}

let temaSelecionadoId = null;

function abrirDetalheTema(id) {
  const tema = TEMAS_HISTORIA.find((t) => t.id === id);
  if (!tema) return;
  temaSelecionadoId = id;
  $('#modal-tema-titulo').textContent = tema.titulo;
  $('#modal-tema-periodo').textContent = tema.periodo;
  $('#modal-tema-texto').textContent = tema.texto;
  abrirModal('modal-tema');
}

/* ---------------------------------------------------------------------
   6. TELA: MINHAS ANOTAÇÕES (CRUD)
   --------------------------------------------------------------------- */
async function renderizarNotas() {
  const termo = $('#input-busca-notas').value.trim().toLowerCase();
  let notas = await dbListarTudo(STORE_NOTAS);
  notas.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));

  if (termo) {
    notas = notas.filter((n) =>
      (n.titulo || '').toLowerCase().includes(termo) ||
      (n.conteudo || '').toLowerCase().includes(termo) ||
      (n.tag || '').toLowerCase().includes(termo)
    );
  }

  const container = $('#lista-notas');
  container.innerHTML = '';
  $('#notas-vazio').classList.toggle('hidden', notas.length !== 0);

  notas.forEach((nota) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      ${nota.tag ? `<span class="tag-badge">${escaparHtml(nota.tag)}</span>` : ''}
      <h4>${escaparHtml(nota.titulo || 'Sem título')}</h4>
      <p class="meta">Atualizado em ${formatarData(nota.atualizadoEm)}</p>
      <p class="preview">${escaparHtml(nota.conteudo)}</p>
      <div class="item-card-actions">
        <button data-acao="editar">✏️ Editar</button>
        <button data-acao="excluir">🗑️ Excluir</button>
      </div>
    `;
    div.querySelector('[data-acao="editar"]').addEventListener('click', () => abrirModalNota(nota));
    div.querySelector('[data-acao="excluir"]').addEventListener('click', () => {
      pedirConfirmacao(`Excluir a anotação "${nota.titulo || 'sem título'}"?`, async () => {
        await dbExcluir(STORE_NOTAS, nota.id);
        mostrarToast('Anotação excluída.');
        renderizarNotas();
        atualizarEstatisticas();
      });
    });
    container.appendChild(div);
  });
}

function abrirModalNota(nota) {
  estado.notaEmEdicaoId = nota ? nota.id : null;
  $('#modal-nota-titulo-header').textContent = nota ? 'Editar anotação' : 'Nova anotação';
  $('#input-nota-id').value = nota ? nota.id : '';
  $('#input-nota-titulo').value = nota ? (nota.titulo || '') : '';
  $('#input-nota-tag').value = nota ? (nota.tag || '') : '';
  $('#input-nota-conteudo').value = nota ? (nota.conteudo || '') : '';
  $('#btn-excluir-nota').classList.toggle('hidden', !nota);
  abrirModal('modal-nota');
}

async function salvarNotaAtual() {
  const titulo = $('#input-nota-titulo').value.trim();
  const conteudo = $('#input-nota-conteudo').value.trim();
  const tag = $('#input-nota-tag').value.trim();

  if (!titulo && !conteudo) {
    mostrarToast('Escreva um título ou conteúdo antes de salvar.');
    return;
  }

  const agora = new Date().toISOString();
  const id = estado.notaEmEdicaoId || gerarId();
  const notaExistente = estado.notaEmEdicaoId
    ? (await dbListarTudo(STORE_NOTAS)).find((n) => n.id === id)
    : null;

  const nota = {
    id,
    titulo: titulo || 'Sem título',
    conteudo,
    tag,
    criadoEm: notaExistente ? notaExistente.criadoEm : agora,
    atualizadoEm: agora,
  };

  await dbSalvar(STORE_NOTAS, nota);
  fecharModal('modal-nota');
  mostrarToast('Anotação salva.');
  renderizarNotas();
  atualizarEstatisticas();
}

/* ---------------------------------------------------------------------
   6-B. TELA: EDITOR WORD (documentos ricos -> exporta .docx real)
   --------------------------------------------------------------------- */
async function renderizarDocumentos() {
  const termo = $('#input-busca-word').value.trim().toLowerCase();
  let documentos = await dbListarTudo(STORE_DOCUMENTOS);
  documentos.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));

  if (termo) {
    documentos = documentos.filter((d) =>
      (d.titulo || '').toLowerCase().includes(termo) ||
      (d.conteudoHtml || '').toLowerCase().includes(termo)
    );
  }

  const container = $('#lista-documentos');
  container.innerHTML = '';
  $('#documentos-vazio').classList.toggle('hidden', documentos.length !== 0);

  documentos.forEach((doc) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    const textoPlano = document.createElement('div');
    textoPlano.innerHTML = doc.conteudoHtml || '';
    div.innerHTML = `
      <span class="tag-badge">.docx</span>
      <h4>${escaparHtml(doc.titulo || 'Sem título')}</h4>
      <p class="meta">Atualizado em ${formatarData(doc.atualizadoEm)}</p>
      <p class="preview">${escaparHtml(textoPlano.textContent || '')}</p>
      <div class="item-card-actions">
        <button data-acao="editar">✏️ Abrir</button>
        <button data-acao="excluir">🗑️ Excluir</button>
      </div>
    `;
    div.querySelector('[data-acao="editar"]').addEventListener('click', () => abrirModalDocumento(doc));
    div.querySelector('[data-acao="excluir"]').addEventListener('click', () => {
      pedirConfirmacao(`Excluir o documento "${doc.titulo || 'sem título'}"?`, async () => {
        await dbExcluir(STORE_DOCUMENTOS, doc.id);
        mostrarToast('Documento excluído.');
        renderizarDocumentos();
        atualizarEstatisticas();
      });
    });
    container.appendChild(div);
  });
}

function abrirModalDocumento(doc) {
  estado.documentoEmEdicaoId = doc ? doc.id : null;
  $('#modal-documento-titulo-header').textContent = doc ? 'Editar documento' : 'Novo documento';
  $('#input-documento-id').value = doc ? doc.id : '';
  $('#input-documento-titulo').value = doc ? (doc.titulo || '') : '';
  $('#editor-documento').innerHTML = doc ? (doc.conteudoHtml || '') : '';
  $('#btn-excluir-documento').classList.toggle('hidden', !doc);
  abrirModal('modal-documento');
}

async function salvarDocumentoAtual() {
  const titulo = $('#input-documento-titulo').value.trim();
  const conteudoHtml = $('#editor-documento').innerHTML.trim();
  const textoPlanoCheck = $('#editor-documento').textContent.trim();

  if (!titulo && !textoPlanoCheck) {
    mostrarToast('Escreva um título ou conteúdo antes de salvar.');
    return null;
  }

  const agora = new Date().toISOString();
  const id = estado.documentoEmEdicaoId || gerarId();
  const existente = estado.documentoEmEdicaoId
    ? (await dbListarTudo(STORE_DOCUMENTOS)).find((d) => d.id === id)
    : null;

  const documento = {
    id,
    titulo: titulo || 'Documento sem título',
    conteudoHtml,
    criadoEm: existente ? existente.criadoEm : agora,
    atualizadoEm: agora,
  };

  await dbSalvar(STORE_DOCUMENTOS, documento);
  estado.documentoEmEdicaoId = id;
  atualizarEstatisticas();
  return documento;
}

async function exportarDocumentoDocx(documento) {
  const blob = gerarDocxBlob(documento.titulo, documento.conteudoHtml);
  const nomeArquivo = (documento.titulo || 'documento').replace(/[\\/:*?"<>|]/g, '_') + '.docx';
  await compartilharOuBaixarArquivo(blob, nomeArquivo, (resultado) => {
    if (resultado === 'compartilhado') mostrarToast('Documento compartilhado.');
    if (resultado === 'baixado') mostrarToast('Documento .docx baixado.');
  });
}

function exportarDocumentoPdf(documento) {
  const area = $('#print-area');
  area.innerHTML = `
    <h1>${escaparHtml(documento.titulo || 'Documento')}</h1>
    <div class="print-meta">Documento Word · atualizado em ${formatarData(documento.atualizadoEm)} · Gerado pelo app Clio</div>
    <div class="print-body print-body-rico">${documento.conteudoHtml || ''}</div>
  `;
  setTimeout(() => window.print(), 80);
}

/* ---------------------------------------------------------------------
   6-C. TELA: EDITOR EXCEL (planilhas -> exporta .xlsx real)
   --------------------------------------------------------------------- */
function criarGridPadrao(linhas, colunas) {
  const grid = [];
  for (let l = 0; l < linhas; l++) {
    const linha = [];
    for (let c = 0; c < colunas; c++) linha.push('');
    grid.push(linha);
  }
  return grid;
}

function renderizarTabelaPlanilha() {
  const tabela = $('#tabela-planilha');
  tabela.innerHTML = '';
  estado.dadosGridAtual.forEach((linha, indiceLinha) => {
    const tr = document.createElement('tr');
    linha.forEach((valor, indiceColuna) => {
      const td = document.createElement('td');
      const input = document.createElement('input');
      input.type = 'text';
      input.value = valor;
      input.dataset.linha = indiceLinha;
      input.dataset.coluna = indiceColuna;
      input.addEventListener('input', (evento) => {
        estado.dadosGridAtual[indiceLinha][indiceColuna] = evento.target.value;
      });
      td.appendChild(input);
      tr.appendChild(td);
    });
    tabela.appendChild(tr);
  });
}

function adicionarLinhaGrid() {
  const colunas = estado.dadosGridAtual[0] ? estado.dadosGridAtual[0].length : 3;
  estado.dadosGridAtual.push(new Array(colunas).fill(''));
  renderizarTabelaPlanilha();
}

function removerLinhaGrid() {
  if (estado.dadosGridAtual.length <= 1) {
    mostrarToast('A planilha precisa ter ao menos uma linha.');
    return;
  }
  estado.dadosGridAtual.pop();
  renderizarTabelaPlanilha();
}

function adicionarColunaGrid() {
  estado.dadosGridAtual.forEach((linha) => linha.push(''));
  renderizarTabelaPlanilha();
}

function removerColunaGrid() {
  if (!estado.dadosGridAtual[0] || estado.dadosGridAtual[0].length <= 1) {
    mostrarToast('A planilha precisa ter ao menos uma coluna.');
    return;
  }
  estado.dadosGridAtual.forEach((linha) => linha.pop());
  renderizarTabelaPlanilha();
}

async function renderizarPlanilhas() {
  const termo = $('#input-busca-excel').value.trim().toLowerCase();
  let planilhas = await dbListarTudo(STORE_PLANILHAS);
  planilhas.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));

  if (termo) {
    planilhas = planilhas.filter((p) => (p.titulo || '').toLowerCase().includes(termo));
  }

  const container = $('#lista-planilhas');
  container.innerHTML = '';
  $('#planilhas-vazio').classList.toggle('hidden', planilhas.length !== 0);

  planilhas.forEach((pl) => {
    const linhas = (pl.dados || []).length;
    const colunas = (pl.dados && pl.dados[0]) ? pl.dados[0].length : 0;
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      <span class="tag-badge">.xlsx</span>
      <h4>${escaparHtml(pl.titulo || 'Sem título')}</h4>
      <p class="meta">Atualizado em ${formatarData(pl.atualizadoEm)} · ${linhas} linhas × ${colunas} colunas</p>
      <div class="item-card-actions">
        <button data-acao="editar">✏️ Abrir</button>
        <button data-acao="excluir">🗑️ Excluir</button>
      </div>
    `;
    div.querySelector('[data-acao="editar"]').addEventListener('click', () => abrirModalPlanilha(pl));
    div.querySelector('[data-acao="excluir"]').addEventListener('click', () => {
      pedirConfirmacao(`Excluir a planilha "${pl.titulo || 'sem título'}"?`, async () => {
        await dbExcluir(STORE_PLANILHAS, pl.id);
        mostrarToast('Planilha excluída.');
        renderizarPlanilhas();
        atualizarEstatisticas();
      });
    });
    container.appendChild(div);
  });
}

function abrirModalPlanilha(planilha) {
  estado.planilhaEmEdicaoId = planilha ? planilha.id : null;
  $('#modal-planilha-titulo-header').textContent = planilha ? 'Editar planilha' : 'Nova planilha';
  $('#input-planilha-id').value = planilha ? planilha.id : '';
  $('#input-planilha-titulo').value = planilha ? (planilha.titulo || '') : '';
  estado.dadosGridAtual = planilha && planilha.dados && planilha.dados.length
    ? planilha.dados.map((linha) => linha.slice())
    : criarGridPadrao(6, 4);
  renderizarTabelaPlanilha();
  $('#btn-excluir-planilha').classList.toggle('hidden', !planilha);
  abrirModal('modal-planilha');
}

async function salvarPlanilhaAtual() {
  const titulo = $('#input-planilha-titulo').value.trim();
  const temConteudo = estado.dadosGridAtual.some((linha) => linha.some((v) => String(v).trim() !== ''));

  if (!titulo && !temConteudo) {
    mostrarToast('Preencha um título ou alguma célula antes de salvar.');
    return null;
  }

  const agora = new Date().toISOString();
  const id = estado.planilhaEmEdicaoId || gerarId();
  const existente = estado.planilhaEmEdicaoId
    ? (await dbListarTudo(STORE_PLANILHAS)).find((p) => p.id === id)
    : null;

  const planilha = {
    id,
    titulo: titulo || 'Planilha sem título',
    dados: estado.dadosGridAtual.map((linha) => linha.slice()),
    criadoEm: existente ? existente.criadoEm : agora,
    atualizadoEm: agora,
  };

  await dbSalvar(STORE_PLANILHAS, planilha);
  estado.planilhaEmEdicaoId = id;
  atualizarEstatisticas();
  return planilha;
}

async function exportarPlanilhaXlsx(planilha) {
  const blob = gerarXlsxBlob(planilha.titulo, planilha.dados);
  const nomeArquivo = (planilha.titulo || 'planilha').replace(/[\\/:*?"<>|]/g, '_') + '.xlsx';
  await compartilharOuBaixarArquivo(blob, nomeArquivo, (resultado) => {
    if (resultado === 'compartilhado') mostrarToast('Planilha compartilhada.');
    if (resultado === 'baixado') mostrarToast('Planilha .xlsx baixada.');
  });
}

/* ---------------------------------------------------------------------
   7. TELA: RESUMIR TEXTO (algoritmo local, sem IA/API externa)
   --------------------------------------------------------------------- */
const PALAVRAS_IRRELEVANTES = new Set([
  'a','o','as','os','de','da','do','das','dos','em','um','uma','uns','umas','e','é','ou','que','com',
  'para','por','no','na','nos','nas','se','ao','aos','à','às','como','mais','mas','foi','ser','são',
  'seu','sua','seus','suas','ele','ela','eles','elas','isso','isto','aquilo','entre','sobre','até',
  'também','já','muito','muita','muitos','muitas','pelo','pela','pelos','pelas','este','esta','estes',
  'estas','esse','essa','esses','essas','há','depois','antes','quando','onde','porque','pois','assim',
  'sem','sob','após','durante','então','apenas','só','ainda','todo','toda','todos','todas','nesse',
  'nessa','neste','nesta','num','numa','dele','dela','deles','delas','outro','outra','outros','outras'
]);

function dividirEmFrases(texto) {
  return texto
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?…])\s+(?=[A-ZÀ-Ú0-9"“])/)
    .map((f) => f.trim())
    .filter((f) => f.length > 0);
}

function gerarResumoLocal(texto, quantidadeFrases) {
  const frases = dividirEmFrases(texto);
  if (frases.length <= quantidadeFrases) {
    return frases.join(' ');
  }

  // Frequência de palavras (ignorando irrelevantes e pontuação)
  const frequencias = {};
  frases.forEach((frase) => {
    const palavras = frase.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    palavras.forEach((p) => {
      if (PALAVRAS_IRRELEVANTES.has(p) || p.length < 3) return;
      frequencias[p] = (frequencias[p] || 0) + 1;
    });
  });

  // Pontuação de cada frase = soma das frequências das suas palavras / posição (leve peso ao início)
  const pontuacoes = frases.map((frase, indice) => {
    const palavras = frase.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    let pontos = 0;
    palavras.forEach((p) => { pontos += frequencias[p] || 0; });
    const pesoPosicao = indice === 0 ? 1.3 : 1; // primeira frase costuma ser mais relevante
    return { indice, frase, pontos: pontos * pesoPosicao };
  });

  const escolhidas = pontuacoes
    .slice()
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, quantidadeFrases)
    .sort((a, b) => a.indice - b.indice); // devolve a ordem original do texto

  return escolhidas.map((f) => f.frase).join(' ');
}

async function executarResumo() {
  const texto = $('#input-texto-original').value.trim();
  if (texto.length < 40) {
    mostrarToast('Cole um texto mais longo para gerar um resumo.');
    return;
  }
  const qtdFrases = parseInt($('#input-qtd-frases').value, 10);
  const titulo = $('#input-titulo-fonte').value.trim() || 'Texto sem título';

  const resumo = gerarResumoLocal(texto, qtdFrases);

  estado.ultimoResumoGerado = { titulo, textoOriginal: texto, textoResumo: resumo };

  $('#texto-resumo').textContent = resumo;
  $('#resultado-resumo').classList.remove('hidden');
  $('#resultado-resumo').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function salvarResumoComoNota() {
  if (!estado.ultimoResumoGerado) return;
  const agora = new Date().toISOString();
  const nota = {
    id: gerarId(),
    titulo: 'Resumo: ' + estado.ultimoResumoGerado.titulo,
    conteudo: estado.ultimoResumoGerado.textoResumo,
    tag: 'Resumo',
    criadoEm: agora,
    atualizadoEm: agora,
  };
  await dbSalvar(STORE_NOTAS, nota);
  mostrarToast('Resumo salvo em Minhas Anotações.');
  atualizarEstatisticas();
}

async function salvarResumoNoHistorico() {
  if (!estado.ultimoResumoGerado) return null;
  const agora = new Date().toISOString();
  const registro = {
    id: gerarId(),
    titulo: estado.ultimoResumoGerado.titulo,
    textoOriginal: estado.ultimoResumoGerado.textoOriginal,
    textoResumo: estado.ultimoResumoGerado.textoResumo,
    criadoEm: agora,
  };
  await dbSalvar(STORE_RESUMOS, registro);
  return registro;
}

async function copiarResumo() {
  if (!estado.ultimoResumoGerado) return;
  const texto = estado.ultimoResumoGerado.textoResumo;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(texto);
    } else {
      const area = document.createElement('textarea');
      area.value = texto;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.focus();
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
    }
    mostrarToast('Resumo copiado.');
  } catch (e) {
    mostrarToast('Não foi possível copiar automaticamente. Selecione e copie manualmente.');
  }
}

/* ---------------------------------------------------------------------
   8. TELA: EXPORTAR / COMPARTILHAR (impressão -> "Salvar como PDF" no iPhone)
   --------------------------------------------------------------------- */
async function renderizarExportar() {
  const notas = await dbListarTudo(STORE_NOTAS);
  notas.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));
  const resumos = await dbListarTudo(STORE_RESUMOS);
  resumos.sort((a, b) => (b.criadoEm || '').localeCompare(a.criadoEm || ''));
  const documentos = await dbListarTudo(STORE_DOCUMENTOS);
  documentos.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));
  const planilhas = await dbListarTudo(STORE_PLANILHAS);
  planilhas.sort((a, b) => (b.atualizadoEm || '').localeCompare(a.atualizadoEm || ''));

  const containerNotas = $('#lista-exportar-notas');
  const containerResumos = $('#lista-exportar-resumos');
  const containerDocumentos = $('#lista-exportar-documentos');
  const containerPlanilhas = $('#lista-exportar-planilhas');
  containerNotas.innerHTML = '';
  containerResumos.innerHTML = '';
  containerDocumentos.innerHTML = '';
  containerPlanilhas.innerHTML = '';

  const contagens = { notas: notas.length, resumos: resumos.length, documentos: documentos.length, planilhas: planilhas.length };
  $('#exportar-vazio').classList.toggle('hidden', contagens[estado.abaExportar] !== 0);

  notas.forEach((nota) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      <h4>${escaparHtml(nota.titulo)}</h4>
      <p class="meta">Atualizado em ${formatarData(nota.atualizadoEm)}</p>
      <div class="item-card-actions">
        <button data-acao="exportar">📄 Exportar / Imprimir (PDF)</button>
      </div>
    `;
    div.querySelector('[data-acao="exportar"]').addEventListener('click', () => {
      exportarParaImpressao(nota.titulo, `Anotação · atualizado em ${formatarData(nota.atualizadoEm)}`, nota.conteudo);
    });
    containerNotas.appendChild(div);
  });

  resumos.forEach((resumo) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      <h4>${escaparHtml(resumo.titulo)}</h4>
      <p class="meta">Resumo gerado em ${formatarData(resumo.criadoEm)}</p>
      <div class="item-card-actions">
        <button data-acao="exportar">📄 Exportar / Imprimir (PDF)</button>
      </div>
    `;
    div.querySelector('[data-acao="exportar"]').addEventListener('click', () => {
      exportarParaImpressao(resumo.titulo, `Resumo gerado em ${formatarData(resumo.criadoEm)}`, resumo.textoResumo);
    });
    containerResumos.appendChild(div);
  });

  documentos.forEach((doc) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      <h4>${escaparHtml(doc.titulo)}</h4>
      <p class="meta">Atualizado em ${formatarData(doc.atualizadoEm)}</p>
      <div class="item-card-actions">
        <button data-acao="docx">📄 Exportar .docx</button>
        <button data-acao="pdf">🖨️ Exportar PDF</button>
      </div>
    `;
    div.querySelector('[data-acao="docx"]').addEventListener('click', () => exportarDocumentoDocx(doc));
    div.querySelector('[data-acao="pdf"]').addEventListener('click', () => exportarDocumentoPdf(doc));
    containerDocumentos.appendChild(div);
  });

  planilhas.forEach((pl) => {
    const div = document.createElement('div');
    div.className = 'item-card';
    div.innerHTML = `
      <h4>${escaparHtml(pl.titulo)}</h4>
      <p class="meta">Atualizado em ${formatarData(pl.atualizadoEm)}</p>
      <div class="item-card-actions">
        <button data-acao="xlsx">📊 Exportar .xlsx</button>
      </div>
    `;
    div.querySelector('[data-acao="xlsx"]').addEventListener('click', () => exportarPlanilhaXlsx(pl));
    containerPlanilhas.appendChild(div);
  });
}

function exportarParaImpressao(titulo, metaTexto, corpoTexto) {
  const area = $('#print-area');
  area.innerHTML = `
    <h1>${escaparHtml(titulo)}</h1>
    <div class="print-meta">${escaparHtml(metaTexto)} · Gerado pelo app Clio</div>
    <div class="print-body">${escaparHtml(corpoTexto)}</div>
  `;
  setTimeout(() => window.print(), 80);
}

/* ---------------------------------------------------------------------
   9. ESTATÍSTICAS (tela início)
   --------------------------------------------------------------------- */
async function atualizarEstatisticas() {
  const notas = await dbListarTudo(STORE_NOTAS);
  const resumos = await dbListarTudo(STORE_RESUMOS);
  const documentos = await dbListarTudo(STORE_DOCUMENTOS);
  const planilhas = await dbListarTudo(STORE_PLANILHAS);
  $('#stat-notas').textContent = notas.length;
  $('#stat-resumos').textContent = resumos.length;
  $('#stat-documentos').textContent = documentos.length;
  $('#stat-planilhas').textContent = planilhas.length;
  $('#stat-temas').textContent = TEMAS_HISTORIA.length;
}

/* ---------------------------------------------------------------------
   10. STATUS OFFLINE/ONLINE
   --------------------------------------------------------------------- */
function atualizarIndicadorOffline() {
  $('#offline-indicator').classList.toggle('hidden', navigator.onLine);
}

/* ---------------------------------------------------------------------
   11. LIGAÇÃO DOS EVENTOS (inicialização)
   --------------------------------------------------------------------- */
function ligarEventos() {
  // Navegação inferior
  $all('.nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => irParaTela(btn.dataset.screen));
  });

  // Botões de ação rápida na tela inicial
  $all('[data-goto]').forEach((btn) => {
    btn.addEventListener('click', () => irParaTela(btn.dataset.goto));
  });

  // Busca de temas
  $('#input-busca-temas').addEventListener('input', renderizarTemas);

  // Busca de notas
  $('#input-busca-notas').addEventListener('input', renderizarNotas);

  // Busca de documentos Word / planilhas Excel
  $('#input-busca-word').addEventListener('input', renderizarDocumentos);
  $('#input-busca-excel').addEventListener('input', renderizarPlanilhas);

  // Nova anotação
  $('#btn-nova-nota').addEventListener('click', () => abrirModalNota(null));
  $('#btn-salvar-nota').addEventListener('click', salvarNotaAtual);
  $('#btn-excluir-nota').addEventListener('click', () => {
    const id = $('#input-nota-id').value;
    if (!id) return;
    pedirConfirmacao('Excluir esta anotação?', async () => {
      await dbExcluir(STORE_NOTAS, id);
      fecharModal('modal-nota');
      mostrarToast('Anotação excluída.');
      renderizarNotas();
      atualizarEstatisticas();
    });
  });

  // Tema -> salvar como nota / exportar
  $('#btn-tema-para-nota').addEventListener('click', async () => {
    const tema = TEMAS_HISTORIA.find((t) => t.id === temaSelecionadoId);
    if (!tema) return;
    const agora = new Date().toISOString();
    await dbSalvar(STORE_NOTAS, {
      id: gerarId(),
      titulo: tema.titulo,
      conteudo: tema.texto,
      tag: tema.periodo,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    mostrarToast('Tema salvo em Minhas Anotações.');
    atualizarEstatisticas();
  });
  $('#btn-tema-exportar').addEventListener('click', () => {
    const tema = TEMAS_HISTORIA.find((t) => t.id === temaSelecionadoId);
    if (!tema) return;
    exportarParaImpressao(tema.titulo, tema.periodo, tema.texto);
  });

  // ---------------- Editor Word ----------------
  $('#btn-novo-documento').addEventListener('click', () => abrirModalDocumento(null));

  $all('#modal-documento .toolbar-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      $('#editor-documento').focus();
      document.execCommand(btn.dataset.cmd, false, null);
    });
  });

  $('#btn-salvar-documento').addEventListener('click', async () => {
    const doc = await salvarDocumentoAtual();
    if (doc) {
      mostrarToast('Documento salvo.');
      $('#modal-documento-titulo-header').textContent = 'Editar documento';
      $('#btn-excluir-documento').classList.remove('hidden');
      renderizarDocumentos();
    }
  });

  $('#btn-excluir-documento').addEventListener('click', () => {
    const id = $('#input-documento-id').value;
    if (!id) return;
    pedirConfirmacao('Excluir este documento?', async () => {
      await dbExcluir(STORE_DOCUMENTOS, id);
      fecharModal('modal-documento');
      mostrarToast('Documento excluído.');
      renderizarDocumentos();
      atualizarEstatisticas();
    });
  });

  $('#btn-exportar-documento-docx').addEventListener('click', async () => {
    const doc = await salvarDocumentoAtual();
    if (doc) {
      renderizarDocumentos();
      await exportarDocumentoDocx(doc);
    }
  });

  $('#btn-exportar-documento-pdf').addEventListener('click', async () => {
    const doc = await salvarDocumentoAtual();
    if (doc) {
      renderizarDocumentos();
      exportarDocumentoPdf(doc);
    }
  });

  // ---------------- Editor Excel ----------------
  $('#btn-nova-planilha').addEventListener('click', () => abrirModalPlanilha(null));
  $('#btn-add-linha').addEventListener('click', adicionarLinhaGrid);
  $('#btn-remover-linha').addEventListener('click', removerLinhaGrid);
  $('#btn-add-coluna').addEventListener('click', adicionarColunaGrid);
  $('#btn-remover-coluna').addEventListener('click', removerColunaGrid);

  $('#btn-salvar-planilha').addEventListener('click', async () => {
    const planilha = await salvarPlanilhaAtual();
    if (planilha) {
      mostrarToast('Planilha salva.');
      $('#modal-planilha-titulo-header').textContent = 'Editar planilha';
      $('#btn-excluir-planilha').classList.remove('hidden');
      renderizarPlanilhas();
    }
  });

  $('#btn-excluir-planilha').addEventListener('click', () => {
    const id = $('#input-planilha-id').value;
    if (!id) return;
    pedirConfirmacao('Excluir esta planilha?', async () => {
      await dbExcluir(STORE_PLANILHAS, id);
      fecharModal('modal-planilha');
      mostrarToast('Planilha excluída.');
      renderizarPlanilhas();
      atualizarEstatisticas();
    });
  });

  $('#btn-exportar-planilha-xlsx').addEventListener('click', async () => {
    const planilha = await salvarPlanilhaAtual();
    if (planilha) {
      renderizarPlanilhas();
      await exportarPlanilhaXlsx(planilha);
    }
  });

  // Resumir texto
  $('#btn-resumir').addEventListener('click', executarResumo);
  $('#btn-salvar-resumo-nota').addEventListener('click', salvarResumoComoNota);
  $('#btn-copiar-resumo').addEventListener('click', copiarResumo);
  $('#btn-exportar-resumo').addEventListener('click', async () => {
    if (!estado.ultimoResumoGerado) return;
    await salvarResumoNoHistorico();
    exportarParaImpressao(
      estado.ultimoResumoGerado.titulo,
      'Resumo gerado pelo app Clio',
      estado.ultimoResumoGerado.textoResumo
    );
    atualizarEstatisticas();
  });

  // Abas da tela Exportar
  $all('.tab-inline-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      estado.abaExportar = btn.dataset.tabExport;
      $all('.tab-inline-btn').forEach((b) => b.classList.toggle('active', b === btn));
      ['notas', 'resumos', 'documentos', 'planilhas'].forEach((aba) => {
        $('#lista-exportar-' + aba).classList.toggle('hidden', estado.abaExportar !== aba);
      });
      renderizarExportar();
    });
  });

  // Fechar modais
  $all('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => fecharModal(btn.dataset.close));
  });
  $all('.modal').forEach((modal) => {
    modal.addEventListener('click', (evento) => {
      if (evento.target === modal) modal.classList.add('hidden');
    });
  });

  // Modal de confirmação
  $('#btn-confirmar-sim').addEventListener('click', async () => {
    const acao = estado.onConfirmar;
    estado.onConfirmar = null;
    fecharModal('modal-confirmar');
    if (typeof acao === 'function') await acao();
  });
  $('#btn-confirmar-nao').addEventListener('click', () => {
    estado.onConfirmar = null;
    fecharModal('modal-confirmar');
  });

  // Botão de ajuda
  $('#btn-help').addEventListener('click', () => {
    pedirConfirmacao(
      'Clio é um app 100% offline: pesquise temas de História, crie anotações, gere resumos automáticos de textos colados, escreva documentos Word e planilhas Excel reais (.docx/.xlsx) e compartilhe tudo, além de exportar em PDF pelo recurso de impressão do iPhone. Todos os dados ficam salvos apenas neste aparelho.',
      null
    );
    $('#btn-confirmar-sim').classList.add('hidden');
    $('#btn-confirmar-nao').textContent = 'Entendi';
  });
  // Restaura os botões do modal de confirmação após fechamento (para não afetar exclusões futuras)
  $('#modal-confirmar').addEventListener('transitionend', () => {});
  const restaurarBotoesConfirmacao = () => {
    $('#btn-confirmar-sim').classList.remove('hidden');
    $('#btn-confirmar-nao').textContent = 'Cancelar';
  };
  $('#btn-confirmar-nao').addEventListener('click', restaurarBotoesConfirmacao);
  $('#btn-confirmar-sim').addEventListener('click', restaurarBotoesConfirmacao);

  // Status online/offline
  window.addEventListener('online', atualizarIndicadorOffline);
  window.addEventListener('offline', atualizarIndicadorOffline);
}

/* ---------------------------------------------------------------------
   12. SERVICE WORKER
   --------------------------------------------------------------------- */
function registrarServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js').then(() => {
        console.log('Service Worker registrado com sucesso.');
      }).catch((erro) => {
        console.error('Falha ao registrar Service Worker:', erro);
      });
    });
  }
}

/* ---------------------------------------------------------------------
   13. INICIALIZAÇÃO
   --------------------------------------------------------------------- */
async function iniciarApp() {
  try {
    await abrirBanco();
  } catch (e) {
    mostrarToast('Erro ao acessar o armazenamento local do dispositivo.');
    console.error(e);
  }
  ligarEventos();
  atualizarIndicadorOffline();
  atualizarEstatisticas();
  irParaTela('inicio');
  registrarServiceWorker();
}

document.addEventListener('DOMContentLoaded', iniciarApp);
