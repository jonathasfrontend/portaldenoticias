// @vitest-environment jsdom
import { render } from '@testing-library/react';

import Home from 'pages/index.public.js';

let capturedMetadata;

vi.mock('@/TabNewsUI', () => {
  function DefaultLayout({ metadata, children }) {
    capturedMetadata = metadata;
    return <div>{children}</div>;
  }
  function Box({ children }) {
    return <div>{children}</div>;
  }
  function HeroCard() {
    return null;
  }
  function ContentList() {
    return null;
  }
  function AdBanner() {
    return null;
  }

  return { AdBanner, Box, ContentList, DefaultLayout, HeroCard };
});

describe('Home', () => {
  it('define metadata própria da capa', () => {
    capturedMetadata = null;

    render(<Home heroContent={null} highlights={[]} ranking={[]} />);

    expect(capturedMetadata).not.toBeNull();
    expect(capturedMetadata.title).toBeTruthy();
    expect(capturedMetadata.description).toBeTruthy();
    expect(capturedMetadata.canonical).toBe('/');
    expect(capturedMetadata.image_alt).toBe('TabNews');
  });
});
