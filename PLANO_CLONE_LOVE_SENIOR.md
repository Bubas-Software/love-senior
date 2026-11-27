# Versão operacional Love Sênior

O repositório mantém uma aplicação independente para a operação Love Sênior. Autenticação, dados e arquivos usam os provedores Supabase configurados no ambiente. A aplicação não carrega dados fictícios automaticamente.

## Operação

- Administrações de usuários e papéis devem seguir os controles do aplicativo e do Supabase.
- Mudanças no esquema devem entrar como migrations novas, revisadas antes de aplicação.
- Acesso a dados e arquivos depende das políticas RLS e de Storage do projeto.
- Deploys de produção são feitos pela integração GitHub/Vercel.
- Deploys Vercel de prévia não autenticam usuários nem aceitam APIs ou gravações.

Consulte [DEPLOY.md](./DEPLOY.md), [OPERATIONS.md](./OPERATIONS.md) e os documentos `SUPABASE_*.md` para configuração e manutenção. Não use os guias como confirmação do estado atual do banco; consulte o projeto antes de executar mudanças remotas.
