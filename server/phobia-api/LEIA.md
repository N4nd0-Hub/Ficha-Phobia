# phobia-api

Ponte que substitui o Supabase da campanha (Messenger, Rewind, Portal do Narrador e Tanaka).
Roda na Vercel (projeto **phobia-api**), com o banco Postgres no **Neon** e as imagens no **Vercel Blob**.

Fala o mesmo protocolo que a biblioteca `supabase-js` usa, então os sites só trocaram o endereço:

- `/rest/v1/rpc/<função>` chama as mesmas funções SQL que existiam no Supabase;
- `/rest/v1/<tabela>` faz select/insert/update/delete respeitando RLS (papéis `anon` e `authenticated`);
- `/auth/v1/...` faz o login do mestre (senha com bcrypt, sessão assinada com `PHOBIA_JWT_SECRET`);
- `/storage/v1/...` guarda e serve imagens no Blob.

Não há tempo real (websocket): os sites já verificam de tempos em tempos.
Variáveis na Vercel: `DATABASE_URL` (Neon), `BLOB_READ_WRITE_TOKEN`, `PHOBIA_JWT_SECRET`.

As tabelas e funções da **mesa** estão em `sql/mesa.sql`. Para aplicar: ligar `MIGRACAO_TOKEN`, publicar, mandar o arquivo para `/__migrate` e desligar o token de novo.
