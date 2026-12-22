import NextHead from 'next/head';
import { useRouter } from 'next/router';

import webserver from 'infra/webserver.js';

const webserverHost = webserver.host;
const buildId = process.env.NEXT_PUBLIC_BUILD_ID || '1';

export function DefaultHead() {
  const router = useRouter();

  const defaultMetadata = {
    title: 'MARCO',
    image: `${webserverHost}/default-image-share.png`,
    description: 'Conteúdos com valor concreto para quem trabalha com tecnologia.',
    url: `${webserverHost}${router.asPath}`,
    type: 'website',
  };

  const { type, title, description, image, url } = defaultMetadata;

  return (
    <NextHead>
      <title>{title}</title>
      <meta name="title" content={title} key="title" />
      <meta name="description" content={description} key="description" />
      <meta name="robots" content="index follow" key="robots" />

      {(router.asPath === '/' || router.asPath === '/recentes/pagina/1') && (
        <link rel="alternate" type="application/rss+xml" title="MARCO" href="/recentes/rss" />
      )}

      <meta property="og:site_name" content="MARCO" />
      <meta property="og:type" content={type} key="og:type" />
      <meta property="og:url" content={url} key="og:url" />
      <meta property="og:title" content={title} key="og:title" />
      <meta property="og:description" content={description} key="og:description" />
      <meta property="og:image" content={image} key="og:image" />

      <meta property="twitter:card" content="summary_large_image" key="twitter:card" />
      <meta property="twitter:url" content={url} key="twitter:url" />
      <meta property="twitter:title" content={title} key="twitter:title" />
      <meta property="twitter:description" content={description} key="twitter:description" />
      <meta property="twitter:image" content={image} key="twitter:image" />

      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <meta name="theme-color" content="#000000" />
      <link rel="icon" href={webserverHost + '/favicon.png?v=' + buildId} type="image/png" />
      <link rel="apple-touch-icon" href={webserverHost + '/favicon-mobile.png?v=' + buildId} />
      <link rel="manifest" href="/manifest.json" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content="MARCO" />
    </NextHead>
  );
}

export default function Head({ metadata, children }) {
  const {
    type,
    title,
    description,
    image,
    image_alt,
    url,
    noIndex,
    author,
    section,
    published_time,
    modified_time,
    canonical,
    headline,
    isReply,
    isAccessibleForFree,
  } = metadata || {};

  const canonicalUrl = canonical
    ? canonical.startsWith('http')
      ? canonical
      : `${webserverHost}${canonical}`
    : undefined;

  const articleHeadline = headline ?? title;

  // Respostas (comentários) não são matérias: emitem og:type article, mas não
  // structured data NewsArticle.
  const jsonLd =
    type === 'article' && articleHeadline && published_time && !isReply
      ? {
          '@context': 'https://schema.org',
          '@type': 'NewsArticle',
          headline: articleHeadline,
          datePublished: published_time,
          dateModified: modified_time ?? published_time,
          ...(image ? { image: [image] } : {}),
          ...(author ? { author: { '@type': 'Person', name: author } } : {}),
          ...(section ? { section } : {}),
          ...(url || canonical ? { mainEntityOfPage: url ?? canonicalUrl } : {}),
          ...(isAccessibleForFree === false
            ? {
                isAccessibleForFree: false,
                hasPart: {
                  '@type': 'WebPageElement',
                  isAccessibleForFree: false,
                  cssSelector: '.paywall',
                },
              }
            : {}),
          publisher: {
            '@type': 'Organization',
            name: 'MARCO',
            logo: {
              '@type': 'ImageObject',
              url: `${webserverHost}/favicon.png`,
            },
          },
        }
      : null;

  const defaultTitle = 'MARCO';
  const titleSuffix = title && title.endsWith(defaultTitle) ? '' : ' · MARCO';

  return (
    <NextHead>
      {title && (
        <>
          <title>{`${title}${titleSuffix}`}</title>
          <meta name="title" content={title} key="title" />
          <meta property="og:title" content={title} key="og:title" />
          <meta property="twitter:title" content={title} key="twitter:title" />
        </>
      )}

      {description && (
        <>
          <meta name="description" content={description} key="description" />
          <meta property="og:description" content={description} key="og:description" />
          <meta property="twitter:description" content={description} key="twitter:description" />
        </>
      )}

      {canonical && <link rel="canonical" href={canonicalUrl} key="canonical" />}

      {url && (
        <>
          <meta property="og:url" content={url} key="og:url" />
          <meta property="twitter:url" content={url} key="twitter:url" />
        </>
      )}

      {image && (
        <>
          <meta property="og:image" content={image} key="og:image" />
          <meta property="twitter:image" content={image} key="twitter:image" />
          {image_alt && (
            <>
              <meta property="og:image:alt" content={image_alt} key="og:image:alt" />
              <meta name="twitter:image:alt" content={image_alt} key="twitter:image:alt" />
            </>
          )}
        </>
      )}

      {author && <meta property="article:author" content={author} />}

      {section && <meta property="article:section" content={section} />}

      {noIndex && <meta name="robots" content="noindex, nofollow" key="robots" />}

      {type && <meta property="og:type" content={type} key="og:type" />}

      {published_time && <meta property="article:published_time" content={published_time} />}

      {modified_time && <meta property="article:modified_time" content={modified_time} />}

      {jsonLd && (
        <script
          type="application/ld+json"
          key="json-ld"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}

      {children}
    </NextHead>
  );
}
