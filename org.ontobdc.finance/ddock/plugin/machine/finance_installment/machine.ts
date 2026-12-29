import source from './standard_finance_installment.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { exclusively } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-lock';
import type { FinanceInstallmentStateEvaluatorPort, FinanceInstallmentStateTransitionHandlerPort } from './port';
import { FinanceInstallmentProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class FinanceInstallmentStateEvaluatorAdapter extends StateEvaluatorAdapter<FinanceInstallmentProcessState> implements FinanceInstallmentStateEvaluatorPort {}

/** Drives finance_installment. */
export class FinanceInstallmentStateTransitionHandler extends StateTransitionHandlerAdapter<FinanceInstallmentProcessState> implements FinanceInstallmentStateTransitionHandlerPort {
  static readonly NAME = 'finance_installment';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.finance.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'FinanceInstallmentProcessStatePort';
  static readonly FINAL_STATE = FinanceInstallmentProcessState.INSTALLMENTS_RECORDED;

  constructor() {
    super({
      name: FinanceInstallmentStateTransitionHandler.NAME,
      capabilityIdPrefix: FinanceInstallmentStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: FinanceInstallmentStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: FinanceInstallmentProcessState,
      capabilities: capabilityImports,
      evaluator: FinanceInstallmentStateEvaluatorAdapter,
    }, {});
  }

  execute(): Promise<FinanceInstallmentProcessState> {
    return exclusively(FinanceInstallmentStateTransitionHandler.NAME, 'purchase', () => this.run(() => this.currentState));
  }
}
