import '@testing-library/jest-dom';
import { useTheme } from '@mui/material/styles';
import { render, type RenderResult, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type JSX, Suspense, useCallback } from 'react';

import ShellSlotFactory from '@/routes/shell-slot-factory';
import type { ShellSlotLayout, ShellSlotProps } from '@vilnacrm/platform-module/routes';
import { paletteColors } from '@vilnacrm/platform-module/ui/theme/colors';

const chunkFailure = (): Error =>
  Object.assign(new Error('Loading chunk user-menu failed.'), { name: 'ChunkLoadError' });

function LoadedSlot({ signOut, onChunkFailure, onAvatar }: ShellSlotProps): JSX.Element {
  const failInner = useCallback(
    () => onChunkFailure('app-shell:current-user', 'inner'),
    [onChunkFailure]
  );
  const publish = useCallback(() => onAvatar('avatar copy'), [onAvatar]);

  return (
    <>
      <button type="button" onClick={signOut}>
        sign out
      </button>
      <button type="button" onClick={failInner}>
        fail inner
      </button>
      <button type="button" onClick={publish}>
        publish avatar
      </button>
    </>
  );
}

const mount = (
  Slot: ReturnType<ShellSlotFactory['create']>,
  signOut = jest.fn(),
  onAvatar = jest.fn(),
  layout: ShellSlotLayout = 'desktop'
): RenderResult =>
  render(
    <div role="group" aria-label="slot">
      <Suspense fallback={<p>pending</p>}>
        <Slot layout={layout} signOut={signOut} onAvatar={onAvatar} />
      </Suspense>
    </div>
  );

function ThemedSlot(): JSX.Element {
  return <p>{useTheme().palette.primary.main}</p>;
}

describe('ShellSlotFactory', () => {
  it('gives the loaded slot the CRM theme from the theme chunk', async () => {
    const Slot = new ShellSlotFactory(jest.fn()).create(
      () => Promise.resolve({ default: ThemedSlot }),
      'app-shell:user-menu'
    );

    mount(Slot);

    expect(await screen.findByText(paletteColors.primary.main)).toBeInTheDocument();
  });

  it('renders the loaded slot with the outlet sign-out and the failure handler bound', async () => {
    const report = jest.fn();
    const signOut = jest.fn();
    const Slot = new ShellSlotFactory(report).create(
      () => Promise.resolve({ default: LoadedSlot }),
      'app-shell:user-menu'
    );
    mount(Slot, signOut);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'sign out' }));
    await user.click(screen.getByRole('button', { name: 'fail inner' }));

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledTimes(1);
    expect(report).toHaveBeenCalledWith('app-shell:current-user', 'inner');
  });

  it('hands the loaded slot the host avatar callback unchanged', async () => {
    const onAvatar = jest.fn();
    const Slot = new ShellSlotFactory(jest.fn()).create(
      () => Promise.resolve({ default: LoadedSlot }),
      'app-shell:user-menu'
    );
    mount(Slot, jest.fn(), onAvatar);

    await userEvent.setup().click(await screen.findByRole('button', { name: 'publish avatar' }));

    expect(onAvatar).toHaveBeenCalledTimes(1);
    expect(onAvatar).toHaveBeenCalledWith('avatar copy');
  });

  it('publishes no avatar from the empty slot a twice-failed chunk leaves', async () => {
    const report = jest.fn();
    const onAvatar = jest.fn();
    const Slot = new ShellSlotFactory(report).create(
      () => Promise.reject(chunkFailure()),
      'app-shell:user-menu'
    );
    mount(Slot, jest.fn(), onAvatar);

    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));

    expect(onAvatar).not.toHaveBeenCalled();
  });

  it('holds an aria-hidden placeholder of its own while the chunk is pending', () => {
    const report = jest.fn();
    const Slot = new ShellSlotFactory(report).create(
      () => new Promise(() => undefined),
      'app-shell:user-menu'
    );

    mount(Slot);
    const slot = screen.getByRole('group', { name: 'slot' });

    expect(screen.queryByText('pending')).not.toBeInTheDocument();
    expect(slot).toHaveTextContent(/^$/u);
    expect(slot.innerHTML).toBe('<span aria-hidden="true"></span>');
    expect(report).not.toHaveBeenCalled();
  });

  it('re-imports a chunk failure once and then renders the slot', async () => {
    const report = jest.fn();
    const load = jest
      .fn()
      .mockRejectedValueOnce(chunkFailure())
      .mockResolvedValueOnce({ default: LoadedSlot });
    const Slot = new ShellSlotFactory(report).create(load, 'app-shell:user-menu');

    mount(Slot);

    expect(await screen.findByRole('button', { name: 'sign out' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
    expect(report).not.toHaveBeenCalled();
  });

  it('renders an empty slot and reports user-menu once when the chunk fails twice', async () => {
    const report = jest.fn();
    const failure = chunkFailure();
    const load = jest.fn().mockRejectedValue(failure);
    const Slot = new ShellSlotFactory(report).create(load, 'app-shell:user-menu');

    mount(Slot);

    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith('app-shell:user-menu', failure);
    expect(load).toHaveBeenCalledTimes(2);
    await waitFor(() => expect(screen.getByRole('group', { name: 'slot' })).toBeEmptyDOMElement());
  });

  it('loads the slot again when a host mounts after the chunk failed twice', async () => {
    const report = jest.fn();
    const load = jest
      .fn()
      .mockRejectedValueOnce(chunkFailure())
      .mockRejectedValueOnce(chunkFailure())
      .mockResolvedValueOnce({ default: LoadedSlot });
    const Slot = new ShellSlotFactory(report).create(load, 'app-shell:user-menu');
    const { unmount } = mount(Slot);
    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    unmount();

    mount(Slot);

    expect(await screen.findByRole('button', { name: 'sign out' })).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(3);
    expect(report).toHaveBeenCalledTimes(1);
  });

  it('keeps one load per host across its re-renders', async () => {
    const load = jest.fn().mockResolvedValue({ default: LoadedSlot });
    const Slot = new ShellSlotFactory(jest.fn()).create(load, 'app-shell:user-menu');
    const view = render(<Slot layout="desktop" signOut={jest.fn()} onAvatar={jest.fn()} />);
    await screen.findByRole('button', { name: 'sign out' });
    const button = screen.getByRole('button', { name: 'sign out' });

    view.rerender(<Slot layout="desktop" signOut={jest.fn()} onAvatar={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'sign out' })).toBe(button);
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reports a non-chunk failure at once, without a second import', async () => {
    const report = jest.fn();
    const failure = new Error('boom');
    const load = jest.fn().mockRejectedValue(failure);
    const Slot = new ShellSlotFactory(report).create(load, 'app-shell:user-menu');

    mount(Slot);

    await waitFor(() => expect(report).toHaveBeenCalledWith('app-shell:user-menu', failure));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reports a twice-failed chunk with the source it was created for', async () => {
    const report = jest.fn();
    const failure = chunkFailure();
    const Slot = new ShellSlotFactory(report).create(
      () => Promise.reject(failure),
      'app-shell:notifications'
    );

    mount(Slot);

    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith('app-shell:notifications', failure);
    expect(report).not.toHaveBeenCalledWith('app-shell:user-menu', failure);
  });

  it.each(['mobile', 'tablet', 'desktop'] as const)(
    'passes the host %s layout through to the loaded slot',
    async (layout) => {
      function LayoutSlot(props: ShellSlotProps): JSX.Element {
        return <p>layout:{props.layout}</p>;
      }
      const Slot = new ShellSlotFactory(jest.fn()).create(
        () => Promise.resolve({ default: LayoutSlot }),
        'app-shell:notifications'
      );

      mount(Slot, jest.fn(), jest.fn(), layout);

      expect(await screen.findByText(`layout:${layout}`)).toBeInTheDocument();
    }
  );
});

describe('ShellSlotFactory.banner', () => {
  function LoadedBanner(): JSX.Element {
    return <p>banner copy {useTheme().palette.primary.main}</p>;
  }

  const mountBanner = (Banner: ReturnType<ShellSlotFactory['banner']>): RenderResult =>
    render(
      <div role="group" aria-label="banner">
        <Suspense fallback={<p>pending</p>}>
          <Banner />
        </Suspense>
      </div>
    );

  it('renders the loaded banner inside the CRM theme', async () => {
    const report = jest.fn();
    const Banner = new ShellSlotFactory(report).banner(() =>
      Promise.resolve({ default: LoadedBanner })
    );

    mountBanner(Banner);

    expect(
      await screen.findByText(`banner copy ${paletteColors.primary.main}`)
    ).toBeInTheDocument();
    expect(report).not.toHaveBeenCalled();
  });

  it('holds an aria-hidden placeholder of its own while the banner chunk is pending', () => {
    const Banner = new ShellSlotFactory(jest.fn()).banner(() => new Promise(() => undefined));

    mountBanner(Banner);

    expect(screen.queryByText('pending')).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'banner' }).innerHTML).toBe(
      '<span aria-hidden="true"></span>'
    );
  });

  it('renders nothing and reports app-shell:banner once when the chunk fails twice', async () => {
    const report = jest.fn();
    const failure = chunkFailure();
    const load = jest.fn().mockRejectedValue(failure);
    const Banner = new ShellSlotFactory(report).banner(load);

    mountBanner(Banner);

    await waitFor(() => expect(report).toHaveBeenCalledTimes(1));
    expect(report).toHaveBeenCalledWith('app-shell:banner', failure);
    expect(load).toHaveBeenCalledTimes(2);
    await waitFor(() =>
      expect(screen.getByRole('group', { name: 'banner' })).toBeEmptyDOMElement()
    );
  });

  it('keeps one load per host across its re-renders', async () => {
    const load = jest.fn().mockResolvedValue({ default: LoadedBanner });
    const Banner = new ShellSlotFactory(jest.fn()).banner(load);
    const view = render(<Banner />);
    const copy = await screen.findByText(`banner copy ${paletteColors.primary.main}`);

    view.rerender(<Banner />);

    expect(screen.getByText(`banner copy ${paletteColors.primary.main}`)).toBe(copy);
    expect(load).toHaveBeenCalledTimes(1);
  });
});
