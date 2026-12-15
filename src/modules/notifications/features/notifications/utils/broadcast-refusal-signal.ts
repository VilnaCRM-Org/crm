import type { BroadcastRefusal } from '../types/broadcast-subscription';

export default class BroadcastRefusalSignal extends Error {
  constructor(public readonly refusal: BroadcastRefusal) {
    super(
      ['Notification subscription refused:', refusal.code, refusal.propertyPath, refusal.violation]
        .filter((part) => part !== undefined)
        .join(' ')
    );
    this.name = 'BroadcastRefusalSignal';
  }
}
