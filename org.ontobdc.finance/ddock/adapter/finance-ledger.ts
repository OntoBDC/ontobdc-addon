import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { optionalValue, requiredAmount, requiredCurrency, requiredSettlement, requiredValue } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';

/** How many of the smallest unit of the currency make one of it: 100 cents to the real. */
const factorOf = (currency: string): number => 10 ** (new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0);

/** An amount in the smallest unit of its currency, so that sums and comparisons are exact. */
export const unitsOf = (amount: number, currency: string): number => Math.round(amount * factorOf(currency));

/** The ids of the transactions another one reverses. */
export const reversedIds = (transactions: EntityItem[]): Set<string> =>
  new Set(transactions.map((transaction) => optionalValue(transaction, 'reverses')).filter(Boolean));

/** The transactions that count as money paid or received: neither a reversal nor a reversed one. */
export const liveTransactions = (transactions: EntityItem[]): EntityItem[] => {
  const reversed = reversedIds(transactions);
  return transactions.filter((transaction) => !optionalValue(transaction, 'reverses') && !reversed.has(transaction.id));
};

/** The live transactions that pay an entry; for a fixed bill, the ones of one month. */
export const paymentsOf = (entry: EntityItem, transactions: EntityItem[], month: string | null): EntityItem[] =>
  liveTransactions(transactions).filter(
    (transaction) =>
      ['fixed_bill', 'payable', 'receivable'].some((link) => optionalValue(transaction, link) === entry.id) &&
      (month === null || requiredValue(transaction, 'reference_month') === month),
  );

/** Whether one of the payments closed the entry, or the month of a fixed bill. */
export const isClosed = (payments: EntityItem[]): boolean => payments.some((payment) => requiredSettlement(payment) === 'full');

/** What the payments add up to. */
export const paidOf = (entry: EntityItem, payments: EntityItem[]): number => {
  const currency = requiredCurrency(entry);
  return payments.reduce((total, payment) => total + unitsOf(requiredAmount(payment), currency), 0) / factorOf(currency);
};

/** What is left to pay of an entry that is not closed, or of one of its months. */
export const remainingOf = (entry: EntityItem, transactions: EntityItem[], month: string | null): number => {
  const currency = requiredCurrency(entry);
  const paid = paidOf(entry, paymentsOf(entry, transactions, month));
  return (unitsOf(requiredAmount(entry), currency) - unitsOf(paid, currency)) / factorOf(currency);
};
