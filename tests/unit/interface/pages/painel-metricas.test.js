import { render, screen } from '@testing-library/react';

import MetricasPage from 'pages/painel/metricas/index.public.js';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/ui/select', () => ({
  Select: ({ children }) => <div>{children}</div>,
  SelectTrigger: ({ children }) => <button type="button">{children}</button>,
  SelectValue: () => null,
  SelectContent: ({ children }) => <div>{children}</div>,
  SelectItem: ({ children }) => <div>{children}</div>,
}));
vi.mock('@/Charts', () => ({ BarChart: () => null }));
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { features: ['create:content:news'] }, isLoading: false }),
}));
vi.mock('@/TabNewsUI', () => {
  const Passthrough = ({ children }) => <div>{children}</div>;
  const FormControl = Object.assign(Passthrough, { Label: Passthrough, Caption: Passthrough });

  return {
    Box: Passthrough,
    Button: Passthrough,
    DefaultLayout: Passthrough,
    Flash: Passthrough,
    FormControl,
    Heading: Passthrough,
    Link: Passthrough,
    Text: Passthrough,
    TextInput: () => null,
  };
});

describe('Painel de métricas', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nega acesso a quem só pode criar notícia', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    render(<MetricasPage />);

    expect(screen.getByText(/não possui permissão para acessar as métricas editoriais/i)).toBeTruthy();
  });
});
