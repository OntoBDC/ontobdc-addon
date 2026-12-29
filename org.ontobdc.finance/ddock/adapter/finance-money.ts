import { translate } from '@/ontobdc/shared/plugin/i18n';

const separators = (locale: string): { group: string; decimal: string } => {
  const parts = new Intl.NumberFormat(locale).formatToParts(1234567.5);
  const group = parts.find((part) => part.type === 'group')?.value;
  const decimal = parts.find((part) => part.type === 'decimal')?.value;
  if (!group || !decimal) throw new Error(`The locale ${locale} has no thousands or decimal separator.`);
  return { group, decimal };
};

const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The ISO 4217 codes a person may choose from. */
export const currencies = (): string[] => Intl.supportedValuesOf('currency');

/** A stored amount (`1000.5`) as the person writes it in the locale (`1000,5`). */
export const writtenAmount = (amount: string, locale: string): string => amount.replace('.', separators(locale).decimal);

/**
 * The amount a person wrote in the locale, as it is stored: digits and a point for the decimals. The thousands may be separated,
 * in groups of three, and there are at most the decimals the currency has, so that `1.000` in Brazil is a thousand and never one.
 * An amount that is not written this way, or is not greater than zero, is an error.
 */
export function amountOfText(text: string, currency: string, locale: string): string {
  const { group, decimal } = separators(locale);
  const digits = new Intl.NumberFormat(locale, { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const fraction = digits === 0 ? '' : `(${escaped(decimal)}\\d{1,${digits}})?`;
  const written = text.trim();
  if (!new RegExp(`^(\\d+|\\d{1,3}(${escaped(group)}\\d{3})+)${fraction}$`).test(written)) {
    throw new Error(translate('finance.error.amount', { value: written, example: new Intl.NumberFormat(locale, { minimumFractionDigits: digits }).format(1234.5) }));
  }
  const amount = written.split(group).join('').replace(decimal, '.');
  if (!(Number(amount) > 0)) throw new Error(translate('finance.error.amountPositive'));
  return amount;
}

/**
 * The amount of each of `count` installments of a total, as stored. What does not divide in the smallest unit of the currency goes to the
 * first installment, so that they add up to the total.
 */
export function splitAmount(total: string, count: number, currency: string): string[] {
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ?? 0;
  const unit = 10 ** digits;
  const units = Math.round(Number(total) * unit);
  const each = Math.floor(units / count);
  if (each < 1) throw new Error(translate('finance.error.amountPositive'));
  return Array.from({ length: count }, (_, index) => ((index === 0 ? units - each * (count - 1) : each) / unit).toFixed(digits));
}
