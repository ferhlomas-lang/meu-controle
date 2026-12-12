import { defaultAccount } from '../utils/accounts';
import { normalizeTarget } from '../utils/paymentTarget';

// Seletores reaproveitados nos formulários.
//
// Valor do "alvo de pagamento":
//   'cash'        sem conta cadastrada (ou a conta principal, quando existem contas)
//   'acct:<id>'   uma conta bancária
//   'card:<id>'   um cartão de crédito (só para saídas)

const accountLabel = (a, principalId) => `🏦 ${a.name}${a.id === principalId ? ' (principal)' : ''}`;

export function PaymentTargetSelect({ accounts, cards = [], value, onChange, name = 'paymentTarget', className, allowCards = true }) {
  const principalId = defaultAccount(accounts)?.id;
  return (
    <select name={name} value={normalizeTarget(value, accounts)} onChange={onChange} className={className}>
      {accounts.length === 0
        ? <option value="cash">Dinheiro / Débito / Pix</option>
        : accounts.map(a => <option key={a.id} value={`acct:${a.id}`}>{accountLabel(a, principalId)}</option>)}
      {allowCards && cards.map(card => (
        <option key={card.id} value={`card:${card.id}`}>💳 {card.name}</option>
      ))}
    </select>
  );
}

// Só contas, com o id puro como valor
export function AccountSelect({ accounts, value, onChange, name = 'accountId', className }) {
  const principalId = defaultAccount(accounts)?.id;
  const atual = accounts.some(a => a.id === value) ? value : principalId;
  return (
    <select name={name} value={atual || ''} onChange={onChange} className={className}>
      {accounts.map(a => <option key={a.id} value={a.id}>{accountLabel(a, principalId)}</option>)}
    </select>
  );
}
