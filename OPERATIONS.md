# Operação Love Sênior

## Acessos

- Provisione contas individuais no Supabase Auth e sincronize o papel e o status pelo fluxo administrativo autorizado.
- Desative acessos quando a pessoa deixar de precisar deles e revise periodicamente os usuários ativos.
- Nunca compartilhe senhas nem use contas comuns entre pessoas.

## Atualizações

1. Revise alterações de código e migrations antes da liberação.
2. Confirme backups e plano de recuperação antes de mudanças no banco.
3. Verifique RLS, grants, funções e políticas de Storage após mudanças de esquema.
4. Publique pela integração GitHub/Vercel e confira o resultado do CI e do build.
5. Faça uma verificação operacional de login, permissões, cadastros, escalas, registros clínicos e documentos autorizados.

## Dados e documentos

Trate dados de saúde, contratos e informações de cuidadores como sensíveis. Use somente dados autorizados pela Love Sênior, siga as regras de acesso configuradas para cada perfil e não importe dados de outro cliente. Não exponha `SUPABASE_SECRET_KEY` no navegador, em logs ou no Git.

## Serviços externos

Configure domínio e redirects do Supabase Auth, remetente oficial, contatos, Turnstile e notificações nos ambientes apropriados. As prévias de branch permanecem isoladas e não devem usar variáveis de produção. Termos e política de privacidade ainda precisam de validação e publicação oficial.
