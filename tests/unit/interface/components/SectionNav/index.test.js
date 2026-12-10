import { render, screen } from '@testing-library/react';

import SectionNav from 'pages/interface/components/SectionNav';

vi.mock('swr', () => ({
  default: () => ({ data: undefined }),
}));

describe('SectionNav', () => {
  it('renderiza as editorias na ordem recebida', () => {
    render(
      <SectionNav
        sections={[
          { id: '1', slug: 'economia', name: 'Economia' },
          { id: '2', slug: 'tecnologia', name: 'Tecnologia' },
        ]}
      />,
    );

    const links = screen.getAllByRole('link');

    expect(links.map((link) => link.textContent)).toStrictEqual(['Economia', 'Tecnologia']);
    expect(links.map((link) => link.getAttribute('href'))).toStrictEqual([
      '/editoria/economia',
      '/editoria/tecnologia',
    ]);
  });

  it('não renderiza nada sem editorias', () => {
    const { container } = render(<SectionNav sections={[]} />);

    expect(container.querySelector('nav')).toBeNull();
  });
});
