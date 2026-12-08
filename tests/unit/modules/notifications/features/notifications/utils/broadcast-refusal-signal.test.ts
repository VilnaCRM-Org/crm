import { faker } from '@faker-js/faker';

import Signal from '@/modules/notifications/features/notifications/utils/broadcast-refusal-signal';

describe('BroadcastRefusalSignal', () => {
  it('is an Error named for the class, holds the refusal and joins its three parts', () => {
    const refusal = {
      code: 'VALIDATION_FAILED',
      propertyPath: 'lastEventId',
      violation: 'format',
    };

    const signal = new Signal(refusal);

    expect(signal).toBeInstanceOf(Error);
    expect(signal.name).toBe('BroadcastRefusalSignal');
    expect(signal.refusal).toBe(refusal);
    expect(signal.message).toBe(
      'Notification subscription refused: VALIDATION_FAILED lastEventId format'
    );
  });

  it('ends the message at the code when there is no property path or violation', () => {
    const signal = new Signal({
      code: 'document_error',
      propertyPath: undefined,
      violation: undefined,
    });

    expect(signal.message).toBe('Notification subscription refused: document_error');
  });

  it('joins a code and a violation with single spaces when there is no property path', () => {
    const signal = new Signal({
      code: 'VALIDATION_FAILED',
      propertyPath: undefined,
      violation: 'format',
    });

    expect(signal.message).toBe('Notification subscription refused: VALIDATION_FAILED format');
  });

  it('keeps a property path when there is no violation', () => {
    const propertyPath = faker.lorem.word();
    const signal = new Signal({
      code: 'VALIDATION_FAILED',
      propertyPath,
      violation: undefined,
    });

    expect(signal.message).toBe(
      `Notification subscription refused: VALIDATION_FAILED ${propertyPath}`
    );
  });
});
