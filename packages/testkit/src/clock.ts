import { checkSchema, UtcTimestampSchema, type UtcTimestamp } from '@gaudi/contracts';

export interface Clock {
  now(): UtcTimestamp;
}

export class FixedClock implements Clock {
  #current: UtcTimestamp;

  constructor(start: Date | UtcTimestamp) {
    const timestamp = (start instanceof Date ? start.toISOString() : start) as UtcTimestamp;
    if (!checkSchema(UtcTimestampSchema, timestamp)) {
      throw new TypeError(`Invalid UTC timestamp for FixedClock: ${timestamp}`);
    }
    this.#current = timestamp;
  }

  now(): UtcTimestamp {
    return this.#current;
  }

  advanceBy(milliseconds: number): UtcTimestamp {
    if (!Number.isSafeInteger(milliseconds)) {
      throw new RangeError('FixedClock advances must be safe integer milliseconds');
    }
    const next = new Date(Date.parse(this.#current) + milliseconds).toISOString();
    if (!checkSchema(UtcTimestampSchema, next)) {
      throw new RangeError('FixedClock advance produced an invalid UTC timestamp');
    }
    this.#current = next as UtcTimestamp;
    return this.#current;
  }
}
