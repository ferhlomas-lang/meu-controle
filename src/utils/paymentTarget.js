import { defaultAccount } from './accounts';

// Valor do "alvo de pagamento" nos formulários:
//   'cash'        sem conta cadastrada (ou a conta principal, quando existem contas)
//   'acct:<id>'   uma conta bancária
//   'card:<id>'   um cartão de crédito (só para saídas)

// 'cash' vira a conta principal quando há contas, para o select mostrar a opção certa
export const normalizeTarget = (target, accounts) => {
  if (target === 'cash' && accounts.length > 0) return `acct:${defaultAccount(accounts).id}`;
  if (target?.startsWith('acct:') && !accounts.some(a => `acct:${a.id}` === target)) {
    return accounts.length > 0 ? `acct:${defaultAccount(accounts).id}` : 'cash';
  }
  return target;
};

// Conta gravada no lançamento a partir do alvo (null quando não há contas ou é cartão)
export const accountIdFromTarget = (target, accounts) => {
  const t = normalizeTarget(target, accounts);
  return t.startsWith('acct:') ? t.slice(5) : null;
};

