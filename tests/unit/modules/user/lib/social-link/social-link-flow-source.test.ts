import type FlowSource from '@/modules/user/lib/social-link/social-link-flow-source';
import loadIsolated from '@tests/unit/utils/isolated-module';

const FLOW_KEY = 'crm.socialLink.flow';

describe('socialLinkFlowSource', () => {
  let socialLinkFlowSource: typeof FlowSource;

  beforeEach(async () => {
    socialLinkFlowSource = await loadIsolated(
      async () => (await import('@/modules/user/lib/social-link/social-link-flow-source')).default
    );
  });

  afterEach(() => {
    window.sessionStorage.clear();
    jest.restoreAllMocks();
  });

  it('marks the popup storage as a link flow', () => {
    const setItem = jest.fn();

    expect(socialLinkFlowSource.mark({ ...popupShape(), sessionStorage: { setItem } })).toBe(true);
    expect(setItem.mock.calls).toEqual([[FLOW_KEY, 'link']]);
  });

  it('reports a popup whose storage refuses the mark', () => {
    const setItem = jest.fn(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(socialLinkFlowSource.mark({ ...popupShape(), sessionStorage: { setItem } })).toBe(false);
  });

  it('reads the mark only when it names the link flow', () => {
    expect(socialLinkFlowSource.isLinkFlow()).toBe(false);

    window.sessionStorage.setItem(FLOW_KEY, 'sign-in');
    expect(socialLinkFlowSource.isLinkFlow()).toBe(false);

    window.sessionStorage.setItem(FLOW_KEY, 'link');
    expect(socialLinkFlowSource.isLinkFlow()).toBe(true);
  });

  it('clears the mark', () => {
    window.sessionStorage.setItem(FLOW_KEY, 'link');

    expect(socialLinkFlowSource.clear()).toBe(true);
    expect(window.sessionStorage.getItem(FLOW_KEY)).toBeNull();
  });

  it('treats unavailable storage as no link flow and never throws', () => {
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(socialLinkFlowSource.isLinkFlow()).toBe(false);
    expect(socialLinkFlowSource.clear()).toBe(false);
  });
});

function popupShape(): { closed: boolean; location: { replace: jest.Mock }; close: jest.Mock } {
  return { closed: false, location: { replace: jest.fn() }, close: jest.fn() };
}
