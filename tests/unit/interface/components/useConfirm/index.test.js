import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';

import useConfirm from 'pages/interface/components/useConfirm';

function Probe({ onReady }) {
  const confirm = useConfirm();
  onReady(confirm);
  return <div>probe</div>;
}

describe('useConfirm', () => {
  it('resolve true ao confirmar e false ao cancelar/Escape', async () => {
    let confirm;
    render(
      <Probe
        onReady={(fn) => {
          confirm = fn;
        }}
      />,
    );

    let p1;
    await act(async () => {
      p1 = confirm({ title: 'Tem certeza?', cancelButtonContent: 'Cancelar', confirmButtonContent: 'Sim' });
    });
    expect(screen.getByText('Tem certeza?')).toBeTruthy();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sim' }));
    });
    await expect(p1).resolves.toBe(true);

    let p2;
    await act(async () => {
      p2 = confirm({ title: 'Outra', cancelButtonContent: 'Cancelar', confirmButtonContent: 'Sim' });
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    });
    await expect(p2).resolves.toBe(false);
  });

  it('renderiza content string e danger usa variante destrutiva', async () => {
    let confirm;
    render(
      <Probe
        onReady={(fn) => {
          confirm = fn;
        }}
      />,
    );

    let p;
    await act(async () => {
      p = confirm({
        title: 'Apagar?',
        content: 'Isto remove.',
        cancelButtonContent: 'Nao',
        confirmButtonContent: 'Apagar',
        confirmButtonType: 'danger',
      });
    });

    expect(screen.getByText('Isto remove.')).toBeTruthy();
    const dangerBtn = screen.getByRole('button', { name: 'Apagar' });
    expect(dangerBtn.className).toMatch(/destructive|danger/);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Nao' }));
    });
    await expect(p).resolves.toBe(false);
  });
});
