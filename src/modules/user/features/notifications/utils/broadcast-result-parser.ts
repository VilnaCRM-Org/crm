import type { BroadcastEventReader } from '../types/broadcast-event';
import type {
  BroadcastRefusal,
  BroadcastResult,
  BroadcastResultReader,
} from '../types/broadcast-subscription';

const DOCUMENT_ERROR = 'document_error';

const TOKEN = /^[\w.-]{1,64}$/u;

export default class BroadcastResultParser implements BroadcastResultReader {
  constructor(private readonly events: BroadcastEventReader) {}

  public parse(text: string): BroadcastResult {
    try {
      return this.resultOf(JSON.parse(text));
    } catch {
      return { event: null };
    }
  }

  private resultOf(value: unknown): BroadcastResult {
    const { data, errors = [] }: Record<string, unknown> = Object(value);
    const { events }: Record<string, unknown> = Object(data);
    if (!Array.isArray(errors)) return { event: null };
    if (errors.length > 0 && (events === undefined || events === null)) {
      return { refusal: this.refusalOf(errors[0]), event: null };
    }
    return { event: this.events.parse(Object(events).data) };
  }

  private refusalOf(error: unknown): BroadcastRefusal {
    const { code, violations }: Record<string, unknown> = Object(Object(error).extensions);
    const first: Record<string, unknown> = Object(Object(violations)[0]);

    return {
      code: this.token(code) ?? DOCUMENT_ERROR,
      propertyPath: this.token(first.propertyPath),
      violation: this.token(first.code),
    };
  }

  private token(value: unknown): string | undefined {
    return typeof value === 'string' && TOKEN.test(value) ? value : undefined;
  }
}
