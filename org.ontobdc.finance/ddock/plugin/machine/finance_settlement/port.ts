import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of finance_settlement. */
export type FinanceSettlementProcessStatePort = ProcessStatePort;

/** Says which state a run of finance_settlement is already in. */
export type FinanceSettlementStateEvaluatorPort = StateEvaluatorPort<FinanceSettlementProcessStatePort>;

export interface FinanceSettlementStateTransitionHandlerPort extends StateTransitionHandlerPort<FinanceSettlementProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<FinanceSettlementProcessStatePort>;
}
