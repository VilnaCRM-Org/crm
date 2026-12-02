import '@testing-library/jest-dom';
import { fireEvent, render, screen } from '@testing-library/react';
import type { JSX } from 'react';

import useTileFocus from '@/modules/user/features/settings/hooks/use-tile-focus';

function Probe({ linked }: { linked: boolean }): JSX.Element {
  const focus = useTileFocus(linked);
  const { controlRef, attach } = focus;
  const name = linked ? 'unlink' : 'link';

  return (
    <>
      <button key={name} type="button" ref={attach} onClick={() => focus.hold()}>
        {name}
      </button>
      <button type="button">elsewhere</button>
      <output>{controlRef.current?.textContent}</output>
    </>
  );
}

describe('useTileFocus', () => {
  it('leaves the focus alone on mount', () => {
    render(<Probe linked={false} />);

    expect(document.body).toHaveFocus();
  });

  it.each([
    ['linked', false, 'unlink'],
    ['unlinked', true, 'link'],
  ])('moves the focus to the new control once the tile is %s', (_name, linked, next) => {
    const { rerender } = render(<Probe linked={linked} />);
    screen.getByRole('button', { name: linked ? 'unlink' : 'link' }).focus();

    rerender(<Probe linked={!linked} />);

    expect(screen.getByRole('button', { name: next })).toHaveFocus();
  });

  it('gives the new control the focus that fell to the page while the tile settled', () => {
    const { rerender } = render(<Probe linked={false} />);
    const link = screen.getByRole('button', { name: 'link' });
    fireEvent.click(link);
    expect(link).toHaveFocus();
    link.blur();

    rerender(<Probe linked />);

    expect(screen.getByRole('button', { name: 'unlink' })).toHaveFocus();
  });

  it('never takes the focus from another element, nor later', () => {
    const { rerender } = render(<Probe linked={false} />);
    screen.getByRole('button', { name: 'link' }).focus();
    rerender(<Probe linked />);
    screen.getByRole('button', { name: 'elsewhere' }).focus();

    rerender(<Probe linked={false} />);

    expect(screen.getByRole('button', { name: 'elsewhere' })).toHaveFocus();
  });

  it('stops watching the window once the card unmounts', () => {
    const added = jest.spyOn(window, 'addEventListener');
    const removed = jest.spyOn(window, 'removeEventListener');
    const { rerender, unmount } = render(<Probe linked={false} />);
    screen.getByRole('button', { name: 'link' }).focus();
    rerender(<Probe linked />);
    const watches = added.mock.calls.filter(([type]) => type === 'focus' || type === 'blur');
    expect(watches).toHaveLength(2);
    removed.mockClear();

    unmount();

    expect(removed.mock.calls).toEqual(expect.arrayContaining(watches));
    added.mockRestore();
    removed.mockRestore();
  });

  it('exposes the live control', () => {
    const { rerender } = render(<Probe linked={false} />);
    rerender(<Probe linked />);
    rerender(<Probe linked />);

    expect(screen.getByRole('status')).toHaveTextContent('unlink');
  });
});
