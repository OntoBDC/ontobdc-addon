import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { reversalDialog } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-dialog';
import { TRANSACTION_ENTITY_TYPE } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { money } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-calc';
import { reversedIds } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';
import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { problemsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-problems';
import { locate, optionalValue, requiredAmount, requiredCurrency, requiredDirection, requiredValue, titleOf, transactionsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { refreshEntities } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';
import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import { getLocale, translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_reversal';

/** Asks the person to confirm the reversal of a transaction that was not reversed yet. */
export class ReversalConfirmedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.reversal_confirmed',
    description: 'Ask the person to confirm the reversal of a transaction.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const id = context.parameters.id;
    if (!id) throw new Error('The reversal carries no transaction id.');

    const reversible = (datasets: EntityGroup[]): EntityItem => {
      const { dataset, item } = locate(datasets, id);
      if (!dataset.entityTypes.includes(TRANSACTION_ENTITY_TYPE)) throw new Error(`The entity ${id} is not a transaction.`);
      const problem = problemsOf(datasets).get(id);
      if (problem) throw new Error(problem);
      if (optionalValue(item, 'reverses')) throw new Error(`The transaction ${titleOf(item)} is a reversal and cannot be reversed.`);
      if (reversedIds(transactionsOf(datasets)).has(id)) throw new Error(translate('finance.error.reversed', { name: titleOf(item) }));
      return item;
    };

    const item = reversible(EntityRepository.getInstance().all());
    const answer = await reversalDialog({
      title: translate('finance.reversal.title', { name: titleOf(item) }),
      detail: translate('finance.reversal.detail', { amount: money(requiredAmount(item), requiredCurrency(item), getLocale()) }),
    });
    if (!answer) throw new FinanceCancelledError();

    // The container may have changed while the person was answering.
    const original = reversible(await refreshEntities(SOURCE));
    const values: Record<string, string> = {
      title: translate('finance.reversal.name', { name: titleOf(original) }),
      direction: requiredDirection(original) === 'in' ? 'out' : 'in',
      amount: requiredValue(original, 'amount'),
      currency: requiredCurrency(original),
      settled_at: answer.settledAt,
      account: requiredValue(original, 'account'),
      payment_method: requiredValue(original, 'payment_method'),
      reverses: id,
    };
    const costCenter = optionalValue(original, 'cost_center');
    if (costCenter) values.cost_center = costCenter;
    const entry = optionalValue(original, 'payable') || optionalValue(original, 'receivable');
    context.etl.write('finance_reversal', context.requestId, context.state, { phase: 'done', entity: { id, entry }, result: { values } });
  }
}
