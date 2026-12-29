import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { FinanceInstallmentStateTransitionHandler } from '@/addon/org.ontobdc.finance/ddock/plugin/machine/finance_installment/machine';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const EVENT = 'presentation.finance.installment.requested';
const SOURCE = 'finance_on_installment_requested';

export class OnFinanceInstallmentRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'finance',
    description: 'Asks for an installment purchase and creates one payable for each installment, with monthly due dates and a shared group.',
    arguments: [
      {
        listen: [EVENT],
        valued: false,
        description: 'The person asked to create an installment purchase.',
        type: 'str',
      },
    ],
  };

  constructor(_event: AppEvent) {}

  /** Walks the statechart. A person who gives up is not a failure; anything else that fails is told. */
  async run(): Promise<void> {
    try {
      await new FinanceInstallmentStateTransitionHandler().execute();
    } catch (error) {
      if (error instanceof FinanceCancelledError) return;
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    }
  }
}
