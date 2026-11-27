# Extensão VII — Testes e Refinamento

**Projeto:** Clinic Scheduling App  
**Data:** 27/11/2026  
**Status:** M8 e M9 — validação automatizada aprovada; limpeza da massa de paginação confirmada; fluxo manual integrado e publicação a confirmar.

## M8 — Integração frontend-backend

- Consolidação da integração entre Angular, Express e PostgreSQL, incluindo autenticação por sessão, proteção CSRF e tratamento de erros.
- Remoção de registros duplicados de routers e adoção de `Cache-Control: no-store` nas respostas da API.
- Inclusão do comando `npm --prefix frontend run integration:check`, executado a partir da raiz, para verificar a comunicação real entre frontend e backend, autenticação, permissões e contratos de leitura.

### Evidências registradas

- Build de produção do frontend concluído com sucesso na M7.7.
- 169 testes automatizados de frontend aprovados, distribuídos em 13 arquivos de teste.
- Três avisos de orçamento de estilos SCSS, não bloqueantes; refinamento adiado.
- M8: execução final contra a aplicação real com **27 verificações aprovadas, nenhuma ignorada**: 6 públicas, 10 do cliente e 11 do administrador.
- Cobertura HTTP: proxy, prontidão do banco e das sessões, catálogo ativo, erros JSON, autenticação, rotação e persistência de sessão, CSRF, autorização por papel, contratos de listagem, paginação agrupada, disponibilidade, calendário, serviços, expediente, bloqueios e logout.
- As tentativas anteriores tiveram um erro de diretório de execução e uma recusa HTTP 401 no login administrativo. A execução final foi aprovada sem alteração de código reportada. A causa específica do 401 não foi confirmada.
- A verificação HTTP não substitui a validação no navegador dos fluxos de escrita, nem a suíte isolada do backend.

## M9 — Testes e garantia da qualidade

A estratégia priorizou as suítes existentes e os fluxos essenciais, sem desenvolver uma nova infraestrutura de testes. O build do backend e as dez suítes foram aprovados no PostgreSQL dedicado `clinic_schedulling_app_test`. A verificação das migrations informou que não havia migrations pendentes.

| Evidência | Resultado |
|---|---:|
| Build de produção frontend | Aprovado |
| Testes frontend (13 arquivos) | 169/169 |
| Build backend | Aprovado |
| Verificações backend (10 suítes) | 189/189 |
| Verificações HTTP reais (M8) | 27/27 |
| Total de testes e verificações aprovados | 385 |

O total soma os resultados dos três grupos, sem contar reexecuções. Há sobreposição de cobertura; não representa 385 cenários independentes nem um percentual de cobertura de código.

**Backend — distribuição dos resultados:** validação de requisições (7), segurança (14), fundamentos de autenticação (14), serviço de autenticação (12), integração de autenticação (27), administração (10), serviços (19), expediente (19), bloqueios (17), disponibilidade e agendamentos (50).

**Cenários de destaque para a apresentação:** autenticação e autorização; persistência e expiração de sessões; proteção CSRF; concorrência de reservas; limite de agendamentos por cliente; cálculo de disponibilidade; ordenação e paginação agrupada; cancelamento e liberação de horários; integridade dos dados históricos.

**Comandos de reprodução (raiz do repositório):**

```bash
npm --prefix frontend run build
npm --prefix frontend test -- --watch=false
npm --prefix backend run build && npm --prefix backend test
npm --prefix backend run test:db:migrate
npm --prefix frontend run integration:check
```

O último comando requer frontend e backend em execução e as variáveis de credenciais de demonstração para a verificação autenticada completa. Nunca incluir as credenciais na documentação.

**Aceite manual e preparação dos dados:** houve avaliações iterativas da interface durante a M7. Em 27/11/2026, o desenvolvedor confirmou que a consulta de verificação da limpeza da massa de paginação retornou zero registros, que restaram seis agendamentos manuais para possível demonstração, que existem dois procedimentos (Consulta e Retorno), onze registros de expediente e nenhum bloqueio futuro ativo. A configuração exata do expediente e os valores, durações e estados dos serviços devem corresponder ao funcionamento pretendido; a contagem isolada não comprova essa correspondência. O aceite final integrado (criação, confirmação, cancelamento e liberação do horário) e a avaliação formal de usabilidade com a profissional ainda não foram explicitamente confirmados. Não foi realizada uma suíte E2E abrangente no navegador.

**Evidência de versionamento:** commit M8 `bf99d67` — `feat(frontend/backend): consolidate API integration and implement HTTP smoke checks`, com working tree limpa após o commit.

## Refinamentos anteriores relevantes para a Extensão VII

- Separação visual entre agendamentos ativos e histórico, priorização por data e paginação responsiva.
- Correção do foco visual da pesquisa e alinhamento do formulário de serviços.
- Atualização do catálogo ao abrir o seletor e recuperação do fluxo quando um procedimento deixa de estar disponível.

## Limitações e próximos passos

A validação foi priorizada de acordo com os fluxos críticos para a entrega acadêmica. Testes E2E abrangentes, auditoria aprofundada e refinamentos não bloqueantes serão tratados posteriormente. Hospedagem, GitHub Pages e documentação final devem ser acrescentados ao registro após a M10.

## M10 — publicação (preencher após validar)

Foi preparada a configuração Docker, hospedagem de mesma origem, migrations em pré-deploy, healthcheck, smoke tests HTTPS e um portfólio separado no GitHub Pages. Esses recursos ainda não comprovam uma publicação realizada.

- URL HTTPS da aplicação: [preencher]
- URL GitHub Pages: [preencher]
- Smoke tests de produção: [preencher resultado real]
- Fluxo manual em produção: [preencher resultado real]
- Avaliação de usabilidade com a profissional: [preencher apenas se realizada]

Na gravação, reserve os minutos finais para mostrar a aplicação hospedada, a página GitHub Pages e o README com instruções de execução. Não mostre senhas, variáveis de ambiente, cookies ou registros reais.
