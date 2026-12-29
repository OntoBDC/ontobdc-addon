/** The entity types of the groups of the Finance panel. */
const TYPE_BASE = 'http://datacenter.app.br/ontology/domain/finance/taxonomy/type.ttl#';
export const ACCOUNT_ENTITY_TYPE = `${TYPE_BASE}Account`;
export const COST_CENTER_ENTITY_TYPE = `${TYPE_BASE}CostCenter`;
export const FIXED_BILL_ENTITY_TYPE = `${TYPE_BASE}FixedBill`;
export const PAYABLE_ENTITY_TYPE = `${TYPE_BASE}Payable`;
export const RECEIVABLE_ENTITY_TYPE = `${TYPE_BASE}Receivable`;
export const TRANSACTION_ENTITY_TYPE = `${TYPE_BASE}Transaction`;

/** The identifiers the ontobdc commands take for those types. */
export const ACCOUNT_IDENTIFIER = 'account';
export const COST_CENTER_IDENTIFIER = 'cost_center';
export const FIXED_BILL_IDENTIFIER = 'fixed_bill';
export const PAYABLE_IDENTIFIER = 'payable';
export const RECEIVABLE_IDENTIFIER = 'receivable';
export const TRANSACTION_IDENTIFIER = 'transaction';

export const PAYMENT_METHODS = ['pix', 'credit_card', 'debit_card', 'boleto', 'bank_transfer', 'cash'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const ENTRY_STATUSES = ['pending', 'settled', 'overdue', 'canceled'] as const;
export type EntryStatus = (typeof ENTRY_STATUSES)[number];

export const DIRECTIONS = ['in', 'out'] as const;
export type Direction = (typeof DIRECTIONS)[number];

export const isPaymentMethod = (value: string): value is PaymentMethod =>
  (PAYMENT_METHODS as readonly string[]).includes(value);

export const isEntryStatus = (value: string): value is EntryStatus =>
  (ENTRY_STATUSES as readonly string[]).includes(value);

export const isDirection = (value: string): value is Direction =>
  (DIRECTIONS as readonly string[]).includes(value);
