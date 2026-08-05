import type { GaudiId } from '@gaudi/contracts';

const PREFIX_PATTERN = /^[a-z][a-z0-9]{1,31}$/;

export interface IdGenerator {
  next(prefix?: string): GaudiId;
}

export class SequenceIdGenerator implements IdGenerator {
  #nextValue: number;
  readonly #defaultPrefix: string;

  constructor(defaultPrefix = 'tst', startAt = 1) {
    this.#assertPrefix(defaultPrefix);
    if (!Number.isSafeInteger(startAt) || startAt < 1) {
      throw new RangeError('SequenceIdGenerator startAt must be a positive safe integer');
    }
    this.#defaultPrefix = defaultPrefix;
    this.#nextValue = startAt;
  }

  next(prefix = this.#defaultPrefix): GaudiId {
    this.#assertPrefix(prefix);
    const sequence = this.#nextValue.toString().padStart(8, '0');
    if (sequence.length > 128) {
      throw new RangeError('SequenceIdGenerator exhausted its supported ID width');
    }
    this.#nextValue += 1;
    return `${prefix}_${sequence}` as GaudiId;
  }

  #assertPrefix(prefix: string): void {
    if (!PREFIX_PATTERN.test(prefix)) {
      throw new TypeError(`Invalid GAUDI ID prefix: ${prefix}`);
    }
  }
}
