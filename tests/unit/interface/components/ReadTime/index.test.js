import { render } from '@testing-library/react';

import ReadTime from 'pages/interface/components/ReadTime';

describe('ReadTime', () => {
  it('conta palavras acentuadas como palavras', () => {
    const text = Array.from({ length: 260 }, () => 'coração').join(' ');
    const { container } = render(<ReadTime text={text} />);

    expect(container.textContent).toBe('1 min de leitura');
  });
});
