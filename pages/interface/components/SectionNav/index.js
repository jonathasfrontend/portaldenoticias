import useSWR from 'swr';

import { Link } from '@/TabNewsUI';

export default function SectionNav({ sections: sectionsFromProps }) {
  const { data } = useSWR('/api/v1/sections', {
    revalidateOnFocus: false,
  });

  const sections = sectionsFromProps ?? data?.body ?? [];

  if (!sections.length) {
    return null;
  }

  return (
    <nav aria-label="Editorias" className="mb-3 flex w-full gap-3 overflow-x-auto border-b border-border pb-2 text-sm">
      {sections.map((section) => (
        <Link
          key={section.id}
          href={`/editoria/${section.slug}`}
          className="whitespace-nowrap text-muted-foreground no-underline hover:text-foreground hover:underline">
          {section.name}
        </Link>
      ))}
    </nav>
  );
}
