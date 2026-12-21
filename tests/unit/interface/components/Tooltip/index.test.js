import { render, screen } from '@testing-library/react';

vi.mock('@/ui/tooltip', () => ({
  TooltipProvider: ({ children }) => children,
  Tooltip: ({ children }) => <div>{children}</div>,
  TooltipTrigger: ({ children, asChild }) => (asChild ? children : <button type="button">{children}</button>),
  TooltipContent: ({ children }) => <div role="tooltip">{children}</div>,
}));

import Tooltip from 'pages/interface/components/Tooltip';

describe('Tooltip', () => {
  it('renderiza trigger e conteǧdo acess��vel', () => {
    render(
      <Tooltip label="Achei relevante">
        <button type="button">acao</button>
      </Tooltip>,
    );

    expect(screen.getByRole('button', { name: 'acao' })).toBeTruthy();
    expect(screen.getByRole('tooltip').textContent).toContain('Achei relevante');
  });

  it('aceita prop text (API legada) e mantǸm trigger', () => {
    render(
      <Tooltip text="Dica">
        <button type="button">info</button>
      </Tooltip>,
    );

    expect(screen.getByRole('button', { name: 'info' })).toBeTruthy();
    expect(screen.getByText('Dica')).toBeTruthy();
  });
});
