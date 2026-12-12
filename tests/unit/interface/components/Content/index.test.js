import { render, screen } from '@testing-library/react';

import Content from 'pages/interface/components/Content';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn(), asPath: '/' }) }));

const state = vi.hoisted(() => ({ features: [] }));

vi.mock('pages/interface', () => ({
  useUser: () => ({
    user: { id: 'user-1', features: state.features },
    fetchUser: vi.fn(),
    isLoading: false,
  }),
  createErrorMessage: (body) => body?.message ?? 'Erro',
  isValidJsonString: (value) => {
    if (!(value && typeof value === 'string')) return false;
    try {
      JSON.parse(value);
      return true;
    } catch {
      return false;
    }
  },
  processNdJsonStream: vi.fn(),
}));

describe('EditMode — grupo editorial', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    state.features = [];
  });

  function mockFetch() {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: () => Promise.resolve({}) })),
    );
    vi.stubGlobal('localStorage', {
      getItem: vi.fn(() => null),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
    // jsdom não implementa window.focus (TextInput com autoFocus) nem
    // ResizeObserver (bytemd, usado pelo Editor).
    vi.spyOn(window, 'focus').mockImplementation();
    window.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };
  }

  it('mostra checkbox de cobertura ao vivo para quem cria news', () => {
    state.features = ['create:content', 'create:content:text_root', 'create:content:news', 'update:content'];
    mockFetch();

    render(<Content content={{ title: 'Matéria', body: 'Corpo', type: 'news' }} mode="edit" />);

    expect(screen.getByLabelText(/cobertura ao vivo/i)).toBeTruthy();
  });

  it('não mostra checkbox para usuário sem papel na redação', () => {
    state.features = ['create:content', 'create:content:text_root', 'update:content'];
    mockFetch();

    render(<Content content={{ title: 'Publicação', body: 'Corpo' }} mode="edit" />);

    expect(screen.queryByLabelText(/cobertura ao vivo/i)).toBeNull();
  });
});
