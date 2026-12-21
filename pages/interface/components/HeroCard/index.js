export default function HeroCard({ imageUrl, imageAlt, caption, credit, subtitle, title, href }) {
  if (!imageUrl && !subtitle && !title) return null;

  const TitleTag = href ? 'a' : 'p';

  return (
    <div className="mt-4 grid gap-3">
      {title ? (
        <TitleTag
          {...(href ? { href } : {})}
          className="font-display text-2xl font-semibold tracking-tight text-foreground hover:underline">
          {title}
        </TitleTag>
      ) : null}
      {subtitle ? <p className="text-lg leading-relaxed text-muted-foreground">{subtitle}</p> : null}
      {imageUrl ? (
        <figure className="grid gap-2">
          <div className="overflow-hidden rounded-2xl bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={imageAlt || ''}
              className="aspect-[16/10] h-auto w-full object-cover"
              loading="lazy"
            />
          </div>
          {(caption || credit) && (
            <figcaption className="text-xs text-muted-foreground">
              {caption}
              {caption && credit ? ' ' : ''}
              {credit ? <span className="opacity-80">Crédito: {credit}</span> : null}
            </figcaption>
          )}
        </figure>
      ) : null}
    </div>
  );
}
