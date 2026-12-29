import type { EntityGroup, EntityItem } from '@/ontobdc/shared/domain/model/entity';
import {
  ACCOUNT_ENTITY_TYPE,
  COST_CENTER_ENTITY_TYPE,
  FIXED_BILL_ENTITY_TYPE,
  PAYABLE_ENTITY_TYPE,
  RECEIVABLE_ENTITY_TYPE,
  TRANSACTION_ENTITY_TYPE,
  isDirection,
  isEntryStatus,
  isPaymentMethod,
  type Direction,
  type EntryStatus,
  type PaymentMethod,
} from '@/addon/org.ontobdc.finance/ddock/adapter/finance-format';

export const titleOf = (item: EntityItem): string => item.name || item.id;

/** The first value of a field, or an empty string when the field is absent or empty. */
export const optionalValue = (item: EntityItem, name: string): string =>
  item.fields.find((field) => field.name === name)?.values[0]?.trim() ?? '';

/** The first value of a required field. A missing or empty value is an error. */
export const requiredValue = (item: EntityItem, name: string): string => {
  const value = optionalValue(item, name);
  if (!value) throw new Error(`The entity ${titleOf(item)} (${item.id}) has no ${name}.`);
  return value;
};

export const requiredNumber = (item: EntityItem, name: string): number => {
  const raw = requiredValue(item, name);
  if (!/^-?\d+(\.\d+)?$/.test(raw)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not a number: ${raw}.`);
  return Number(raw);
};

/** The amount of an entry or of a transaction: a number greater than zero, whose sign the direction or the kind of entry gives. */
export const requiredAmount = (item: EntityItem): number => {
  const value = requiredNumber(item, 'amount');
  if (!(value > 0)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an amount that is not greater than zero: ${value}.`);
  return value;
};

export const requiredCurrency = (item: EntityItem): string => {
  const value = requiredValue(item, 'currency');
  if (!/^[A-Z]{3}$/.test(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a currency that is not an ISO 4217 code: ${value}.`);
  return value;
};

export const requiredDate = (item: EntityItem, name: string): string => {
  const value = requiredValue(item, name);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a ${name} that is not yyyy-mm-dd: ${value}.`);
  return value;
};

export const requiredDueDay = (item: EntityItem): number => {
  const value = requiredNumber(item, 'due_day');
  if (!Number.isInteger(value) || value < 1 || value > 31) throw new Error(`The entity ${titleOf(item)} (${item.id}) has a due_day that is not from 1 to 31: ${value}.`);
  return value;
};

/** Whether a payment closed its entry (`full`) or left the rest of it open (`partial`). */
export const requiredSettlement = (item: EntityItem): 'partial' | 'full' => {
  const value = requiredValue(item, 'settlement');
  if (value !== 'partial' && value !== 'full') throw new Error(`The entity ${titleOf(item)} (${item.id}) has a settlement that is not partial or full: ${value}.`);
  return value;
};

export const requiredStatus = (item: EntityItem): EntryStatus => {
  const value = requiredValue(item, 'status');
  if (!isEntryStatus(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown status: ${value}.`);
  return value;
};

export const requiredPaymentMethod = (item: EntityItem): PaymentMethod => {
  const value = requiredValue(item, 'payment_method');
  if (!isPaymentMethod(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown payment method: ${value}.`);
  return value;
};

export const requiredDirection = (item: EntityItem): Direction => {
  const value = requiredValue(item, 'direction');
  if (!isDirection(value)) throw new Error(`The entity ${titleOf(item)} (${item.id}) has an unknown direction: ${value}.`);
  return value;
};

export const itemsOf = (datasets: EntityGroup[], entityType: string): EntityItem[] =>
  datasets.filter((dataset) => dataset.entityTypes.includes(entityType)).flatMap((dataset) => dataset.items);

export const datasetOf = (datasets: EntityGroup[], entityType: string): EntityGroup | undefined =>
  datasets.find((dataset) => dataset.entityTypes.includes(entityType));

export const accountsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, ACCOUNT_ENTITY_TYPE);
export const costCentersOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, COST_CENTER_ENTITY_TYPE);
export const fixedBillsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, FIXED_BILL_ENTITY_TYPE);
export const payablesOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, PAYABLE_ENTITY_TYPE);
export const receivablesOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, RECEIVABLE_ENTITY_TYPE);
export const transactionsOf = (datasets: EntityGroup[]): EntityItem[] => itemsOf(datasets, TRANSACTION_ENTITY_TYPE);

export const locate = (datasets: EntityGroup[], id: string): { dataset: EntityGroup; item: EntityItem } => {
  for (const dataset of datasets) {
    const item = dataset.items.find((candidate) => candidate.id === id);
    if (item) return { dataset, item };
  }
  throw new Error(`The container has no entity ${id}.`);
};

/** Today as `yyyy-mm-dd` in the local calendar. */
export const todayAsDate = (): string => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
};

/** The date `months` months after `iso`, keeping the day when the month has it. */
export const addMonths = (iso: string, months: number): string => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) throw new Error(`The date ${iso} is not yyyy-mm-dd.`);
  if (!Number.isInteger(months)) throw new Error(`The month offset ${months} is not an integer.`);
  const year = Number(iso.slice(0, 4));
  const month = Number(iso.slice(5, 7));
  const day = Number(iso.slice(8, 10));
  const cursor = new Date(Date.UTC(year, month - 1 + months, 1));
  const last = new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth() + 1, 0)).getUTCDate();
  const kept = Math.min(day, last);
  return `${cursor.getUTCFullYear()}-${String(cursor.getUTCMonth() + 1).padStart(2, '0')}-${String(kept).padStart(2, '0')}`;
};

export const formatMoney = (amount: number, currency: string, locale: string): string => {
  if (!currency) throw new Error('A money amount has no currency.');
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount);
};
