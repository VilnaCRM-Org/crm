import TileFocusHandler from '@/modules/user/features/settings/utils/tile-focus-handler';

const addButton = (): HTMLButtonElement => {
  const button = document.createElement('button');
  document.body.append(button);
  return button;
};

describe('TileFocusHandler', () => {
  afterEach(() => {
    jest.restoreAllMocks();
    window.dispatchEvent(new FocusEvent('blur'));
    document.body.replaceChildren();
  });

  it('hands the focus of a replaced control to its successor, once', () => {
    const handler = new TileFocusHandler();
    const first = addButton();
    const detach = handler.attach(first);
    first.focus();

    detach();
    first.remove();
    const second = addButton();
    handler.attach(second);
    handler.restore();
    expect(second).toHaveFocus();
    expect(handler.controlRef.current).toBe(second);

    second.blur();
    handler.restore();
    expect(document.body).toHaveFocus();
  });

  it('takes no focus the replaced control did not hold', () => {
    const handler = new TileFocusHandler();
    const detach = handler.attach(addButton());
    const elsewhere = addButton();
    elsewhere.focus();

    detach();
    handler.attach(addButton());
    handler.restore();

    expect(elsewhere).toHaveFocus();
  });

  it('takes no focus before any control was replaced', () => {
    const handler = new TileFocusHandler();
    handler.attach(addButton());
    const elsewhere = addButton();
    elsewhere.focus();

    handler.restore();

    expect(elsewhere).toHaveFocus();
  });

  it('focuses its control when the tile is activated', () => {
    const handler = new TileFocusHandler();
    const control = addButton();
    handler.attach(control);

    handler.hold();

    expect(control).toHaveFocus();
  });

  it('hands focus that fell to the page during an activation to the successor', () => {
    const handler = new TileFocusHandler();
    const first = addButton();
    const detach = handler.attach(first);
    handler.hold();
    first.blur();

    detach();
    first.remove();
    const second = addButton();
    handler.attach(second);
    handler.restore();

    expect(second).toHaveFocus();
  });

  it('takes no focus that fell to the page without an activation', () => {
    const handler = new TileFocusHandler();
    const detach = handler.attach(addButton());

    detach();
    const second = addButton();
    handler.attach(second);
    handler.restore();

    expect(document.body).toHaveFocus();
  });

  it('forgets the activation once the tile has settled', () => {
    const handler = new TileFocusHandler();
    const first = addButton();
    handler.attach(first);
    handler.hold();
    handler.restore();
    first.blur();

    handler.attach(addButton())();
    const third = addButton();
    handler.attach(third);
    handler.restore();

    expect(document.body).toHaveFocus();
  });

  it('takes no focus the user moved elsewhere during an activation', () => {
    const handler = new TileFocusHandler();
    const detach = handler.attach(addButton());
    handler.hold();
    const elsewhere = addButton();
    elsewhere.focus();

    detach();
    handler.attach(addButton());
    handler.restore();

    expect(elsewhere).toHaveFocus();
  });

  it('restores nothing when no control is attached', () => {
    const handler = new TileFocusHandler();
    handler.attach(document.body as HTMLButtonElement)();
    handler.attach(null);

    expect(() => handler.restore()).not.toThrow();
    expect(() => handler.hold()).not.toThrow();
  });

  describe('once the window regains focus', () => {
    const handedOver = (handler = new TileFocusHandler()): HTMLButtonElement => {
      const first = addButton();
      const detach = handler.attach(first);
      first.focus();
      detach();
      first.remove();
      const second = addButton();
      handler.attach(second);
      handler.restore();
      return second;
    };

    beforeEach(() => jest.useFakeTimers());

    afterEach(() => jest.useRealTimers());

    const windowEvent = (type: 'focus' | 'blur'): void => {
      window.dispatchEvent(new FocusEvent(type));
      jest.runOnlyPendingTimers();
    };

    it('reclaims after the browser has restored its own focus, not during the event', () => {
      const successor = handedOver();

      window.dispatchEvent(new FocusEvent('focus'));
      expect(successor).toHaveFocus();
      successor.blur();
      jest.runOnlyPendingTimers();

      expect(successor).toHaveFocus();
    });

    it('gives the successor back the focus that fell to the page', () => {
      const successor = handedOver();
      successor.blur();

      windowEvent('focus');

      expect(successor).toHaveFocus();
    });

    it('takes no focus the user moved elsewhere', () => {
      const successor = handedOver();
      const elsewhere = addButton();
      elsewhere.focus();

      windowEvent('focus');

      expect(elsewhere).toHaveFocus();
      expect(successor).not.toHaveFocus();
    });

    it('reclaims nothing once the tile has gone', () => {
      const handler = new TileFocusHandler();
      handedOver(handler).blur();
      handler.attach(null);

      expect(() => windowEvent('focus')).not.toThrow();
      expect(document.body).toHaveFocus();
    });

    it('reclaims the focus only on the first return', () => {
      const successor = handedOver();
      successor.blur();
      windowEvent('focus');
      successor.blur();

      windowEvent('focus');

      expect(document.body).toHaveFocus();
    });

    it('stops watching once the window loses focus first', () => {
      const successor = handedOver();
      successor.blur();
      windowEvent('blur');

      expect(document.body).toHaveFocus();

      windowEvent('focus');

      expect(document.body).toHaveFocus();
    });

    it('reclaims nothing once released', () => {
      const handler = new TileFocusHandler();
      const successor = handedOver(handler);
      successor.blur();

      handler.release();
      windowEvent('focus');

      expect(document.body).toHaveFocus();
    });

    it('leaves no window listener behind once released', () => {
      const added = jest.spyOn(window, 'addEventListener');
      const removed = jest.spyOn(window, 'removeEventListener');
      const handler = new TileFocusHandler();
      handedOver(handler);

      handler.release();

      expect(removed.mock.calls).toEqual(added.mock.calls);
      expect(removed).toHaveBeenCalledTimes(2);
    });

    it('releases nothing when no hand-over is pending', () => {
      const removed = jest.spyOn(window, 'removeEventListener');
      const handler = new TileFocusHandler();

      expect(() => handler.release()).not.toThrow();
      expect(removed.mock.calls).toEqual([
        ['focus', expect.any(Function)],
        ['blur', expect.any(Function)],
      ]);
    });

    it.each(['focus', 'blur'] as const)('leaves no window listener behind after a %s', (type) => {
      const added = jest.spyOn(window, 'addEventListener');
      const removed = jest.spyOn(window, 'removeEventListener');
      handedOver();

      windowEvent(type);

      expect(added.mock.calls).toEqual([
        ['focus', expect.any(Function)],
        ['blur', expect.any(Function)],
      ]);
      expect(removed.mock.calls).toEqual(added.mock.calls);
    });
  });
});
