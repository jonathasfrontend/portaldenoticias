import { fireEvent, render } from '@testing-library/react';

const state = vi.hoisted(() => ({
  mode: 'light',
  viewerProps: [],
  editorProps: [],
  mermaidArgs: [],
  gfmArgs: [],
  mathArgs: [],
}));

vi.mock('@/ThemeProvider', () => ({
  useTheme: () => ({ resolvedColorMode: state.mode }),
  useThemeSafe: () => ({ resolvedColorMode: state.mode }),
}));

vi.mock('@bytemd/react', () => ({
  Viewer: (props) => {
    state.viewerProps.push(props);
    return <div data-testid="bytemd-viewer" />;
  },
  Editor: (props) => {
    state.editorProps.push(props);
    return <div data-testid="bytemd-editor" />;
  },
}));

vi.mock('@bytemd/plugin-gfm', () => ({
  default: (args) => {
    state.gfmArgs.push(args);
    return { name: 'gfm' };
  },
}));
vi.mock('@bytemd/plugin-highlight-ssr', () => ({ default: () => ({ name: 'highlight' }) }));
vi.mock('@bytemd/plugin-math', () => ({
  default: (args) => {
    state.mathArgs.push(args);
    return { name: 'math' };
  },
}));
vi.mock('@bytemd/plugin-breaks', () => ({ default: () => ({ name: 'breaks' }) }));
vi.mock('@bytemd/plugin-gemoji', () => ({ default: () => ({ name: 'gemoji' }) }));
vi.mock('@bytemd/plugin-mermaid', () => ({
  default: (args) => {
    state.mermaidArgs.push(args);
    return { name: 'mermaid', args };
  },
}));

import Viewer, { Editor } from '@/Markdown';

function last(arr) {
  return arr[arr.length - 1];
}

function pluginNames(props) {
  return props.plugins.map((p) => p && (p.name || p.type || 'unknown'));
}

describe('Markdown wrapper', () => {
  beforeEach(() => {
    state.mode = 'light';
    state.viewerProps.length = 0;
    state.editorProps.length = 0;
    state.mermaidArgs.length = 0;
    state.gfmArgs.length = 0;
    state.mathArgs.length = 0;
  });

  it('monta plugins do Viewer, sanitize e remarkRehype; mermaid segue o tema', () => {
    const { rerender } = render(<Viewer value="# oi" areLinksTrusted={false} />);

    const props = last(state.viewerProps);
    expect(props.value).toBe('# oi');
    expect(props.remarkRehype).toStrictEqual({ clobberPrefix: undefined });

    expect(state.gfmArgs[0].locale).toBeTruthy();
    expect(state.mathArgs[0].locale).toBeTruthy();
    expect(state.mathArgs[0].katexOptions).toStrictEqual({ output: 'html' });
    expect(state.mermaidArgs[0].locale).toBeTruthy();
    expect(last(state.mermaidArgs).theme).toBe('default');

    // areLinksTrusted=false => inclui external-links (último plugin)
    const names = pluginNames(props);
    expect(names.filter((n) => n === 'gfm').length).toBe(1);
    expect(names.filter((n) => n === 'mermaid').length).toBe(1);
    expect(names[names.length - 1]).toBe('external-links');

    const schema = { attributes: { '*': ['className', 'target', 'id'], code: ['className'] } };
    const out = props.sanitize(schema);
    expect(out.clobberPrefix).toBeUndefined();
    expect(out.attributes['*'].some((a) => a === 'className' || a === 'target')).toBe(false);
    const classRule = out.attributes['*'].find((a) => Array.isArray(a) && a[0] === 'className');
    expect(classRule).toBeTruthy();
    expect(classRule[1].test('hljs')).toBe(true);
    expect(classRule[1].test('language-js')).toBe(true);
    expect(classRule[1].test('bytemd-mermaid')).toBe(true);
    expect(classRule[1].test('math')).toBe(true);
    expect(classRule[1].test('evil')).toBe(false);

    const pluginsBefore = props.plugins;
    state.mode = 'dark';
    rerender(<Viewer value="# oi" areLinksTrusted={false} />);
    expect(last(state.mermaidArgs).theme).toBe('dark');
    expect(last(state.viewerProps).plugins).not.toBe(pluginsBefore);
  });

  it('normaliza clobberPrefix para lower-case e omite external-links quando links são confiáveis', () => {
    render(<Viewer value="x" areLinksTrusted={true} clobberPrefix="Foo-" />);
    const props = last(state.viewerProps);
    expect(props.remarkRehype).toStrictEqual({ clobberPrefix: 'foo-' });
    const names = pluginNames(props);
    expect(names).not.toContain('external-links');
  });

  it('Editor aplica defaults, classe de inválido e repassa keydown', () => {
    const onKeyDown = vi.fn();
    const { container } = render(
      <Editor value="abc" isInvalid={true} onKeyDown={onKeyDown} editorConfig={{ spellcheck: false }} />,
    );

    const props = last(state.editorProps);
    expect(props.mode).toBe('split');
    expect(props.locale).toBeTruthy();
    expect(props.editorConfig.autocapitalize).toBe('sentences');
    expect(props.editorConfig.inputStyle).toBe('contenteditable');
    expect(props.editorConfig.spellcheck).toBe(false);
    expect(props.value).toBe('abc');

    const wrapper = container.firstChild;
    expect(wrapper.className).toContain('is-invalid');

    fireEvent.keyDown(wrapper, { key: 'Enter' });
    expect(onKeyDown).toHaveBeenCalled();
  });
});
