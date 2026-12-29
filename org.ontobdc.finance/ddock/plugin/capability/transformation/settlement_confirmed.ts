import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { settlementDialog } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-dialog';
import { monthOf, openMonths, paidMonths } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-due';
import { FIXED_BILL_ENTITY_TYPE, PAYABLE_ENTITY_TYPE, RECEIVABLE_ENTITY_TYPE } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { remainingOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';
import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { problemsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-problems';
import { accountsOf, locate, optionalValue, requiredCurrency, requiredPaymentMethod, requiredStatus, requiredValue, titleOf, todayAsDate, transactionsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { refreshEntities } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_settlement';

/** Asks the person to confirm the settlement, and checks that the entry is still open. */
export class SettlementConfirmedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.settlement_confirmed',
    description: 'Ask the person to confirm the settlement of the entry.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const kind = context.parameters.kind;
    const id = context.parameters.id;
    if (!id) throw new Error('The settlement carries no entity id.');
    if (kind !== 'fixed_bill' && kind !== 'payable' && kind !== 'receivable') throw new Error(`The settlement has an unknown kind: ${kind}.`);
    const expected = { fixed_bill: FIXED_BILL_ENTITY_TYPE, payable: PAYABLE_ENTITY_TYPE, receivable: RECEIVABLE_ENTITY_TYPE }[kind];

    /** The entry as the container has it now, checked to be open for this settlement. */
    const openEntry = (datasets: EntityGroup[], referenceMonth: string | null): EntityItem => {
      const { dataset, item } = locate(datasets, id);
      if (!dataset.entityTypes.includes(expected)) throw new Error(`The entity ${id} is not a ${kind}.`);
      const problem = problemsOf(datasets).get(id);
      if (problem) throw new Error(problem);
      const status = requiredStatus(item);
      if (status === 'canceled') throw new Error(`The entry ${titleOf(item)} is canceled.`);
      if (kind !== 'fixed_bill' && status === 'settled') throw new Error(`The entry ${titleOf(item)} is already settled.`);
      if (referenceMonth !== null && paidMonths(item, transactionsOf(datasets)).has(referenceMonth)) {
        throw new Error(translate('finance.error.monthPaid', { name: titleOf(item), month: referenceMonth }));
      }
      return item;
    };

    const datasets = EntityRepository.getInstance().all();
    const item = openEntry(datasets, null);
    let referenceMonth: string | null = null;
    if (kind === 'fixed_bill') {
      const open = openMonths(item, transactionsOf(datasets), todayAsDate());
      referenceMonth = open.length > 0 ? open[0] : monthOf(todayAsDate());
    }
    const currency = requiredCurrency(item);
    const account = optionalValue(item, 'account');
    // Only the accounts of the currency of the entry can pay it or receive it.
    const accounts = accountsOf(datasets)
      .map((each) => ({ id: each.id, name: titleOf(each), currency: requiredCurrency(each) }))
      .filter((each) => each.currency === currency);
    const transactions = transactionsOf(datasets);
    const paid = kind === 'fixed_bill' ? paidMonths(item, transactions) : new Set<string>();
    const answer = await settlementDialog({
      title: translate(kind === 'receivable' ? 'finance.receipt.title' : 'finance.payment.title', { name: titleOf(item) }),
      name: titleOf(item),
      confirmLabel: translate(kind === 'receivable' ? 'finance.receipt.confirm' : 'finance.payment.confirm'),
      remainingOf: (month) => (month !== null && paid.has(month) ? null : remainingOf(item, transactions, month)),
      currency,
      account,
      paymentMethod: requiredPaymentMethod(item),
      accounts,
      referenceMonth,
    });
    if (!answer) throw new FinanceCancelledError();

    // The container may have changed while the person was answering.
    const now = await refreshEntities(SOURCE);
    const current = openEntry(now, answer.referenceMonth);
    if (remainingOf(current, transactionsOf(now), answer.referenceMonth) !== answer.remaining) {
      throw new Error(translate('finance.error.changed', { name: titleOf(current) }));
    }

    const values: Record<string, string> = {
      title: titleOf(item),
      direction: kind === 'receivable' ? 'in' : 'out',
      amount: answer.amount,
      currency,
      settled_at: answer.settledAt,
      account: answer.account,
      payment_method: answer.paymentMethod,
      [kind]: id,
      settlement: answer.settlement,
    };
    if (answer.referenceMonth !== null) values.reference_month = answer.referenceMonth;
    const costCenter = optionalValue(item, 'cost_center');
    if (costCenter) values.cost_center = costCenter;
    context.etl.write('finance_settlement', context.requestId, context.state, { phase: 'done', entity: { kind, id }, result: { values } });
  }
}
