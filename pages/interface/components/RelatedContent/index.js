import { Link, PastTime } from '@/TabNewsUI';

export default function RelatedContent({ related, title = 'Leia também', ...props }) {
  if (!related?.length) {
    return null;
  }

  return (
    <section
      aria-labelledby="related-content-heading"
      className="mt-4 w-full rounded-2xl border border-border p-5"
      {...props}>
      <h2 id="related-content-heading" className="mb-3 text-lg font-semibold">
        {title}
      </h2>

      <ul className="m-0 grid list-none gap-3 p-0">
        {related.map((content) => (
          <li key={content.id} className="grid gap-1">
            <Link href={`/${content.owner_username}/${content.slug}`} className="font-semibold break-words">
              {content.title}
            </Link>
            <p className="m-0 text-xs text-muted-foreground">
              {content.owner_username} · <PastTime date={content.published_at || content.created_at} direction="n" />
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
