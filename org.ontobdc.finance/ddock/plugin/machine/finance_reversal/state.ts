import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { FinanceReversalProcessStatePort } from './port';

/** Reverses a transaction and opens again what it had settled. */
export class FinanceReversalProcessState extends ProcessStateAdapter implements FinanceReversalProcessStatePort {
  static readonly UNDEFINED = new FinanceReversalProcessState('__undefined__');
  static readonly REVERSAL_CONFIRMED = new FinanceReversalProcessState('__reversal_confirmed__');
  static readonly REVERSAL_RECORDED = new FinanceReversalProcessState('__reversal_recorded__');
  static readonly ENTRY_REOPENED = new FinanceReversalProcessState('__entry_reopened__');

  static getState(state: string): FinanceReversalProcessState {
    return ProcessStateAdapter.named([
      FinanceReversalProcessState.UNDEFINED,
      FinanceReversalProcessState.REVERSAL_CONFIRMED,
      FinanceReversalProcessState.REVERSAL_RECORDED,
      FinanceReversalProcessState.ENTRY_REOPENED,
    ], state);
  }
}
