import ThemeProvider from '@/ThemeProvider';
import { render, screen } from '@testing-library/react';

import Content from 'pages/interface/components/Content';

vi.mock('next/router', () => ({
  default: { events: { on: vi.fn(), off: vi.fn() }, asPath: '/' },
  useRouter: () => ({ push: vi.fn(), asPath: '/' }),
}));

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
  // Comportamento equivalente ao real para payloads de linha única: chama o
  // callback com cada objeto do stream NDJSON.
  processNdJsonStream: (stream, cb) => {
    const reader = stream.getReader();
    const decoder = new TextDecoder();

    const readChunk = () => {
      reader.read().then(({ done, value }) => {
        if (done) return;

        const text = decoder.decode(value, { stream: true }).trim();

        if (text) {
          cb(JSON.parse(text));
        }

        readChunk();
      });
    };

    readChunk();
  },
}));

vi.mock('swr', () => ({
  default: (key) => {
    if (key === '/api/v1/sections') {
      return {
        data: [{ id: 'sec-1', slug: 'economia', name: 'Economia', position: 0, parent_id: null }],
        isLoading: false,
      };
    }

    return { data: undefined, isLoading: false };
  },
}));

describe('EditMode — grupo editorial', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    state.features = [];
  });

  function mockFetch() {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({}) })),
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

    render(
      <ThemeProvider>
        <Content content={{ title: 'Matéria', body: 'Corpo', type: 'news' }} mode="edit" />
      </ThemeProvider>,
    );

    expect(screen.getByLabelText(/cobertura ao vivo/i)).toBeTruthy();
  });

  it('não mostra checkbox para usuário sem papel na redação', () => {
    state.features = ['create:content', 'create:content:text_root', 'update:content'];
    mockFetch();

    render(
      <ThemeProvider>
        <Content content={{ title: 'Publicação', body: 'Corpo' }} mode="edit" />
      </ThemeProvider>,
    );

    expect(screen.queryByLabelText(/cobertura ao vivo/i)).toBeNull();
  });

  // O fluxo completo submit → PUT de tags é exercitado pelos testes de
  // integração da rota `.../tags` (Task 9) e pelo ContentTagsField; renderizar
  // o Content inteiro pós-save estoura a heap do jsdom (ViewMode real).
});
