import type { CapabilityContext, CapabilityMetadata } from '@/ontobdc/shared/domain/model/capability';
import { installmentDialog } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-dialog';
import { FinanceCancelledError } from '@/addon/org.ontobdc.finance/ddock/domain/exception/finance-cancelled';
import { splitAmount } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-money';
import { accountsOf, addMonths, costCentersOf, requiredCurrency, titleOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { EntityRepository } from '@/ontobdc/shared/adapter/entity-repository';

/** Asks for the purchase and works out its installments. */
export class InstallmentPlannedCapability {
  static readonly METADATA: CapabilityMetadata = {
    id: 'org.ontobdc.finance.plugin.capability.transformation.target.installment_planned',
    description: 'Ask the person for the installment purchase.',
  };

  async execute(context: CapabilityContext): Promise<void> {
    const datasets = EntityRepository.getInstance().all();
    const answer = await installmentDialog({
      accounts: accountsOf(datasets).map((account) => ({ id: account.id, name: titleOf(account), currency: requiredCurrency(account) })),
      costCenters: costCentersOf(datasets).map((center) => ({ id: center.id, name: titleOf(center) })),
    });
    if (!answer) throw new FinanceCancelledError();

    const count = Number(answer.count);
    if (!Number.isInteger(count) || count < 2) throw new Error(`The installment count ${answer.count} is not an integer of 2 or more.`);
    const amounts = answer.amountIs === 'total' ? splitAmount(answer.amount, count, answer.currency) : Array<string>(count).fill(answer.amount);
    const group = crypto.randomUUID();
    const installments = amounts.map((amount, index) => {
      const values: Record<string, string> = {
        title: `${answer.title} ${index + 1}/${count}`,
        amount,
        currency: answer.currency,
        due_date: addMonths(answer.dueDate, index),
        payable_kind: 'installment',
        status: 'pending',
        payment_method: answer.paymentMethod,
        installment_number: String(index + 1),
        installment_total: String(count),
        installment_group: group,
      };
      if (answer.account) values.account = answer.account;
      if (answer.costCenter) values.cost_center = answer.costCenter;
      return values;
    });
    context.etl.write('finance_installment', context.requestId, context.state, { phase: 'done', entity: { group }, result: { installments } });
  }
}
