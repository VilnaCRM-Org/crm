import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';

import AvatarImage from '@/modules/user/features/settings/components/avatar-image';
import { buildAvatarUrl } from '@tests/builders';
import { getPhoto, queryPhoto } from '@tests/unit/utils/avatar-photo';

describe('AvatarImage', () => {
  it('renders the photo as a decorative, round, cover-fitted image', () => {
    const src = buildAvatarUrl();
    render(<AvatarImage src={src} fallback="ОП" />);

    expect(getPhoto()).toHaveAttribute('src', src);
    expect(getPhoto()).toHaveAttribute('alt', '');
    expect(getPhoto()).toHaveStyle({ objectFit: 'cover', borderRadius: '50%', width: '100%' });
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    expect(screen.queryByText('ОП')).not.toBeInTheDocument();
  });

  it('renders the fallback without a source', () => {
    render(<AvatarImage src={null} fallback="ОП" />);

    expect(queryPhoto()).not.toBeInTheDocument();
    expect(screen.getByText('ОП')).toBeInTheDocument();
  });

  it('falls back once the photo fails, tries a new source, and keeps the failed one down', () => {
    const first = buildAvatarUrl();
    const second = buildAvatarUrl();
    const { rerender } = render(<AvatarImage src={first} fallback="ОП" />);

    fireEvent.error(getPhoto());
    expect(queryPhoto()).not.toBeInTheDocument();
    expect(screen.getByText('ОП')).toBeInTheDocument();

    rerender(<AvatarImage src={second} fallback="ОП" />);
    expect(getPhoto()).toHaveAttribute('src', second);

    rerender(<AvatarImage src={first} fallback="ОП" />);
    expect(queryPhoto()).not.toBeInTheDocument();
  });
});
