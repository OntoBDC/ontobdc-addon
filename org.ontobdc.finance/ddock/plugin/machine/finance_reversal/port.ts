import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of finance_reversal. */
export type FinanceReversalProcessStatePort = ProcessStatePort;

/** Says which state a run of finance_reversal is already in. */
export type FinanceReversalStateEvaluatorPort = StateEvaluatorPort<FinanceReversalProcessStatePort>;

export interface FinanceReversalStateTransitionHandlerPort extends StateTransitionHandlerPort<FinanceReversalProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<FinanceReversalProcessStatePort>;
}
