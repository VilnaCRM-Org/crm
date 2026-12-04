import loadIsolated from '@tests/unit/utils/isolated-module';

describe('avatar image styles', () => {
  it('fills its disc with a round, cover-fitted photo', async () => {
    const styles = await loadIsolated(
      async () =>
        (await import('@/modules/user/features/settings/components/avatar-image/styles')).default
    );

    expect(styles.image).toEqual({
      display: 'block',
      width: '100%',
      height: '100%',
      borderRadius: '50%',
      objectFit: 'cover',
    });
  });
});
