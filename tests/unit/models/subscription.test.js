import subscription from 'models/subscription';

const mocks = vi.hoisted(() => {
  return {
    query: vi.fn(),
    triggerSend: vi.fn(),
    loggerWarn: vi.fn(),
    findWithStrategy: vi.fn(),
  };
});

vi.mock('infra/database', () => ({
  default: { query: mocks.query },
}));

vi.mock('infra/email', () => ({
  default: { triggerSend: mocks.triggerSend },
}));

vi.mock('infra/logger', () => ({
  default: { warn: mocks.loggerWarn, error: vi.fn(), info: vi.fn() },
}));

vi.mock('infra/webserver', () => ({
  default: { host: 'http://localhost:3000' },
}));

vi.mock('models/content', () => ({
  default: { findWithStrategy: mocks.findWithStrategy },
}));

vi.mock('models/transactional', () => ({
  DailyDigestEmail: vi.fn(() => ({ html: '<p>resumo</p>', text: 'resumo' })),
}));

// Sábado (não segunda): getUTCDay() === 6.
const SATURDAY = new Date('2026-12-12T12:00:00Z');
// Segunda-feira: getUTCDay() === 1.
const MONDAY = new Date('2026-12-14T12:00:00Z');

function mockSubscriptions(subscriptions) {
  mocks.query.mockImplementation((query) => {
    if (query.text.includes('7 days')) {
      return Promise.resolve({ rows: [{ title: 'Matéria da semana', owner_username: 'redacao', slug: 'materia' }] });
    }

    return Promise.resolve({ rows: subscriptions, rowCount: subscriptions.length });
  });
}

beforeEach(() => {
  mocks.query.mockReset();
  mocks.triggerSend.mockReset().mockResolvedValue({});
  mocks.loggerWarn.mockReset();
  mocks.findWithStrategy.mockReset().mockResolvedValue({
    rows: [{ title: 'Notícia do dia', owner_username: 'redacao', slug: 'noticia' }],
  });
  delete process.env.NEWSLETTER_FROM;
});

describe('sendDigest', () => {
  test('assinante weekly na sexta-feira não recebe digest', async () => {
    mockSubscriptions([{ id: 1, email: 'weekly@exemplo.com', frequency: 'weekly' }]);

    const result = await subscription.sendDigest(SATURDAY);

    expect(result).toStrictEqual({ sent: 0, failed: 0 });
    expect(mocks.triggerSend).not.toHaveBeenCalled();
  });

  test('assinante weekly na segunda recebe digest com janela de 7 dias e assunto próprio', async () => {
    mockSubscriptions([{ id: 1, email: 'weekly@exemplo.com', frequency: 'weekly' }]);

    const result = await subscription.sendDigest(MONDAY);

    expect(result).toStrictEqual({ sent: 1, failed: 0 });

    const weeklyQuery =
      mocks.query.mock.calls.find(([, call]) => call?.text?.includes('7 days') ?? false) ??
      mocks.query.mock.calls.find((call) => call[0]?.text?.includes('7 days'));
    expect(weeklyQuery).toBeTruthy();

    expect(mocks.triggerSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'weekly@exemplo.com',
        subject: 'Resumo semanal do TabNews',
      }),
    );
  });

  test('assinante daily recebe digest diário em qualquer dia', async () => {
    mockSubscriptions([{ id: 1, email: 'daily@exemplo.com', frequency: 'daily' }]);

    const result = await subscription.sendDigest(SATURDAY);

    expect(result).toStrictEqual({ sent: 1, failed: 0 });
    expect(mocks.triggerSend).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'daily@exemplo.com',
        subject: 'Resumo diário do TabNews',
      }),
    );
  });

  test('frequency nula é tratada como daily', async () => {
    mockSubscriptions([{ id: 1, email: 'sem-frequencia@exemplo.com', frequency: null }]);

    const result = await subscription.sendDigest(SATURDAY);

    expect(result).toStrictEqual({ sent: 1, failed: 0 });
    expect(mocks.triggerSend).toHaveBeenCalledTimes(1);
    expect(mocks.triggerSend.mock.calls[0][0].subject).toBe('Resumo diário do TabNews');
  });

  test('falha de envio individual é logada com e-mail mascarado e conta como failed', async () => {
    mockSubscriptions([{ id: 1, email: 'fulano@exemplo.com', frequency: 'daily' }]);
    mocks.triggerSend.mockRejectedValue(new Error('SMTP fora do ar'));

    const result = await subscription.sendDigest(SATURDAY);

    expect(result).toStrictEqual({ sent: 0, failed: 1 });
    expect(mocks.loggerWarn).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({ to_email: 'f***@exemplo.com' }),
      }),
    );
  });

  test('remetente configurável via NEWSLETTER_FROM', async () => {
    process.env.NEWSLETTER_FROM = 'Portal <news@portal.com>';
    mockSubscriptions([{ id: 1, email: 'leitor@exemplo.com', frequency: 'daily' }]);

    await subscription.sendDigest(SATURDAY);

    expect(mocks.triggerSend).toHaveBeenCalledWith(expect.objectContaining({ from: 'Portal <news@portal.com>' }));
  });

  test('digest semanal exclui anúncios (type content/news apenas)', async () => {
    mockSubscriptions([{ id: 1, email: 'weekly@exemplo.com', frequency: 'weekly' }]);

    await subscription.sendDigest(MONDAY);

    const weeklyCall = mocks.query.mock.calls.find((call) => call[0]?.text?.includes('7 days'));
    expect(weeklyCall).toBeTruthy();
    expect(weeklyCall[0].text).toMatch(/type IN \('content', 'news'\)/i);
  });

  test('e-mail de confirmação usa NEWSLETTER_FROM', async () => {
    process.env.NEWSLETTER_FROM = 'Portal <news@portal.com>';
    mocks.query.mockResolvedValue({
      rows: [{ email: 'novo@exemplo.com', frequency: 'daily', confirmation_token: 'tok-1', opt_in_at: new Date() }],
      rowCount: 1,
    });

    await subscription.requestSubscription({ email: 'novo@exemplo.com', frequency: 'daily' });

    expect(mocks.triggerSend).toHaveBeenCalledWith(
      expect.objectContaining({
        from: 'Portal <news@portal.com>',
        subject: expect.stringContaining('Confirme'),
      }),
    );
  });
});
