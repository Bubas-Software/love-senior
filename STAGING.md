# Ambiente de prévia e qualidade

## Local

Copie `.env.example` para `.env.local`, configure as credenciais locais do Supabase e inicie com `npm run dev`. O ambiente local usa autenticação e gravações operacionais reais. Use somente dados autorizados e evite dados de pacientes em desenvolvimento.

## Hospedagem

Branches e pull requests geram deploys de prévia na Vercel. Nesses deploys, login, APIs e gravações são bloqueados pelo código. Use variáveis Preview separadas e não associe esse ambiente a dados reais.

## Verificação antes de liberar

Antes de liberar uma alteração, confirme CI e build, permissões por perfil, gravações, uploads privados, recuperação de acesso, formulários, rate limit, e-mail, Turnstile e logs no ambiente apropriado. Aplique migrations somente após revisar o destino e o plano de recuperação.
