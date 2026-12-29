import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { FinanceSettlementStateTransitionHandler } from '@/addon/org.ontobdc.finance/ddock/plugin/machine/finance_settlement/machine';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const EVENT = 'presentation.finance.receipt.requested';
const SOURCE = 'finance_on_receipt_requested';
type Payload = AppEventMap[typeof EVENT];

export class OnFinanceReceiptRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'finance',
    description: 'Asks the person to confirm a receipt, creates the incoming transaction and marks the receivable settled.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the receivable whose receipt is reported.',
        type: 'str',
      },
    ],
  };

  private readonly payload: Payload | undefined;

  constructor(event: AppEvent) {
    this.payload = event.payload as Payload | undefined;
  }

  /** Walks the statechart. A person who gives up is not a failure; anything else that fails is told. */
  async run(): Promise<void> {
    if (!this.payload?.id) throw new Error('The request carries no entity id.');
    try {
      await new FinanceSettlementStateTransitionHandler('receivable', this.payload.id).execute();
    } catch (error) {
      if (error instanceof FinanceCancelledError) return;
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    }
  }
}
