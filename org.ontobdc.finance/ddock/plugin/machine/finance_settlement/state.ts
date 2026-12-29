import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { FinanceSettlementProcessStatePort } from './port';

/** Records the payment of a fixed bill or a payable, or the receipt of a receivable. */
export class FinanceSettlementProcessState extends ProcessStateAdapter implements FinanceSettlementProcessStatePort {
  static readonly UNDEFINED = new FinanceSettlementProcessState('__undefined__');
  static readonly SETTLEMENT_CONFIRMED = new FinanceSettlementProcessState('__settlement_confirmed__');
  static readonly TRANSACTION_RECORDED = new FinanceSettlementProcessState('__transaction_recorded__');
  static readonly ENTRY_SETTLED = new FinanceSettlementProcessState('__entry_settled__');

  static getState(state: string): FinanceSettlementProcessState {
    return ProcessStateAdapter.named([
      FinanceSettlementProcessState.UNDEFINED,
      FinanceSettlementProcessState.SETTLEMENT_CONFIRMED,
      FinanceSettlementProcessState.TRANSACTION_RECORDED,
      FinanceSettlementProcessState.ENTRY_SETTLED,
    ], state);
  }
}
