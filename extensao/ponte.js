// Liga a página de orçamentos à extensão. Só responde no endereço que a pessoa conectou.
(() => {
  const base = (u) => { const x = new URL(u); return x.origin + x.pathname.replace(/index\.html$/, ''); };
  const enviar = (m) => window.postMessage({ de: 'orcamento-ext', ...m }, location.origin);

  const conectada = async () => {
    const { appUrl } = await chrome.storage.local.get('appUrl');
    return !!appUrl && base(location.href) === appUrl;
  };

  async function entregar() {
    const tudo = await chrome.storage.local.get(null);
    const capturas = Object.entries(tudo).filter(([k]) => k.startsWith('captura:')).map(([, v]) => v);
    if (capturas.length) enviar({ tipo: 'capturas', capturas });
  }

  let paginaPronta = false;
  async function apresentar() {
    if (!paginaPronta || !(await conectada())) return;
    enviar({ tipo: 'pronto' });
    await entregar();
  }

  window.addEventListener('message', async (ev) => {
    if (ev.source !== window || ev.origin !== location.origin) return;
    const m = ev.data;
    if (!m || m.de !== 'orcamento-app') return;
    if (m.tipo === 'ola') { paginaPronta = true; await apresentar(); return; }
    if (!(await conectada())) return;
    if (m.tipo === 'projetos') await chrome.storage.local.set({ projetos: m.projetos });
    if (m.tipo === 'recebidas') await chrome.storage.local.remove(m.ids.map((id) => 'captura:' + id));
    if (m.tipo === 'atualizar') {
      let resposta;
      try { resposta = await chrome.runtime.sendMessage({ tipo: 'atualizar', url: m.url }); }
      catch { resposta = { erro: 'A extensão foi reiniciada. Recarregue esta página.' }; }
      enviar({ tipo: 'atualizado', pedido: m.pedido, resposta });
    }
  });

  chrome.storage.onChanged.addListener(async (mudancas) => {
    if (mudancas.appUrl) { await apresentar(); return; }
    const chegou = Object.entries(mudancas).some(([k, v]) => k.startsWith('captura:') && v.newValue);
    if (chegou && paginaPronta && await conectada()) await entregar();
  });
})();
