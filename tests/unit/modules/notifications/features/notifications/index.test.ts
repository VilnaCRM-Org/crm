describe('notifications feature barrels', () => {
  it('exports types only from the public barrel', async () => {
    const barrel = await import('@/modules/notifications/features/notifications');

    expect(Object.keys(barrel)).toEqual([]);
  });

  it('exports the classes, seed and default instance from the repositories barrel', async () => {
    const barrel = await import('@/modules/notifications/features/notifications/repositories');

    expect(Object.keys(barrel).sort()).toEqual([
      'InMemoryNotificationRepository',
      'NOTIFICATION_SEED',
      'SessionNotificationRepository',
      'inMemoryNotificationRepository',
    ]);
    expect(barrel.inMemoryNotificationRepository).toBeInstanceOf(
      barrel.InMemoryNotificationRepository
    );
  });
});
