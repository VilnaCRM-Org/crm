import { injectable } from 'tsyringe';

import type {
  FieldViolation,
  FieldViolationSet,
} from '@/modules/user/types/user-service/user-service-failure';

const TAKEN_CODE = 'EMAIL_ALREADY_REGISTERED';

@injectable()
export default class FieldViolationParser {
  public parse(extensions: unknown): FieldViolationSet {
    const { violations } = Object(extensions) as { violations?: unknown };
    const entries: readonly unknown[] = Array.isArray(violations) ? violations : [];
    const items: FieldViolation[] = [];
    for (const entry of entries) {
      const violation = this.violationOf(entry);
      if (violation) items.push(violation);
    }
    return { items, complete: items.length === entries.length };
  }

  private violationOf(entry: unknown): FieldViolation | null {
    const { path, code } = Object(entry) as { path?: unknown; code?: unknown };
    if (typeof path !== 'string') return null;
    return { path, reason: code === TAKEN_CODE ? 'taken' : 'other' };
  }
}
