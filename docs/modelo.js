// Dados e cálculos dos orçamentos. Não mexe na tela.
(function (global) {
  'use strict';

  const STATUS = { ideia: 'Ideia', orcando: 'Orçando', comprando: 'Comprando', concluido: 'Concluído' };

  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  // As somas são feitas em centavos para não acumular erro de arredondamento.
  const cent = (v) => Math.round((Number(v) || 0) * 100);
  const chaveLoja = (nome) => String(nome || '').trim().toLowerCase();

  function lerValor(entrada) {
    if (typeof entrada === 'number') return Number.isFinite(entrada) && entrada >= 0 ? entrada : null;
    let s = String(entrada ?? '').replace(/[^\d.,-]/g, '');
    if (!/\d/.test(s) || s.startsWith('-')) return null;
    const virgula = s.lastIndexOf(',');
    const ponto = s.lastIndexOf('.');
    if (virgula > -1 && ponto > -1) {
      s = virgula > ponto ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (virgula > -1) {
      s = s.replace(',', '.');
    } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
      s = s.replace(/\./g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
  }

  const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  const reais = (v) => formato.format(Number(v) || 0);

  function linkSeguro(url) {
    try {
      const u = new URL(String(url || '').trim());
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch { return ''; }
  }

  const LOJAS = [
    [/mercadoli[vb]re/, 'Mercado Livre'], [/shopee/, 'Shopee'], [/amazon|amzn/, 'Amazon'],
    [/aliexpress/, 'AliExpress'], [/kabum/, 'KaBuM!'], [/magazineluiza|magalu/, 'Magalu'],
  ];
  function lojaDoLink(url) {
    try {
      const host = new URL(url).hostname.replace(/^www\./, '');
      const conhecida = LOJAS.find(([re]) => re.test(host));
      if (conhecida) return conhecida[1];
      const nome = host.split('.')[0];
      return nome.charAt(0).toUpperCase() + nome.slice(1);
    } catch { return ''; }
  }

  const estadoVazio = () => ({ versao: 1, projetos: [], capturas: [] });
  const novoProjeto = (nome) => ({ id: uid(), nome: nome || 'Novo projeto', status: 'ideia', margem: 10, taxas: 0, fretes: {}, itens: [] });
  const novaOpcao = (d = {}) => ({ id: uid(), loja: '', link: '', preco: 0, foto: '', titulo: '', vistoEm: null, precoAnterior: null, ...d });
  function novoItem(nome, qtd, dadosOpcao) {
    const o = novaOpcao(dadosOpcao);
    return { id: uid(), nome, qtd: qtd || 1, comprado: false, pago: null, opcoes: [o], escolhida: o.id };
  }
  const opcaoEscolhida = (item) => item.opcoes.find((o) => o.id === item.escolhida) || item.opcoes[0];

  function resumo(projeto) {
    const mapa = new Map();
    for (const item of projeto.itens) {
      const loja = opcaoEscolhida(item).loja || '';
      const chave = chaveLoja(loja);
      if (!mapa.has(chave)) mapa.set(chave, { chave, nome: loja.trim(), itens: [] });
      mapa.get(chave).itens.push(item);
    }
    let itens = 0, frete = 0, gasto = 0, aComprar = 0;
    const grupos = [...mapa.values()].map((g) => {
      let subtotal = 0, todosComprados = true;
      for (const item of g.itens) {
        const previsto = cent(opcaoEscolhida(item).preco) * item.qtd;
        const valor = item.comprado && item.pago != null ? cent(item.pago) * item.qtd : previsto;
        subtotal += valor;
        if (item.comprado) gasto += valor;
        else { aComprar += valor; todosComprados = false; }
      }
      const f = g.chave ? cent(projeto.fretes[g.chave]) : 0;
      itens += subtotal;
      frete += f;
      if (todosComprados) gasto += f; else aComprar += f;
      return { ...g, subtotal: subtotal / 100, frete: f / 100 };
    });
    // Valores avulsos ficam por último.
    grupos.sort((a, b) => (a.chave ? 0 : 1) - (b.chave ? 0 : 1));

    const taxas = cent(projeto.taxas);
    const tudoComprado = projeto.itens.length > 0 && projeto.itens.every((i) => i.comprado);
    if (tudoComprado) gasto += taxas; else aComprar += taxas;
    // A margem de imprevistos incide só sobre o que ainda não foi pago.
    const margem = Math.round(aComprar * (Number(projeto.margem) || 0) / 100);

    return {
      grupos,
      itens: itens / 100, frete: frete / 100, taxas: taxas / 100, margem: margem / 100,
      gasto: gasto / 100, falta: (aComprar + margem) / 100, total: (gasto + aComprar + margem) / 100,
    };
  }

  function chaveLink(url) {
    try {
      const u = new URL(url);
      [...u.searchParams.keys()].filter((k) => /^(utm_|fbclid|gclid)/.test(k)).forEach((k) => u.searchParams.delete(k));
      return u.origin + u.pathname.replace(/\/$/, '') + u.search;
    } catch { return ''; }
  }

  // Compara títulos para não gravar o preço de outro produto quando a loja redireciona.
  function mesmoProduto(a, b) {
    const palavras = (t) => new Set(String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]{2,}/g) || []);
    const x = palavras(a), y = palavras(b);
    if (!x.size || !y.size) return true;
    const comuns = [...x].filter((p) => y.has(p)).length;
    return comuns / Math.min(x.size, y.size) >= 0.4;
  }

  function atualizarOpcao(opcao, dados, agora = new Date().toISOString()) {
    const preco = lerValor(dados.preco);
    if (preco == null || preco === 0) return 'falhou';
    if (!mesmoProduto(opcao.titulo, dados.titulo)) return 'suspeito';
    const mudou = cent(preco) !== cent(opcao.preco);
    if (mudou) { opcao.precoAnterior = opcao.preco; opcao.preco = preco; }
    if (linkSeguro(dados.foto)) opcao.foto = linkSeguro(dados.foto);
    opcao.vistoEm = agora;
    return mudou ? 'mudou' : 'igual';
  }

  // Aplica ao estado um item enviado pela extensão.
  function aplicarCaptura(estado, c) {
    if (!c || !c.id || estado.capturas.includes(c.id)) return null;
    let projeto = estado.projetos.find((p) => p.id === c.projetoId) || estado.projetos[0];
    if (!projeto) { projeto = novoProjeto('Meu primeiro projeto'); estado.projetos.push(projeto); }

    const link = linkSeguro(c.link);
    const loja = String(c.loja || lojaDoLink(link)).trim();
    const dados = {
      loja, link, preco: lerValor(c.preco) ?? 0, foto: linkSeguro(c.foto),
      titulo: String(c.titulo || c.nome || ''), vistoEm: c.vistoEm || new Date().toISOString(),
    };

    let item = null, opcao = null;
    for (const i of projeto.itens) {
      const o = i.opcoes.find((x) => link && chaveLink(x.link) === chaveLink(link));
      if (o) { item = i; opcao = o; break; }
    }
    if (opcao) {
      if (cent(opcao.preco) !== cent(dados.preco)) opcao.precoAnterior = opcao.preco;
      Object.assign(opcao, dados, { foto: dados.foto || opcao.foto });
      if (Number(c.qtd) > 1) item.qtd = Math.round(Number(c.qtd));
    } else {
      const alvo = projeto.itens.find((i) => i.id === c.itemId);
      if (alvo) { item = alvo; item.opcoes.push(novaOpcao(dados)); }
      else {
        item = novoItem(String(c.nome || 'Item sem nome').slice(0, 200), Math.max(1, Math.round(Number(c.qtd) || 1)), dados);
        projeto.itens.push(item);
      }
    }

    const frete = c.frete === '' || c.frete == null ? null : lerValor(c.frete);
    const chave = chaveLoja(loja);
    if (frete != null && chave) {
      // Com vários itens na mesma loja, fica o maior frete visto (estimativa mais segura).
      const outros = projeto.itens.some((i) => i !== item && chaveLoja(opcaoEscolhida(i).loja) === chave);
      projeto.fretes[chave] = outros ? Math.max(Number(projeto.fretes[chave]) || 0, frete) : frete;
    }

    estado.capturas = [...estado.capturas, c.id].slice(-300);
    return { projeto, item };
  }

  // Valida um backup antes de usar.
  function normalizar(obj) {
    if (!obj || !Array.isArray(obj.projetos)) throw new Error('Este arquivo não é um backup de orçamentos.');
    const texto = (v, max = 500) => String(v ?? '').slice(0, max);
    return {
      versao: 1,
      capturas: Array.isArray(obj.capturas) ? obj.capturas.map(String).slice(-300) : [],
      projetos: obj.projetos.map((p) => ({
        id: texto(p.id) || uid(),
        nome: texto(p.nome, 120) || 'Projeto',
        status: STATUS[p.status] ? p.status : 'ideia',
        margem: lerValor(p.margem) ?? 0,
        taxas: lerValor(p.taxas) ?? 0,
        fretes: Object.fromEntries(Object.entries(p.fretes || {}).map(([k, v]) => [k, lerValor(v) ?? 0])),
        itens: (Array.isArray(p.itens) ? p.itens : []).map((i) => {
          const opcoes = (Array.isArray(i.opcoes) && i.opcoes.length ? i.opcoes : [{}]).map((o) => novaOpcao({
            id: texto(o.id) || uid(), loja: texto(o.loja, 80), link: linkSeguro(o.link), preco: lerValor(o.preco) ?? 0,
            foto: linkSeguro(o.foto), titulo: texto(o.titulo), vistoEm: o.vistoEm ? texto(o.vistoEm, 40) : null,
            precoAnterior: o.precoAnterior == null ? null : lerValor(o.precoAnterior),
          }));
          return {
            id: texto(i.id) || uid(), nome: texto(i.nome, 200) || 'Item',
            qtd: Math.max(1, Math.round(Number(i.qtd) || 1)), comprado: !!i.comprado,
            pago: i.pago == null ? null : lerValor(i.pago), opcoes,
            escolhida: opcoes.some((o) => o.id === i.escolhida) ? i.escolhida : opcoes[0].id,
          };
        }),
      })),
    };
  }

  function csv(estado) {
    // Aspas em tudo; apóstrofo impede que a planilha execute fórmulas vindas de títulos de loja.
    const celula = (v) => {
      let s = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const num = (v) => (Number(v) || 0).toFixed(2).replace('.', ',');
    const linhas = [['Projeto', 'Item', 'Loja', 'Quantidade', 'Preço unitário', 'Subtotal', 'Comprado', 'Link']];
    for (const p of estado.projetos) {
      const r = resumo(p);
      for (const g of r.grupos) {
        for (const i of g.itens) {
          const o = opcaoEscolhida(i);
          const unit = i.comprado && i.pago != null ? i.pago : o.preco;
          linhas.push([p.nome, i.nome, o.loja, i.qtd, num(unit), num(unit * i.qtd), i.comprado ? 'sim' : 'não', o.link]);
        }
        if (g.frete) linhas.push([p.nome, 'Frete', g.nome, '', '', num(g.frete), '', '']);
      }
      if (r.taxas) linhas.push([p.nome, 'Taxas', '', '', '', num(r.taxas), '', '']);
      if (r.margem) linhas.push([p.nome, `Margem de imprevistos (${p.margem}%)`, '', '', '', num(r.margem), '', '']);
      linhas.push([p.nome, 'TOTAL ESTIMADO', '', '', '', num(r.total), '', '']);
    }
    return '﻿' + linhas.map((l) => l.map(celula).join(';')).join('\r\n');
  }

  const api = {
    STATUS, uid, chaveLoja, lerValor, reais, linkSeguro, lojaDoLink, estadoVazio, novoProjeto, novaOpcao, novoItem,
    opcaoEscolhida, resumo, atualizarOpcao, aplicarCaptura, normalizar, csv, mesmoProduto,
  };
  global.Modelo = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
