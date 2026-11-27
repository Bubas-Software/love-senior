# Deploy da Love Sênior

O projeto usa Next.js na Vercel e mantém o código em `Bubas-Software/love-senior`. Com a integração GitHub ativa, commits na branch de produção geram deploy de produção e branches/PRs geram deploys de prévia.

## Configuração de produção

1. Configure as variáveis de `.env.example` no ambiente Production da Vercel.
2. Use `LOVE_SENIOR_AUTH_PROVIDER=supabase`, `LOVE_SENIOR_DATA_PROVIDER=supabase` e `LOVE_SENIOR_STORAGE_PROVIDER=supabase`.
3. Configure `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Mantenha `SUPABASE_SECRET_KEY` somente no servidor.
4. Defina `LOVE_SENIOR_APP_URL` com a URL HTTPS de produção e adicione essa URL e `/auth/callback` às URLs permitidas do Supabase Auth.
5. Configure os remetentes e canais oficiais de contato antes de habilitar notificações.
6. Configure as chaves do Turnstile e `LOVE_SENIOR_TURNSTILE_REQUIRED=true` antes de receber solicitações públicas.
7. Revise migrations pendentes, políticas RLS e políticas dos buckets antes de aplicá-las ao banco de produção.

## Ambientes

O código bloqueia autenticação, APIs e gravações em deploys Vercel de prévia (`VERCEL_ENV=preview`). Configure variáveis Preview separadas das variáveis Production e não conecte prévias a dados reais. Desenvolvimento local e deploy de produção usam os fluxos operacionais.

Use `.env.example` como inventário. Não publique `.env.local`, senhas, chaves secretas ou dados de pacientes. Os textos legais ainda identificados como rascunho precisam ser confirmados pela Love Sênior antes da publicação institucional.

## Verificação da publicação

Confirme o build, o login de cada perfil ativo, as permissões, as gravações operacionais, uploads privados e recuperação de acesso. Teste os formulários, Turnstile, e-mails e logs somente depois de configurar os respectivos serviços.
