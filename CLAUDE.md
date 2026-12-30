# FinControl — contexto do projeto

App pessoal de controle financeiro. React 19 + Vite + Tailwind 4, Firebase (Auth Google,
Firestore, Cloud Functions). O site (estáticos) fica no **Netlify**; Firestore, Auth e a
Cloud Function da IA ficam no Firebase. Interface toda em **português do Brasil** (já houve
textos em português de Portugal — "Utilizador", "registo", "A carregar…" — não reintroduza).

Comandos: `npm run dev` · `npm test` · `npm run lint` · `npm run build`

## Regras de negócio que NÃO devem ser "simplificadas"

Estas decisões parecem inconsistências à primeira vista, mas são intencionais. Antes de
mexer, leia `src/utils/invoice.js` inteiro.

1. **Compra no crédito não é saída de caixa.** No fluxo de caixa do mês (cartões de
   Entradas/Saídas/Superávit e o gráfico anual do `Dashboard`), compras com
   `paymentMethod === 'credit'` são excluídas — só o pagamento da fatura conta como saída.
   Isso evita contar o mesmo dinheiro duas vezes. **Do mês atual em diante** (desde
   30/12/2026), as Saídas, o Superávit e o gráfico anual somam também o que FALTA pagar das
   faturas que vencem em cada mês (`invoicesDueByMonth()` em `utils/forecast.js`): total da
   fatura − pagamentos já lançados, então um pagamento lançado nunca conta duas vezes.
   Meses passados continuam só com o que foi pago. Fatura vencida e não paga entra no mês atual.
2. **Gasto por categoria usa outra base.** O gráfico de setores e os orçamentos
   (`BudgetSection`) contam a compra no **mês da fatura** (`invoiceMonth`) e excluem o
   lançamento de pagamento (`isInvoicePayment`). As duas visões respondem perguntas
   diferentes e as duas estão certas.
3. **Fatura paga é definida pela soma dos pagamentos, nunca pela existência de um.**
   `summarizeInvoice()` devolve `total`, `paid` e `remaining`. Uma compra lançada depois
   do pagamento reabre o saldo sozinha. Não volte a marcar fatura como paga por mês.
4. **Limite disponível = limite − (comprado − pago).** É `cardBalance()` / `cardAvailable()`.
   Não recalcule por "faturas não pagas": pagamento parcial e estorno quebram essa conta.
5. **Datas são strings `YYYY-MM-DD` em fuso local.** Nunca use `new Date().toISOString()`
   para gerar a data de um lançamento — use `todayISO()` de `src/utils/format.js`.
   Isso evita o lançamento cair no dia errado perto da meia-noite.
6. **Assinatura x parcelamento só se distingue por `recurrenceType`.** Um notebook em 12x
   e a Netflix têm exatamente a mesma assinatura numérica: mesma descrição, mesmo valor,
   meses seguidos. Por isso `detectSubscriptions()` exclui qualquer lançamento com
   `groupId` ou com sufixo "(3/12)" da detecção automática, e só inclui grupos com
   `recurrenceType === 'fixed'`. Não "melhore" isso relaxando o filtro.
7. **Todo o histórico é carregado em memória** (`onSnapshot` sem `where`). É proposital:
   o cálculo de limite e as parcelas futuras precisam do histórico inteiro. Se um dia for
   preciso paginar, o limite terá que ser calculado de outra forma.
8. **Saldo de conta parte de um valor conhecido numa data.** `initialBalance` é o saldo
   "no fim do dia" `balanceDate`; só entra no saldo o que tem data efetiva DEPOIS disso
   (`accountBalances()` em `src/utils/accounts.js`). Não some o histórico inteiro: o usuário
   calibra pelo extrato e recalibra editando a conta.
9. **Compra no cartão não mexe no saldo da conta** — mesma lógica da regra 1: quem mexe é o
   lançamento de pagamento da fatura, que tem `accountId`.
10. **Lançamento sem `accountId` (ou de conta excluída) conta na conta principal.** É o que
    permite ligar as contas sem migrar o histórico. `resolveAccountId()`.
11. **Transferência entre contas NÃO é lançamento.** Fica em `users/{uid}/transfers`. Se
    virasse lançamento entraria nas somas de entradas/saídas e o dinheiro apareceria como gasto.
12. **Conta a pagar pendente (`isPending === true`) não mexe no saldo, mas continua nas
    Saídas do mês** (é compromisso do mês; o Painel mostra "Ainda a pagar" à parte).
    `isPending` ausente = lançamento antigo = paga. Data efetiva = `paidDate || date`.

## Campos de um lançamento (`users/{uid}/transactions`)

```
type            'entrada' | 'saida' | 'investimento' | 'resgate'
paymentMethod   'cash' | 'credit'
cardId          id do cartão, ou null
invoiceMonth    'YYYY-MM' da fatura, ou null — calculado, nunca digitado
isInvoicePayment  true no lançamento que quita (total ou parcialmente) uma fatura
isRefund        true em estorno/reembolso/cashback: abate da fatura em vez de somar
groupId         agrupa parcelas de um mesmo lançamento parcelado/recorrente
recurrenceType  'installment' | 'fixed' | null — como o grupo foi criado. Sem isso é
                impossível distinguir um parcelamento de uma assinatura depois do fato,
                porque os dois repetem a mesma descrição e o mesmo valor todo mês.
accountId       conta bancária (lançamentos em dinheiro e pagamento de fatura), ou null
isPending       true = conta a pagar ainda não paga (só saída em dinheiro); ausente = antigo
paidDate        'YYYY-MM-DD' em que a conta foi paga, quando difere da data do lançamento
```

Todo lançamento novo grava `accountId`, `isPending` e `paidDate` explicitamente (nunca
`undefined` — o Firestore recusa). `legacyFutureBills()` acha as saídas futuras antigas,
sem `isPending`, e o app oferece convertê-las num aviso na aba Lançamentos.

Cartão (`users/{uid}/cards`): `name`, `closingDay`, `dueDay`, `limit`, `color`,
`closingDayIncluded` (se a compra feita NO dia do fechamento entra nesta fatura ou na seguinte).

Conta (`users/{uid}/accounts`): `name`, `kind` ('corrente'|'poupanca'|'carteira'|'outra'),
`initialBalance`, `balanceDate`, `color`, `isDefault` (só uma; `saveAccount` desmarca as outras
no mesmo lote). Transferência (`users/{uid}/transfers`): `date`, `amount`, `fromAccountId`,
`toAccountId`, `description`.

## Estado do trabalho — 26/08/2026

A funcionalidade de cartão de crédito **já estava completa** antes desta rodada. As
instruções antigas do projeto pediam para "acrescentar cartão de crédito" — estão
desatualizadas, ignore-as.

Foi feita uma auditoria completa (relatório:
https://claude.ai/code/artifact/1f4a95d8-4a92-42d9-b26e-024a7cb7a768) e os 10 achados
foram corrigidos:

- **Pagamento de fatura congelava o valor** (era o bug crítico) → agora a fatura soma
  pagamentos; pagamento parcial é suportado e uma compra atrasada reabre o saldo.
- Fechamento/vencimento iam só até o dia 28 → agora vão até 31, com o dia limitado ao
  tamanho do mês.
- Regra da compra no dia do fechamento virou opção por cartão (`closingDayIncluded`).
- Estorno/reembolso/cashback no crédito (`isRefund`).
- Gráfico anual do Dashboard passou de 12 varreduras do histórico para uma passada só.
- Modelos Gemini reordenados para estável → estável (a lista está espelhada em
  `functions/index.js` e `src/services/gemini.js` — mudou em um, mude no outro).
- Removido o código morto do ambiente Canvas (`__app_id`, `__firebase_config`,
  `__initial_auth_token`).
- `firestore.rules` ganhou validação de formato nos writes.
- Exclusões em massa unificadas em `src/utils/firestore.js` (lotes de 400).
- ESLint agora entende que `functions/` é CommonJS/Node.

Verificado na época: 75 testes.

## Segunda rodada — as 5 melhorias sugeridas (26/08/2026)

Todas implementadas. Onde cada uma aparece:

| Melhoria | Componente | Cálculo | Onde fica |
|---|---|---|---|
| Projeção de faturas (6 meses) | `InvoiceForecast` | `forecastByDueMonth()` | Painel, abaixo dos orçamentos |
| Limite total comprometido | `CreditSummary` | `creditSummary()` | Topo da aba Cartões |
| Avisos de fechamento/vencimento | `CardAlerts` | `cardAlerts()` | Topo do Painel |
| Assinaturas recorrentes | `Subscriptions` | `detectSubscriptions()` | Fim da aba Cartões |
| Imprimir uma fatura | `InvoicePrintView` | — | Ícone de impressora em cada fatura |

Decisões que valem conhecer antes de mexer:

- **A projeção agrupa por mês de VENCIMENTO, não de fatura.** Dois cartões com fechamentos
  diferentes podem ter faturas de setembro que vencem em meses distintos, e a pergunta útil
  é "quanto sai do meu bolso em outubro". Fatura vencida e não paga entra no mês corrente
  marcada como `atrasada` (barra vermelha).
- **A projeção mostra o que FALTA pagar**, não o total da fatura — pagamento parcial já
  aparece descontado.
- **Os avisos são só dentro do app.** Push de verdade exigiria Firebase Cloud Messaging,
  uma função agendada, service worker de mensagens e token por aparelho (no iPhone, só com o app na Tela de Início); foi decidido não fazer pela complexidade — o custo seria de centavos, o projeto já está no Blaze. Janelas padrão: fecha em até
  3 dias, vence em até 5 dias, e qualquer fatura vencida com saldo.
- **A impressão de uma fatura** monta um bloco `#fatura-impressao` no fim do `<body>` por
  portal e põe a classe `imprimindo-fatura` no `<body>`; o CSS em `src/index.css` esconde o
  `#root` e mostra só esse bloco. Para PDF o usuário escolhe "Salvar como PDF" na própria
  janela de impressão — nenhuma biblioteca nova entrou no projeto. O botão global de PDF no
  cabeçalho continua imprimindo a página inteira, como antes.
- **`indexInvoices()` e `balancesByCard()`** existem para que as telas novas não varram o
  histórico dezenas de vezes. Use-os em vez de chamar `summarizeInvoice()` em laço.

Verificado: `npm test` 106 testes passando (5 arquivos), `npm run lint` limpo,
`npm run build` OK.

## Publicação

Publicado e funcionando (confirmado pelo usuário em 12/12/2026): site no Netlify, functions e
regras no Firebase. Para publicar só o site: `npm run build` e arrastar `dist` no Netlify — ou,
se o repositório já estiver ligado ao Netlify pelo GitHub, basta `git push`.
Functions/regras: `firebase deploy --only functions,firestore:rules` (sem `hosting`).

Sobre o erro `Cannot determine backend specification. Timeout after 10000`: **não é o
código**. Num `npm ci` limpo, `functions/index.js` carrega em ~195ms. O timeout de 10s do
CLI está estourando por causa do ambiente Windows. Use `$env:FUNCTIONS_DISCOVERY_TIMEOUT=120`;
se não resolver, reinstale `functions/node_modules` e exclua a pasta do Windows Defender.

### Testar antes de publicar

O que mais vale conferir no `npm run dev`, porque mexe em dinheiro:

1. Pagar uma fatura com valor menor que o total → status "Paga em parte", saldo restante
   aparece no card, em "Contas a Vencer" e na projeção.
2. Depois de quitar uma fatura, lançar uma compra com data anterior ao fechamento dela →
   deve aparecer o aviso âmbar de fatura reaberta.
3. Lançar um estorno num cartão → fatura diminui, limite disponível sobe, aparece a tag
   "estorno" na tabela.
4. Cadastrar um cartão que fecha dia 31 → conferir a fatura de fevereiro.
5. Clicar numa barra da projeção → abre a lista de faturas daquele mês.
6. Imprimir uma fatura → a prévia mostra só a fatura, sem o resto do app.

## Terceira rodada — 12/12/2026

| Melhoria | Onde | Cálculo |
|---|---|---|
| Contas bancárias e saldo | Aba **Contas** (`AccountsView`), resumo no Painel (`AccountsSummary`) | `accountBalances()`, `monthEndForecast()` em `utils/accounts.js` |
| Transferências entre contas | Botão "Transferir" na aba Contas | coleção `transfers` |
| Conta escolhida no lançamento e no pagamento de fatura | `PaymentTargetSelect` / `AccountSelect` (`AccountPicker.jsx`) | `utils/paymentTarget.js` |
| Contas a pagar com status | "Contas a Vencer", tabela (filtro "Contas a pagar"), `PayBillModal` | `utils/bills.js` |
| Backup completo (.json) com restauração | Configurações | `utils/backup.js`, `setDocsInBatches()` |
| Textos em PT-BR e insights da IA com tipos rotulados | vários | — |

Decisões:
- **Previsão do fim do mês** = saldo hoje + entradas até o fim do mês − saídas até o fim do
  mês (pagas ou não) − pendentes vencidas − o que falta das faturas que vencem no mês
  (`forecastByDueMonth(…, 1)`). Pagamento de fatura agendado entra nas saídas e já sai do
  saldo da fatura, então não conta duas vezes (há teste para isso).
- **Restaurar backup grava por id** (cria ou substitui) e não apaga nada. Um item inválido
  recusa o arquivo inteiro. Orçamentos usam a categoria como id e não guardam `id` dentro.
- Nada disso exigiu mudar `firestore.rules` (os limites de formato continuam valendo:
  lançamento tem 17 campos, teto é 24) nem `functions/`.

Verificado: 133 testes (7 arquivos), lint limpo, build OK, e um teste de renderização de
todas as telas alteradas com dados de exemplo (feito fora do repositório).

### Conferir no `npm run dev` (mexe em dinheiro)

1. Cadastrar a primeira conta → ela vira principal e os lançamentos antigos passam a contar nela.
2. Lançar uma saída com data futura → nasce "a pagar", aparece em Contas a Vencer e não
   desconta do saldo; marcar como paga com outro valor e outra data → saldo cai na data do pagamento.
3. Pagar fatura escolhendo a conta → o saldo daquela conta cai.
4. Transferir entre contas → total não muda; Entradas/Saídas do Painel não mudam.
5. Baixar backup, restaurar o mesmo arquivo → nada duplica.

## IA mais rápida — 30/12/2026

A "Mágica" estava lenta porque usava o Gemini 3.5 Flash, que raciocina no nível MÉDIO por
padrão, para uma tarefa de extração simples. Agora o navegador manda `task` ('extract' ou
'insights') e o **servidor** escolhe modelo e nível de raciocínio em `functions/aiConfig.js`:
- `extract` (preenchimento): `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` → `gemini-3.5-flash`, raciocínio `minimal`.
- `insights` (dicas do mês): `gemini-3.5-flash` → flash-lites, raciocínio `low`.
- Sem `task` (site antigo em cache) = insights. O navegador nunca escolhe o modelo.
- Se um modelo recusar `thinkingConfig` (400), tenta de novo sem ele; 404 passa ao próximo.

Outras mudanças na função: 512 MiB (mais CPU, acorda mais rápido); allowlist com cache de 10
min por instância (só o "sim"); limite diário conferido em paralelo com a IA; chamada
`{ warmup: true }` que acorda a função sem chamar a IA nem contar no limite — o app dispara
ao focar/digitar no Preenchimento Inteligente (`warmupAI()`, no máximo a cada 4 min). Logs
em JSON com `fria`, `modelo`, `msIA`, `msTotal`: ver com `firebase functions:log`.

Testes: `functions/__tests__/aiConfig.test.mjs` (o `firebase.json` não envia `__tests__`).

## Ideias ainda não implementadas

Push de verdade (exige Cloud Messaging + função agendada; o projeto já está no Blaze — o
obstáculo é complexidade, não custo); orçamento por cartão; exportar a projeção para planilha;
comparar assinaturas com o mês anterior para avisar de reajuste; metas de economia; filtros
por cartão/categoria no histórico; indicador "Sincronizado" que reflita o estado real.
