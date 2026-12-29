import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { TRANSACTION_ENTITY_TYPE, TRANSACTION_IDENTIFIER } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { createEntity, ensureDataset } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_settlement';

/** Creates the transaction of the settlement that was confirmed. */
export class TransactionRecordedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.transaction_recorded',
    description: 'Record the transaction of the settlement.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const confirmed = context.etl.read('finance_settlement', context.requestId, 'settlement_confirmed');
    const { values } = (confirmed?.result ?? {}) as { values?: Record<string, string> };
    if (!values) throw new Error('The settlement was not confirmed before its transaction is recorded.');

    const done = showBusy(translate('finance.busy.saving'));
    try {
      await ensureDataset(TRANSACTION_IDENTIFIER, TRANSACTION_ENTITY_TYPE, SOURCE);
      const transaction = await createEntity(TRANSACTION_IDENTIFIER, values, SOURCE);
      context.etl.write('finance_settlement', context.requestId, context.state, { phase: 'done', entity: confirmed!.entity, result: { transaction, settlement: values.settlement } });
    } finally {
      done();
    }
  }
}
