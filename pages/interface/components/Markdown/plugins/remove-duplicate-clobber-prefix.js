export function removeDuplicateClobberPrefix({ clobberPrefix = 'user-content-' }) {
  function process(node) {
    if (node.properties?.id) {
      node.properties.id = node.properties.id.replace(new RegExp(`^(${clobberPrefix}){2,}`), clobberPrefix);
    }

    if (node.children) {
      node.children.forEach((child) => process(child));
    }
  }

  return {
    rehype: (processor) => processor.use(() => (tree) => process(tree)),
  };
}
