# Ateliê Digital

Plataforma de serviços digitais com checkout por PIX. A pessoa escolhe um serviço, preenche os dados, paga e acompanha o status do pagamento. Com uma conta, que é opcional, também consulta o histórico de pedidos com filtros e paginação.

Projeto feito para o desafio técnico de Desenvolvedor Full Stack Júnior. O objetivo é mostrar um fluxo completo de compra, pequeno e fácil de entender, com frontend, API, banco de dados e gateway de pagamento.

> **O pagamento roda em modo simulado por padrão.** A integração com o Pagsmile está implementada, mas não foi testada no sandbox real por falta de credenciais. Veja [Gateway de pagamento](#gateway-de-pagamento).

## Acesso online

- Aplicação: https://atelie-digital.onrender.com
- API: https://atelie-digital.onrender.com/api
- Swagger: https://atelie-digital.onrender.com/api/docs

A hospedagem é gratuita: depois de 15 minutos sem uso, o primeiro acesso pode levar cerca de um minuto. Use apenas dados fictícios.

## Tecnologias

| Camada | Ferramentas |
|---|---|
| Frontend | React, TypeScript, Vite, React Router, React Hook Form, Zod |
| Backend | Node.js, Express, TypeScript, Zod, Prisma, Pino |
| Banco | PostgreSQL |
| Testes | Vitest, Supertest, Testing Library |
| Execução | Docker Compose localmente; Render e Neon no deploy |

## Como executar

### Com Docker

```bash
docker compose up --build
```

- Aplicação: http://localhost:8088
- Swagger: http://localhost:8088/api/docs

O banco é criado e populado sozinho. Para usar outra porta, defina `WEB_PORT`. `docker compose down` encerra e mantém os dados; `docker compose down -v` também apaga o banco.

### Sem Docker

Requer Node.js 18.18 ou superior e um PostgreSQL. O do Docker Compose já serve. Use dois terminais.

```bash
# Terminal 1: API em http://localhost:3333
docker compose up -d --wait db
cd backend
cp .env.example .env
npm ci
npm run db:setup
npm run dev
```

```bash
# Terminal 2: frontend em http://localhost:5173
cd frontend
npm ci
npm run dev
```

### Banco de dados

Com `docker compose up`, o banco é criado, migrado e populado sozinho. Fora do Docker, ele fica em `localhost:5433`. Para usar outro PostgreSQL, altere `DATABASE_URL`. O comando `npm run db:setup` gera o cliente do Prisma, aplica as migrações e cadastra os serviços, e pode ser repetido sem duplicar dados. Após alterar o `schema.prisma`, use `npm run db:migrate`.

### Dados para teste

Nome e e-mail podem ser quaisquer uns. CPF válido fictício: `529.982.247-25`. Telefone: `(11) 98765-4321`.

## Variáveis de ambiente

Modelo em [`backend/.env.example`](backend/.env.example). O frontend não usa variáveis nem recebe credenciais.

| Variável | Descrição | Padrão |
|---|---|---|
| `PORT` | Porta da API | `3333` |
| `DATABASE_URL` | Endereço do PostgreSQL | banco do Docker Compose no exemplo |
| `FRONTEND_URL` | Origem liberada no CORS | `http://localhost:5173` |
| `TRUST_PROXY` | Quantidade de proxies à frente da API | `0` |
| `STATIC_DIR` | Pasta do site compilado, entregue pela API | vazio; `public` na imagem Docker |
| `PAYMENT_GATEWAY` | `mock` ou `pagsmile` | `mock` |
| `PAGSMILE_BASE_URL` | Endereço do gateway | sandbox |
| `PAGSMILE_APP_ID` | Identificador do app | — |
| `PAGSMILE_SECURITY_KEY` | Chave privada | — |
| `PAGSMILE_NOTIFY_URL` | URL pública do webhook | — |

A API não inicia se faltar uma variável obrigatória do modo escolhido.

## Arquitetura

```
frontend/src
  pages/        telas
  components/   partes reutilizáveis
  api/          comunicação com a API
  lib/          validação, formatação e hooks
backend/src
  routes/       HTTP: entrada, saída e códigos de status
  services/     regras de conta, pedido e pagamento
  gateways/     integração: interface comum, Pagsmile e simulador
  middlewares/  tratamento de erros e pessoa logada
  config/       validação das variáveis de ambiente
backend/prisma  modelo, migrações e carga inicial
```

As regras de negócio dependem só da interface `PaymentGateway`. Trocar o simulador pelo Pagsmile, ou incluir outro gateway, não muda pedidos nem pagamentos.

Decisões principais:

- **PostgreSQL:** hospedagens gratuitas apagam arquivos locais ao reiniciar, então um banco em arquivo perderia contas e pedidos.
- **Site e API na mesma origem:** a imagem Docker é única, e a API entrega o site compilado. O cookie de sessão funciona sem CORS nem cookies de terceiros.
- **Login opcional:** a compra não exige conta. Quem entra tem os novos pedidos guardados no histórico.
- **Sessão no banco:** permite encerrar o acesso na hora, o que um JWT não faz sem controle adicional.
- **Centavos inteiros:** evitam erros de arredondamento.
- **Consulta periódica na tela:** mais simples que WebSocket e funciona mesmo se o webhook atrasar.
- **Preço copiado no pedido:** mudar o catálogo não altera compras antigas.

## Gateway de pagamento

### Fluxo

1. O frontend cria o pedido em `POST /api/orders`. O preço vem do banco.
2. `POST /api/orders/:id/payments` registra o pagamento e pede o PIX ao gateway.
3. A tela mostra o QR code e consulta `GET /api/payments/:id` a cada 3 segundos.
4. O gateway avisa a API por webhook assinado.
5. A API confere a assinatura, **consulta o gateway** e compara identificador, valor e moeda. Só então marca o pedido como pago.

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> PENDING: PIX gerado
  CREATED --> FAILED: gateway indisponível
  PENDING --> SUCCEEDED
  PENDING --> FAILED
  PENDING --> CANCELED
  PENDING --> EXPIRED
  SUCCEEDED --> REFUNDED
```

Após falha, cancelamento ou expiração, a pessoa pode gerar um novo PIX para o mesmo pedido. Uma aprovação tardia confirmada pelo gateway também é aceita, pois significa que o dinheiro entrou.

### Simulador (padrão)

Foi necessário porque não havia credenciais de sandbox durante o desenvolvimento. A documentação do Pagsmile informa que elas vêm do painel do lojista, e não encontrei cadastro aberto. Do Juntos Se Faz, a [documentação](https://www.juntosefaz.com.br/gateway/docs) é pública, mas a liberação do acesso ao ambiente de testes exigiu pagamento. Por isso, optei pelo simulador local.

O simulador é identificado na tela como "Ambiente de simulação" e tem botões para aprovar, recusar, cancelar ou expirar. O código PIX gerado é propositalmente inválido. Cada resultado passa pelo mesmo tratamento de um webhook real, com assinatura e consulta. As rotas `/api/dev` só existem nesse modo.

### Pagsmile

Implementado em [`pagsmile.ts`](backend/src/gateways/pagsmile.ts) conforme a documentação oficial: [PIX](https://docs.pagsmile.com/reference/payin/submit-a-payin/brazil/pix.md), [consulta](https://docs.pagsmile.com/reference/payin/payin-detail.md), [status](https://docs.pagsmile.com/reference/payin/data/payin-status.md) e [assinatura](https://docs.pagsmile.com/reference/payin/notification/security.md).

Para ativar, preencha as variáveis `PAGSMILE_*` em `backend/.env` e use `PAYMENT_GATEWAY=pagsmile`. Com Docker, rode `docker compose --env-file backend/.env up --build`. O webhook precisa de uma URL pública, como a de um túnel, terminada em `/api/webhooks/pagsmile`.

**Limitação:** esta integração foi testada apenas com respostas HTTP simuladas. Falta confirmar no sandbox o fuso horário do campo `timestamp`, que a documentação consultada não informa (o código usa UTC).

## API

Documentação interativa em `/api/docs`; especificação em [`backend/openapi.yaml`](backend/openapi.yaml).

| Método e rota | Função |
|---|---|
| `POST /api/auth/register`, `/login`, `/logout` | Cadastra, entra e sai |
| `GET /api/auth/me` | Pessoa logada |
| `GET /api/services` | Lista os serviços |
| `GET /api/services/:slug` | Detalha um serviço |
| `POST /api/orders` | Cria um pedido |
| `GET /api/orders?status=&service=&page=&pageSize=` | Histórico da pessoa logada |
| `GET /api/orders/:id` | Consulta pedido e pagamento |
| `POST /api/orders/:id/payments` | Inicia o PIX |
| `GET /api/payments/:id` | Consulta o pagamento |
| `POST /api/webhooks/pagsmile` | Recebe notificações do gateway |
| `POST /api/dev/payments/:id/simulate` | Define o resultado (só no simulador) |
| `GET /api/health` | Situação da API |

Exemplo de criação de pedido:

```bash
curl -X POST http://localhost:3333/api/orders \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: 6f1c2b1e-8f0a-4d53-9a51-0d2f6f3c7a10" \
  -d '{
    "serviceSlug": "landing-page",
    "customer": {
      "name": "Maria Teste",
      "email": "maria@example.com",
      "phone": "(11) 98765-4321",
      "cpf": "529.982.247-25"
    },
    "briefing": "Preciso de uma landing page para minha loja."
  }'
```

Resposta `201`:

```json
{
  "order": {
    "id": "75592961-3c1d-4c55-9d0b-1f6f0f0a2b11",
    "status": "PENDING",
    "serviceName": "Landing page",
    "amountCents": 129000,
    "customer": { "name": "Maria Teste", "email": "maria@example.com", "cpf": "***.982.247-**" },
    "createdAt": "2026-12-30T13:00:00.000Z",
    "payment": null
  }
}
```

Os erros seguem sempre o mesmo formato. Exemplo com `422`:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Confira os dados informados.",
    "fields": { "customer.cpf": "Informe um CPF válido." }
  }
}
```

## Segurança

- Credenciais do gateway ficam só no backend, em variáveis de ambiente.
- Valor ou status enviado pelo navegador é recusado.
- A assinatura do webhook é um HMAC-SHA256 do corpo original, comparado em tempo constante.
- Mudanças de status acontecem em um único ponto e em transação. Eventos repetidos ou atrasados não desfazem uma aprovação.
- Senhas são guardadas com scrypt e salt. O token de sessão fica em cookie `httpOnly` e `SameSite=Lax`, e o banco guarda só o hash dele.
- Pedidos feitos com login respondem 404 para qualquer outra pessoa.
- `Idempotency-Key` evita pedidos duplicados, e cliques simultâneos geram uma só cobrança.
- Há limite de requisições no login, no cadastro e na criação de pedidos e pagamentos, e o CPF aparece mascarado nas respostas.

Limitações conhecidas:

- Nas compras sem login, o link do pedido contém um UUID aleatório, e quem tiver o link vê o pedido.
- Não há confirmação de e-mail nem recuperação de senha. O cadastro informa se um e-mail já tem conta.
- O CPF é guardado sem criptografia. Em produção, deveria ser cifrado e ter prazo de retenção.
- O `npm audit` aponta alertas no React Router 6 e na CLI do Prisma 6. As correções exigem versões incompatíveis com Node 18. A aplicação não usa os recursos de SSR citados nem redireciona para endereços informados pelo usuário.

## Deploy

O arquivo [`render.yaml`](render.yaml) descreve o serviço, com planos gratuitos:

1. Crie um projeto PostgreSQL no [Neon](https://neon.com) e copie a conexão **direta**, sem *pooling*, pois as migrações precisam dela.
2. No [Render](https://render.com), escolha *New > Blueprint* e selecione este repositório.
3. Cole a conexão do Neon em `DATABASE_URL`.

As migrações rodam a cada início. No plano gratuito, o serviço dorme após 15 minutos sem uso, e o primeiro acesso seguinte leva cerca de um minuto.

## Testes

```bash
cd backend && npm test    # API, contas, histórico, pagamento e webhook
cd frontend && npm test   # checkout e histórico
```

Rode antes a instalação descrita em [Sem Docker](#sem-docker), incluindo o `npm run db:setup`. Os testes do backend usam um banco próprio (`atelie_test`), criado automaticamente. `npm run typecheck` verifica os tipos nos dois projetos.

## Uso de inteligência artificial

- **Ferramenta:** Claude Code, da Anthropic.
- **Etapas:** leitura da documentação do gateway, planejamento, escrita do código, testes e documentação.
- **O que foi feito com IA:** o código do frontend, do backend, os testes, a configuração do Docker e este README foram gerados com a ferramenta e revisado por mim. O tema, as tecnologias e o escopo foram definidos por mim.
- **Validação:** testes automatizados e checagem de tipos nos dois projetos, além de um percurso automatizado no Chrome, em desktop e celular, cobrindo login, histórico, filtros, aprovação, recusa, cancelamento, expiração e perda de conexão. O percurso foi repetido com Docker Compose. Ele revelou, por exemplo, um erro na navegação que os testes não pegavam.
