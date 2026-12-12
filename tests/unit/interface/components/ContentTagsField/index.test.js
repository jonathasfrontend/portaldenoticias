import { fireEvent, render, waitFor } from '@testing-library/react';

import ContentTagsField, { parseTagsInput } from 'pages/interface/components/ContentTagsField';

vi.mock('@/TabNewsUI', () => {
  function TextInput(props) {
    return <input {...props} />;
  }

  const FormControl = ({ children }) => <div>{children}</div>;
  FormControl.Label = function FormControlLabel({ children }) {
    return <label>{children}</label>;
  };
  FormControl.Caption = function FormControlCaption({ children }) {
    return <small>{children}</small>;
  };
  FormControl.Validation = function FormControlValidation({ children }) {
    return <div role="alert">{children}</div>;
  };

  return { FormControl, TextInput };
});

const content = { id: 'c-1', owner_username: 'autor', slug: 'materia' };

describe('parseTagsInput', () => {
  it('separa por vírgula, trima e descarta vazios', () => {
    expect(parseTagsInput('Economia, Juros ,  , Mercado')).toStrictEqual(['Economia', 'Juros', 'Mercado']);
    expect(parseTagsInput(undefined)).toStrictEqual([]);
    expect(parseTagsInput('')).toStrictEqual([]);
  });
});

describe('ContentTagsField', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('faz prefill com os nomes das tags do conteúdo', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve([
              { id: 't1', slug: 'economia', name: 'Economia' },
              { id: 't2', slug: 'juros', name: 'Juros' },
            ]),
        }),
      ),
    );

    const onChange = vi.fn();
    render(<ContentTagsField content={content} value="" onChange={onChange} />);

    await waitFor(() => expect(onChange).toHaveBeenCalledWith('Economia, Juros'));
  });

  it('não sobrescreve o valor digitado quando o prefill chega depois', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve([{ name: 'Economia' }]) })),
    );

    const onChange = vi.fn();
    render(<ContentTagsField content={content} value="Já digitado" onChange={onChange} />);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(onChange).not.toHaveBeenCalled();
  });

  it('edita o valor via onChange do pai', () => {
    // O input é controlado: capturo o valor no momento do evento, antes do
    // React restaurar o value do prop.
    const values = [];
    const onChange = vi.fn((event) => values.push(event.target.value));

    const { getByPlaceholderText } = render(
      <ContentTagsField content={content} value="Economia" onChange={onChange} />,
    );

    fireEvent.change(getByPlaceholderText(/separadas por vírgula/i), { target: { value: 'Economia, Juros' } });

    expect(onChange).toHaveBeenCalledTimes(1);
    expect(values[0]).toBe('Economia, Juros');
  });

  it('prefill atrasado não clobbera o que o usuário digitou enquanto o fetch voava', async () => {
    let resolveFetch;
    const fetchMock = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFetch = () =>
            resolve({
              ok: true,
              status: 200,
              json: () => Promise.resolve([{ name: 'Do Servidor' }]),
            });
        }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const { rerender, getByPlaceholderText } = render(
      <ContentTagsField content={content} value="" onChange={vi.fn()} />,
    );

    // Usuário digita enquanto o GET está em voo: o pai re-renderiza com o
    // valor novo (o que faria o guard `!value` de um closure antigo falhar).
    rerender(<ContentTagsField content={content} value="Digitado pelo autor" onChange={vi.fn()} />);

    resolveFetch();

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());

    // O onChange do prefill não deve disparar de novo.
    expect(getByPlaceholderText(/separadas por vírgula/i).value).toBe('Digitado pelo autor');
  });

  it('não faz prefill para conteúdo novo (sem id)', () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    render(<ContentTagsField content={{ owner_username: 'autor', slug: 'materia' }} value="" onChange={vi.fn()} />);

    expect(fetchMock).not.toHaveBeenCalled();
  });
});
