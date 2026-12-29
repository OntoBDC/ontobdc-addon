import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { refreshEntities, undoCreated, updateEntity } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_settlement';

/** Marks a payable or a receivable settled when the payment closes it; when it cannot, the transaction is removed. */
export class EntrySettledCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.entry_settled',
    description: 'Settle the entry the transaction paid.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const recorded = context.etl.read('finance_settlement', context.requestId, 'transaction_recorded');
    const { transaction, settlement } = (recorded?.result ?? {}) as { transaction?: string; settlement?: string };
    const { kind, id } = (recorded?.entity ?? {}) as { kind?: string; id?: string };
    if (!transaction || !settlement || !kind || !id) throw new Error('The transaction was not recorded before the entry is settled.');

    const done = showBusy(translate('finance.busy.saving'));
    try {
      // A fixed bill goes on: the month it was paid for is what its transaction says. A partial payment leaves the entry open.
      if (kind !== 'fixed_bill' && settlement === 'full') {
        try {
          await updateEntity(id, { status: 'settled' }, SOURCE);
        } catch (error) {
          await undoCreated([transaction], error, SOURCE);
        }
      }
      await refreshEntities(SOURCE);
    } finally {
      done();
    }
  }
}
