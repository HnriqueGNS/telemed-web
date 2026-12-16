# Telemed Web

Front-end da plataforma [Telemed](https://github.com/HnriqueGNS/telemed): React, TypeScript e Vite, consumindo a API ASP.NET Core do repositório `telemed`.

## Stack

| Camada | Tecnologia |
| --- | --- |
| Interface | React 19, TypeScript, React Router |
| Estilo | Tailwind CSS 3, Bootstrap Icons, fonte Inter |
| Dados do servidor | TanStack Query (sessão sempre lida de `GET /api/auth/me`) |
| Testes | Vitest, Testing Library, MSW |
| Lint | ESLint |

## Como rodar

**Pré-requisitos:** Node 20+ e a API do Telemed rodando em `http://localhost:5142` (veja o README do repositório `telemed`).

```powershell
npm install
npm run dev     # http://localhost:5173
npm test        # testes de componentes
npm run lint
npm run build
```

Em desenvolvimento, o Vite encaminha `/api` para `http://localhost:5142`. O front chama a API pela própria origem, e o cookie de sessão (`HttpOnly`, `SameSite=Strict`) funciona sem depender de CORS. A porta 5173 é fixa: é a única que o CORS da API libera.

Para criar uma conta de paciente em desenvolvimento, use o link de convite da clínica demo que a API cria:
`http://localhost:5173/acesso?clinica=11111111-1111-1111-1111-111111111111`.

## Estrutura

```text
src/
  api/          cliente HTTP (mensagens de erro em português) e chamadas de autenticação
  auth/         sessão (useSessao, useSair) e proteção de rotas
  components/
    ui/         componentes do padrão visual: Modal, Abas, Etapas, Btn, Input, Badge, Aviso, Cartao, OtpInput...
    casco/      cabeçalho, navegação e menu da conta das telas logadas
  lib/          validações, perfis, nomes e datas
  telas/        uma pasta por tela
  test/         setup do Vitest, servidor MSW e helper de renderização
```

## Padrão visual

Todas as telas seguem o padrão "Equilibrada": faixa azul-petróleo (`marca-900`) com título e ação principal, abas segmentadas, etapas numeradas e cartões brancos sobre `slate-50`. Detalhes, filtros, formulários e confirmações abrem sempre em popup (`<dialog>`), nunca em painel lateral. Os tokens de cor estão em `tailwind.config.js`.

## Telas

- [x] Acesso: login, 2FA, código de recuperação, cadastro de paciente por convite e configuração obrigatória do 2FA para médico e admin
- [x] Segurança da conta (ativar e desativar o 2FA)
- [x] Privacidade e termos e pedidos do titular
- [x] Pacientes, médicos e clínica (inclui a publicação dos termos pelo admin)
- [ ] Agenda e agendamento (em andamento: tela Agenda da equipe e grade de cada médico; faltam as telas do paciente)
- [ ] Painel inicial

As telas ainda não desenvolvidas aparecem como "em desenvolvimento" dentro do casco, para a navegação funcionar desde já.

## Implantação

O `Dockerfile` gera a imagem do front: build com Node e entrega estática por nginx sem privilégios, na porta 8080, com CSP e cache dos arquivos com hash (`deploy/nginx.conf`). A imagem não encaminha `/api`: quem faz isso é o proxy de borda. O conjunto completo (Caddy com HTTPS, API, front, banco e backup) e o passo a passo estão no guia de implantação do repositório [telemed](https://github.com/HnriqueGNS/telemed/blob/main/docs/implantacao.md). O CI (`.github/workflows/ci.yml`) roda lint, testes, build, `npm audit` das dependências de produção e constrói a imagem.

## Privacidade

Nenhum dado pessoal ou de saúde vai para URL, título da aba, `localStorage` ou console. O front não guarda token. Use somente dados fictícios em testes.
