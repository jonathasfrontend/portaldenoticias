import { getDomain, isExternalLink, isTrustedDomain, truncate } from '@tabnews/helpers';
import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';

import { cn } from '@/lib/utils';
import { Link, SkeletonLoader, Tooltip } from '@/TabNewsUI';
import { LinkExternalIcon } from '@/TabNewsUI/icons';

export default function AdBanner({ ad: newAd, isLoading, className, ...props }) {
  const [ad, setAd] = useState(newAd);
  const router = useRouter();

  useEffect(() => {
    if (newAd && !ad) {
      setAd(newAd);
    }
  }, [router.asPath, newAd, ad]);

  if (isLoading || (newAd && !ad)) {
    return <AdBannerLoading />;
  }

  if (!ad) {
    return null;
  }

  const link = ad.source_url || `/${ad.owner_username}/${ad.slug}`;
  const isAdToExternalLink = isExternalLink(link);
  const domain = isAdToExternalLink ? `(${getDomain(link)})` : '';
  const title = truncate(ad.title, 70);

  return (
    <aside className={cn('grid gap-2 rounded-2xl border border-dashed border-border p-5', className)} {...props}>
      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Publicidade</p>

      <Link
        className="inline-flex items-start gap-1 font-semibold text-foreground hover:text-primary"
        href={link}
        rel={isTrustedDomain(link) ? undefined : 'nofollow'}>
        <span className="break-words">
          {title} {domain}
        </span>
        {isAdToExternalLink ? <LinkExternalIcon className="mt-1 shrink-0" size={14} /> : null}
      </Link>

      <p className="overflow-hidden text-xs text-muted-foreground">
        Contribuindo com{' '}
        <Tooltip text={`Autor: ${ad.owner_username}`} direction="nw">
          <Link className="text-muted-foreground hover:text-foreground" href={`/${ad.owner_username}`}>
            @{ad.owner_username}
          </Link>
        </Tooltip>
      </p>
    </aside>
  );
}

function AdBannerLoading() {
  const spaceBetweenRows = 8;
  const titleHeight = 16;
  const titleY = 2;

  return (
    <SkeletonLoader
      title="Carregando publicação patrocinada..."
      style={{ height: '2.3rem', width: '100%' }}
      uniqueKey="ad-loading">
      <rect x="0" y={titleY} rx="5" ry="5" width="600" height={titleHeight} />
      <rect x="0" y={titleY + spaceBetweenRows + titleHeight} rx="5" ry="5" width="180" height="12" />
    </SkeletonLoader>
  );
}
