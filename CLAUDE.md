# FinControl — contexto do projeto

App pessoal de controle financeiro. React 19 + Vite + Tailwind 4, Firebase (Auth Google,
Firestore, Cloud Functions), publicado no Firebase Hosting. Interface toda em português.

Comandos: `npm run dev` · `npm test` · `npm run lint` · `npm run build`

## Regras de negócio que NÃO devem ser "simplificadas"

Estas decisões parecem inconsistências à primeira vista, mas são intencionais. Antes de
mexer, leia `src/utils/invoice.js` inteiro.

1. **Compra no crédito não é saída de caixa.** No fluxo de caixa do mês (cartões de
   Entradas/Saídas/Superávit e o gráfico anual do `Dashboard`), compras com
   `paymentMethod === 'credit'` são excluídas — só o pagamento da fatura conta como saída.
   Isso evita contar o mesmo dinheiro duas vezes.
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
```

Cartão (`users/{uid}/cards`): `name`, `closingDay`, `dueDay`, `limit`, `color`,
`closingDayIncluded` (se a compra feita NO dia do fechamento entra nesta fatura ou na seguinte).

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
  uma função agendada e o plano Blaze; foi decidido não fazer. Janelas padrão: fecha em até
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

## O que falta: publicar

```powershell
npm run build
$env:FUNCTIONS_DISCOVERY_TIMEOUT=120
firebase deploy --only functions,firestore:rules,hosting
```

Sobre o erro `Cannot determine backend specification. Timeout after 10000`: **não é o
código**. Num `npm ci` limpo, `functions/index.js` carrega em ~195ms. O timeout de 10s do
CLI está estourando por causa do ambiente Windows. Se o `FUNCTIONS_DISCOVERY_TIMEOUT` não
resolver, reinstale `functions/node_modules` (`rm -r node_modules; npm ci`) e adicione uma
exclusão do Windows Defender para a pasta do projeto.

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

## Ideias ainda não implementadas

Push de verdade (exige Blaze + Cloud Messaging + função agendada); orçamento por cartão;
exportar a projeção para planilha; comparar assinaturas com o mês anterior para avisar de
reajuste.
