import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency, formatDate, formatMonthYear, todayISO } from '../utils/format';

/**
 * Versão da fatura para impressão ou PDF.
 *
 * Fica num bloco próprio no fim do <body>, escondido na tela. Enquanto está montado, o
 * <body> ganha a classe 'imprimindo-fatura', que faz o CSS esconder o app e mostrar só
 * este bloco na impressão. Depois que a caixa de diálogo fecha, o componente se desmonta
 * sozinho pelo onDone.
 *
 * Para salvar em PDF, o usuário escolhe "Salvar como PDF" na própria janela de impressão —
 * é o que o navegador já oferece, sem precisar de nenhuma biblioteca no app.
 */
export default function InvoicePrintView({ invoice, ym, onDone }) {
  useEffect(() => {
    document.body.classList.add('imprimindo-fatura');

    const encerrar = () => {
      document.body.classList.remove('imprimindo-fatura');
      onDone();
    };
    window.addEventListener('afterprint', encerrar);

    // Um quadro de espera para o navegador pintar o bloco antes de abrir a caixa de impressão
    const timer = setTimeout(() => window.print(), 50);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', encerrar);
      document.body.classList.remove('imprimindo-fatura');
    };
  }, [onDone]);

  const linhaValor = (rotulo, valor, destaque = false) => (
    <div className={`flex justify-between py-1.5 ${destaque ? 'border-t-2 border-slate-800 mt-1 pt-2 font-bold text-base' : 'text-sm'}`}>
      <span>{rotulo}</span>
      <span className="tabular-nums">{formatCurrency(valor)}</span>
    </div>
  );

  return createPortal(
    <div id="fatura-impressao" className="text-slate-900 font-sans">
      <header className="border-b-2 border-slate-800 pb-3 mb-5">
        <h1 className="text-2xl font-bold">Fatura · {invoice.card.name}</h1>
        <p className="text-sm text-slate-600 mt-0.5">{formatMonthYear(ym)}</p>
      </header>

      <div className="grid grid-cols-3 gap-4 mb-6 text-sm">
        <div>
          <p className="text-slate-500 text-xs">Fechamento</p>
          <p className="font-medium">{formatDate(invoice.closingDate)}</p>
        </div>
        <div>
          <p className="text-slate-500 text-xs">Vencimento</p>
          <p className="font-medium">{formatDate(invoice.dueDate)}</p>
        </div>
        <div>
          <p className="text-slate-500 text-xs">Situação</p>
          <p className="font-medium capitalize">{invoice.status}</p>
        </div>
      </div>

      <table className="w-full text-sm mb-5" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="border-b border-slate-300 text-left text-xs uppercase tracking-wide text-slate-500">
            <th className="py-1.5 pr-2 font-medium">Data</th>
            <th className="py-1.5 pr-2 font-medium">Descrição</th>
            <th className="py-1.5 pr-2 font-medium">Categoria</th>
            <th className="py-1.5 font-medium text-right">Valor</th>
          </tr>
        </thead>
        <tbody>
          {invoice.purchases.length === 0 && (
            <tr><td colSpan="4" className="py-4 text-center text-slate-400 italic">Nenhum lançamento nesta fatura.</td></tr>
          )}
          {invoice.purchases.map(p => (
            <tr key={p.id} className="border-b border-slate-100">
              <td className="py-1.5 pr-2 whitespace-nowrap">{formatDate(p.date)}</td>
              <td className="py-1.5 pr-2">
                {p.description}
                {p.isRefund && <span className="text-emerald-700 font-medium"> (estorno)</span>}
              </td>
              <td className="py-1.5 pr-2 text-slate-500">{p.category}</td>
              <td className="py-1.5 text-right tabular-nums whitespace-nowrap">
                {p.isRefund ? '- ' : ''}{formatCurrency(p.amount)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto" style={{ maxWidth: '18rem' }}>
        {linhaValor('Total da fatura', invoice.total)}
        {invoice.paid > 0.005 && linhaValor('Já pago', invoice.paid)}
        {linhaValor(invoice.paid > 0.005 ? 'Falta pagar' : 'A pagar', invoice.remaining, true)}
      </div>

      {invoice.payments.length > 0 && (
        <div className="mt-6 pt-3 border-t border-slate-200">
          <p className="text-xs uppercase tracking-wide text-slate-500 mb-2">Pagamentos registrados</p>
          {invoice.payments.map(p => (
            <div key={p.id} className="flex justify-between text-sm py-0.5">
              <span>{formatDate(p.date)}</span>
              <span className="tabular-nums">{formatCurrency(p.amount)}</span>
            </div>
          ))}
        </div>
      )}

      <footer className="mt-8 pt-3 border-t border-slate-200 text-xs text-slate-400">
        FinControl · gerado em {formatDate(todayISO())} ·
        documento de uso pessoal, sem valor fiscal
      </footer>
    </div>,
    document.body
  );
}
