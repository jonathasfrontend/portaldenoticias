/**
 * CSP estática (sem nonce): as páginas pré-renderizadas via getStaticProps
 * (51 páginas .html medidas no build desta task via `npm run verify:inline-scripts`)
 * não aceitam nonce por requisição — incompatível com HTML estático. Varredura
 * do HTML gerado (.next/server/pages): exatamente 1 script inline executável por
 * página, byte a byte idêntico — o script de tema `id="theme"` (331 bytes
 * ASCII), que aplica `.dark`/`colorScheme` antes do paint. Por isso
 * 'unsafe-inline' saiu de script-src e entrou o hash do bloco fixo; 'style-src'
 * mantém 'unsafe-inline' (styled-components injeta <style> em runtime);
 * 'unsafe-eval' fica restrito ao desenvolvimento. Único outro script inline do
 * projeto é o JSON-LD (type="application/ld+json"), que não é executável e
 * não dispara CSP.
 */
function buildContentSecurityPolicy() {
  const isDevelopment = process.env.NODE_ENV === 'development';
  const isHttps =
    process.env.NEXT_PUBLIC_VERCEL_ENV === 'production' ||
    (process.env.NODE_ENV === 'production' && isPublicHost(process.env.NEXT_PUBLIC_WEBSERVER_HOST));
  const umamiOrigin = getOrigin(process.env.NEXT_PUBLIC_UMAMI_ENDPOINT);

  const directives = {
    'default-src': ["'self'"],
    'base-uri': ["'self'"],
    'object-src': ["'none'"],
    'frame-ancestors': ["'self'"],
    'form-action': ["'self'"],
    'script-src': [
      "'self'",
      // Hash do único script inline executável do HTML pré-renderizado
      // (`id="theme"`, 331 bytes ASCII) — ver topo.
      "'sha256-aXItC98jPoHCrvCqbn19Y9vy5ZqnuALMBw730a2YIBw='",
      ...(isDevelopment ? ["'unsafe-eval'"] : []),
      'https://challenges.cloudflare.com',
      'https://cse.google.com',
      'https://www.google.com',
      ...(umamiOrigin ? [umamiOrigin] : []),
    ],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'font-src': ["'self'", 'data:'],
    'connect-src': [
      "'self'",
      'https://challenges.cloudflare.com',
      'https://www.google.com',
      'https://cse.google.com',
      ...(umamiOrigin ? [umamiOrigin] : []),
    ],
    'frame-src': ["'self'", 'https://challenges.cloudflare.com', 'https://cse.google.com', 'https://www.google.com'],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    ...(isHttps ? { 'upgrade-insecure-requests': [] } : {}),
  };

  return Object.entries(directives)
    .map(([directive, sources]) => (sources.length ? `${directive} ${sources.join(' ')}` : directive))
    .join('; ');
}

function getOrigin(url) {
  if (!url) return null;

  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function isPublicHost(host) {
  if (!host) return false;

  if (host.startsWith('https://')) return true;

  const hostname = host
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];

  return !['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(hostname);
}

module.exports = {
  transpilePackages: ['@primer/react', '@tabnews/ui', '@tabnews/forms'],
  experimental: {
    scrollRestoration: true,
    // Reduz o pico de RAM do webpack em `next dev` (~40%): obrigatório em
    // máquinas com pouca memória livre para compilar /[username]/[slug].
    webpackMemoryOptimizations: true,
    // Em máquinas de 8 GB, a geração estática com 4 workers estoura o commit
    // do Windows. `NEXT_BUILD_CPUS=1` serializa a coleta/geração sem afetar
    // o resultado.
    ...(process.env.NEXT_BUILD_CPUS ? { cpus: Number(process.env.NEXT_BUILD_CPUS) } : {}),
  },
  // Workaround: https://github.com/vercel/next.js/issues/51478#issuecomment-2095745187
  pageExtensions: ['public.js', 'workaround.js'],
  eslint: {
    ignoreDuringBuilds: true,
  },
  compiler: {
    styledComponents: true,
  },
  redirects() {
    return [
      {
        source: '/rss',
        destination: '/recentes/rss',
        permanent: true,
      },
      {
        source: '/rss.xml',
        destination: '/recentes/rss',
        permanent: true,
      },
      {
        source: '/pagina/1',
        destination: '/',
        permanent: true,
      },
      {
        source: '/recentes',
        destination: '/recentes/pagina/1',
        permanent: true,
      },
      {
        source: '/recentes/comentarios',
        destination: '/recentes/comentarios/1',
        permanent: true,
      },
      {
        source: '/recentes/classificados',
        destination: '/recentes/classificados/1',
        permanent: true,
      },
      {
        source: '/recentes/todos',
        destination: '/recentes/todos/1',
        permanent: true,
      },
    ];
  },
  rewrites() {
    return {
      // `beforeFiles` para vencer o public/robots.txt estático, que não tem
      // como declarar a URL absoluta do sitemap.
      beforeFiles: [
        {
          source: '/robots.txt',
          destination: '/api/v1/robots',
        },
      ],
      afterFiles: [
        {
          source: '/recentes/rss',
          destination: '/api/v1/contents/rss',
        },
        {
          source: '/sitemap.xml',
          destination: '/api/v1/sitemap',
        },
        {
          source: '/api/v1/analytics',
          destination: `${process.env.NEXT_PUBLIC_UMAMI_ENDPOINT}/api/send`,
        },
      ],
    };
  },
  headers() {
    // Security Headers based on: https://nextjs.org/docs/advanced-features/security-headers
    const securityHeaders = [
      {
        key: 'Content-Security-Policy',
        value: buildContentSecurityPolicy(),
      },
      {
        key: 'X-DNS-Prefetch-Control',
        value: 'on',
      },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains; preload',
      },
      {
        key: 'X-XSS-Protection',
        value: '1; mode=block',
      },
      {
        key: 'X-Frame-Options',
        value: 'SAMEORIGIN',
      },
      {
        key: 'Permissions-Policy',
        value: 'camera=(), microphone=(), geolocation=()',
      },
      {
        key: 'X-Content-Type-Options',
        value: 'nosniff',
      },
      {
        key: 'Referrer-Policy',
        value: 'origin-when-cross-origin',
      },
    ];

    return [
      {
        source: '/:path*',
        headers: securityHeaders,
      },

      // Service worker e manifest: `sw.js` precisa revalidar a cada deploy
      // para a versão nova do shell entrar sem prender o usuário no cache.
      {
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' }],
      },
      {
        source: '/manifest.json',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
      },

      // ENABLES CORS
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Credentials', value: 'true' },
          { key: 'Access-Control-Allow-Origin', value: '*' },
          { key: 'Access-Control-Allow-Methods', value: 'GET,OPTIONS,PATCH,DELETE,POST,PUT' },
          {
            key: 'Access-Control-Allow-Headers',
            value:
              'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version',
          },
        ],
      },
    ];
  },
};
