import { render } from '@testing-library/react';

import Head, { DefaultHead } from 'pages/interface/components/Head';

vi.mock('next/head', () => ({
  default: ({ children }) => children,
}));

vi.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/' }),
}));

vi.mock('pages/interface', () => ({
  useMediaQuery: () => false,
}));

vi.mock('infra/webserver.js', () => ({
  default: {
    host: 'https://www.tabnews.com.br',
    isProduction: false,
    isServerlessRuntime: false,
    isBuildTime: false,
  },
}));

describe('Head', () => {
  it('não deve declarar "article:section" quando não há editoria', () => {
    const { container } = render(<Head metadata={{ author: 'Jonathas', title: 'Conteúdo de teste' }} />);

    expect(container.querySelector('meta[property="article:section"]')).toBeNull();
  });

  it('deve declarar "article:section" com a editoria recebida', () => {
    const { container } = render(
      <Head metadata={{ author: 'Jonathas', title: 'Conteúdo de teste', section: 'investimentos' }} />,
    );

    const section = container.querySelector('meta[property="article:section"]');

    expect(section).not.toBeNull();
    expect(section.getAttribute('content')).toBe('investimentos');
  });

  it('não deve declarar meta de Content-Security-Policy, o header HTTP é a fonte', () => {
    const { container } = render(<DefaultHead />);

    expect(container.querySelector('meta[http-equiv="Content-Security-Policy"]')).toBeNull();
  });
});
