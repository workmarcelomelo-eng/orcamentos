(async () => {
  const $ = (id) => document.getElementById(id);
  const mensagem = (t) => { $('mensagem').textContent = t; };
  const base = (u) => { const x = new URL(u); return x.origin + x.pathname.replace(/index\.html$/, ''); };
  const emReais = (v) => (v == null ? '' : v.toFixed(2).replace('.', ','));
  const lerValor = (t) => {
    let s = String(t).replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };

  const [aba] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!aba?.url || !/^https?:/.test(aba.url)) { mensagem('Abra a página de um produto e clique aqui de novo.'); return; }
  const rodar = async (func, ...args) => (await chrome.scripting.executeScript({ target: { tabId: aba.id }, func, args }))[0].result;

  let ehApp;
  try { ehApp = await rodar(() => !!document.querySelector('meta[name="orcamento-app"]')); }
  catch { mensagem('O navegador não deixa extensões lerem esta página.'); return; }

  const guardado = await chrome.storage.local.get(['appUrl', 'projetos', 'seletores', 'ultimoProjeto']);

  if (ehApp) {
    mensagem('');
    $('tela-app').hidden = false;
    const marcarConectada = () => { $('conectar').hidden = true; mensagem('Extensão conectada a esta página. Se o aviso na página não mudar, recarregue-a.'); };
    if (guardado.appUrl === base(aba.url)) marcarConectada();
    $('conectar').addEventListener('click', async () => { await chrome.storage.local.set({ appUrl: base(aba.url) }); marcarConectada(); });
    return;
  }

  const url = new URL(aba.url);
  const dados = await rodar(extrairDaPagina, guardado.seletores?.[url.hostname] || {});
  mensagem(guardado.appUrl ? '' : 'Ainda sem página conectada. O item fica guardado até você conectar.');
  if (dados.moeda && dados.moeda !== 'BRL' && dados.preco == null) mensagem(`Esta loja informa o preço em ${dados.moeda}. Digite o valor em reais.`);
  $('captura').hidden = false;
  $('nome').value = dados.titulo;
  $('preco').value = emReais(dados.preco);
  $('frete').value = emReais(dados.frete);
  $('loja').value = dados.loja;
  if (/^https?:/.test(dados.foto)) { $('foto').src = dados.foto; $('foto').hidden = false; }

  const projetos = guardado.projetos || [];
  $('projeto').append(...projetos.map((p) => new Option(p.nome, p.id)));
  if (!projetos.length) $('projeto').append(new Option('O projeto que estiver aberto na página', ''));
  if (projetos.some((p) => p.id === guardado.ultimoProjeto)) $('projeto').value = guardado.ultimoProjeto;
  const listarItens = () => {
    const p = projetos.find((x) => x.id === $('projeto').value);
    $('item').replaceChildren(new Option('Item novo', ''), ...(p?.itens || []).map((i) => new Option(`Outra opção para: ${i.nome}`.slice(0, 70), i.id)));
  };
  $('projeto').addEventListener('change', listarItens);
  listarItens();

  document.querySelectorAll('[data-marcar]').forEach((botao) => botao.addEventListener('click', async () => {
    const alvo = { tabId: aba.id };
    await chrome.scripting.executeScript({ target: alvo, files: ['extrair.js', 'marcar.js'] });
    await chrome.scripting.executeScript({ target: alvo, func: (tipo) => marcarNaPagina(tipo), args: [botao.dataset.marcar] });
    window.close();
  }));

  $('captura').addEventListener('submit', (e) => {
    e.preventDefault();
    const preco = lerValor($('preco').value);
    const nome = $('nome').value.trim();
    if (!nome || preco == null) { $('resultado').textContent = 'Preencha o nome e o preço.'; return; }
    const id = crypto.randomUUID();
    const captura = {
      id, nome, titulo: dados.titulo, preco, frete: lerValor($('frete').value), loja: $('loja').value.trim(),
      qtd: Math.max(1, Math.round(+$('qtd').value || 1)), link: dados.link, foto: dados.foto,
      projetoId: $('projeto').value, itemId: $('item').value, vistoEm: new Date().toISOString(),
    };
    // Sem "await" antes do pedido de permissão: o navegador exige que ele venha direto do clique.
    chrome.storage.local.set({ ['captura:' + id]: captura, ultimoProjeto: captura.projetoId });
    chrome.permissions.request({ origins: [`${url.protocol}//${url.hostname}/*`] }).then((permitiu) => {
      $('resultado').textContent = permitiu
        ? 'Adicionado. Aparece na sua página assim que ela estiver aberta.'
        : 'Adicionado. Sem a permissão, o botão de atualizar preços não vai funcionar nesta loja.';
    });
    e.submitter.disabled = true;
    $('resultado').textContent = 'Adicionado.';
  });
})();
