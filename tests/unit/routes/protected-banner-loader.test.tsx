import '@testing-library/jest-dom';
import { render, screen, waitFor } from '@testing-library/react';
import { type JSX, Suspense } from 'react';

import protectedBannerLoader from '@/routes/protected-banner-loader';
import ShellSlotFactory from '@/routes/shell-slot-factory';
import type { ProtectedLayoutModule } from '@/routes/types/protected-layout';
import ChunkRetryLoader from '@vilnacrm/platform-module/reliability';

function GuardStub(): null {
  return null;
}

function LayoutStub(): null {
  return null;
}

function LoadedBanner(): JSX.Element {
  return <p>banner copy</p>;
}

const chunkOf = (
  load: () => Promise<ProtectedLayoutModule>
): ChunkRetryLoader<ProtectedLayoutModule> => new ChunkRetryLoader<ProtectedLayoutModule>(load);

const layoutModule: ProtectedLayoutModule = {
  ProtectedRoute: GuardStub,
  AppLayout: LayoutStub,
  ShellSlotFactory,
};

describe('ProtectedBannerLoader', () => {
  it('builds the banner through the chunk factory without loading anything up front', async () => {
    const loadChunk = jest.fn(() => Promise.resolve(layoutModule));
    const loadBanner = jest.fn(() => Promise.resolve({ default: LoadedBanner }));
    const report = jest.fn();

    const Banner = protectedBannerLoader.create(chunkOf(loadChunk), report, loadBanner);

    expect(loadChunk).not.toHaveBeenCalled();
    expect(loadBanner).not.toHaveBeenCalled();
    render(
      <Suspense fallback={<p>pending</p>}>
        <Banner />
      </Suspense>
    );
    expect(await screen.findByText('banner copy')).toBeInTheDocument();
    expect(loadChunk).toHaveBeenCalledTimes(1);
    expect(loadBanner).toHaveBeenCalledTimes(1);
    expect(report).not.toHaveBeenCalled();
  });

  it('hands the factory the failure reporter it was given', async () => {
    const failure = new Error('banner failed');
    const report = jest.fn();

    const Banner = protectedBannerLoader.create(
      chunkOf(() => Promise.resolve(layoutModule)),
      report,
      () => Promise.reject(failure)
    );
    render(
      <Suspense fallback={<p>pending</p>}>
        <Banner />
      </Suspense>
    );

    await waitFor(() => expect(report).toHaveBeenCalledWith('app-shell:banner', failure));
    expect(report).toHaveBeenCalledTimes(1);
  });
});
