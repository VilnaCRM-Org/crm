import { v4 as uuidv4 } from 'uuid';

const STORAGE_KEY = 'crm.flags.targetingKey';

// The relay needs a stable key to put a session into the same rollout group on every page. It is
// random and lives in sessionStorage only, so it says nothing about the user and ends with the tab.
class FlagTargetingKeySource {
  public key(): string {
    try {
      const stored = window.sessionStorage.getItem(STORAGE_KEY);
      if (stored) return stored;

      const created = uuidv4();
      window.sessionStorage.setItem(STORAGE_KEY, created);
      return created;
    } catch {
      // Storage is unavailable (private mode, quota): the key then lives as long as the document.
      return uuidv4();
    }
  }
}

const flagTargetingKeySource = new FlagTargetingKeySource();

export default flagTargetingKeySource;
