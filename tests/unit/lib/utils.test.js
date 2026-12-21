import { cn } from '@/lib/utils';

describe('lib/utils cn', () => {
  it('junta classes simples e ignora condicionais falsas', () => {
    const incluirB = false;

    expect(cn('a', incluirB && 'b', 'c')).toBe('a c');
  });

  it('resolve conflito de classes Tailwind pela última', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
    expect(cn('bg-background', 'bg-card')).toBe('bg-card');
    expect(cn('rounded-lg', 'rounded-sm')).toBe('rounded-sm');
  });

  it('aceita objetos e arrays condicionais', () => {
    expect(cn('base', { ativo: true, oculto: false }, ['extra', null, undefined])).toBe('base ativo extra');
    expect(cn(['a', ['b', { c: true }]])).toBe('a b c');
  });
});
