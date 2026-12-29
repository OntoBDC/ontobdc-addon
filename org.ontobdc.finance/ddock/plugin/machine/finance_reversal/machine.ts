import source from './standard_finance_reversal.yaml?raw';
import { StateEvaluatorAdapter } from '@/ontobdc/shared/adapter/state-evaluator';
import { StateTransitionHandlerAdapter } from '@/ontobdc/shared/adapter/state-transition-handler';
import { convertStatechart } from '@/ontobdc/shared/adapter/statechart-converter';
import { exclusively } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-lock';
import type { FinanceReversalStateEvaluatorPort, FinanceReversalStateTransitionHandlerPort } from './port';
import { FinanceReversalProcessState } from './state';

/** Discover the capabilities of the module without executing them yet. */
const capabilityImports = import.meta.glob<Record<string, unknown>>('../../capability/transformation/*.ts');

class FinanceReversalStateEvaluatorAdapter extends StateEvaluatorAdapter<FinanceReversalProcessState> implements FinanceReversalStateEvaluatorPort {}

/** Drives finance_reversal. */
export class FinanceReversalStateTransitionHandler extends StateTransitionHandlerAdapter<FinanceReversalProcessState> implements FinanceReversalStateTransitionHandlerPort {
  static readonly NAME = 'finance_reversal';
  static readonly CAPABILITY_ID_PREFIX = 'org.ontobdc.finance.plugin.capability.transformation.target.';
  static readonly STATE_CONTEXT_NAME = 'FinanceReversalProcessStatePort';
  static readonly FINAL_STATE = FinanceReversalProcessState.ENTRY_REOPENED;

  constructor(private readonly id: string) {
    super({
      name: FinanceReversalStateTransitionHandler.NAME,
      capabilityIdPrefix: FinanceReversalStateTransitionHandler.CAPABILITY_ID_PREFIX,
      stateContextName: FinanceReversalStateTransitionHandler.STATE_CONTEXT_NAME,
      statechart: convertStatechart(source),
      states: FinanceReversalProcessState,
      capabilities: capabilityImports,
      evaluator: FinanceReversalStateEvaluatorAdapter,
    }, { id });
  }

  execute(): Promise<FinanceReversalProcessState> {
    return exclusively(FinanceReversalStateTransitionHandler.NAME, this.id, () => this.run(() => this.currentState));
  }
}
