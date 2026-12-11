// Lê os dados do produto na página da loja.
// Esta função é enviada inteira para dentro da aba, então não pode depender de nada de fora.
function extrairDaPagina(seletores) {
  const meta = (s) => document.querySelector(s)?.getAttribute('content')?.trim() || '';
  const numero = (v) => {
    if (typeof v === 'number') return v;
    let s = String(v ?? '').replace(/[^\d.,]/g, '');
    if (!/\d/.test(s)) return null;
    if (s.includes(',') && s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    else s = s.replace(/,/g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const absoluto = (u) => { try { return u ? new URL(u, location.href).href : ''; } catch { return ''; } };

  // Valor no lugar que a pessoa marcou. Sobe poucos níveis porque muitas lojas separam "R$", reais e centavos.
  const doSeletor = (tipo) => {
    if (!seletores?.[tipo]) return null;
    let n;
    try { n = document.querySelector(seletores[tipo]); } catch { return null; }
    const niveis = tipo === 'frete' ? 3 : 4;
    for (let i = 0; n && i < niveis; i++, n = n.parentElement) {
      const t = String(n.innerText || n.textContent || '').replace(/\s+/g, ' ');
      if (tipo === 'frete' && /acima de|a partir de|em compras/i.test(t)) return null;
      const m = t.match(/R\$\s*(\d{1,3}(?:\.\d{3})+|\d+)(?:\s*,\s*(\d{2}))?/);
      if (m) return Number(m[1].replace(/\./g, '') + '.' + (m[2] || '0'));
      if (tipo === 'frete' && /gr[aá]tis/i.test(t)) return 0;
    }
    return null;
  };

  const produtos = [];
  const andar = (o) => {
    if (!o || typeof o !== 'object') return;
    if (Array.isArray(o)) { o.forEach(andar); return; }
    const tipos = [].concat(o['@type'] || []);
    if (tipos.includes('Product') || tipos.includes('ProductGroup')) produtos.push(o);
    andar(o['@graph']);
    andar(o.mainEntity);
  };
  document.querySelectorAll('script[type="application/ld+json"]').forEach((s) => { try { andar(JSON.parse(s.textContent)); } catch { /* bloco inválido */ } });
  const p = produtos[0] || {};
  const oferta = [].concat(p.offers || p.hasVariant?.[0]?.offers || [])[0] || {};

  const imagem = [].concat(p.image || [])[0];
  let foto = absoluto(typeof imagem === 'string' ? imagem : imagem?.url || imagem?.contentUrl) || absoluto(meta('meta[property="og:image"]'));
  if (!foto) {
    const maior = [...document.images].filter((i) => i.naturalWidth >= 200 && i.naturalHeight >= 200)
      .sort((a, b) => b.width * b.height - a.width * a.height)[0];
    foto = maior?.currentSrc || maior?.src || '';
  }

  const titulo = String(p.name || meta('meta[property="og:title"]') || document.querySelector('h1')?.innerText || document.title).trim().slice(0, 200);

  const moeda = oferta.priceCurrency || meta('meta[property="product:price:currency"]') || meta('meta[property="og:price:currency"]') || '';
  const marcado = doSeletor('preco');
  let preco = marcado;
  if (preco == null && (!moeda || moeda === 'BRL')) {
    preco = numero(oferta.price ?? oferta.lowPrice ?? [].concat(oferta.priceSpecification || [])[0]?.price
      ?? (meta('meta[property="product:price:amount"]') || meta('meta[property="og:price:amount"]')
        || document.querySelector('[itemprop="price"]')?.getAttribute('content') || null));
  }

  const host = location.hostname.replace(/^www\./, '');
  const conhecidas = [[/mercadoli[vb]re/, 'Mercado Livre'], [/shopee/, 'Shopee'], [/amazon|amzn/, 'Amazon'], [/aliexpress/, 'AliExpress'], [/kabum/, 'KaBuM!'], [/magazineluiza|magalu/, 'Magalu']];
  const dominio = host.split('.')[0];
  const loja = conhecidas.find(([re]) => re.test(host))?.[1] || meta('meta[property="og:site_name"]') || dominio.charAt(0).toUpperCase() + dominio.slice(1);

  const link = new URL(location.href);
  [...link.searchParams.keys()].filter((k) => /^(utm_|fbclid|gclid)/.test(k)).forEach((k) => link.searchParams.delete(k));
  if (link.hash.includes('=')) link.hash = '';

  return {
    titulo, preco: preco > 0 ? preco : null, precoMarcado: marcado != null, frete: doSeletor('frete'),
    foto, loja, link: link.href, moeda,
  };
}
