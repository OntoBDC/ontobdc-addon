import { ProcessStateAdapter } from '@/ontobdc/shared/adapter/process-state';
import type { FinanceInstallmentProcessStatePort } from './port';

/** Creates the payables of an installment purchase. */
export class FinanceInstallmentProcessState extends ProcessStateAdapter implements FinanceInstallmentProcessStatePort {
  static readonly UNDEFINED = new FinanceInstallmentProcessState('__undefined__');
  static readonly INSTALLMENT_PLANNED = new FinanceInstallmentProcessState('__installment_planned__');
  static readonly INSTALLMENTS_RECORDED = new FinanceInstallmentProcessState('__installments_recorded__');

  static getState(state: string): FinanceInstallmentProcessState {
    return ProcessStateAdapter.named([
      FinanceInstallmentProcessState.UNDEFINED,
      FinanceInstallmentProcessState.INSTALLMENT_PLANNED,
      FinanceInstallmentProcessState.INSTALLMENTS_RECORDED,
    ], state);
  }
}
