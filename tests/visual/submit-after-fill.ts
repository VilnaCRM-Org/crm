import type { Locator } from '@playwright/test';

// Firefox opens its login autocomplete popup under a filled email or password field, on top of
// the submit button. The popup opens on its own time: when it comes up between the move and the
// press of a click, it takes the press, the page gets no click and the form is never sent
// (issue #336). Leaving the field first ends the autocomplete session, so no popup opens then.
export default async function submitAfterFill(lastField: Locator, submit: Locator): Promise<void> {
  await lastField.blur();
  await submit.click();
}
