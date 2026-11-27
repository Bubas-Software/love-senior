# Repositório e deploy

O repositório do produto é `https://github.com/Bubas-Software/love-senior`. A configuração `vercel.json` declara o build Next.js usado pela Vercel.

## Fluxo de publicação

1. O CI executa auditoria de dependências de produção, typecheck, lint, testes e build Next.js.
2. A integração GitHub/Vercel cria deploys de prévia para branches e pull requests.
3. Commits na branch de produção geram um deploy Production pela Vercel.
4. As variáveis secretas ficam no ambiente correto da Vercel e nunca entram no Git.

As variáveis `VERCEL_ENV=preview` mantêm prévias sem login, APIs ou gravações. Não configure credenciais Production nos ambientes Preview.

Consulte [DEPLOY.md](./DEPLOY.md) para a configuração operacional e [OPERATIONS.md](./OPERATIONS.md) para a rotina de manutenção.

