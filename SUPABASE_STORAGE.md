# Supabase Storage — Love Sênior

As migrações criaram dois buckets privados:

- record-photos: JPEG, PNG ou WebP, até 3 MiB.
- contracts: PDF, até 10 MB decimais.

As políticas de Storage limitam leitura e escrita por papel, paciente/designação e registro associado. Famílias têm leitura autorizada; cuidadores só acessam registros de pacientes designados; uploads e remoções de contratos são administrativos.

Mantenha esses buckets privados. Deploys de prévia não devem usar credenciais Production; as políticas de Storage continuam sendo a fronteira de acesso a cada arquivo. Não conceda acesso usando a chave secreta no navegador.

