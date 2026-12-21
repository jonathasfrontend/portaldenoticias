import { MoonIcon, SunIcon } from '@/TabNewsUI/icons';
import { useTheme } from '@/ThemeProvider';

const OPTIONS = [
  { mode: 'dark', label: 'Tema escuro', text: null, icon: MoonIcon },
  { mode: 'auto', label: 'Tema automático', text: 'Auto', icon: null },
  { mode: 'light', label: 'Tema claro', text: null, icon: SunIcon },
];

export default function ThemeSelector({ onSelect, className, ...props }) {
  const { colorMode, setColorMode } = useTheme();

  function handleSelect(mode) {
    setColorMode(mode);
    onSelect?.(mode);
  }

  return (
    <div role="group" className={className} {...props}>
      {OPTIONS.map(({ mode, label, text, icon: Icon }) => (
        <button
          key={mode}
          type="button"
          aria-label={label}
          aria-pressed={colorMode === mode}
          onClick={() => handleSelect(mode)}>
          {Icon ? <Icon /> : text}
        </button>
      ))}
    </div>
  );
}

export function ThemeSwitcher({ ...props }) {
  const { resolvedColorMode, setColorMode } = useTheme();
  const isLight = resolvedColorMode === 'light';

  function handleSwitchMode() {
    setColorMode(isLight ? 'dark' : 'light');
  }

  return (
    <button type="button" aria-label='Alternar tema entre "claro" e "escuro"' onClick={handleSwitchMode} {...props}>
      {isLight ? <MoonIcon size={16} /> : <SunIcon size={16} />}
    </button>
  );
}
