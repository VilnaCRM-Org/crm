import { faker } from '@faker-js/faker';

export interface BroadcastEventJson {
  readonly id: string;
  readonly type: string;
  readonly occurredAt: string;
  readonly data: unknown;
}

export interface BroadcastResultJson {
  readonly data: {
    readonly events: {
      readonly id: string;
      readonly type: string;
      readonly data: unknown;
    };
  };
}

export interface BroadcastResultOverrides {
  readonly position?: string;
  readonly type?: string;
  readonly envelope?: unknown;
}

export interface BroadcastErrorJson {
  readonly data: null;
  readonly errors: readonly unknown[];
}

export interface BroadcastValidationErrorOverrides {
  readonly propertyPath?: string;
  readonly code?: string;
  readonly message?: string;
}

export interface BroadcastDocumentErrorOverrides {
  readonly message?: string;
}

const SAFE_HEADROOM = 1_000;

export const buildBroadcastEvent = (
  overrides: Partial<BroadcastEventJson> = {}
): BroadcastEventJson => ({
  id: faker.string.uuid(),
  type: 'crm.broadcast',
  occurredAt: '2026-11-23T12:00:00Z',
  data: { code: 'new_version' },
  ...overrides,
});

export const buildBroadcastPosition = (): string =>
  faker.number.int({ min: 0, max: Number.MAX_SAFE_INTEGER - SAFE_HEADROOM }).toString();

export const buildBroadcastResult = (
  overrides: BroadcastResultOverrides = {}
): BroadcastResultJson => ({
  data: {
    events: {
      id: overrides.position ?? buildBroadcastPosition(),
      type: overrides.type ?? 'crm.broadcast',
      data: 'envelope' in overrides ? overrides.envelope : buildBroadcastEvent(),
    },
  },
});

export const buildBroadcastReplay = (
  cursor: string,
  envelope: unknown = buildBroadcastEvent()
): BroadcastResultJson => {
  const position = /^\d+$/u.test(cursor)
    ? Number(cursor) + faker.number.int({ min: 1, max: SAFE_HEADROOM })
    : Number.NaN;
  if (!Number.isSafeInteger(position)) {
    throw new Error(`A replay needs a safe integer cursor with room above it, got ${cursor}`);
  }

  return buildBroadcastResult({ position: String(position), envelope });
};

export const buildBroadcastValidationError = (
  overrides: BroadcastValidationErrorOverrides = {}
): BroadcastErrorJson => ({
  data: null,
  errors: [
    {
      message: faker.lorem.sentence(),
      locations: [{ line: 1, column: 1 }],
      path: ['events'],
      extensions: {
        code: 'VALIDATION_FAILED',
        violations: [
          {
            propertyPath: overrides.propertyPath ?? 'lastEventId',
            message: overrides.message ?? faker.lorem.sentence(),
            code: overrides.code ?? 'format',
          },
        ],
      },
    },
  ],
});

export const buildBroadcastDocumentError = (
  overrides: BroadcastDocumentErrorOverrides = {}
): BroadcastErrorJson => ({
  data: null,
  errors: [
    {
      message: overrides.message ?? faker.lorem.sentence(),
      locations: [{ line: 1, column: 1 }],
    },
  ],
});

export type BroadcastStreamBlock =
  | { readonly event: 'next'; readonly id?: string; readonly data: unknown }
  | { readonly event: 'complete'; readonly id?: string; readonly data?: unknown };

const blockText = (block: BroadcastStreamBlock): string => {
  if (block.event === 'complete') return 'event: complete\ndata:\n\n';
  const id = block.id === undefined ? '' : `id: ${block.id}\n`;

  return `event: next\n${id}data: ${JSON.stringify(block.data)}\n\n`;
};

export const buildBroadcastStreamBody = (blocks: readonly BroadcastStreamBlock[]): string =>
  `:\n\n${blocks.map(blockText).join('')}`;
