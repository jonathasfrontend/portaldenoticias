import { useEffect, useState } from 'react';

import { ChevronUpIcon } from '@/TabNewsUI/icons';

export default function GoToTopButton({ target = 'header' }) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;

    const targetElement = document.getElementById(target);
    if (!targetElement) return undefined;

    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(!entry.isIntersecting);
    });

    observer.observe(targetElement);
    return () => observer.disconnect();
  }, [target]);

  if (typeof IntersectionObserver === 'undefined') return null;
  if (!isVisible) return null;

  function handleClick() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <button
      type="button"
      aria-label="Retornar ao topo"
      onClick={handleClick}
      className="fixed bottom-6 right-6 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
      <ChevronUpIcon size={20} />
    </button>
  );
}
