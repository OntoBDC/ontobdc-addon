import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import {
  accountsOf,
  costCentersOf,
  fixedBillsOf,
  formatMoney,
  optionalValue,
  payablesOf,
  receivablesOf,
  requiredAmount,
  requiredCurrency,
  requiredDate,
  requiredDirection,
  requiredNumber,
  requiredStatus,
  requiredValue,
  titleOf,
  todayAsDate,
  transactionsOf,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { endOfMonth, openMonths } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-due';
import { liveTransactions, remainingOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';

export type CostCenterBucket = { id: string; name: string };

export type CurrencySummary = {
  currency: string;
  balances: number;
  expectedReceivables: number;
  expectedPayables: number;
  projected: number;
  settledIn: number;
  settledOut: number;
};

export type CostCenterSummary = {
  costCenter: string;
  name: string;
  currency: string;
  expectedReceivables: number;
  expectedPayables: number;
  settledIn: number;
  settledOut: number;
};

const OPEN_STATUSES = new Set(['pending', 'overdue']);

/** The current balance of an account: its initial balance plus settled transactions of that account. */
export const accountBalance = (account: EntityItem, transactions: EntityItem[]): number => {
  const currency = requiredCurrency(account);
  let balance = requiredNumber(account, 'initial_balance');
  for (const transaction of transactions) {
    if (requiredValue(transaction, 'account') !== account.id) continue;
    const txCurrency = requiredCurrency(transaction);
    if (txCurrency !== currency) {
      throw new Error(`The transaction ${titleOf(transaction)} (${transaction.id}) is in ${txCurrency}, and the account ${titleOf(account)} is in ${currency}.`);
    }
    const amount = requiredAmount(transaction);
    const direction = requiredDirection(transaction);
    balance += direction === 'in' ? amount : -amount;
  }
  return balance;
};

/** Default first, then every user-created cost center, by the order they were given. */
export const costCenterBuckets = (datasets: EntityGroup[], defaultName: string): CostCenterBucket[] => [
  { id: '', name: defaultName },
  ...costCentersOf(datasets).map((center) => ({ id: center.id, name: titleOf(center) })),
];

/** The cost center an item belongs to: empty when it has none. An unknown id is an error. */
export const costCenterOf = (item: EntityItem, datasets: EntityGroup[]): string => {
  const id = optionalValue(item, 'cost_center');
  if (!id) return '';
  if (!costCentersOf(datasets).some((center) => center.id === id)) {
    throw new Error(`The entity ${titleOf(item)} (${item.id}) names the cost center ${id}, which the container does not have.`);
  }
  return id;
};

export const itemsInBucket = (items: EntityItem[], datasets: EntityGroup[], bucketId: string): EntityItem[] =>
  items.filter((item) => costCenterOf(item, datasets) === bucketId);

const add = (map: Map<string, number>, currency: string, amount: number): void => {
  map.set(currency, (map.get(currency) ?? 0) + amount);
};

/** Cash-flow totals per currency, from the accounts, the open entries and the history. */
export const summariesByCurrency = (datasets: EntityGroup[], today: string = todayAsDate()): CurrencySummary[] => {
  const accounts = accountsOf(datasets);
  const transactions = transactionsOf(datasets);
  const currencies = new Set<string>();
  const balances = new Map<string, number>();
  const expectedReceivables = new Map<string, number>();
  const expectedPayables = new Map<string, number>();
  const settledIn = new Map<string, number>();
  const settledOut = new Map<string, number>();

  for (const account of accounts) {
    const currency = requiredCurrency(account);
    currencies.add(currency);
    add(balances, currency, accountBalance(account, transactions));
  }

  // What is expected is what is due up to the end of the month of today, the overdue included.
  const until = endOfMonth(today);

  for (const receivable of receivablesOf(datasets)) {
    const status = requiredStatus(receivable);
    if (!OPEN_STATUSES.has(status) || requiredDate(receivable, 'due_date') > until) continue;
    const currency = requiredCurrency(receivable);
    currencies.add(currency);
    add(expectedReceivables, currency, remainingOf(receivable, transactions, null));
  }

  for (const payable of payablesOf(datasets)) {
    const status = requiredStatus(payable);
    if (!OPEN_STATUSES.has(status) || requiredDate(payable, 'due_date') > until) continue;
    const currency = requiredCurrency(payable);
    currencies.add(currency);
    add(expectedPayables, currency, remainingOf(payable, transactions, null));
  }

  for (const bill of fixedBillsOf(datasets)) {
    if (requiredStatus(bill) === 'canceled') continue;
    const months = openMonths(bill, transactions, today);
    if (months.length === 0) continue;
    const currency = requiredCurrency(bill);
    currencies.add(currency);
    for (const month of months) add(expectedPayables, currency, remainingOf(bill, transactions, month));
  }

  for (const transaction of liveTransactions(transactions)) {
    const currency = requiredCurrency(transaction);
    currencies.add(currency);
    const amount = requiredAmount(transaction);
    if (requiredDirection(transaction) === 'in') add(settledIn, currency, amount);
    else add(settledOut, currency, amount);
  }

  return [...currencies].sort().map((currency) => {
    const current = balances.get(currency) ?? 0;
    const receivables = expectedReceivables.get(currency) ?? 0;
    const payables = expectedPayables.get(currency) ?? 0;
    return {
      currency,
      balances: current,
      expectedReceivables: receivables,
      expectedPayables: payables,
      projected: current + receivables - payables,
      settledIn: settledIn.get(currency) ?? 0,
      settledOut: settledOut.get(currency) ?? 0,
    };
  });
};

/** The same totals, split by cost center and currency. Default is the empty cost center. */
export const summariesByCostCenter = (datasets: EntityGroup[], defaultName: string, today: string = todayAsDate()): CostCenterSummary[] => {
  const transactions = transactionsOf(datasets);
  const buckets = costCenterBuckets(datasets, defaultName);
  const rows: CostCenterSummary[] = [];

  for (const bucket of buckets) {
    const currencies = new Set<string>();
    const expectedReceivables = new Map<string, number>();
    const expectedPayables = new Map<string, number>();
    const settledIn = new Map<string, number>();
    const settledOut = new Map<string, number>();

    for (const receivable of itemsInBucket(receivablesOf(datasets), datasets, bucket.id)) {
      if (!OPEN_STATUSES.has(requiredStatus(receivable)) || requiredDate(receivable, 'due_date') > endOfMonth(today)) continue;
      const currency = requiredCurrency(receivable);
      currencies.add(currency);
      add(expectedReceivables, currency, remainingOf(receivable, transactions, null));
    }
    for (const payable of itemsInBucket(payablesOf(datasets), datasets, bucket.id)) {
      if (!OPEN_STATUSES.has(requiredStatus(payable)) || requiredDate(payable, 'due_date') > endOfMonth(today)) continue;
      const currency = requiredCurrency(payable);
      currencies.add(currency);
      add(expectedPayables, currency, remainingOf(payable, transactions, null));
    }
    for (const bill of itemsInBucket(fixedBillsOf(datasets), datasets, bucket.id)) {
      if (requiredStatus(bill) === 'canceled') continue;
      const months = openMonths(bill, transactions, today);
      if (months.length === 0) continue;
      const currency = requiredCurrency(bill);
      currencies.add(currency);
      for (const month of months) add(expectedPayables, currency, remainingOf(bill, transactions, month));
    }
    for (const transaction of itemsInBucket(liveTransactions(transactions), datasets, bucket.id)) {
      const currency = requiredCurrency(transaction);
      currencies.add(currency);
      const amount = requiredAmount(transaction);
      if (requiredDirection(transaction) === 'in') add(settledIn, currency, amount);
      else add(settledOut, currency, amount);
    }

    if (currencies.size === 0) {
      rows.push({
        costCenter: bucket.id,
        name: bucket.name,
        currency: '',
        expectedReceivables: 0,
        expectedPayables: 0,
        settledIn: 0,
        settledOut: 0,
      });
      continue;
    }
    for (const currency of [...currencies].sort()) {
      rows.push({
        costCenter: bucket.id,
        name: bucket.name,
        currency,
        expectedReceivables: expectedReceivables.get(currency) ?? 0,
        expectedPayables: expectedPayables.get(currency) ?? 0,
        settledIn: settledIn.get(currency) ?? 0,
        settledOut: settledOut.get(currency) ?? 0,
      });
    }
  }
  return rows;
};

export const money = (amount: number, currency: string, locale: string): string => formatMoney(amount, currency, locale);
