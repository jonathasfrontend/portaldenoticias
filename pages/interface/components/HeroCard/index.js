export default function HeroCard({ imageUrl, imageAlt, caption, credit, subtitle }) {
  if (!imageUrl && !subtitle) return null;

  return (
    <div className="mt-4 grid gap-3">
      {subtitle ? <p className="text-lg leading-relaxed text-muted-foreground">{subtitle}</p> : null}
      {imageUrl ? (
        <figure className="grid gap-2">
          <div className="overflow-hidden rounded-2xl bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageUrl}
              alt={imageAlt || ''}
              className="aspect-[16/9] h-auto w-full object-cover"
              loading="lazy"
            />
          </div>
          {(caption || credit) && (
            <figcaption className="text-xs text-muted-foreground">
              {caption}
              {caption && credit ? ' ' : ''}
              {credit ? <span className="opacity-80">{credit}</span> : null}
            </figcaption>
          )}
        </figure>
      ) : null}
    </div>
  );
}
