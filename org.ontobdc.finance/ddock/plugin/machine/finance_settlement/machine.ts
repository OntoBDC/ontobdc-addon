import source from './standard_finance_settlement.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { exclusively } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-lock';
import type { FinanceSettlementStateEvaluatorPort, FinanceSettlementStateTransitionHandlerPort } from './port';
import { FinanceSettlementProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class FinanceSettlementStateEvaluatorAdapter extends StateEvaluatorAdapter<FinanceSettlementProcessState> implements FinanceSettlementStateEvaluatorPort {}

/** Drives finance_settlement. */
export class FinanceSettlementStateTransitionHandler extends StateTransitionHandlerAdapter<FinanceSettlementProcessState> implements FinanceSettlementStateTransitionHandlerPort {
  static readonly NAME = 'finance_settlement';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.finance.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'FinanceSettlementProcessStatePort';
  static readonly FINAL_STATE = FinanceSettlementProcessState.ENTRY_SETTLED;

  constructor(kind: 'fixed_bill' | 'payable' | 'receivable', private readonly id: string) {
    super({
      name: FinanceSettlementStateTransitionHandler.NAME,
      capabilityIdPrefix: FinanceSettlementStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: FinanceSettlementStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: FinanceSettlementProcessState,
      capabilities: capabilityImports,
      evaluator: FinanceSettlementStateEvaluatorAdapter,
    }, { kind, id });
  }

  execute(): Promise<FinanceSettlementProcessState> {
    return exclusively(FinanceSettlementStateTransitionHandler.NAME, this.id, () => this.run(() => this.currentState));
  }
}
