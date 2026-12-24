# Painel administrativo estático — Sonho Kids

A página pública lê o conteúdo de `public/site-content.json` e as imagens em `public/site-media/`. O painel usa uma Netlify Function privada que grava alterações na branch configurada do GitHub. O token do GitHub nunca é enviado ao navegador.

## Configuração obrigatória no Netlify

Em **Site configuration → Environment variables**, cadastre:

- `GITHUB_TOKEN`: token Fine-grained do GitHub com acesso somente ao repositório `vbf1/sonho-kids-site` e permissão **Contents: Read and write**.
- `GITHUB_REPOSITORY`: `vbf1/sonho-kids-site`.
- `GITHUB_BRANCH`: `migration/static-site-content` durante os testes; depois da migração validada, alterar para `main`.
- `ADMIN_PASSWORD`: uma senha forte e exclusiva para o painel.
- `SESSION_SECRET`: segredo aleatório longo (mínimo recomendado: 32 bytes).

Depois de salvar as variáveis, faça um novo deploy do site no Netlify para disponibilizar a Function e carregar as variáveis no ambiente.

## Testes antes de publicar

1. Acessar `/admin` e entrar com o e-mail administrativo já exibido pelo painel e a senha definida em `ADMIN_PASSWORD`.
2. Testar alteração de texto, produto, upload de foto, substituição, ordenação e exclusão.
3. Confirmar que cada alteração gera commit na branch configurada e que o deploy do Netlify atualiza a página pública.
4. Só depois de validar tudo, promover a branch de migração para `main` e mudar `GITHUB_BRANCH` para `main`.

O limite atual por arquivo enviado à Function é 4 MB após otimização. A senha e os segredos ficam apenas nas variáveis de ambiente do Netlify.
