// Sincronização com um repositório PRIVADO do GitHub.
(function (global) {
  'use strict';
  const ARQUIVO = 'orcamentos.json';

  async function chamar(cfg, caminho, opcoes = {}) {
    return fetch(`https://api.github.com/repos/${cfg.repo}${caminho}`, {
      cache: 'no-store',
      ...opcoes,
      headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github+json' },
    });
  }

  function explicar(status) {
    if (status === 401) return 'O GitHub recusou o token. Gere um novo e cole de novo.';
    if (status === 403) return 'O token não tem permissão de escrita em Contents, ou o limite do GitHub foi atingido.';
    if (status === 404) return 'Repositório não encontrado, ou o token não tem acesso a ele.';
    return `O GitHub respondeu com erro ${status}. Tente de novo em instantes.`;
  }

  const paraBase64 = (texto) => {
    const bytes = new TextEncoder().encode(texto);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  const deBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

  async function ler(cfg) {
    const repo = await chamar(cfg, '');
    if (!repo.ok) throw new Error(explicar(repo.status));
    if (!(await repo.json()).private) throw new Error('Esse repositório é público. Use um repositório privado para os seus dados.');
    const r = await chamar(cfg, `/contents/${ARQUIVO}`);
    if (r.status === 404) return { sha: null, dados: null };
    if (!r.ok) throw new Error(explicar(r.status));
    const corpo = await r.json();
    return { sha: corpo.sha, dados: JSON.parse(deBase64(corpo.content)) };
  }

  async function gravar(cfg, dados, sha) {
    const r = await chamar(cfg, `/contents/${ARQUIVO}`, {
      method: 'PUT',
      body: JSON.stringify({
        message: 'Atualiza orçamentos',
        content: paraBase64(JSON.stringify(dados, null, 2)),
        ...(sha ? { sha } : {}),
      }),
    });
    if (r.status === 409 || r.status === 422) { const e = new Error('Os dados na nuvem mudaram.'); e.conflito = true; throw e; }
    if (!r.ok) throw new Error(explicar(r.status));
    return (await r.json()).content.sha;
  }

  global.Nuvem = { ler, gravar };
})(window);
