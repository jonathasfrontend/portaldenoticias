import { Link } from '@/TabNewsUI';

export default function HeroCard({ title, href, imageUrl, imageAlt, caption, credit, subtitle }) {
  if (!title && !subtitle && !imageUrl) {
    return null;
  }

  return (
    <figure className="m-0 mb-3 w-full">
      <div className="grid items-center gap-6 md:grid-cols-2">
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- external editorial image URL; no fixed domain allowlist.
          <img
            src={imageUrl}
            alt={imageAlt ?? ''}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="block aspect-[16/10] w-full rounded-2xl bg-muted object-cover"
          />
        ) : null}

        <div>
          <p className="mb-2 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Destaque</p>

          {title && href ? (
            <h2 className="font-display text-3xl leading-tight text-foreground md:text-4xl">
              <Link className="text-foreground hover:text-primary" href={href}>
                {title}
              </Link>
            </h2>
          ) : null}

          {title && !href ? (
            <h2 className="font-display text-3xl leading-tight text-foreground md:text-4xl">{title}</h2>
          ) : null}

          {subtitle ? <p className="mt-3 text-lg leading-relaxed text-muted-foreground">{subtitle}</p> : null}
        </div>
      </div>

      {(caption || credit) && (
        <figcaption className="mt-2 flex items-start justify-between gap-2 text-xs text-muted-foreground">
          {caption ? <span>{caption}</span> : <span />}
          {credit ? <span className="whitespace-nowrap">Crédito: {credit}</span> : null}
        </figcaption>
      )}
    </figure>
  );
}
