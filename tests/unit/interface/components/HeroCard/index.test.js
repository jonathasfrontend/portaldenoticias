import { render } from '@testing-library/react';

import HeroCard from 'pages/interface/components/HeroCard';

describe('HeroCard', () => {
  it('renderiza imagem, alt, legenda, crédito e subtítulo', () => {
    const { container } = render(
      <HeroCard
        imageUrl="https://example.com/foto.jpg"
        imageAlt="Fachada do prédio da bolsa"
        caption="Fachada da bolsa em São Paulo"
        credit="Foto / Agência Brasil"
        subtitle="Linha fina da matéria"
      />,
    );

    const image = container.querySelector('img');

    expect(image.getAttribute('src')).toBe('https://example.com/foto.jpg');
    expect(image.getAttribute('alt')).toBe('Fachada do prédio da bolsa');
    expect(container.textContent).toContain('Linha fina da matéria');
    expect(container.textContent).toContain('Fachada da bolsa em São Paulo');
    expect(container.textContent).toContain('Crédito: Foto / Agência Brasil');
  });

  it('renderiza apenas o subtítulo quando não há imagem', () => {
    const { container } = render(<HeroCard subtitle="Somente linha fina" />);

    expect(container.querySelector('img')).toBeNull();
    expect(container.textContent).toBe('Somente linha fina');
  });

  it('não renderiza nada sem imagem e sem subtítulo', () => {
    const { container } = render(<HeroCard />);

    expect(container.textContent).toBe('');
  });
});
