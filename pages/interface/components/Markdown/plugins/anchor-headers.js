import rehypeSlug from 'rehype-slug';

export function anchorHeadersPlugin(options) {
  return {
    rehype: (processor) => processor.use(() => rehypeSlug(options)),
  };
}
