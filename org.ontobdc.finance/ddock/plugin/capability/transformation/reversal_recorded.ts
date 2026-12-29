import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { TRANSACTION_IDENTIFIER } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { createEntity } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_reversal';

/** Creates the transaction that reverses the one the person chose. */
export class ReversalRecordedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.reversal_recorded',
    description: 'Record the reversal of the transaction.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const confirmed = context.etl.read('finance_reversal', context.requestId, 'reversal_confirmed');
    const { values } = (confirmed?.result ?? {}) as { values?: Record<string, string> };
    if (!values) throw new Error('The reversal was not confirmed before it is recorded.');

    const done = showBusy(translate('finance.busy.saving'));
    try {
      const reversal = await createEntity(TRANSACTION_IDENTIFIER, values, SOURCE);
      context.etl.write('finance_reversal', context.requestId, context.state, { phase: 'done', entity: confirmed!.entity, result: { reversal } });
    } finally {
      done();
    }
  }
}
