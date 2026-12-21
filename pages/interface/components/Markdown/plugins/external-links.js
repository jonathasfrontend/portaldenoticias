import rehypeExternalLinks from 'rehype-external-links';

export function externalLinksPlugin({ shouldAddNofollow = () => true, options = {} } = {}) {
  function createRel(node) {
    const rel = [];
    const url = node.properties?.href;

    if (url) {
      if (shouldAddNofollow(url)) {
        rel.push('nofollow');
      }

      if (node.properties.target === '_blank') {
        rel.push('noopener');
      }
    }

    return rel;
  }

  return {
    name: 'external-links',
    rehype: (processor) => processor.use(() => rehypeExternalLinks({ rel: createRel, ...options })),
  };
}
