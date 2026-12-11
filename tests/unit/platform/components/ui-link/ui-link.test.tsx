import type { LinkProps } from '@mui/material/Link';
import { render } from '@testing-library/react';
import type { JSX } from 'react';

import UILink from '@vilnacrm/platform-module/ui/ui-link';

const linkMock = jest.fn((props: LinkProps) => <a data-testid="mui-link">{props.children}</a>);

jest.mock('@/platform/components/ui-link/theme', () => ({
  __esModule: true,
  default: {},
}));

jest.mock('@mui/material/Link', () => ({
  __esModule: true,
  default: (props: LinkProps): JSX.Element => linkMock(props),
}));

describe('UILink', () => {
  beforeEach(() => {
    linkMock.mockClear();
  });

  it('forwards standard Link props to the MUI Link component', () => {
    const handleClick = jest.fn();

    render(
      <UILink
        href="/docs"
        id="docs-link"
        className="custom-link"
        tabIndex={0}
        color="secondary"
        variant="body2"
        onClick={handleClick}
      >
        Documentation
      </UILink>
    );

    expect(linkMock).toHaveBeenCalledTimes(1);

    const [linkProps] = linkMock.mock.calls[0] as [LinkProps];

    expect(linkProps).toEqual(
      expect.objectContaining({
        href: '/docs',
        id: 'docs-link',
        className: 'custom-link',
        tabIndex: 0,
        color: 'secondary',
        variant: 'body2',
        onClick: handleClick,
      })
    );
  });
});
