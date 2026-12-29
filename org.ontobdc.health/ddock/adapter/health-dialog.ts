import { todayAsDate } from '@/addon/org.ontobdc.health/ddock/adapter/health-read';
import { translate } from '@/ontobdc/shared/plugin/i18n';

export type ConfirmAnswer = true;

export type ExamPerformedAnswer = { performedDate: string };

export type ExamReportAnswer = { findings: string; conclusion: string };

export type EncounterAnswer = { chiefComplaint: string };

const field = (label: string, input: HTMLElement): HTMLElement => {
  const wrap = document.createElement('label');
  wrap.className = 'health-dialog-field';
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

const textArea = (value: string): HTMLTextAreaElement => {
  const input = document.createElement('textarea');
  input.className = 'entity-editor';
  input.value = value;
  return input;
};

const actionsOf = (confirmLabel: string): { actions: HTMLElement; cancel: HTMLButtonElement; confirm: HTMLButtonElement } => {
  const actions = document.createElement('div');
  actions.className = 'confirm-dialog-actions';
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.className = 'confirm-dialog-cancel';
  cancel.textContent = translate('confirm.cancel');
  const confirm = document.createElement('button');
  confirm.type = 'submit';
  confirm.className = 'confirm-dialog-confirm';
  confirm.textContent = confirmLabel;
  actions.append(cancel, confirm);
  return { actions, cancel, confirm };
};

/** Asks the person to confirm an action. Answers null when they cancel. */
export function confirmActionDialog(options: { title: string; confirmLabel: string; message: string }): Promise<ConfirmAnswer | null> {
  if (!options.title) throw new Error('The confirmation dialog has no title.');
  if (!options.confirmLabel) throw new Error('The confirmation dialog has no confirm label.');
  if (!options.message) throw new Error('The confirmation dialog has no message.');
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog health-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const message = document.createElement('p');
    message.textContent = options.message;
    const { actions, cancel } = actionsOf(options.confirmLabel);
    form.append(heading, message, actions);
    dialog.append(form);

    let answer: ConfirmAnswer | null = null;
    form.addEventListener('submit', () => { answer = true; });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Asks for the date an exam was performed. Answers null when the person cancels. */
export function examPerformedDialog(options: { title: string; confirmLabel: string }): Promise<ExamPerformedAnswer | null> {
  if (!options.title) throw new Error('The performed-exam dialog has no title.');
  if (!options.confirmLabel) throw new Error('The performed-exam dialog has no confirm label.');
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog health-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const date = textInput(todayAsDate(), 'date');
    const { actions, cancel } = actionsOf(options.confirmLabel);
    form.append(heading, field(translate('health.field.performedDate'), date), actions);
    dialog.append(form);

    let answer: ExamPerformedAnswer | null = null;
    form.addEventListener('submit', (event) => {
      const performedDate = date.value.trim();
      if (!performedDate) {
        event.preventDefault();
        return;
      }
      answer = { performedDate };
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
    date.focus();
  });
}

/** Asks for the findings and the conclusion of an exam report. Answers null when the person cancels. */
export function examReportDialog(options: {
  title: string;
  confirmLabel: string;
  findings: string;
  conclusion: string;
}): Promise<ExamReportAnswer | null> {
  if (!options.title) throw new Error('The exam-report dialog has no title.');
  if (!options.confirmLabel) throw new Error('The exam-report dialog has no confirm label.');
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog health-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const findings = textArea(options.findings);
    const conclusion = textArea(options.conclusion);
    const { actions, cancel } = actionsOf(options.confirmLabel);
    form.append(
      heading,
      field(translate('health.field.findings'), findings),
      field(translate('health.field.conclusion'), conclusion),
      actions,
    );
    dialog.append(form);

    let answer: ExamReportAnswer | null = null;
    form.addEventListener('submit', (event) => {
      const findingsValue = findings.value.trim();
      const conclusionValue = conclusion.value.trim();
      if (!findingsValue || !conclusionValue) {
        event.preventDefault();
        return;
      }
      answer = { findings: findingsValue, conclusion: conclusionValue };
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
    findings.focus();
  });
}

/** Asks for the chief complaint of a clinical record opened from an appointment. Answers null when the person cancels. */
export function encounterDialog(options: { title: string; confirmLabel: string }): Promise<EncounterAnswer | null> {
  if (!options.title) throw new Error('The encounter dialog has no title.');
  if (!options.confirmLabel) throw new Error('The encounter dialog has no confirm label.');
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'confirm-dialog health-dialog';
    dialog.setAttribute('aria-label', options.title);
    const form = document.createElement('form');
    form.method = 'dialog';
    const heading = document.createElement('h2');
    heading.textContent = options.title;
    const complaint = textArea('');
    const { actions, cancel } = actionsOf(options.confirmLabel);
    form.append(heading, field(translate('health.field.chiefComplaint'), complaint), actions);
    dialog.append(form);

    let answer: EncounterAnswer | null = null;
    form.addEventListener('submit', (event) => {
      const chiefComplaint = complaint.value.trim();
      if (!chiefComplaint) {
        event.preventDefault();
        return;
      }
      answer = { chiefComplaint };
    });
    dialog.addEventListener('close', () => {
      dialog.remove();
      resolve(answer);
    });
    cancel.addEventListener('click', () => dialog.close());
    document.body.append(dialog);
    dialog.showModal();
    complaint.focus();
  });
}
