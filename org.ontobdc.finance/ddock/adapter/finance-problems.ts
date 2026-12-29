import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import {
  accountsOf,
  costCentersOf,
  fixedBillsOf,
  optionalValue,
  payablesOf,
  receivablesOf,
  requiredAmount,
  requiredCurrency,
  requiredDate,
  requiredDirection,
  requiredDueDay,
  requiredNumber,
  requiredPaymentMethod,
  requiredSettlement,
  requiredStatus,
  requiredValue,
  titleOf,
  transactionsOf,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { firstMonthOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-due';
import { isClosed, paymentsOf, remainingOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';

/**
 * What is wrong with each entry, account and transaction of the container, by its id; an entity with nothing wrong is not in it.
 * The panel marks them, so that each one can be opened and corrected, and gives no totals while there is one.
 */
export function problemsOf(datasets: EntityGroup[]): Map<string, string> {
  const problems = new Map<string, string>();
  const accounts = accountsOf(datasets);
  const costCenters = costCentersOf(datasets);

  const check = (item: EntityItem, read: () => void): void => {
    try {
      read();
    } catch (error) {
      problems.set(item.id, error instanceof Error ? error.message : String(error));
    }
  };

  const checkReferences = (item: EntityItem, currency: string): void => {
    const center = optionalValue(item, 'cost_center');
    if (center && !costCenters.some((candidate) => candidate.id === center)) {
      throw new Error(`The entity ${titleOf(item)} (${item.id}) names the cost center ${center}, which the container does not have.`);
    }
    const id = optionalValue(item, 'account');
    if (!id) return;
    const account = accounts.find((candidate) => candidate.id === id);
    if (!account) throw new Error(`The entity ${titleOf(item)} (${item.id}) names the account ${id}, which the container does not have.`);
    if (requiredCurrency(account) !== currency) {
      throw new Error(`The entity ${titleOf(item)} (${item.id}) is in ${currency}, and the account ${titleOf(account)} is in ${requiredCurrency(account)}.`);
    }
  };

  for (const account of accounts) {
    check(account, () => {
      requiredCurrency(account);
      requiredNumber(account, 'initial_balance');
    });
  }
  const transactions = transactionsOf(datasets);
  const linkOf = (item: EntityItem): string => optionalValue(item, 'fixed_bill') || optionalValue(item, 'payable') || optionalValue(item, 'receivable');

  /** A reversal undoes one transaction: the same money, the other way, once. */
  const checkReversal = (item: EntityItem, reversed: string): void => {
    const original = transactions.find((candidate) => candidate.id === reversed);
    const name = `The entity ${titleOf(item)} (${item.id})`;
    if (!original) throw new Error(`${name} reverses the transaction ${reversed}, which the container does not have.`);
    if (optionalValue(original, 'reverses')) throw new Error(`${name} reverses a reversal.`);
    if (transactions.some((other) => other.id !== item.id && optionalValue(other, 'reverses') === reversed)) {
      throw new Error(`${name} reverses a transaction that another one reverses too.`);
    }
    if (linkOf(item)) throw new Error(`${name} is a reversal and pays an entry.`);
    if (
      requiredDirection(item) === requiredDirection(original) ||
      requiredAmount(item) !== requiredAmount(original) ||
      requiredCurrency(item) !== requiredCurrency(original) ||
      requiredValue(item, 'account') !== requiredValue(original, 'account')
    ) {
      throw new Error(`${name} is not the opposite of the transaction it reverses.`);
    }
  };

  for (const item of transactions) {
    check(item, () => {
      requiredAmount(item);
      requiredDirection(item);
      requiredDate(item, 'settled_at');
      requiredValue(item, 'account');
      if (optionalValue(item, 'fixed_bill') && !/^\d{4}-(0[1-9]|1[0-2])$/.test(requiredValue(item, 'reference_month'))) {
        throw new Error(`The entity ${titleOf(item)} (${item.id}) has a reference_month that is not yyyy-mm.`);
      }
      if (linkOf(item)) requiredSettlement(item);
      checkReferences(item, requiredCurrency(item));
      const reversed = optionalValue(item, 'reverses');
      if (reversed) checkReversal(item, reversed);
    });
    // What was paid of an entry is not known while one of its payments is wrong.
    const problem = problems.get(item.id);
    if (linkOf(item) && problem) problems.set(linkOf(item), problem);
  }

  const entry = (item: EntityItem): void => {
    requiredAmount(item);
    requiredStatus(item);
    requiredPaymentMethod(item);
    checkReferences(item, requiredCurrency(item));
  };
  /** Payments that leave the rest open cannot add up to the whole amount: there would be nothing left to close it. */
  const checkRest = (item: EntityItem, month: string | null): void => {
    if (!isClosed(paymentsOf(item, transactions, month)) && remainingOf(item, transactions, month) <= 0) {
      throw new Error(`The entity ${titleOf(item)} (${item.id}) has partial payments that already add up to its amount.`);
    }
  };
  for (const item of fixedBillsOf(datasets)) {
    if (problems.has(item.id)) continue;
    check(item, () => {
      entry(item);
      requiredDueDay(item);
      firstMonthOf(item);
      for (const payment of paymentsOf(item, transactions, null)) checkRest(item, requiredValue(payment, 'reference_month'));
    });
  }
  for (const item of [...payablesOf(datasets), ...receivablesOf(datasets)]) {
    if (problems.has(item.id)) continue;
    check(item, () => {
      entry(item);
      requiredDate(item, 'due_date');
      const closed = isClosed(paymentsOf(item, transactions, null));
      if (closed !== (requiredStatus(item) === 'settled')) {
        throw new Error(
          closed
            ? `The entity ${titleOf(item)} (${item.id}) has a payment that settles it and is not settled.`
            : `The entity ${titleOf(item)} (${item.id}) is settled and no transaction settles it.`,
        );
      }
      checkRest(item, null);
    });
  }
  return problems;
}
