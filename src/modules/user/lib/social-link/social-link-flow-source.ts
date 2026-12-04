import type { SocialLinkWindow } from '../../types/social-link/social-link-callback';

const FLOW_KEY = 'crm.socialLink.flow';
const LINK_FLOW = 'link';

class SocialLinkFlowSource {
  public mark(popup: SocialLinkWindow): boolean {
    try {
      popup.sessionStorage.setItem(FLOW_KEY, LINK_FLOW);
      return true;
    } catch {
      return false;
    }
  }

  public isLinkFlow(): boolean {
    try {
      return window.sessionStorage.getItem(FLOW_KEY) === LINK_FLOW;
    } catch {
      return false;
    }
  }

  public clear(): boolean {
    try {
      window.sessionStorage.removeItem(FLOW_KEY);
      return true;
    } catch {
      return false;
    }
  }
}

const socialLinkFlowSource = new SocialLinkFlowSource();

export default socialLinkFlowSource;
