# Petronas · Agendamento Online de Troca de Óleo

Plataforma de agendamento de troca de óleo para carros e motos, com uma área pública (mobile-first) para clientes e um painel restrito para os funcionários.

**Stack:** Next.js 15 (App Router) + TypeScript + Tailwind CSS v4 · PostgreSQL 16 + Prisma 7 (driver adapter `@prisma/adapter-pg`) · JWT (`jose`) em cookie HttpOnly · bcrypt · SSE · Vitest.

## Como rodar localmente

Pré-requisitos: Node.js 20+ e Docker.

```bash
cp .env.example .env            # ajuste JWT_SECRET (openssl rand -base64 48)
npm install                     # também gera o Prisma Client (postinstall)
npm run db:up                   # PostgreSQL via docker compose
npm run db:setup                # aplica as migrations + seed (admin, 2 lubrificadores, horários, serviços)
npm run dev                     # http://localhost:3000
```

| Área | URL | Acesso |
|---|---|---|
| Cliente | `http://localhost:3000` | cadastro com nome, e-mail e WhatsApp; login só com e-mail **ou** telefone (sem senha) |
| Painel | `http://localhost:3000/admin` | `admin@petronas.local` / `Admin@123` (definidos no `.env`) |

> **Troque a senha do admin padrão** antes de ir para produção. Para isso, altere `ADMIN_SEED_*` antes do seed ou atualize o hash na tabela `admins`.

Outros scripts: `npm test` (testes do motor de disponibilidade), `npm run lint` (checagem de tipos), `npm run build` / `npm start` (produção), `npm run db:migrate` (nova migration + generate), `npm run db:reset` (recria o banco e roda o seed).

### Prisma 7

- A URL de conexão **não fica mais no `schema.prisma`**. O Migrate lê `DATABASE_URL` em `prisma.config.ts` (que também define o caminho das migrations e o comando de seed).
- Em runtime, o `PrismaClient` conecta pelo driver adapter `@prisma/adapter-pg` (`src/lib/db.ts`).
- O client é gerado em `src/generated/prisma` (pasta ignorada pelo git) e importado como `@/generated/prisma/client`.
- `migrate dev`, `migrate deploy` e `migrate reset` não rodam mais `generate` nem o seed automaticamente. Por isso, `npm run dev`, `npm run build` e os scripts `db:*` regeneram o client antes de rodar.
- Se aparecer um erro de validação do Prisma depois de um `git pull` (por exemplo, "needs at least one of `id` or `email`"), o client está desatualizado. Rode `npx prisma generate` e reinicie o servidor.

## Regras de negócio (motor de disponibilidade)

O motor está em `src/lib/availability.ts`, como funções puras cobertas por `tests/availability.test.ts`.

Um horário (slot de 1h) aparece disponível quando todas as condições abaixo valem:

1. A loja está aberta no intervalo inteiro `[H, H+1h)`. Seg–sex vai das 06:00 às 22:00, então o último horário é 21:00. Sábado e domingo são configuráveis no painel, e existem exceções para feriados.
2. Há pelo menos um lubrificador **ativo**, com turno cobrindo o intervalo e **fora do intervalo de almoço/descanso**.
3. Esse lubrificador não tem agendamento ou bloqueio ativo no horário.
4. A capacidade não foi atingida. Ela vale `min(2, lubrificadores em turno)`.
5. Não existe bloqueio do horário inteiro.
6. **Somente para o cliente:** o horário está a pelo menos **4 horas** de agora. Bloqueios e atendimentos presenciais feitos pelo painel ignoram essa regra.

O cliente pode agendar com até 30 dias de antecedência (`BOOKING_WINDOW_DAYS`). Cancelar e remarcar é livre, sem nenhuma penalidade.

**Concorrência:** a reserva roda numa transação com `pg_advisory_xact_lock` por horário. Além disso, há índices únicos parciais (`lubricator_id, starts_at WHERE status='SCHEDULED'`). Se duas pessoas tentarem o último horário ao mesmo tempo, uma consegue e a outra recebe `409`.

**Fuso horário:** todos os instantes são gravados em `timestamptz` (UTC). As regras de relógio, como turnos e funcionamento, são calculadas em `STORE_TIMEZONE` (padrão `America/Sao_Paulo`).

## Estrutura

```
prisma/                 schema, migrations (com CHECKs e índices parciais) e seed
prisma.config.ts        configuração do Prisma 7 (URL, migrations, seed)
src/lib/availability.ts motor de disponibilidade (puro)
src/lib/scheduling.ts   carga do banco + reserva transacional
src/lib/time.ts         conversões de fuso da loja
src/app/(public)/       landing, /entrar, /agendar (wizard), /meus-agendamentos
src/app/admin/          /admin/login, agenda, lubrificadores, configurações
src/app/api/            REST: público (/api/*) e painel (/api/admin/*)
src/middleware.ts       proteção de /admin e /api/admin (JWT)
```

## Funcionalidades

**Cliente**

- Cadastro com nome, e-mail e telefone, ambos únicos. O login é sem senha e usa só o e-mail **ou** o telefone, que é aceito em qualquer formato (`(11) 91234-5678`, `+55 11 91234-5678` etc.). Se o login não achar o cadastro, a tela leva para o cadastro já preenchida.
- Calendário de 30 dias com a contagem de horários livres e a grade de horários, mostrando o motivo de cada indisponibilidade.
- Escolha do lubrificador (foto + nome) ou "Qualquer profissional disponível". Nesse caso, o sistema atribui o menos ocupado do dia.
- Dados do veículo com autocompletar pela **Tabela FIPE** (também no atendimento presencial do painel). O proxy `/api/fipe/*` usa a API v2 da Parallelum e cai para a v1 se a v2 falhar. As respostas ficam em cache por 7 dias (a tabela muda uma vez por mês) e, depois de um `429`, o proxy para de chamar a API por 30 min. Se tudo falhar, o formulário passa para o preenchimento manual e oferece "Tentar a FIPE novamente".
  - **Cota:** a API gratuita aceita **500 requisições por dia sem token** (1000 com token), contadas pelo IP do servidor, que é o mesmo para todos os clientes. Em produção, crie um token gratuito em fipe.api.br e defina `FIPE_API_TOKEN`. Quando a cota acaba, o log mostra `[fipe] ... 429`.
- Pergunta sobre preferência por óleo Petronas, checklist de serviços, pedido de orçamento prévio e observações.
- "Meus agendamentos": remarcar, cancelar e ver o histórico, incluindo a KM registrada.

**Painel**

- Login com bcrypt e JWT em cookie HttpOnly (12h), com limite de tentativas.
- Agenda do dia em grade (horário × lubrificador, com turnos, intervalos e capacidade) ou em lista, mais indicadores do dia.
- Filtro por lubrificador na agenda: mostrar ou ocultar cada um, duplo clique para ver só um, e "Só quem tem escala no dia". A escolha fica salva no navegador, e os indicadores, a grade e a lista respeitam o filtro.
- **Notificações em tempo real:** SSE (`/api/admin/events`) e polling de segurança a cada 30s.
  - Novo agendamento online gera toast e um alerta sonoro (Web Audio API).
  - Atendimento começando em ≤ 15 min gera banner, toast e um som próprio.
  - O botão "Ativar som" existe porque os navegadores exigem um clique antes de tocar áudio.
- Atendimento presencial ou bloqueio: de um lubrificador, automático ou do horário inteiro. O efeito é imediato no site.
- Conclusão do atendimento com **KM atual** e **data/hora de execução**. Também é possível remarcar e cancelar ou liberar.
- CRUD de lubrificadores, com foto por upload (JPG/PNG/WEBP até 2 MB, salva em `./uploads`) ou por URL, e escala semanal com intervalo.
- Horários de funcionamento por dia da semana (inclui sábado) e feriados ou datas especiais.

## Notas de produção

- **Notificações em várias instâncias:** o barramento de eventos (`src/lib/events.ts`) fica em memória e serve para uma instância. Para escalar horizontalmente, troque por `LISTEN/NOTIFY` do PostgreSQL ou Redis. O polling de 30s continua funcionando mesmo sem isso.
- **Uploads:** as fotos ficam em `UPLOAD_DIR` (padrão `./uploads`). Em container, monte um volume persistente nesse caminho.
- **Segurança do login sem senha:** quem souber o e-mail **ou** o telefone de um cliente consegue ver, remarcar e cancelar os agendamentos dele. As tentativas têm limite por IP (10 logins e 5 cadastros por minuto). Se precisar de mais segurança, o próximo passo é enviar um código de verificação por e-mail ou WhatsApp no login.
- **Fora do escopo da v1:** "Leve e Traz".
