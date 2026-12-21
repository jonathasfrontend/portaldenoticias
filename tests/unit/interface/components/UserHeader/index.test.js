import { render, screen } from '@testing-library/react';

vi.mock('next/router', () => ({
  useRouter: () => ({ asPath: '/alice', query: { username: 'alice' } }),
}));

import UserHeader from 'pages/interface/components/UserHeader';

describe('UserHeader', () => {
  it('renderiza nome e links de perfil/abas preservando contadores', () => {
    render(
      <UserHeader username="alice" rootContentCount={3} childContentCount={5} adContentCount={1}>
        <span>extra</span>
      </UserHeader>,
    );

    expect(screen.getByRole('heading', { name: 'alice' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Perfil' }).getAttribute('href')).toBe('/alice');
    expect(screen.getByText(/Publicações/i)).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('1')).toBeTruthy();
  });
});
