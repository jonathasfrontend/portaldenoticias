import breaks from '@bytemd/plugin-breaks';
import gemoji from '@bytemd/plugin-gemoji';
import gfm from '@bytemd/plugin-gfm';
import gfmLocale from '@bytemd/plugin-gfm/locales/pt_BR.json';
import highlightSsr from '@bytemd/plugin-highlight-ssr';
import math from '@bytemd/plugin-math';
import mathLocale from '@bytemd/plugin-math/locales/pt_BR.json';
import mermaid from '@bytemd/plugin-mermaid';
import mermaidLocale from '@bytemd/plugin-mermaid/locales/pt_BR.json';
import { Editor as ByteMdEditor, Viewer as ByteMdViewer } from '@bytemd/react';
import { isTrustedDomain } from '@tabnews/helpers';
import byteMDLocale from 'bytemd/locales/pt_BR.json';
import { useEffect, useMemo, useRef } from 'react';

import { cn } from '@/lib/utils';
import { useThemeSafe } from '@/ThemeProvider';

import { EditorStyles } from './editor-styles.js';
import { anchorHeadersPlugin } from './plugins/anchor-headers.js';
import { copyCodeToClipboardPlugin } from './plugins/copy-code-to-clipboard.js';
import { externalLinksPlugin } from './plugins/external-links.js';
import { removeDuplicateClobberPrefix } from './plugins/remove-duplicate-clobber-prefix.js';

const shouldAddNofollowDefault = (url) => !isTrustedDomain(url);

function bytemdPlugins({ areLinksTrusted, clobberPrefix, resolvedColorMode, shouldAddNofollow }) {
  const mermaidTheme = resolvedColorMode === 'dark' ? 'dark' : 'default';
  const plugins = [
    gfm({ locale: gfmLocale }),
    highlightSsr(),
    math({
      locale: mathLocale,
      katexOptions: { output: 'html' },
    }),
    breaks(),
    gemoji(),
    copyCodeToClipboardPlugin(),
    mermaid({ locale: mermaidLocale, theme: mermaidTheme }),
    anchorHeadersPlugin({ prefix: clobberPrefix ?? 'user-content-' }),
    removeDuplicateClobberPrefix({ clobberPrefix }),
  ];

  if (!areLinksTrusted) {
    plugins.push(externalLinksPlugin({ shouldAddNofollow }));
  }

  return plugins;
}

function usePlugins({ areLinksTrusted, clobberPrefix, shouldAddNofollow }) {
  const { resolvedColorMode } = useThemeSafe();

  return useMemo(
    () => bytemdPlugins({ areLinksTrusted, clobberPrefix, resolvedColorMode, shouldAddNofollow }),
    [areLinksTrusted, clobberPrefix, resolvedColorMode, shouldAddNofollow],
  );
}

export default function Viewer({
  value,
  areLinksTrusted = false,
  clobberPrefix,
  shouldAddNofollow = shouldAddNofollowDefault,
  ...rest
}) {
  const { resolvedColorMode } = useThemeSafe();
  const normalizedClobberPrefix = clobberPrefix == null ? undefined : clobberPrefix.toLowerCase();
  const plugins = usePlugins({ areLinksTrusted, clobberPrefix: normalizedClobberPrefix, shouldAddNofollow });
  const key = `${resolvedColorMode}:${normalizedClobberPrefix ?? ''}:${areLinksTrusted ? 't' : 'f'}`;

  return (
    <ByteMdViewer
      key={key}
      sanitize={sanitize({ clobberPrefix: normalizedClobberPrefix })}
      remarkRehype={{ clobberPrefix: normalizedClobberPrefix }}
      plugins={plugins}
      value={value}
      {...rest}
    />
  );
}

export function Editor({
  areLinksTrusted = false,
  clobberPrefix,
  editorConfig = {},
  initialHeight = '30vh',
  isInvalid,
  mode = 'split',
  onKeyDown,
  shouldAddNofollow = shouldAddNofollowDefault,
  value,
  ...rest
}) {
  const normalizedClobberPrefix = clobberPrefix == null ? undefined : clobberPrefix.toLowerCase();
  const plugins = usePlugins({ areLinksTrusted, clobberPrefix: normalizedClobberPrefix, shouldAddNofollow });
  const editorRef = useRef();

  useEffect(() => {
    const element = editorRef.current;
    if (element?.addEventListener && onKeyDown) {
      element.addEventListener('keydown', onKeyDown);
    }

    return () => element?.removeEventListener?.('keydown', onKeyDown);
  }, [onKeyDown]);

  useEffect(() => {
    editorRef.current
      ?.getElementsByClassName('bytemd-toolbar-right')[0]
      ?.querySelector('[bytemd-tippy-path="2"]')
      ?.click();
  }, []);

  return (
    <div ref={editorRef} className={cn('w-full', isInvalid && 'is-invalid')}>
      <ByteMdEditor
        plugins={plugins}
        mode={mode}
        locale={byteMDLocale}
        sanitize={sanitize({ clobberPrefix: normalizedClobberPrefix })}
        editorConfig={{ autocapitalize: 'sentences', inputStyle: 'contenteditable', spellcheck: true, ...editorConfig }}
        remarkRehype={{ clobberPrefix: normalizedClobberPrefix }}
        value={value}
        {...rest}
      />
      <EditorStyles height={initialHeight} mode={mode} />
    </div>
  );
}

function sanitize(schemaOptions = {}) {
  return (schema) => {
    const nextSchema = { ...schema, ...schemaOptions };
    nextSchema.attributes['*'] = nextSchema.attributes['*'].filter(
      (attribute) => !['className', 'target'].includes(attribute),
    );
    nextSchema.attributes['*'].push(['className', /^hljs|^language-|^bytemd-mermaid$|^math/]);
    return nextSchema;
  };
}
