import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { PAYABLE_ENTITY_TYPE, PAYABLE_IDENTIFIER } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { createEntity, ensureDataset, refreshEntities, undoCreated } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-write';
import { showBusy } from '@/ontobdc/shared/adapter/busy';
import { translate } from '@/ontobdc/shared/plugin/i18n';

const SOURCE = 'finance_installment';

/** Creates a payable for each installment: all of them, or none. */
export class InstallmentsRecordedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.installments_recorded',
    description: 'Record every installment of the purchase.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const planned = context.etl.read('finance_installment', context.requestId, 'installment_planned');
    const { installments } = (planned?.result ?? {}) as { installments?: Array<Record<string, string>> };
    if (!installments) throw new Error('The purchase was not planned before its installments are recorded.');

    const done = showBusy(translate('finance.busy.saving'));
    try {
      await ensureDataset(PAYABLE_IDENTIFIER, PAYABLE_ENTITY_TYPE, SOURCE);
      const created: string[] = [];
      try {
        for (const values of installments) created.push(await createEntity(PAYABLE_IDENTIFIER, values, SOURCE));
      } catch (error) {
        await undoCreated(created, error, SOURCE);
      }
      await refreshEntities(SOURCE);
    } finally {
      done();
    }
  }
}
