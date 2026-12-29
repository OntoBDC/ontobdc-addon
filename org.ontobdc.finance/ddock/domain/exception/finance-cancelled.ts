/** The person gave up, by closing the question without answering: nothing was changed. */
export class FinanceCancelledError extends Error {
  constructor() {
    super('The person gave up.');
    this.name = 'FinanceCancelledError';
  }
}
