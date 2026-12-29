import type { ProcessStatePort, StateEvaluatorPort, StateTransitionHandlerPort } from '@/ontobdc/shared/domain/model/worker';

/** Base contract of the states of finance_installment. */
export type FinanceInstallmentProcessStatePort = ProcessStatePort;

/** Says which state a run of finance_installment is already in. */
export type FinanceInstallmentStateEvaluatorPort = StateEvaluatorPort<FinanceInstallmentProcessStatePort>;

export interface FinanceInstallmentStateTransitionHandlerPort extends StateTransitionHandlerPort<FinanceInstallmentProcessStatePort> {
  /** Walks the statechart to a final state. */
  execute(): Promise<FinanceInstallmentProcessStatePort>;
}
