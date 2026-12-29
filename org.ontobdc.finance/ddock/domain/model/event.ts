/**
 * The events of the Finance addon and the data each one carries. The addon adds
 * them to the event map of the application (`AppEventMap`) from here, so the core
 * does not know the addon: it only needs this file to be part of the build.
 */
export type FinanceEvents = {
  /** The person asked to report the payment of a fixed bill or a payable. */
  'presentation.finance.payment.requested': { kind: 'fixed_bill' | 'payable'; id: string };
  /** The person asked to report the receipt of a receivable. */
  'presentation.finance.receipt.requested': { id: string };
  /** The person asked to reverse a transaction. */
  'presentation.finance.reversal.requested': { id: string };
  /** The person asked to create an installment purchase. */
  'presentation.finance.installment.requested': Record<string, never>;
};

declare module '@/ontobdc/shared/domain/model/event' {
  // eslint-disable-next-line @typescript-eslint/no-empty-object-type
  interface AppEventMap extends FinanceEvents {}
}
