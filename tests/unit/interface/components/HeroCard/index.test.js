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
    expect(container.textContent).toContain('Somente linha fina');
  });

  it('não renderiza nada sem imagem e sem subtítulo', () => {
    const { container } = render(<HeroCard />);

    expect(container.textContent).toBe('');
  });

  it('renderiza título como link quando recebe title e href (P1.2)', () => {
    const { container } = render(
      <HeroCard title="Manchete principal" href="/autor/slug" imageUrl="https://example.com/foto.jpg" />,
    );

    const link = container.querySelector('a');

    expect(link).not.toBeNull();
    expect(link.getAttribute('href')).toBe('/autor/slug');
    expect(link.textContent).toBe('Manchete principal');
  });

  it('não cria link sem href', () => {
    const { container } = render(<HeroCard title="Só título" />);

    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toContain('Só título');
  });

  it('reserva proporção 16/10 na imagem (sem CLS na imagem externa)', () => {
    const { container } = render(<HeroCard imageUrl="https://example.com/foto.jpg" />);

    const image = container.querySelector('img');

    expect(image).toBeTruthy();
    expect(image.className).toContain('aspect-[16/10]');
  });
});
