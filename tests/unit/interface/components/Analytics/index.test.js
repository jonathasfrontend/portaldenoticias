import { render } from '@testing-library/react';

// O next/script com `strategy="lazyOnload"` não injeta a tag no DOM dentro do
// jsdom; o mock captura os props para verificar o contrato do componente.
const { scriptSpy } = vi.hoisted(() => ({ scriptSpy: vi.fn() }));

vi.mock('next/script', () => ({
  default: (props) => {
    scriptSpy(props);

    return null;
  },
}));

describe('Analytics', () => {
  beforeEach(() => {
    // Com `isolate: false` o cache de módulos é compartilhado entre arquivos:
    // sem o reset, o next/script real (já avaliado por outro teste) vence o mock.
    vi.resetModules();
    scriptSpy.mockClear();
  });

  it('não carrega o script sem consentimento', async () => {
    const { default: Analytics } = await import('pages/interface/components/Analytics');

    render(<Analytics hasConsent={false} />);

    expect(scriptSpy).not.toHaveBeenCalled();
  });

  it('carrega o script depois do consentimento', async () => {
    const { default: Analytics } = await import('pages/interface/components/Analytics');

    render(<Analytics hasConsent />);

    expect(scriptSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'umami-script',
        'data-website-id': process.env.NEXT_PUBLIC_UMAMI_WEBSITE_ID,
        strategy: 'lazyOnload',
      }),
    );
  });
});
