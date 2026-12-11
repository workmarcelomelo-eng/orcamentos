// Deixa a pessoa clicar no preço ou no frete e guarda o lugar para as próximas vezes naquela loja.
function marcarNaPagina(tipo) {
  window.__orcCancelar?.();
  const nome = tipo === 'frete' ? 'frete' : 'preço';

  const faixa = document.createElement('div');
  faixa.style.cssText = 'position:fixed;z-index:2147483647;left:50%;top:12px;transform:translateX(-50%);background:#17213a;color:#fff;padding:10px 16px;border-radius:8px;font:15px system-ui,sans-serif;box-shadow:0 4px 18px rgba(0,0,0,.35);max-width:90vw';
  faixa.textContent = `Clique no valor do ${nome}. Esc cancela.`;
  document.documentElement.append(faixa);

  let destacado = null, anterior = '';
  const destacar = (alvo) => {
    if (destacado) destacado.style.outline = anterior;
    destacado = alvo;
    if (alvo) { anterior = alvo.style.outline; alvo.style.outline = '3px solid #2545b5'; }
  };

  const unico = (s) => { try { return document.querySelectorAll(s).length === 1; } catch { return false; } };
  const seletorDe = (alvo) => {
    const partes = [];
    for (let n = alvo; n && n !== document.body && n.nodeType === 1; n = n.parentElement) {
      if (n.id && !/\d{3,}|:/.test(n.id)) {
        const s = ['#' + CSS.escape(n.id), ...partes].join(' > ');
        if (unico(s)) return s;
      }
      let parte = n.localName;
      const teste = n.getAttribute('data-testid');
      if (teste) parte += `[data-testid="${CSS.escape(teste)}"]`;
      // Ignora classes geradas automaticamente, que mudam a cada atualização da loja.
      const classes = [...n.classList].filter((c) => !/\d{3,}|hover|active|focus|__[A-Za-z0-9]{5,}$|^(sc-|css-)/.test(c)).slice(0, 3);
      parte += classes.map((c) => '.' + CSS.escape(c)).join('');
      const irmaos = n.parentElement ? [...n.parentElement.children] : [];
      if (irmaos.filter((x) => x.matches(parte)).length > 1) parte += `:nth-of-type(${irmaos.filter((x) => x.localName === n.localName).indexOf(n) + 1})`;
      partes.unshift(parte);
      if (unico(partes.join(' > '))) break;
    }
    return partes.join(' > ');
  };

  const sobre = (e) => { if (e.target !== faixa) destacar(e.target); };
  const tecla = (e) => { if (e.key === 'Escape') encerrar(); };
  const engolir = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  function encerrar(mensagem) {
    destacar(null);
    removeEventListener('mouseover', sobre, true);
    removeEventListener('click', clique, true);
    removeEventListener('mousedown', engolir, true);
    removeEventListener('mouseup', engolir, true);
    removeEventListener('keydown', tecla, true);
    window.__orcCancelar = null;
    if (!mensagem) { faixa.remove(); return; }
    faixa.textContent = mensagem;
    setTimeout(() => faixa.remove(), 5000);
  }
  async function clique(e) {
    engolir(e);
    const alvo = e.target;
    destacar(null);
    const sel = seletorDe(alvo);
    const dados = extrairDaPagina({ [tipo]: sel });
    const valor = tipo === 'frete' ? dados.frete : (dados.precoMarcado ? dados.preco : null);
    if (valor == null) { faixa.textContent = `Não achei um valor em reais aí. Clique no número do ${nome}, ou aperte Esc.`; return; }
    const host = location.hostname;
    const { seletores = {} } = await chrome.storage.local.get('seletores');
    seletores[host] = { ...seletores[host], [tipo]: sel };
    await chrome.storage.local.set({ seletores });
    encerrar(`${nome === 'frete' ? 'Frete' : 'Preço'} marcado: R$ ${valor.toFixed(2).replace('.', ',')}. Clique no ícone da extensão para conferir.`);
  }

  addEventListener('mouseover', sobre, true);
  addEventListener('click', clique, true);
  addEventListener('mousedown', engolir, true);
  addEventListener('mouseup', engolir, true);
  addEventListener('keydown', tecla, true);
  window.__orcCancelar = () => encerrar();
}
