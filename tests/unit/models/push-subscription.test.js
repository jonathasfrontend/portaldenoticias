vi.mock('web-push', () => ({
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
}));

vi.mock('infra/database.js', () => ({
  default: { query: vi.fn().mockResolvedValue({ rows: [] }) },
}));

import { sendNotification as webpushSendNotification } from 'web-push';

import database from 'infra/database.js';
import pushSubscription, { runWithConcurrency, SEND_BATCH_SIZE, SEND_CONCURRENCY } from 'models/push-subscription.js';

function fakeSubscription(index) {
  return { id: String(index), endpoint: `https://push.example/${index}`, p256dh: 'p', auth: 'a' };
}

describe('models/push-subscription — sendToAll em lotes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.VAPID_PUBLIC_KEY = 'pub';
    process.env.VAPID_PRIVATE_KEY = 'priv';
    database.query.mockResolvedValue({ rows: [] });
  });

  test('sem VAPID → skipped', async () => {
    delete process.env.VAPID_PUBLIC_KEY;
    delete process.env.VAPID_PRIVATE_KEY;

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(result).toStrictEqual({ sent: 0, failed: 0, skipped: 'vapid-not-configured' });
    expect(webpushSendNotification).not.toHaveBeenCalled();
  });

  test('payload é serializado e enviado por inscrição', async () => {
    database.query.mockResolvedValueOnce({ rows: [fakeSubscription(1), fakeSubscription(2)] });

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b', url: '/x' });

    expect(result).toStrictEqual({ sent: 2, failed: 0 });
    expect(webpushSendNotification).toHaveBeenCalledTimes(2);
    expect(JSON.parse(webpushSendNotification.mock.calls[0][1])).toStrictEqual({ title: 't', body: 'b', url: '/x' });
  });

  test('falha individual não derruba o lote; 404/410 removem a inscrição', async () => {
    database.query
      // findAll
      .mockResolvedValueOnce({ rows: [fakeSubscription(1), fakeSubscription(2), fakeSubscription(3)] });

    webpushSendNotification
      .mockResolvedValueOnce()
      .mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
      .mockRejectedValueOnce(new Error('timeout qualquer'));

    const result = await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(result).toStrictEqual({ sent: 1, failed: 2 });
    expect(database.query).toHaveBeenCalledWith(
      expect.objectContaining({
        text: expect.stringContaining('DELETE FROM push_subscriptions'),
        values: ['https://push.example/2'],
      }),
      {},
    );
  });

  test('respeita concorrência máxima (pool simples)', async () => {
    const subscriptions = Array.from({ length: 25 }, (_, index) => fakeSubscription(index));
    database.query.mockResolvedValueOnce({ rows: subscriptions });

    let inFlight = 0;
    let maxInFlight = 0;

    webpushSendNotification.mockImplementation(async () => {
      inFlight += 1;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
    });

    await pushSubscription.sendToAll({ title: 't', body: 'b' });

    expect(maxInFlight).toBeLessThanOrEqual(SEND_CONCURRENCY);
    expect(SEND_BATCH_SIZE).toBe(100);
  });

  test('erro fatal (findAll) rejeita → retry do job', async () => {
    database.query.mockRejectedValueOnce(new Error('conexão caiu'));

    await expect(pushSubscription.sendToAll({ title: 't', body: 'b' })).rejects.toThrow('conexão caiu');
  });

  test('runWithConcurrency preserva resultado por item', async () => {
    const results = await runWithConcurrency([1, 2, 3], 2, (value) => Promise.resolve(value * 2));

    expect(results).toStrictEqual([2, 4, 6]);
  });
});
