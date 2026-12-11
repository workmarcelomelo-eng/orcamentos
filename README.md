# Meus orçamentos

Estimar quanto custa um projeto pessoal antes de começar.

- `docs/`: a página (GitHub Pages).
- `extensao/`: a extensão que leva os dados das lojas para a página.

## 1. Publicar a página

1. Em **Settings → Pages**, escolha **Deploy from a branch**, branch `main`, pasta `/docs`, e salve.
2. Em alguns minutos a página abre em <https://workmarcelomelo-eng.github.io/orcamentos/>.

## 2. Instalar a extensão (Chrome ou Edge, no computador)

1. Neste repositório, clique em **Code → Download ZIP** e descompacte em uma pasta que você não vá apagar.
2. Abra `chrome://extensions` (ou `edge://extensions`) e ligue o **Modo do desenvolvedor**.
3. Clique em **Carregar sem compactação** e escolha a pasta `extensao`.
4. Abra a sua página, clique no ícone da extensão e em **Conectar a extensão a esta página**.

Se o aviso "Extensão conectada" não aparecer, recarregue a página.

## 3. Usar

- Na loja, com o produto aberto, clique no ícone da extensão, confira os dados e clique em **Adicionar ao orçamento**. Aceite a permissão da loja para o botão de atualizar preços funcionar nela.
- Se o preço ou o frete não vierem certos, use **Marcar na página** e clique no número. A extensão lembra o lugar naquela loja.
- Para o frete aparecer na loja, informe o seu CEP nela (ou entre na sua conta).
- **Atualizar preços** abre cada link em uma aba em segundo plano, lê o preço e fecha. O frete não é atualizado por esse botão.
- Frete é contado uma vez por loja. Com vários itens na mesma loja fica o maior valor capturado; ajuste se o carrinho der outro.
- Valores sem link (serviço, parafusos, fios) entram por **Adicionar valor avulso**.

## 4. Sincronizar com o celular (opcional)

1. Crie um segundo repositório, **privado**, por exemplo `meus-orcamentos-dados`, marcando **Add a README**.
2. Em **GitHub → Settings → Developer settings → Fine-grained tokens**, gere um token com acesso **somente** a esse repositório e permissão **Contents: Read and write**.
3. Na página, clique em **Sincronizar**, informe `usuario/meus-orcamentos-dados` e cole o token. Repita em cada aparelho.

## Cuidados

- Nunca coloque o token, o seu CEP ou um backup dentro do repositório público.
- O token fica guardado no navegador. Outras páginas suas em `workmarcelomelo-eng.github.io` dividem esse mesmo armazenamento, então só publique ali código em que você confia.
- Sem sincronização, os dados existem apenas no navegador. Use **Backup** de vez em quando.
- A extensão se conecta a endereços `github.io`. Com domínio próprio, é preciso incluí-lo em `extensao/manifest.json`.

## O que ainda não foi testado

Os testes usaram uma loja de mentira. Mercado Livre, Shopee, Amazon, AliExpress e outras lojas reais podem exigir ajustes.
Quando uma captura falhar, anote a loja e o que veio errado.
