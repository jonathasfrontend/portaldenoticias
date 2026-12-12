import { render, screen } from '@testing-library/react';

import AnunciosPage from 'pages/painel/anuncios/index.public.js';

vi.mock('next/router', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@tabnews/ui', () => {
  function Select() {
    return null;
  }
  function SelectOption() {
    return null;
  }
  Select.Option = SelectOption;

  return { Select };
});
vi.mock('pages/interface', () => ({
  useUser: () => ({ user: { features: ['create:content:news'] }, isLoading: false }),
  createErrorMessage: () => 'erro',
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

describe('Painel de anúncios', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('nega acesso a quem só pode criar notícia', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise(() => {})),
    );

    render(<AnunciosPage />);

    expect(screen.getByText(/não possui permissão para gerenciar anúncios/i)).toBeTruthy();
  });
});
