# Supabase Auth — Love Sênior

O projeto usa Supabase Auth para sessões e perfis. Configure os ambientes local e Vercel com credenciais próprias.

## Chaves

- `NEXT_PUBLIC_SUPABASE_URL`: URL pública do projeto.
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: chave publicável para os clientes Supabase.
- `SUPABASE_SECRET_KEY` ou `SUPABASE_SERVICE_ROLE_KEY`: chave administrativa exclusiva do servidor; configure apenas uma.

Nunca use uma chave administrativa com o prefixo `NEXT_PUBLIC_`, em código client, no Git ou em logs.

## URLs de Auth

Configure no Supabase Auth a URL HTTPS de produção e o callback `/auth/callback`. Para desenvolvimento local, permita `http://localhost:5173/auth/callback`. Mantenha URLs de deploys de prévia separadas das URLs de produção.

Configure o remetente e o serviço de e-mail de Auth usados para recuperação de acesso.

## Administração de contas

Use o provisionamento documentado em [SUPABASE_PROVISIONING.md](./SUPABASE_PROVISIONING.md) para a primeira conta Admin. Depois, Admins autorizados podem administrar as contas permitidas pela aplicação.

