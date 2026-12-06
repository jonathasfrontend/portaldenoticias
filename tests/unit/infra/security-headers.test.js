import nextConfig from '../../../next.config.js';

function withEnvironment(environment, callback) {
  const previousValues = Object.keys(environment).map((key) => [key, process.env[key]]);

  for (const [key, value] of Object.entries(environment)) {
    process.env[key] = value;
  }

  try {
    return callback();
  } finally {
    for (const [key, value] of previousValues) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

function getContentSecurityPolicy(environment = {}) {
  return withEnvironment(environment, () => {
    const headers = nextConfig.headers();
    const routeHeaders = headers.find((header) => header.source === '/:path*').headers;
    const contentSecurityPolicy = routeHeaders.find((header) => header.key === 'Content-Security-Policy');

    return contentSecurityPolicy?.value;
  });
}

function getDirective(policy, directive) {
  return policy
    .split(';')
    .map((part) => part.trim())
    .find((part) => part === directive || part.startsWith(`${directive} `));
}

describe('Content-Security-Policy', () => {
  it('deve ser enviada em todas as rotas', () => {
    const policy = getContentSecurityPolicy({ NODE_ENV: 'production' });

    expect(policy).toBeTruthy();
  });

  it('deve bloquear objetos, bases e frames de terceiros', () => {
    const policy = getContentSecurityPolicy({ NODE_ENV: 'production' });

    expect(getDirective(policy, 'default-src')).toBe("default-src 'self'");
    expect(getDirective(policy, 'object-src')).toBe("object-src 'none'");
    expect(getDirective(policy, 'base-uri')).toBe("base-uri 'self'");
    expect(getDirective(policy, 'frame-ancestors')).toBe("frame-ancestors 'self'");
    expect(getDirective(policy, 'form-action')).toBe("form-action 'self'");
  });

  it('não deve permitir "unsafe-eval" em produção', () => {
    const policy = getContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_VERCEL_ENV: 'production',
    });

    expect(getDirective(policy, 'script-src')).not.toContain("'unsafe-eval'");
  });

  it('deve permitir "unsafe-eval" em desenvolvimento', () => {
    const policy = getContentSecurityPolicy({ NODE_ENV: 'development' });

    expect(getDirective(policy, 'script-src')).toContain("'unsafe-eval'");
  });

  it('deve permitir os recursos externos usados pelo site', () => {
    const policy = getContentSecurityPolicy({ NODE_ENV: 'production' });

    const scriptSrc = getDirective(policy, 'script-src');

    expect(scriptSrc).toContain('https://challenges.cloudflare.com');
    expect(scriptSrc).toContain('https://cse.google.com');
    expect(getDirective(policy, 'connect-src')).toContain('https://www.google.com');
    expect(getDirective(policy, 'img-src')).toContain('https:');
  });

  it('deve permitir o script do Umami quando configurado', () => {
    const policy = getContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_UMAMI_ENDPOINT: 'https://analytics.example.com',
    });

    expect(getDirective(policy, 'script-src')).toContain('https://analytics.example.com');
    expect(getDirective(policy, 'connect-src')).toContain('https://analytics.example.com');
  });

  it('deve exigir https em produção', () => {
    const productionPolicy = getContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_VERCEL_ENV: 'production',
    });

    expect(getDirective(productionPolicy, 'upgrade-insecure-requests')).toBe('upgrade-insecure-requests');
  });

  it('deve exigir https em produção self-hosted com host público', () => {
    const productionPolicy = getContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_VERCEL_ENV: '',
      NEXT_PUBLIC_WEBSERVER_HOST: 'portaldenoticias.com.br',
    });

    expect(getDirective(productionPolicy, 'upgrade-insecure-requests')).toBe('upgrade-insecure-requests');
  });

  it('não deve exigir https em produção local', () => {
    const productionPolicy = getContentSecurityPolicy({
      NODE_ENV: 'production',
      NEXT_PUBLIC_VERCEL_ENV: '',
      NEXT_PUBLIC_WEBSERVER_HOST: 'localhost',
    });

    expect(getDirective(productionPolicy, 'upgrade-insecure-requests')).toBeUndefined();
  });

  it('não deve exigir https em desenvolvimento local', () => {
    const developmentPolicy = getContentSecurityPolicy({
      NODE_ENV: 'development',
      NEXT_PUBLIC_VERCEL_ENV: '',
    });

    expect(getDirective(developmentPolicy, 'upgrade-insecure-requests')).toBeUndefined();
  });
});
