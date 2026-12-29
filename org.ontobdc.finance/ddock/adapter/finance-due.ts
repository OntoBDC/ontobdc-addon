import type { EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { optionalValue, requiredDate, requiredDueDay, requiredSettlement, requiredValue, titleOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { liveTransactions } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';

/** The month (`yyyy-mm`) of a `yyyy-mm-dd` date. */
export const monthOf = (date: string): string => date.slice(0, 7);

/** The last day of the month of the date, as `yyyy-mm-dd`. */
export const endOfMonth = (date: string): string => {
  const last = new Date(Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)), 0)).getUTCDate();
  return `${monthOf(date)}-${String(last).padStart(2, '0')}`;
};

/** The date a fixed bill is due in a month: its due day, or the last day of a month that has not that day. */
export const dueDateOf = (bill: EntityItem, month: string): string => {
  const day = String(requiredDueDay(bill)).padStart(2, '0');
  const end = endOfMonth(`${month}-01`);
  return `${month}-${day}` > end ? end : `${month}-${day}`;
};

/** The month the bill started to be owed: the one it was created in. */
export const firstMonthOf = (bill: EntityItem): string => {
  const created = requiredValue(bill, 'created_at');
  if (!/^\d{4}-\d{2}-\d{2}/.test(created)) throw new Error(`The entity ${titleOf(bill)} (${bill.id}) has a created_at that is not a date: ${created}.`);
  return monthOf(created);
};

/** The months of a fixed bill that a payment closed. */
export const paidMonths = (bill: EntityItem, transactions: EntityItem[]): Set<string> =>
  new Set(
    liveTransactions(transactions)
      .filter((transaction) => optionalValue(transaction, 'fixed_bill') === bill.id && requiredSettlement(transaction) === 'full')
      .map((transaction) => requiredValue(transaction, 'reference_month')),
  );

/** The months, from the one the bill was created in to the one of `today`, that no payment closed, oldest first. */
export const openMonths = (bill: EntityItem, transactions: EntityItem[], today: string): string[] => {
  const paid = paidMonths(bill, transactions);
  const months: string[] = [];
  let year = Number(firstMonthOf(bill).slice(0, 4));
  let month = Number(firstMonthOf(bill).slice(5, 7));
  for (let current = firstMonthOf(bill); current <= monthOf(today); current = `${year}-${String(month).padStart(2, '0')}`) {
    if (!paid.has(current)) months.push(current);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return months;
};

/** Whether an open payable or receivable is past its due date. */
export const isOverdue = (item: EntityItem, today: string): boolean => requiredDate(item, 'due_date') < today;
