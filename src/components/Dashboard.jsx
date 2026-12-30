import { useState, useMemo } from 'react';
import {
  ArrowDownCircle, ArrowUpCircle, PiggyBank, TrendingUp, TrendingDown,
  Sparkles, Loader2, Bot, CreditCard, Receipt
} from 'lucide-react';
import { TYPES, PAYMENT_METHODS, PIE_COLORS } from '../constants';
import { formatCurrency, formatMonthYear, MONTH_NAMES_SHORT, currentMonthISO } from '../utils/format';
import { addMonthsToYM, signedAmount, round2 } from '../utils/invoice';
import { invoicesDueByMonth } from '../utils/forecast';
import { generateInsights } from '../services/gemini';
import UpcomingBills from './UpcomingBills';
import BudgetSection from './BudgetSection';
import BestCard from './BestCard';
import CardAlerts from './CardAlerts';
import InvoiceForecast from './InvoiceForecast';
import AccountsSummary from './AccountsSummary';

const isCredit = (t) => t.paymentMethod === PAYMENT_METHODS.CREDIT;

// Variação percentual vs mês anterior (invert=true quando subir é ruim, ex.: saídas)
function DeltaBadge({ current, previous, invert = false }) {
  if (!previous || previous <= 0) return null;
  const pct = ((current - previous) / previous) * 100;
  if (!isFinite(pct) || Math.abs(pct) < 0.5) return null;
  const up = pct > 0;
  const good = invert ? !up : up;
  return (
    <p className={`text-xs mt-1 font-medium ${good ? 'text-emerald-600' : 'text-red-500'}`}>
      {up ? '▲' : '▼'} {Math.abs(pct).toFixed(0)}% vs mês anterior
    </p>
  );
}

export default function Dashboard({
  transactions, currentMonthYear, cards, accounts = [], transfers = [],
  budgets, saveBudget, saidaCategories, showToast, onVerFaturas, onVerContas, onPayBill
}) {
  const [insights, setInsights] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Do mês atual em diante, as Saídas incluem o que falta pagar das faturas que vencem
  // em cada mês (o pagamento ainda não foi lançado). Meses passados mostram só o que foi
  // pago de fato. Ver invoicesDueByMonth() — não há dupla contagem.
  const mesAtual = currentMonthISO();
  const ehPrevisao = currentMonthYear >= mesAtual;

  // Estatísticas do mês (fluxo de caixa: compras no crédito só contam quando a fatura é paga)
  const stats = useMemo(() => {
    const monthTx = transactions.filter(t => t.date?.startsWith(currentMonthYear));
    const faturas = invoicesDueByMonth(transactions, cards, currentMonthYear);

    const incomes = monthTx.filter(t => t.type === TYPES.ENTRADA).reduce((acc, t) => acc + t.amount, 0);
    const invoicesForecast = faturas.get(currentMonthYear) || 0;
    const expenses = round2(
      monthTx.filter(t => t.type === TYPES.SAIDA && !isCredit(t)).reduce((acc, t) => acc + signedAmount(t), 0)
      + invoicesForecast
    );
    const superavit = round2(incomes - expenses);
    // Parte das saídas do mês que ainda não foi paga. Continua contando nas Saídas (é
    // compromisso do mês); só é destacada para não parecer que o dinheiro já saiu.
    const pendingThisMonth = monthTx
      .filter(t => t.type === TYPES.SAIDA && !isCredit(t) && t.isPending === true)
      .reduce((acc, t) => acc + t.amount, 0);

    // Compras no crédito que cairão na fatura deste mês (estornos abatem)
    const creditThisInvoice = transactions
      .filter(t => t.type === TYPES.SAIDA && isCredit(t) && t.invoiceMonth === currentMonthYear)
      .reduce((acc, t) => acc + signedAmount(t), 0);

    const totalInvested = transactions.filter(t => t.type === TYPES.INVESTIMENTO).reduce((acc, t) => acc + t.amount, 0);
    const totalWithdrawn = transactions.filter(t => t.type === TYPES.RESGATE).reduce((acc, t) => acc + t.amount, 0);

    // Mês anterior, para o comparativo
    const prevYM = addMonthsToYM(currentMonthYear, -1);
    const prevTx = transactions.filter(t => t.date?.startsWith(prevYM));
    const prevIncomes = prevTx.filter(t => t.type === TYPES.ENTRADA).reduce((acc, t) => acc + t.amount, 0);
    // Mesma base do mês exibido: se o mês anterior também é atual/futuro, entra a previsão dele
    const prevExpenses = prevTx.filter(t => t.type === TYPES.SAIDA && !isCredit(t)).reduce((acc, t) => acc + signedAmount(t), 0)
      + (faturas.get(prevYM) || 0);

    return {
      incomes, expenses, superavit, creditThisInvoice, pendingThisMonth, invoicesForecast,
      totalInvestments: totalInvested - totalWithdrawn,
      prevIncomes, prevExpenses
    };
  }, [transactions, cards, currentMonthYear]);

  // Gráfico de colunas (ano inteiro, fluxo de caixa).
  // Uma passada só pelo histórico, distribuindo cada lançamento no mês dele — antes eram
  // doze varreduras da lista inteira, uma por coluna do gráfico.
  const chartData = useMemo(() => {
    const year = currentMonthYear.split('-')[0];
    const meses = MONTH_NAMES_SHORT.map(monthName => ({ monthName, incomes: 0, expenses: 0, faturasPrevistas: 0 }));

    transactions.forEach(t => {
      if (!t.date?.startsWith(year)) return;
      const index = Number(t.date.slice(5, 7)) - 1;
      if (index < 0 || index > 11) return;
      if (t.type === TYPES.ENTRADA) meses[index].incomes += t.amount || 0;
      else if (t.type === TYPES.SAIDA && !isCredit(t)) meses[index].expenses += signedAmount(t);
    });

    // Faturas ainda não pagas, nos meses de vencimento (só do mês atual em diante)
    invoicesDueByMonth(transactions, cards, `${year}-12`).forEach((valor, ym) => {
      if (!ym.startsWith(year)) return;
      const index = Number(ym.slice(5, 7)) - 1;
      meses[index].expenses += valor;
      meses[index].faturasPrevistas += valor;
    });

    return meses;
  }, [transactions, cards, currentMonthYear]);

  const chartMaxValue = Math.max(...chartData.flatMap(d => [d.incomes, d.expenses]), 1000);

  // Gastos por categoria: mostra o consumo real do mês.
  // Compras no crédito entram no mês da fatura; o pagamento da fatura em si é excluído para não contar duas vezes.
  const expensesByCategory = useMemo(() => {
    const monthTx = transactions.filter(t =>
      t.type === TYPES.SAIDA &&
      !t.isInvoicePayment &&
      (isCredit(t) ? t.invoiceMonth === currentMonthYear : t.date?.startsWith(currentMonthYear))
    );
    // Estornos abatem da categoria original, então o gasto mostrado é o líquido
    const grouped = monthTx.reduce((acc, t) => {
      acc[t.category] = (acc[t.category] || 0) + signedAmount(t);
      return acc;
    }, {});
    // Uma categoria que ficou zerada ou negativa por estorno não vira fatia do gráfico
    Object.keys(grouped).forEach(cat => { if (grouped[cat] <= 0) delete grouped[cat]; });

    const total = Object.values(grouped).reduce((a, b) => a + b, 0);
    if (total <= 0) return { data: [], total: 0, gradient: '' };

    const sorted = Object.entries(grouped)
      .map(([category, amount]) => ({ category, amount }))
      .sort((a, b) => b.amount - a.amount);

    let currentPercent = 0;
    const dataWithAngles = sorted.map((item, index) => {
      const percentage = (item.amount / total) * 100;
      const start = currentPercent;
      currentPercent += percentage;
      const color = PIE_COLORS[index % PIE_COLORS.length];
      return { ...item, percentage, color, gradientPart: `${color} ${start}% ${currentPercent}%` };
    });

    return {
      data: dataWithAngles,
      total,
      gradient: `conic-gradient(${dataWithAngles.map(d => d.gradientPart).join(', ')})`
    };
  }, [transactions, currentMonthYear]);

  const handleGenerateInsights = async () => {
    setIsAnalyzing(true);
    setInsights("");
    const monthTx = transactions.filter(t => t.date?.startsWith(currentMonthYear));
    // Rótulo explícito por tipo: antes tudo que não era entrada ia com "-", e um
    // resgate de investimento (dinheiro que volta) chegava à IA como gasto.
    const ROTULO = {
      [TYPES.ENTRADA]: 'entrada',
      [TYPES.SAIDA]: 'saída',
      [TYPES.INVESTIMENTO]: 'aplicação em investimento',
      [TYPES.RESGATE]: 'resgate de investimento'
    };
    const summary = monthTx.map(t => {
      const extras = [
        isCredit(t) ? 'no cartão de crédito' : null,
        t.isRefund ? 'estorno' : null,
        t.isInvoicePayment ? 'pagamento de fatura' : null,
        t.isPending ? 'ainda não paga' : null
      ].filter(Boolean).join(', ');
      return `${ROTULO[t.type] || t.type} R$ ${t.amount} (${t.category}${extras ? `; ${extras}` : ''}): ${t.description}`;
    }).join(' | ');
    try {
      const text = await generateInsights({ incomes: stats.incomes, expenses: stats.expenses, summary });
      setInsights(text || "Não foi possível gerar insights no momento.");
    } catch (error) {
      setInsights(`Erro ao conectar com a IA: ${error.message}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <CardAlerts transactions={transactions} cards={cards} onVerFaturas={onVerFaturas} />

      <AccountsSummary
        accounts={accounts} transactions={transactions} transfers={transfers} cards={cards}
        onVerContas={onVerContas}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-emerald-100 text-emerald-600 rounded-xl">
              <ArrowUpCircle size={24} />
            </div>
            <span className="text-sm font-medium text-slate-400">Mensal</span>
          </div>
          <h3 className="text-slate-500 font-medium mb-1">Entradas</h3>
          <p className="text-2xl font-bold text-slate-800">{formatCurrency(stats.incomes)}</p>
          <DeltaBadge current={stats.incomes} previous={stats.prevIncomes} />
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-red-100 text-red-600 rounded-xl">
              <ArrowDownCircle size={24} />
            </div>
            <span className={`text-sm font-medium ${ehPrevisao && stats.invoicesForecast > 0 ? 'text-violet-500' : 'text-slate-400'}`}>
              {ehPrevisao && stats.invoicesForecast > 0 ? 'Com previsão' : 'Mensal'}
            </span>
          </div>
          <h3 className="text-slate-500 font-medium mb-1">Saídas</h3>
          <p className="text-2xl font-bold text-slate-800">{formatCurrency(stats.expenses)}</p>
          <DeltaBadge current={stats.expenses} previous={stats.prevExpenses} invert />
          {stats.invoicesForecast > 0 && (
            <p className="text-xs text-violet-600 mt-1 flex items-center gap-1">
              <CreditCard size={12} /> Inclui faturas a pagar: {formatCurrency(stats.invoicesForecast)}
            </p>
          )}
          {stats.creditThisInvoice > 0 && (
            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
              <CreditCard size={12} /> Compras na fatura de {formatMonthYear(currentMonthYear)}: {formatCurrency(stats.creditThisInvoice)}
            </p>
          )}
          {stats.pendingThisMonth > 0.005 && (
            <p className="text-xs text-amber-600 mt-1 flex items-center gap-1">
              <Receipt size={12} /> Ainda a pagar: {formatCurrency(stats.pendingThisMonth)}
            </p>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col relative overflow-hidden">
          <div className={`absolute top-0 right-0 w-2 h-full ${stats.superavit >= 0 ? 'bg-emerald-500' : 'bg-red-500'}`} />
          <div className="flex justify-between items-start mb-4">
            <div className={`p-3 rounded-xl ${stats.superavit >= 0 ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
              {stats.superavit >= 0 ? <TrendingUp size={24} /> : <TrendingDown size={24} />}
            </div>
            <span className="text-sm font-medium text-slate-400">{ehPrevisao && stats.invoicesForecast > 0 ? 'Previsto' : 'Mensal'}</span>
          </div>
          <h3 className="text-slate-500 font-medium mb-1">
            {stats.superavit >= 0 ? 'Superávit' : 'Déficit'}
          </h3>
          <p className={`text-2xl font-bold ${stats.superavit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {formatCurrency(stats.superavit)}
          </p>
        </div>

        <div className="bg-slate-900 p-6 rounded-2xl shadow-sm border border-slate-800 flex flex-col text-white">
          <div className="flex justify-between items-start mb-4">
            <div className="p-3 bg-blue-500/20 text-blue-400 rounded-xl">
              <PiggyBank size={24} />
            </div>
            <span className="text-sm font-medium text-slate-400">Total Acumulado</span>
          </div>
          <h3 className="text-slate-400 font-medium mb-1">Investimentos Líquidos</h3>
          <p className="text-2xl font-bold text-white">{formatCurrency(stats.totalInvestments)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6">
        {/* Gráfico de Colunas */}
        <div className="lg:col-span-2 bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-lg font-bold text-slate-800 mb-6">Comparativo Mensal ({currentMonthYear.split('-')[0]})</h3>
          <div className="h-72 w-full flex items-end justify-between gap-1 sm:gap-2 pb-6 relative">
            <div className="absolute inset-0 flex flex-col justify-between pointer-events-none pb-6">
              {[4, 3, 2, 1, 0].map(i => (
                <div key={i} className="w-full border-t border-slate-100 flex items-center h-0">
                  <span className="text-[10px] text-slate-400 bg-white pr-2 -translate-y-1/2">
                    {i === 0 ? 'R$ 0' : `R$ ${((chartMaxValue * (i / 4)) / 1000).toFixed(1)}k`}
                  </span>
                </div>
              ))}
            </div>

            <div className="w-8 flex-shrink-0 z-10"></div>
            {chartData.map((data, idx) => (
              <div key={idx} className="flex-1 flex flex-col items-center justify-end h-full group z-10">
                <div className="flex items-end justify-center w-full h-full gap-1 px-0.5 sm:px-1">
                  <div
                    className="w-1/2 bg-emerald-400 rounded-t-sm transition-all duration-500 relative"
                    style={{ height: `${(data.incomes / chartMaxValue) * 100}%`, minHeight: data.incomes > 0 ? '2px' : '0' }}
                  >
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-8 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-xs py-1 px-2 rounded pointer-events-none whitespace-nowrap transition-opacity z-20">
                      Entrada: {formatCurrency(data.incomes)}
                    </div>
                  </div>
                  <div
                    className="w-1/2 bg-red-400 rounded-t-sm transition-all duration-500 relative"
                    style={{ height: `${(data.expenses / chartMaxValue) * 100}%`, minHeight: data.expenses > 0 ? '2px' : '0' }}
                  >
                    <div className="opacity-0 group-hover:opacity-100 absolute -top-14 left-1/2 -translate-x-1/2 bg-slate-800 text-white text-xs py-1 px-2 rounded pointer-events-none whitespace-nowrap transition-opacity z-20">
                      Saída: {formatCurrency(data.expenses)}
                      {data.faturasPrevistas > 0 && <><br />inclui faturas previstas: {formatCurrency(data.faturasPrevistas)}</>}
                    </div>
                  </div>
                </div>
                <span className="text-xs text-slate-500 mt-2 font-medium">{data.monthName}</span>
              </div>
            ))}
          </div>
          <div className="flex justify-center gap-6 mt-4 pt-4 border-t border-slate-50">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-emerald-400 rounded-sm"></div>
              <span className="text-sm text-slate-600">Entradas</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 bg-red-400 rounded-sm"></div>
              <span className="text-sm text-slate-600">Saídas</span>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 text-center mt-2">
            Do mês atual em diante, as saídas incluem as faturas de cartão a vencer em cada mês.
          </p>
        </div>

        {/* Gráfico de Setores */}
        <div className="bg-white p-6 rounded-2xl shadow-sm border border-slate-100 flex flex-col">
          <h3 className="text-lg font-bold text-slate-800 mb-1">Gastos por Categoria</h3>
          <p className="text-xs text-slate-400 mb-5">Compras no crédito entram no mês da fatura.</p>
          {expensesByCategory.total > 0 ? (
            <div className="flex flex-col items-center flex-1">
              <div
                className="relative w-44 h-44 sm:w-48 sm:h-48 rounded-full mb-6 flex-shrink-0 transition-all duration-500"
                style={{ background: expensesByCategory.gradient }}
              >
                <div className="absolute inset-0 m-auto w-28 h-28 sm:w-32 sm:h-32 bg-white rounded-full flex flex-col items-center justify-center shadow-inner">
                  <span className="text-xs text-slate-500 font-medium">Total (Mês)</span>
                  <span className="text-sm font-bold text-slate-800">{formatCurrency(expensesByCategory.total)}</span>
                </div>
              </div>

              <div className="w-full space-y-2.5 overflow-y-auto max-h-[220px] pr-2 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-slate-50 [&::-webkit-scrollbar-thumb]:bg-slate-200 [&::-webkit-scrollbar-thumb]:rounded-full">
                {expensesByCategory.data.map(item => (
                  <div key={item.category} className="flex justify-between items-center text-sm">
                    <div className="flex items-center gap-2 truncate">
                      <div className="w-3 h-3 rounded-full flex-shrink-0 shadow-sm" style={{ backgroundColor: item.color }}></div>
                      <span className="text-slate-600 truncate" title={item.category}>{item.category}</span>
                    </div>
                    <div className="flex items-center gap-3 pl-2 flex-shrink-0">
                      <span className="font-medium text-slate-800">{formatCurrency(item.amount)}</span>
                      <span className="text-xs font-bold text-slate-400 w-8 text-right">{item.percentage.toFixed(0)}%</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="flex-1 flex items-center justify-center text-slate-400 italic text-sm text-center">
              Nenhuma saída registrada<br />neste mês.
            </div>
          )}
        </div>
      </div>

      {/* Melhor Cartão, Contas a Vencer e Orçamentos */}
      <div className={`grid grid-cols-1 gap-4 md:gap-6 ${cards.length > 0 ? 'lg:grid-cols-3' : 'lg:grid-cols-2'}`}>
        <BestCard cards={cards} transactions={transactions} />
        <UpcomingBills transactions={transactions} cards={cards} onPayBill={onPayBill} />
        <BudgetSection
          transactions={transactions}
          currentMonthYear={currentMonthYear}
          budgets={budgets}
          saveBudget={saveBudget}
          categories={saidaCategories}
          showToast={showToast}
        />
      </div>

      <InvoiceForecast transactions={transactions} cards={cards} />

      {/* Painel IA */}
      <div className="bg-gradient-to-br from-indigo-900 to-slate-900 p-6 rounded-2xl shadow-sm border border-indigo-800 text-white relative overflow-hidden print:hidden">
        <div className="absolute -right-10 -top-10 opacity-10 pointer-events-none">
          <Bot size={150} />
        </div>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 relative z-10 gap-4">
          <h3 className="text-lg font-bold flex items-center gap-2">
            <Sparkles className="text-indigo-400" size={20} />
            Consultor Financeiro IA
          </h3>
          <button
            onClick={handleGenerateInsights}
            disabled={isAnalyzing}
            className="bg-indigo-500 hover:bg-indigo-600 disabled:bg-slate-700 text-white text-sm font-medium py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2"
          >
            {isAnalyzing ? (
              <><Loader2 size={16} className="animate-spin" /> Analisando os dados...</>
            ) : (
              <>Gerar Insights ✨</>
            )}
          </button>
        </div>
        <div className="relative z-10 bg-slate-900/50 rounded-xl p-4 min-h-[100px] text-slate-300 text-sm leading-relaxed border border-indigo-500/20">
          {insights ? (
            <div className="whitespace-pre-wrap">{insights}</div>
          ) : (
            <p className="text-slate-500 italic flex items-center justify-center h-full min-h-[60px]">
              Clique no botão acima para receber dicas exclusivas sobre as suas finanças deste mês.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
