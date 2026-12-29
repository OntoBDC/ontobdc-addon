import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { isClosed, paymentsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';
import { requiredStatus, transactionsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { refreshEntities, undoCreated, updateEntity } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_reversal';

/** Opens again the payable or the receivable that the reversed payment had settled; when it cannot, the reversal is removed. */
export class EntryReopenedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.entry_reopened',
    description: 'Reopen the entry the reversed transaction had settled.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const recorded = context.etl.read('finance_reversal', context.requestId, 'reversal_recorded');
    const { reversal } = (recorded?.result ?? {}) as { reversal?: string };
    const { entry } = (recorded?.entity ?? {}) as { entry?: string };
    if (!reversal || entry === undefined) throw new Error('The reversal was not recorded before its entry is opened again.');

    const done = showBusy(translate('finance.busy.saving'));
    try {
      try {
        // A transaction of no payable and no receivable, or of one that was removed, has nothing to open again.
        const datasets = await refreshEntities(SOURCE);
        const item = datasets.flatMap((dataset) => dataset.items).find((candidate) => candidate.id === entry);
        if (item && requiredStatus(item) === 'settled' && !isClosed(paymentsOf(item, transactionsOf(datasets), null))) {
          await updateEntity(item.id, { status: 'pending' }, SOURCE);
        }
      } catch (error) {
        await undoCreated([reversal], error, SOURCE);
      }
      await refreshEntities(SOURCE);
    } finally {
      done();
    }
  }
}
