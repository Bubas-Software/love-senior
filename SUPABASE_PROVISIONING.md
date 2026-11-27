# Provisionamento de usuários

Use o fluxo administrativo da aplicação para administrar contas após a primeira conta Admin. O script abaixo provisiona essa conta inicial por Supabase Auth e sincroniza o perfil da aplicação.

## Ordem de configuração

1. Revise as migrations necessárias e confirme o projeto Supabase de destino antes de aplicá-las.
2. Configure e revise o Supabase Storage e suas políticas de acesso.
3. Defina `LOVE_SENIOR_AUTH_PROVIDER=supabase`, `LOVE_SENIOR_DATA_PROVIDER=supabase` e `LOVE_SENIOR_STORAGE_PROVIDER=supabase`.
4. Configure `SUPABASE_URL`, `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` no ambiente local seguro. Use somente uma chave administrativa server-side.
5. Configure o e-mail, nome, senha inicial e papel `admin`; use o script para provisionar a conta inicial.

## Variáveis e argumentos

O script aceita `SUPABASE_URL`, `SUPABASE_PROVISION_EMAIL`, `SUPABASE_PROVISION_NAME`, `SUPABASE_PROVISION_PASSWORD`, `SUPABASE_PROVISION_ROLE` e, opcionalmente, `SUPABASE_PROVISION_PHONE` e `SUPABASE_PROVISION_RESET_PASSWORD`.

Os argumentos equivalentes são `--url`, `--email`, `--name`, `--password`, `--role`, `--phone` e `--reset-password`. A senha deve ter 12 ou mais caracteres. O script suporta os papéis `admin`, `familia` e `cuidador`.

Use `npm run supabase:provision-user` depois de preencher `.env.local`, ou invoque diretamente `node scripts/provision-supabase-user.mjs` com as opções necessárias. Remova credenciais temporárias após a operação e confirme o acesso pelo login normal.

Nunca coloque uma chave administrativa em variável `NEXT_PUBLIC_*`, arquivo versionado, issue ou log. Não compartilhe senhas por canais públicos.

