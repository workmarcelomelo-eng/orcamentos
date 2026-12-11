// Atualiza preços: abre o link numa aba em segundo plano, lê e fecha.
importScripts('extrair.js');

const base = (u) => { const x = new URL(u); return x.origin + x.pathname.replace(/index\.html$/, ''); };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

function carregamento(tabId) {
  return new Promise((resolver, rejeitar) => {
    const fim = (erro) => { clearTimeout(limite); chrome.tabs.onUpdated.removeListener(ouvir); erro ? rejeitar(erro) : resolver(); };
    const ouvir = (id, info) => { if (id === tabId && info.status === 'complete') fim(); };
    // Se a loja não terminar de carregar, tenta ler o que já veio.
    const limite = setTimeout(() => fim(), 30000);
    chrome.tabs.onUpdated.addListener(ouvir);
    chrome.tabs.get(tabId).then((t) => { if (t.status === 'complete') fim(); }, fim);
  });
}

async function atualizar(url, remetente) {
  const { appUrl, seletores = {} } = await chrome.storage.local.get(['appUrl', 'seletores']);
  if (!appUrl || base(remetente.url) !== appUrl) throw new Error('página não conectada');
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('link inválido');
  if (!(await chrome.permissions.contains({ origins: [`${u.protocol}//${u.hostname}/*`] }))) {
    throw new Error('sem permissão para esta loja. Abra o produto e adicione de novo pela extensão');
  }
  const marcas = seletores[u.hostname] || {};
  const aba = await chrome.tabs.create({ url: u.href, active: false });
  try {
    await carregamento(aba.id);
    let dados;
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      await esperar(2000);
      [{ result: dados }] = await chrome.scripting.executeScript({ target: { tabId: aba.id }, func: extrairDaPagina, args: [marcas] });
      if (dados?.preco != null && (!marcas.preco || dados.precoMarcado)) break;
    }
    if (dados?.preco == null) throw new Error('não achei o preço na página');
    if (marcas.preco && !dados.precoMarcado) throw new Error('o preço não está mais no lugar marcado. Marque de novo');
    return { preco: dados.preco, foto: dados.foto, titulo: dados.titulo };
  } finally {
    chrome.tabs.remove(aba.id).catch(() => {});
  }
}

chrome.runtime.onMessage.addListener((m, remetente, responder) => {
  if (m?.tipo !== 'atualizar') return false;
  atualizar(m.url, remetente).then(responder, (e) => responder({ erro: e.message }));
  return true;
});
