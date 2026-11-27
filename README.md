# Love Sênior

Aplicação da Love Sênior para gestão do cuidado domiciliar, com áreas para administração, coordenação operacional, famílias e cuidadores. O projeto usa Supabase Auth, banco de dados e Storage.

## Desenvolvimento local

Requer Node.js 22 ou superior.

```powershell
npm ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm run dev
```

Abra `http://localhost:5173`. Configure credenciais somente em `.env.local`; não versione senhas, chaves secretas nem dados de pacientes.

Para criar uma conta administrativa, configure `SUPABASE_PROVISION_EMAIL`, `SUPABASE_PROVISION_NAME`, `SUPABASE_PROVISION_PASSWORD` e `SUPABASE_PROVISION_ROLE=admin`, junto com a chave administrativa server-side, e execute `npm run supabase:provision-user`. O comando sincroniza a conta Auth com o perfil da aplicação.

## Deploy

O deploy de produção é feito pela Vercel a partir do repositório GitHub. Consulte [DEPLOY.md](./DEPLOY.md) para configurar variáveis, Supabase Auth, proteção contra abuso e o ambiente de prévia.

As páginas de Termos e Privacidade estão identificadas como rascunhos até a Love Sênior confirmar o conteúdo oficial.

## Comandos

- `npm run dev` — inicia o ambiente local.
- `npm run typecheck` — verifica tipos TypeScript.
- `npm run lint` — executa o ESLint.
- `npm test` — executa a suíte Vitest.
- `npm run check` — executa typecheck, lint e testes.
- `npm run build:vercel` — cria o build de produção Next.js.
- `npm run supabase:provision-user` — cria ou atualiza uma conta administrativa no Supabase.
- `npm run supabase:smoke` — verifica conexões e recursos sem gravar dados.
