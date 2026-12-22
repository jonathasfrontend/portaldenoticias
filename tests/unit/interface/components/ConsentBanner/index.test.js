import { fireEvent, render, screen } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import ConsentBanner, { CONSENT_STORAGE_KEY } from 'pages/interface/components/ConsentBanner';

// O jsdom do vitest não expõe `localStorage` (ver
// "ExperimentalWarning: localStorage is not available"); este stub cobre o
// componente e as asserções.
const storage = new Map();

vi.stubGlobal('localStorage', {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
});

describe('ConsentBanner', () => {
  beforeEach(() => {
    storage.clear();
  });

  it('usa a chave de consentimento do MARCO', () => {
    expect(CONSENT_STORAGE_KEY).toBe('marco-analytics-consent');
  });

  it('aparece no HTML do servidor (SSR) — banner no primeiro paint (LCP)', () => {
    const html = renderToString(<ConsentBanner />);

    expect(html).toContain('Consentimento de cookies');
  });

  it('aparece na primeira visita', () => {
    render(<ConsentBanner />);

    expect(screen.getByLabelText('Consentimento de cookies')).toBeTruthy();
    expect(screen.getByText(/política de privacidade/).getAttribute('href')).toBe('/privacidade');
  });

  it('não aparece quando já existe uma decisão salva', () => {
    storage.set(CONSENT_STORAGE_KEY, 'rejected');

    const { container } = render(<ConsentBanner />);

    expect(container.querySelector('section')).toBeNull();
  });

  it('aceitar persiste a escolha e avisa o componente pai', () => {
    const onDecide = vi.fn();

    render(<ConsentBanner onDecide={onDecide} />);
    fireEvent.click(screen.getByText('Aceitar'));

    expect(storage.get(CONSENT_STORAGE_KEY)).toBe('accepted');
    expect(onDecide).toHaveBeenCalledWith('accepted');
    expect(screen.queryByLabelText('Consentimento de cookies')).toBeNull();
  });

  it('recusar persiste a escolha e avisa o componente pai', () => {
    const onDecide = vi.fn();

    render(<ConsentBanner onDecide={onDecide} />);
    fireEvent.click(screen.getByText('Recusar'));

    expect(storage.get(CONSENT_STORAGE_KEY)).toBe('rejected');
    expect(onDecide).toHaveBeenCalledWith('rejected');
  });
});
