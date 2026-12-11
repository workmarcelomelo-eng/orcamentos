// Tela, formulários e conversa com a extensão.
(function () {
  'use strict';
  const M = window.Modelo;
  const CHAVE = 'orc.dados';
  const CHAVE_NUVEM = 'orc.nuvem';
  const CHAVE_ATUAL = 'orc.atual';
  const $ = (s) => document.querySelector(s);

  function el(tag, atributos, ...filhos) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(atributos || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else if (k === 'class') n.className = v;
      else if (k in n && k !== 'list' && k !== 'form') n[k] = v;
      else n.setAttribute(k, v === true ? '' : v);
    }
    n.append(...filhos.flat().filter((x) => x != null && x !== false));
    return n;
  }
  const guardar = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
  const buscar = (k) => { try { return localStorage.getItem(k); } catch { return null; } };

  function carregar() {
    const bruto = buscar(CHAVE);
    if (!bruto) return M.estadoVazio();
    try { return M.normalizar(JSON.parse(bruto)); } catch {
      guardar(CHAVE + '.corrompido', bruto);
      return M.estadoVazio();
    }
  }

  let estado = carregar();
  let atual = buscar(CHAVE_ATUAL);
  let revisao = 0;
  const projetoAtual = () => estado.projetos.find((p) => p.id === atual) || estado.projetos[0] || null;

  // ---------- salvar, desfazer, avisos ----------
  function salvar({ daNuvem = false } = {}) {
    revisao++;
    if (!guardar(CHAVE, JSON.stringify(estado))) avisar('O navegador não deixou salvar. Exporte um backup agora.');
    if (!daNuvem) marcarPendente();
    enviarProjetos();
    agendarTela();
  }

  let timerAviso;
  function avisar(texto, acao) {
    const caixa = $('#aviso');
    caixa.replaceChildren(el('span', null, texto), acao ? el('button', { type: 'button', onclick: () => { caixa.hidden = true; acao.fazer(); } }, acao.rotulo) : '');
    caixa.hidden = false;
    clearTimeout(timerAviso);
    timerAviso = setTimeout(() => { caixa.hidden = true; }, acao ? 9000 : 6000);
  }

  function comDesfazer(mensagem, alterar) {
    const antes = JSON.stringify(estado);
    alterar();
    salvar();
    avisar(mensagem, { rotulo: 'Desfazer', fazer: () => { estado = JSON.parse(antes); salvar(); } });
  }

  // ---------- tela ----------
  // Redesenhar entre o apertar e o soltar do mouse faria o clique se perder.
  let telaSuja = false, timerTela = null, apertado = false;
  function agendarTela() {
    telaSuja = true;
    if (apertado || timerTela) return;
    timerTela = setTimeout(() => {
      timerTela = null;
      if (apertado || !telaSuja) return;
      telaSuja = false;
      desenhar();
    }, 0);
  }
  addEventListener('pointerdown', (e) => { if (!e.target.closest?.('select')) apertado = true; }, true);
  const soltou = () => { apertado = false; if (telaSuja) agendarTela(); };
  addEventListener('pointerup', soltou, true);
  addEventListener('pointercancel', soltou, true);

  function desenhar() {
    const foco = document.activeElement?.getAttribute?.('data-foco');
    const projeto = projetoAtual();
    atual = projeto?.id || null;
    desenharProjetos();
    desenharPrincipal(projeto);
    desenharVia(projeto);
    if (foco) document.querySelector(`[data-foco="${CSS.escape(foco)}"]`)?.focus();
  }

  function criarProjeto() {
    const p = M.novoProjeto('Novo projeto');
    estado.projetos.push(p);
    atual = p.id;
    guardar(CHAVE_ATUAL, atual);
    salvar();
    setTimeout(() => $('.nome-projeto')?.select(), 30);
  }

  function desenharProjetos() {
    const soma = estado.projetos.reduce((s, p) => s + M.resumo(p).total, 0);
    $('#projetos').replaceChildren(
      ...estado.projetos.map((p) => el('button', {
        type: 'button', class: 'projeto', 'aria-current': p.id === atual ? 'true' : null, 'data-foco': 'p-' + p.id,
        onclick: () => { atual = p.id; guardar(CHAVE_ATUAL, atual); desenhar(); },
      },
        el('strong', null, p.nome),
        el('span', null, M.STATUS[p.status]),
        el('span', { class: 'valor' }, M.reais(M.resumo(p).total)))),
      el('button', { type: 'button', class: 'novo', onclick: criarProjeto }, 'Novo projeto'),
      estado.projetos.length > 1 ? el('p', { class: 'soma' }, 'Todos os projetos: ' + M.reais(soma)) : '',
    );
  }

  function campoValor(valor, rotulo, foco, aoMudar, vazio = '0,00') {
    return el('input', {
      type: 'text', inputMode: 'decimal', class: 'campo-valor', 'aria-label': rotulo, 'data-foco': foco, placeholder: vazio,
      value: valor ? Number(valor).toFixed(2).replace('.', ',') : '',
      onchange: (e) => { aoMudar(e.target.value.trim() === '' ? 0 : (M.lerValor(e.target.value) ?? valor)); salvar(); },
    });
  }

  function desenharPrincipal(p) {
    const main = $('#principal');
    if (!p) {
      main.replaceChildren(el('div', { class: 'vazio' },
        el('h2', null, 'Quanto vai custar o próximo projeto?'),
        el('p', null, 'Crie um projeto e junte os itens, os fretes e os valores avulsos antes de gastar.'),
        el('button', { type: 'button', class: 'principal', onclick: criarProjeto }, 'Criar projeto')));
      return;
    }
    const r = M.resumo(p);
    const temLink = p.itens.some((i) => i.opcoes.some((o) => o.link));
    main.replaceChildren(
      el('div', { class: 'cabeca' },
        el('input', { class: 'nome-projeto', value: p.nome, maxLength: 120, 'aria-label': 'Nome do projeto', 'data-foco': 'nome', onchange: (e) => { p.nome = e.target.value.trim() || p.nome; salvar(); } }),
        el('select', { 'aria-label': 'Situação do projeto', 'data-foco': 'status', onchange: (e) => { p.status = e.target.value; salvar(); } },
          Object.entries(M.STATUS).map(([v, t]) => el('option', { value: v, selected: p.status === v }, t))),
        el('button', { type: 'button', class: 'discreto', onclick: () => comDesfazer(`Projeto "${p.nome}" excluído.`, () => { estado.projetos = estado.projetos.filter((x) => x.id !== p.id); }) }, 'Excluir projeto')),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'principal', onclick: () => abrirItem(p, null, false) }, 'Adicionar item com link'),
        el('button', { type: 'button', onclick: () => abrirItem(p, null, true) }, 'Adicionar valor avulso'),
        temLink ? el('button', { type: 'button', id: 'btn-atualizar', disabled: atualizando || !extensao, title: extensao ? '' : 'Precisa da extensão conectada', onclick: () => atualizarPrecos(p) }, atualizando || 'Atualizar preços') : ''),
      p.itens.length === 0
        ? el('div', { class: 'vazio' }, el('p', null, 'Nenhum item ainda. Adicione aqui, ou abra um produto na loja e clique no ícone da extensão.'))
        : el('div', null, r.grupos.map((g) => desenharGrupo(p, g))),
    );
  }

  function desenharGrupo(p, g) {
    return el('section', { class: 'grupo' },
      el('header', null,
        el('h3', null, g.nome || 'Valores avulsos'),
        g.chave ? el('label', null, 'Frete desta loja ', el('span', { class: 'moeda' }, 'R$'),
          campoValor(p.fretes[g.chave], `Frete da loja ${g.nome}`, 'frete-' + g.chave, (v) => { p.fretes[g.chave] = v; })) : ''),
      el('ul', null, g.itens.map((item) => desenharItem(p, item))));
  }

  const dataCurta = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }); };

  function desenharItem(p, item) {
    const o = M.opcaoEscolhida(item);
    const unit = item.comprado && item.pago != null ? item.pago : o.preco;
    const diferenca = o.precoAnterior != null ? o.preco - o.precoAnterior : 0;
    const foto = o.foto
      ? el('img', { referrerpolicy: 'no-referrer', loading: 'lazy', alt: '', src: o.foto, onerror: (e) => e.target.replaceWith(el('span', { class: 'sem-foto', 'aria-hidden': 'true' })) })
      : el('span', { class: 'sem-foto', 'aria-hidden': 'true' });

    return el('li', { class: item.comprado ? 'comprado' : '' },
      el('label', { class: 'marca', title: 'Já comprei' },
        el('input', { type: 'checkbox', checked: item.comprado, 'aria-label': `Já comprei ${item.nome}`, 'data-foco': 'c-' + item.id, onchange: (e) => { item.comprado = e.target.checked; item.pago = e.target.checked ? o.preco : null; salvar(); } })),
      foto,
      el('div', { class: 'descricao' },
        el('strong', null, item.nome),
        el('div', { class: 'detalhes' },
          o.link ? el('a', { href: o.link, target: '_blank', rel: 'noopener noreferrer' }, 'Abrir na loja') : '',
          o.vistoEm ? el('span', null, 'Preço visto em ' + dataCurta(o.vistoEm)) : '',
          diferenca ? el('span', { class: diferenca > 0 ? 'subiu' : 'caiu' }, `${diferenca > 0 ? 'Subiu' : 'Caiu'}: era ${M.reais(o.precoAnterior)}`) : ''),
        item.opcoes.length > 1 ? el('select', { class: 'opcoes', 'aria-label': `Opção de compra de ${item.nome}`, 'data-foco': 'o-' + item.id, onchange: (e) => { item.escolhida = e.target.value; salvar(); } },
          item.opcoes.map((x) => el('option', { value: x.id, selected: x.id === o.id }, `${x.loja || 'Sem loja'}, ${M.reais(x.preco)}`))) : ''),
      el('label', { class: 'qtd' }, el('span', null, 'Qtd.'),
        el('input', { type: 'number', min: 1, step: 1, value: item.qtd, 'data-foco': 'q-' + item.id, onchange: (e) => { item.qtd = Math.max(1, Math.round(+e.target.value || 1)); salvar(); } })),
      el('div', { class: 'precos' },
        el('strong', null, M.reais(unit * item.qtd)),
        item.comprado
          ? el('label', null, 'Paguei por unidade ', campoValor(item.pago, `Valor pago por ${item.nome}`, 'pg-' + item.id, (v) => { item.pago = v; }))
          : el('span', null, item.qtd > 1 ? `${M.reais(unit)} cada` : '')),
      el('div', { class: 'botoes' },
        el('button', { type: 'button', class: 'discreto', onclick: () => abrirItem(p, item, !item.opcoes.some((x) => x.link)) }, 'Editar'),
        el('button', { type: 'button', class: 'discreto', onclick: () => comDesfazer(`"${item.nome}" removido.`, () => { p.itens = p.itens.filter((x) => x.id !== item.id); }) }, 'Remover')));
  }

  function desenharVia(p) {
    const via = $('#via'), barra = $('#barra-total');
    via.hidden = !p;
    barra.hidden = !p;
    if (!p) return;
    const r = M.resumo(p);
    const linha = (rotulo, valor, classe) => el('div', { class: 'linha ' + (classe || '') }, el('span', null, rotulo), el('span', null, valor));
    via.replaceChildren(
      el('h2', null, 'Estimativa'),
      el('p', { class: 'total' }, M.reais(r.total)),
      linha('Itens', M.reais(r.itens)),
      linha('Frete', M.reais(r.frete)),
      el('label', { class: 'linha' }, el('span', null, 'Taxas e impostos, R$'),
        campoValor(p.taxas, 'Taxas e impostos em reais', 'taxas', (v) => { p.taxas = v; })),
      el('label', { class: 'linha' }, el('span', null, 'Margem para imprevistos, %'),
        el('input', { type: 'number', min: 0, max: 100, step: 1, value: p.margem, class: 'campo-valor', 'data-foco': 'margem', onchange: (e) => { p.margem = Math.min(100, Math.max(0, +e.target.value || 0)); salvar(); } })),
      linha('Margem', M.reais(r.margem)),
      el('div', { class: 'picote' }),
      linha('Já gasto', M.reais(r.gasto)),
      linha('Falta gastar', M.reais(r.falta), 'forte'),
    );
    barra.replaceChildren(el('span', null, 'Estimativa'), el('strong', null, M.reais(r.total)));
  }

  // ---------- janelas ----------
  const dialogo = $('#dialogo');
  function abrirJanela(titulo, ...conteudo) {
    dialogo.replaceChildren(el('div', { class: 'janela' },
      el('header', null, el('h2', null, titulo), el('button', { type: 'button', class: 'discreto', onclick: () => dialogo.close() }, 'Fechar')),
      ...conteudo));
    if (!dialogo.open) dialogo.showModal();
  }

  function abrirItem(projeto, item, avulso) {
    const rascunho = item ? JSON.parse(JSON.stringify(item)) : M.novoItem('', 1, {});
    const campo = (rotulo, entrada, classe) => el('label', { class: 'campo ' + (classe || '') }, el('span', null, rotulo), entrada);
    const texto = (obj, chave, extra = {}) => el('input', { type: 'text', value: obj[chave] ?? '', oninput: (e) => { obj[chave] = e.target.value; }, ...extra });
    const preco = (obj) => el('input', { type: 'text', inputMode: 'decimal', required: true, value: obj.preco ? Number(obj.preco).toFixed(2).replace('.', ',') : '', oninput: (e) => { obj.preco = e.target.value; } });
    const lista = el('div');
    const erro = el('p', { class: 'erro', role: 'alert' });

    function opcoes() {
      lista.replaceChildren(...rascunho.opcoes.map((o) => el('fieldset', null,
        rascunho.opcoes.length > 1 ? el('div', { class: 'escolha' },
          el('label', null, el('input', { type: 'radio', name: 'escolhida', checked: rascunho.escolhida === o.id, onchange: () => { rascunho.escolhida = o.id; } }), ' Usar esta no total'),
          el('button', { type: 'button', class: 'discreto', onclick: () => { rascunho.opcoes = rascunho.opcoes.filter((x) => x !== o); if (rascunho.escolhida === o.id) rascunho.escolhida = rascunho.opcoes[0].id; opcoes(); } }, 'Remover opção')) : '',
        campo('Link', texto(o, 'link', { type: 'url', placeholder: 'https://', onchange: (e) => { if (!o.loja && M.linkSeguro(e.target.value)) { o.loja = M.lojaDoLink(e.target.value); opcoes(); } } }), 'largo'),
        campo('Loja', texto(o, 'loja')),
        campo('Preço por unidade, R$', preco(o)),
        campo('Link da foto (opcional)', texto(o, 'foto', { type: 'url' }), 'largo'))));
    }

    const corpo = avulso
      ? [campo('Valor por unidade, R$', preco(rascunho.opcoes[0])), campo('Loja ou fornecedor (opcional)', texto(rascunho.opcoes[0], 'loja')), item ? campo('Link (opcional)', texto(rascunho.opcoes[0], 'link', { type: 'url', placeholder: 'https://' }), 'largo') : null]
      : [lista, el('button', { type: 'button', class: 'largo', onclick: () => { rascunho.opcoes.push(M.novaOpcao()); opcoes(); } }, 'Adicionar outra opção de loja')];
    if (!avulso) opcoes();

    const salvarItem = (e) => {
      e.preventDefault();
      if (!rascunho.nome.trim()) { erro.textContent = 'Dê um nome ao item.'; return; }
      for (const o of rascunho.opcoes) {
        const v = M.lerValor(o.preco);
        if (v == null) { erro.textContent = 'Preencha o preço com um número, como 49,90.'; return; }
        if (o.link && !M.linkSeguro(o.link)) { erro.textContent = 'O link precisa começar com http:// ou https://.'; return; }
        const anterior = item?.opcoes.find((x) => x.id === o.id);
        if (!anterior || anterior.preco !== v) { o.vistoEm = o.link ? new Date().toISOString() : null; o.precoAnterior = null; }
        o.preco = v;
        o.link = M.linkSeguro(o.link);
        o.foto = M.linkSeguro(o.foto);
        o.loja = (o.loja || (o.link ? M.lojaDoLink(o.link) : '')).trim();
      }
      rascunho.nome = rascunho.nome.trim();
      rascunho.qtd = Math.max(1, Math.round(+rascunho.qtd || 1));
      const i = projeto.itens.findIndex((x) => x.id === rascunho.id);
      if (i >= 0) projeto.itens[i] = rascunho; else projeto.itens.push(rascunho);
      dialogo.close();
      salvar();
    };

    abrirJanela(item ? 'Editar item' : avulso ? 'Novo valor avulso' : 'Novo item',
      el('form', { class: 'formulario', noValidate: true, onsubmit: salvarItem },
        campo('Nome', texto(rascunho, 'nome', { autofocus: true, maxLength: 200 }), 'largo'),
        campo('Quantidade', el('input', { type: 'number', min: 1, value: rascunho.qtd, oninput: (e) => { rascunho.qtd = e.target.value; } })),
        ...corpo, erro,
        el('button', { type: 'submit', class: 'principal largo' }, 'Salvar item')));
  }

  function baixar(nome, conteudo, tipo) {
    const a = el('a', { href: URL.createObjectURL(new Blob([conteudo], { type: tipo })), download: nome });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  $('#btn-backup').addEventListener('click', () => {
    const hoje = new Date().toLocaleDateString('sv');
    abrirJanela('Backup',
      el('p', null, 'Os dados ficam neste navegador. Exporte um arquivo de vez em quando.'),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'principal', onclick: () => baixar(`orcamentos-${hoje}.json`, JSON.stringify(estado, null, 2), 'application/json') }, 'Exportar backup'),
        el('button', { type: 'button', onclick: () => baixar(`orcamentos-${hoje}.csv`, M.csv(estado), 'text/csv;charset=utf-8') }, 'Exportar planilha (CSV)')),
      el('label', { class: 'campo largo' }, el('span', null, 'Importar um backup (substitui o que está aqui)'),
        el('input', { type: 'file', accept: '.json,application/json', onchange: async (e) => {
          const arquivo = e.target.files[0];
          if (!arquivo) return;
          try {
            const novo = M.normalizar(JSON.parse(await arquivo.text()));
            dialogo.close();
            comDesfazer(`Backup importado: ${novo.projetos.length} projeto(s).`, () => { estado = novo; });
          } catch (erro) { avisar(erro instanceof SyntaxError ? 'O arquivo está danificado ou não é JSON.' : erro.message); }
        } })));
  });

  // ---------- nuvem ----------
  const lerCfg = () => { try { return JSON.parse(buscar(CHAVE_NUVEM)); } catch { return null; } };
  const gravarCfg = (c) => guardar(CHAVE_NUVEM, JSON.stringify(c));
  const statusNuvem = (t) => { $('#estado-nuvem').textContent = t; };
  let timerNuvem, fila = Promise.resolve();
  let emConflito = false;

  function marcarPendente() {
    const cfg = lerCfg();
    if (!cfg) return;
    gravarCfg({ ...cfg, pendente: true });
    statusNuvem('Alterações a enviar');
    clearTimeout(timerNuvem);
    timerNuvem = setTimeout(sincronizar, 2500);
  }
  let repeticoes = 0;
  const sincronizar = () => (fila = fila.then(rodarSincronia).then(() => { repeticoes = 0; }).catch((e) => {
    statusNuvem('Falha ao sincronizar');
    // Se a nuvem mudou durante o envio, lê de novo para a pessoa escolher.
    if (e.conflito && repeticoes++ < 2) setTimeout(sincronizar, 1000); else avisar(e.message);
  }));

  async function rodarSincronia() {
    const cfg = lerCfg();
    emConflito = false;
    if (!cfg) return;
    statusNuvem('Sincronizando…');
    const remoto = await window.Nuvem.ler(cfg);
    const agora = lerCfg();
    if (!agora) return;
    if (remoto.dados && remoto.sha !== agora.sha) {
      if (agora.pendente && estado.projetos.length) { resolverConflito(remoto); return; }
      estado = M.normalizar(remoto.dados);
      gravarCfg({ ...agora, sha: remoto.sha, pendente: false });
      salvar({ daNuvem: true });
    } else if (agora.pendente || !remoto.dados) {
      await enviar(agora, remoto.sha);
    }
    statusNuvem('Sincronizado');
  }

  async function enviar(cfg, sha) {
    const r = revisao;
    const novoSha = await window.Nuvem.gravar(cfg, estado, sha);
    if (!lerCfg()) return;
    gravarCfg({ ...cfg, sha: novoSha, pendente: revisao !== r });
    if (revisao !== r) { clearTimeout(timerNuvem); timerNuvem = setTimeout(sincronizar, 2500); }
  }

  function resolverConflito(remoto) {
    emConflito = true;
    statusNuvem('Escolha qual versão manter');
    // Não apaga um formulário que está sendo preenchido.
    if (dialogo.open) { setTimeout(sincronizar, 15000); return; }
    abrirJanela('Este aparelho e a nuvem estão diferentes',
      el('p', null, `Aqui há ${estado.projetos.length} projeto(s). Na nuvem há ${remoto.dados.projetos?.length ?? 0}. A versão que você não escolher é substituída.`),
      el('div', { class: 'acoes' },
        el('button', { type: 'button', class: 'principal', onclick: () => { dialogo.close(); gravarCfg({ ...lerCfg(), sha: remoto.sha, pendente: false }); emConflito = false; comDesfazer('Versão da nuvem carregada.', () => { estado = M.normalizar(remoto.dados); }); paraExtensao({ tipo: 'ola' }); } }, 'Usar a da nuvem'),
        el('button', { type: 'button', onclick: () => { dialogo.close(); gravarCfg({ ...lerCfg(), sha: remoto.sha, pendente: true }); sincronizar().then(() => paraExtensao({ tipo: 'ola' })); } }, 'Enviar a deste aparelho')));
  }

  $('#btn-nuvem').addEventListener('click', () => {
    const cfg = lerCfg() || {};
    const repo = el('input', { type: 'text', value: cfg.repo || '', placeholder: 'usuario/meus-orcamentos', autocomplete: 'off' });
    const token = el('input', { type: 'password', value: cfg.token || '', autocomplete: 'off' });
    abrirJanela('Sincronizar entre aparelhos',
      el('p', null, 'Use um repositório privado e um token com acesso só a ele (permissão Contents: leitura e escrita). O token fica salvo apenas neste navegador.'),
      el('form', { class: 'formulario', onsubmit: (e) => {
        e.preventDefault();
        const r = repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '');
        if (!/^[\w.-]+\/[\w.-]+$/.test(r) || !token.value.trim()) { avisar('Preencha o repositório como usuario/nome e cole o token.'); return; }
        const mesmo = r === cfg.repo;
        gravarCfg({ repo: r, token: token.value.trim(), sha: mesmo ? cfg.sha : null, pendente: mesmo ? !!cfg.pendente : estado.projetos.length > 0 });
        dialogo.close();
        sincronizar();
      } },
        el('label', { class: 'campo largo' }, el('span', null, 'Repositório privado'), repo),
        el('label', { class: 'campo largo' }, el('span', null, 'Token do GitHub'), token),
        el('button', { type: 'submit', class: 'principal largo' }, 'Salvar e sincronizar'),
        cfg.repo ? el('button', { type: 'button', class: 'largo', onclick: () => { try { localStorage.removeItem(CHAVE_NUVEM); } catch {} emConflito = false; statusNuvem(''); dialogo.close(); avisar('Sincronização desligada neste aparelho.'); } }, 'Desligar neste aparelho') : ''));
  });

  // ---------- extensão ----------
  let extensao = false;
  let atualizando = '';
  const pedidos = new Map();
  const paraExtensao = (m) => window.postMessage({ de: 'orcamento-app', ...m }, location.origin);
  function enviarProjetos() {
    if (extensao) paraExtensao({ tipo: 'projetos', projetos: estado.projetos.map((p) => ({ id: p.id, nome: p.nome, itens: p.itens.map((i) => ({ id: i.id, nome: i.nome })) })) });
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || ev.origin !== location.origin) return;
    const m = ev.data;
    if (!m || m.de !== 'orcamento-ext') return;
    if (m.tipo === 'pronto') {
      extensao = true;
      $('#estado-extensao').textContent = 'Extensão conectada';
      $('#estado-extensao').classList.add('ok');
      enviarProjetos();
      agendarTela();
    } else if (m.tipo === 'capturas') {
      // Primeiro busca o que mudou em outro aparelho. Em caso de conflito, o item espera na extensão.
      if (lerCfg()) await sincronizar();
      if (emConflito) return;
      estado = carregar();
      let ultimo = null;
      for (const c of m.capturas) ultimo = M.aplicarCaptura(estado, c) || ultimo;
      if (ultimo) {
        atual = ultimo.projeto.id;
        guardar(CHAVE_ATUAL, atual);
        salvar();
        avisar(`"${ultimo.item.nome}" adicionado em ${ultimo.projeto.nome}.`);
      }
      paraExtensao({ tipo: 'recebidas', ids: m.capturas.map((c) => c.id) });
    } else if (m.tipo === 'atualizado') {
      pedidos.get(m.pedido)?.(m.resposta);
    }
  });

  function consultar(url) {
    return new Promise((resolver) => {
      const pedido = M.uid();
      const fim = (r) => { clearTimeout(limite); pedidos.delete(pedido); resolver(r || { erro: 'A extensão não respondeu.' }); };
      const limite = setTimeout(() => fim({ erro: 'A loja demorou demais para responder.' }), 60000);
      pedidos.set(pedido, fim);
      paraExtensao({ tipo: 'atualizar', pedido, url });
    });
  }

  async function atualizarPrecos(projeto) {
    const alvos = projeto.itens.filter((i) => !i.comprado).flatMap((i) => i.opcoes.filter((o) => o.link).map((o) => ({ itemId: i.id, opcaoId: o.id, nome: i.nome, loja: o.loja, link: o.link })));
    if (!alvos.length) { avisar('Não há itens com link pendentes de compra.'); return; }
    const cont = { mudou: 0, igual: 0 };
    const falhas = [];
    for (const [n, alvo] of alvos.entries()) {
      atualizando = `Atualizando ${n + 1} de ${alvos.length}…`;
      agendarTela();
      const resposta = await consultar(alvo.link);
      // Procura de novo: os dados podem ter mudado enquanto a loja carregava.
      const opcao = estado.projetos.find((p) => p.id === projeto.id)?.itens.find((i) => i.id === alvo.itemId)?.opcoes.find((o) => o.id === alvo.opcaoId);
      if (!opcao) continue;
      const resultado = resposta.erro ? 'falhou' : M.atualizarOpcao(opcao, resposta);
      if (resultado === 'falhou') falhas.push(`${alvo.nome} (${alvo.loja}): ${resposta.erro || 'não achei o preço na página'}`);
      else if (resultado === 'suspeito') falhas.push(`${alvo.nome} (${alvo.loja}): a página abriu outro produto, confira o link`);
      else { cont[resultado]++; salvar(); }
    }
    atualizando = '';
    agendarTela();
    const texto = `${cont.mudou} preço(s) mudaram, ${cont.igual} continuam iguais.`;
    if (!falhas.length) { avisar(texto); return; }
    abrirJanela('Atualização de preços', el('p', null, texto), el('p', null, 'Não deu para atualizar:'), el('ul', null, falhas.map((f) => el('li', null, f))));
  }

  // ---------- início ----------
  window.addEventListener('storage', (e) => { if (e.key === CHAVE) { estado = carregar(); agendarTela(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && lerCfg() && !dialogo.open) sincronizar(); });
  desenhar();
  paraExtensao({ tipo: 'ola' });
  if (lerCfg()) sincronizar();
})();
