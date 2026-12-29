import { amountOfText, currencies, writtenAmount } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-money';
import { unitsOf } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-ledger';
import { PAYMENT_METHODS, type PaymentMethod } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';
import { todayAsDate } from '@/addon/org.ontobdc.finance/ddock/adapter/finance-read';
import { getLocale, translate, type MessageKey } from '@/ontobdc/shared/plugin/i18n';

export type AccountChoice = { id: string; name: string; currency: string };
export type CostCenterChoice = { id: string; name: string };

export type SettlementAnswer = {
  amount: string;
  /** Whether the payment closes the entry (`full`) or leaves the rest of it open (`partial`). */
  settlement: 'partial' | 'full';
  /** What was left to pay when the person answered. */
  remaining: number;
  /** The month (`yyyy-mm`) a fixed bill is paid for; none for any other entry. */
  referenceMonth: string | null;
  settledAt: string;
  account: string;
  paymentMethod: PaymentMethod;
};

export type InstallmentAnswer = {
  title: string;
  amount: string;
  /** Whether the amount is the one of the whole purchase or of each installment. */
  amountIs: 'total' | 'each';
  currency: string;
  dueDate: string;
  count: string;
  paymentMethod: PaymentMethod;
  account: string;
  costCenter: string;
};

const field = (label: string, input: HTMLElement): HTMLElement => {
  const wrap = document.createElement('label');
  wrap.className = 'finance-dialog-field';
  const caption = document.createElement('span');
  caption.textContent = label;
  wrap.append(caption, input);
  return wrap;
};

const textInput = (value: string, type: string): HTMLInputElement => {
  const input = document.createElement('input');
  input.type = type;
  input.className = 'entity-editor';
  input.value = value;
  return input;
};

const selectOf = (options: Array<{ value: string; label: string }>, value: string): HTMLSelectElement => {
  const select = document.createElement('select');
  select.className = 'entity-editor';
  for (const option of options) {
    const node = document.createElement('option');
    node.value = option.value;
    node.textContent = option.label;
    select.append(node);
  }
  select.value = value;
  return select;
};

const methodOptions = (): Array<{ value: string; label: string }> =>
  PAYMENT_METHODS.map((method) => ({ value: method, label: translate(`finance.method.${method}` as MessageKey) }));

/**
 * Asks the person to confirm the amount, the date, the account and the payment method of a settlement.
 * Answers null when they cancel.
 */
export function settlementDialog(options: {
  title: string;
  /** The name of the entry being paid. */
  name: string;
  confirmLabel: string;
  /** What is left to pay of the entry, or of a month of a fixed bill; null for a month already paid. */
  remainingOf: (month: string | null) => number | null;
  currency: string;
  account: string;
  paymentMethod: string;
  accounts: AccountChoice[];
  /** The month of a fixed bill the dialog opens with; none when the entry is not a fixed bill. */
  referenceMonth: string | null;
}): Promise<SettlementAnswer | null> {
  if (options.accounts.length === 0) throw new Error(translate('finance.error.noAccount'));
  if (options.account && !options.accounts.some((choice) => choice.id === options.account)) {
    throw new Error(`The container has no account ${options.account}.`);
  }
  if (!options.paymentMethod) throw new Error('The settlement dialog has no payment method.');
  if (!PAYMENT_METHODS.includes(options.paymentMethod as PaymentMethod)) {
    throw new Error(`The settlement dialog has an unknown payment method: ${options.paymentMethod}.`);
  }
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog finance-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const first = options.remainingOf(options.referenceMonth);
    const amount = textInput(first === null ? '' : writtenAmount(String(first), getLocale()), 'text');
    const date = textInput(todayAsDate(), 'date');
    const month = options.referenceMonth === null ? null : textInput(options.referenceMonth, 'month');
    // Asked only when less than what is left is being paid: the rest stays open, or is forgiven.
    const rest = selectOf(
      [
        { value: '', label: translate('finance.field.chooseRest') },
        { value: 'partial', label: translate('finance.field.rest.open') },
        { value: 'full', label: translate('finance.field.rest.discount') },
      ],
      '',
    );
    const restField = field(translate('finance.field.rest'), rest);
    const remaining = (): number | null => options.remainingOf(month ? month.value.trim() : null);
    const showRest = (): void => {
      const left = remaining();
      let paid: number | null = null;
      try {
        paid = Number(amountOfText(amount.value, options.currency, getLocale()));
      } catch {
        // Not an amount yet, while it is being typed: the submit tells what is wrong with it.
        paid = null;
      }
      restField.hidden = left === null || paid === null || unitsOf(paid, options.currency) >= unitsOf(left, options.currency);
    };
    let typed = false;
    amount.addEventListener('input', () => {
      typed = true;
      amount.setCustomValidity('');
      showRest();
    });
    month?.addEventListener('input', () => {
      amount.setCustomValidity('');
      const left = remaining();
      if (!typed && left !== null) amount.value = writtenAmount(String(left), getLocale());
      showRest();
    });
    showRest();
    const accountChoices = [
      ...(options.account ? [] : [{ value: '', label: translate('finance.field.chooseAccount') }]),
      ...options.accounts.map((choice) => ({ value: choice.id, label: choice.name })),
    ];
    const account = selectOf(accountChoices, options.account);
    const method = selectOf(methodOptions(), options.paymentMethod);
    const actions = document.createElement('div');
    actions.className = 'confirm-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'confirm-dialog-cancel';
    cancel.textContent = translate('confirm.cancel');
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.className = 'confirm-dialog-confirm';
    confirm.textContent = options.confirmLabel;
    actions.append(cancel, confirm);
    form.append(
      heading,
      field(translate('finance.field.amount'), amount),
      restField,
      field(translate('finance.field.settledAt'), date),
      ...(month ? [field(translate('finance.field.referenceMonth'), month)] : []),
      field(translate('finance.field.account'), account),
      field(translate('finance.field.paymentMethod'), method),
      actions,
    );
    dialog.append(form);

    let answer: SettlementAnswer | null = null;
    form.addEventListener('submit', (event) => {
      let paid = amount.value.trim();
      const settledAt = date.value.trim();
      const chosenAccount = account.value.trim();
      const chosenMethod = method.value.trim();
      const referenceMonth = month ? month.value.trim() : null;
      if (!paid || !settledAt || !chosenAccount || !chosenMethod || referenceMonth === '') {
        event.preventDefault();
        return;
      }
      if (!PAYMENT_METHODS.includes(chosenMethod as PaymentMethod)) {
        event.preventDefault();
        return;
      }
      try {
        paid = amountOfText(paid, options.currency, getLocale());
      } catch (error) {
        event.preventDefault();
        amount.setCustomValidity(error instanceof Error ? error.message : String(error));
        amount.reportValidity();
        return;
      }
      const left = remaining();
      if (left === null) {
        event.preventDefault();
        amount.setCustomValidity(translate('finance.error.monthPaid', { name: options.name, month: referenceMonth ?? '' }));
        amount.reportValidity();
        return;
      }
      const closes = unitsOf(Number(paid), options.currency) >= unitsOf(left, options.currency);
      showRest();
      const settlement = closes ? 'full' : rest.value;
      if (settlement !== 'partial' && settlement !== 'full') {
        event.preventDefault();
        return;
      }
      answer = { amount: paid, settlement, remaining: left, referenceMonth, settledAt, account: chosenAccount, paymentMethod: chosenMethod as PaymentMethod };
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
    amount.focus();
  });
}

/** Asks for the installment purchase. Answers null when the person cancels. */
export function installmentDialog(options: {
  accounts: AccountChoice[];
  costCenters: CostCenterChoice[];
}): Promise<InstallmentAnswer | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog finance-dialog';
    dialog.setAttribute('aria-label', translate('finance.installment.title'));
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = translate('finance.installment.title');
    const title = textInput('', 'text');
    const amount = textInput('', 'text');
    const currency = selectOf(
      [{ value: '', label: translate('finance.field.chooseCurrency') }, ...currencies().map((code) => ({ value: code, label: code }))],
      '',
    );
    amount.addEventListener('input', () => amount.setCustomValidity(''));
    currency.addEventListener('change', () => amount.setCustomValidity(''));
    const dueDate = textInput(todayAsDate(), 'date');
    const amountIs = selectOf(
      [
        { value: '', label: translate('finance.field.chooseAmountIs') },
        { value: 'total', label: translate('finance.field.amountIs.total') },
        { value: 'each', label: translate('finance.field.amountIs.each') },
      ],
      '',
    );
    const count = textInput('', 'number');
    count.min = '2';
    const method = selectOf(methodOptions(), PAYMENT_METHODS[0]);
    // Only the accounts of the chosen currency can be picked.
    const accountOptions = (code: string): Array<{ value: string; label: string }> => [
      { value: '', label: translate('finance.field.none') },
      ...options.accounts.filter((choice) => choice.currency === code).map((choice) => ({ value: choice.id, label: choice.name })),
    ];
    const account = selectOf(accountOptions(''), '');
    currency.addEventListener('change', () => account.replaceChildren(...selectOf(accountOptions(currency.value), '').children));
    const costCenter = selectOf(
      [{ value: '', label: translate('finance.costCenter.default') }, ...options.costCenters.map((choice) => ({ value: choice.id, label: choice.name }))],
      '',
    );
    const actions = document.createElement('div');
    actions.className = 'confirm-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'confirm-dialog-cancel';
    cancel.textContent = translate('confirm.cancel');
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.className = 'confirm-dialog-confirm';
    confirm.textContent = translate('finance.installment.confirm');
    actions.append(cancel, confirm);
    form.append(
      heading,
      field(translate('finance.field.title'), title),
      field(translate('finance.field.amount'), amount),
      field(translate('finance.field.amountIs'), amountIs),
      field(translate('finance.field.currency'), currency),
      field(translate('finance.field.dueDate'), dueDate),
      field(translate('finance.field.installments'), count),
      field(translate('finance.field.paymentMethod'), method),
      field(translate('finance.field.account'), account),
      field(translate('finance.field.costCenter'), costCenter),
      actions,
    );
    dialog.append(form);

    let answer: InstallmentAnswer | null = null;
    form.addEventListener('submit', (event) => {
      const values = {
        title: title.value.trim(),
        amount: amount.value.trim(),
        amountIs: amountIs.value,
        currency: currency.value.trim(),
        dueDate: dueDate.value.trim(),
        count: count.value.trim(),
        paymentMethod: method.value.trim(),
        account: account.value.trim(),
        costCenter: costCenter.value.trim(),
      };
      if (!values.title || !values.amount || !values.amountIs || !values.currency || !values.dueDate || !values.count || !values.paymentMethod) {
        event.preventDefault();
        return;
      }
      if (!PAYMENT_METHODS.includes(values.paymentMethod as PaymentMethod)) {
        event.preventDefault();
        return;
      }
      try {
        values.amount = amountOfText(values.amount, values.currency, getLocale());
      } catch (error) {
        event.preventDefault();
        amount.setCustomValidity(error instanceof Error ? error.message : String(error));
        amount.reportValidity();
        return;
      }
      answer = { ...values, amountIs: values.amountIs as 'total' | 'each', paymentMethod: values.paymentMethod as PaymentMethod };
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
    title.focus();
  });
}

/** Asks the person to confirm the reversal of a transaction, and on which date the money went back. Answers null when they cancel. */
export function reversalDialog(options: { title: string; detail: string }): Promise<{ settledAt: string } | null> {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog finance-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const detail = document.createElement('p');
    detail.textContent = options.detail;
    const date = textInput(todayAsDate(), 'date');
    const actions = document.createElement('div');
    actions.className = 'confirm-dialog-actions';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'confirm-dialog-cancel';
    cancel.textContent = translate('confirm.cancel');
    const confirm = document.createElement('button');
    confirm.type = 'submit';
    confirm.className = 'confirm-dialog-confirm';
    confirm.textContent = translate('finance.reversal.confirm');
    actions.append(cancel, confirm);
    form.append(heading, detail, field(translate('finance.field.reversedAt'), date), actions);
    dialog.append(form);

    let answer: { settledAt: string } | null = null;
    form.addEventListener('submit', (event) => {
      if (!date.value.trim()) {
        event.preventDefault();
        return;
      }
      answer = { settledAt: date.value.trim() };
    });
    cancel.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
  });
}
