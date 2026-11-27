# Liberação do esquema Supabase

Crie uma migration nova em `supabase/migrations/` para cada alteração de esquema. Revise SQL, dependências, grants, RLS, funções e políticas de Storage antes de aplicar no projeto correto.

## Smoke test

`npm run supabase:smoke` é somente leitura (`read-only`). Ele confere a conexão e os recursos esperados; não aplica migrations, não cria usuários e não grava dados.

Após mudanças DDL, consulte as migrations registradas e os Supabase Advisors. Não faça reset nem rollback sem backup e uma janela de manutenção aprovados.

