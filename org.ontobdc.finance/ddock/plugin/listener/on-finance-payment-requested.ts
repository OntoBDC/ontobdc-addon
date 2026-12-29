import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { FinanceSettlementStateTransitionHandler } from '@/addon/org.ontobdc.finance/ddock/plugin/machine/finance_settlement/machine';
import { failureMessage } from '@/ontobdc/shared/adapter/command-request';
import { eventBus, type AppEvent } from '@/ontobdc/shared/adapter/event-bus';
import type { AppEventMap } from '@/ontobdc/shared/domain/model/event';
import type { ListenerMetadata } from '@/ontobdc/shared/domain/model/listener';

const EVENT = 'presentation.finance.payment.requested';
const SOURCE = 'finance_on_payment_requested';
type Payload = AppEventMap[typeof EVENT];

export class OnFinancePaymentRequested {
  static readonly METADATA: ListenerMetadata = {
    id: SOURCE,
    logical_component: 'finance',
    description: 'Asks the person to confirm a payment, creates the outgoing transaction and, for a payable, marks it settled.',
    arguments: [
      {
        listen: [EVENT],
        valued: true,
        parameter: 'id',
        description: 'Global id of the fixed bill or the payable whose payment is reported.',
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
    if (!this.payload.kind) throw new Error('The payment request carries no kind.');
    try {
      await new FinanceSettlementStateTransitionHandler(this.payload.kind, this.payload.id).execute();
    } catch (error) {
      if (error instanceof FinanceCancelledError) return;
      eventBus.publish('presentation.exception.listener.raised', SOURCE, { message: failureMessage(error) });
    }
  }
}
