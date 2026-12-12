import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { Box, Button, DefaultLayout, Flash, FormControl, Heading, Text, TextInput } from '@/TabNewsUI';
import { createErrorMessage, useUser } from 'pages/interface';

// Espelha POST/PATCH de `pages/api/v1/sections`: exige `manage:sections`.
const SECTION_FEATURES = ['manage:sections'];

export default function EditoriasPage() {
  const router = useRouter();
  const { user, isLoading: isUserLoading } = useUser();

  const canManage = user?.features?.some((feature) => SECTION_FEATURES.includes(feature));

  const { data: sectionsData, mutate: mutateSections } = useSWR(canManage ? '/api/v1/sections' : null);

  const sections = sectionsData ?? [];

  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [position, setPosition] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [message, setMessage] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');

  useEffect(() => {
    if (!isUserLoading && !user) {
      router.push('/login?redirect=/painel/editorias');
    }
  }, [isUserLoading, user, router]);

  async function handleCreate(event) {
    event.preventDefault();
    setMessage(null);
    setIsSubmitting(true);

    try {
      const response = await fetch('/api/v1/sections', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          slug: slug || undefined,
          position: position === '' ? undefined : Number(position),
        }),
      });

      const responseBody = await response.json();

      if (!response.ok) {
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({ variant: 'success', text: `Editoria "${responseBody.name}" criada.` });
      setName('');
      setSlug('');
      setPosition('');
      mutateSections();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível criar a editoria.' });
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRename(sectionId) {
    setMessage(null);

    if (!editingName.trim()) {
      setEditingId(null);
      return;
    }

    try {
      const response = await fetch(`/api/v1/sections/${sectionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: editingName.trim() }),
      });

      if (!response.ok) {
        const responseBody = await response.json().catch(() => ({}));
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      setMessage({ variant: 'success', text: 'Editoria renomeada.' });
      setEditingId(null);
      setEditingName('');
      mutateSections();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível renomear a editoria.' });
    }
  }

  // Reordenação com auto-save: cada mudança de posição dispara PATCH.
  async function handleReposition(section, event) {
    const rawValue = event.target.value;

    if (rawValue === '') return;

    const position = Number(rawValue);

    if (!Number.isInteger(position) || position < 0) return;

    setMessage(null);

    try {
      const response = await fetch(`/api/v1/sections/${section.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ position }),
      });

      if (!response.ok) {
        const responseBody = await response.json().catch(() => ({}));
        setMessage({ variant: 'danger', text: createErrorMessage(responseBody) });
        return;
      }

      mutateSections();
    } catch {
      setMessage({ variant: 'danger', text: 'Não foi possível reordenar a editoria.' });
    }
  }

  if (isUserLoading) {
    return (
      <DefaultLayout metadata={{ title: 'Editorias' }}>
        <Heading>Carregando...</Heading>
      </DefaultLayout>
    );
  }

  if (!user || !canManage) {
    return (
      <DefaultLayout metadata={{ title: 'Editorias' }}>
        <Flash variant="danger">Você não possui permissão para gerenciar editorias.</Flash>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Editorias' }}>
      <Box sx={{ width: '100%' }}>
        <Heading as="h1" sx={{ mb: 2 }}>
          Editorias
        </Heading>
        <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
          Editorias organizam as matérias da redação e aparecem na navegação e no editor de conteúdo. O slug é imutável:
          define a URL <code>/editoria/[slug]</code>.
        </Text>

        {message && (
          <Flash variant={message.variant} sx={{ mb: 3 }}>
            {message.text}
          </Flash>
        )}

        <Box
          as="form"
          onSubmit={handleCreate}
          sx={{
            display: 'grid',
            gap: 3,
            p: 4,
            mb: 4,
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: 'border.default',
            borderRadius: '6px',
          }}>
          <Heading as="h2" sx={{ fontSize: 2 }}>
            Criar editoria
          </Heading>

          <FormControl id="section-name">
            <FormControl.Label>Nome da editoria</FormControl.Label>
            <TextInput
              contrast
              name="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Ex.: Economia"
              required
              block
            />
          </FormControl>

          <FormControl id="section-slug">
            <FormControl.Label>Slug (opcional)</FormControl.Label>
            <TextInput
              contrast
              name="slug"
              value={slug}
              onChange={(event) => setSlug(event.target.value)}
              placeholder="Gerado do nome quando vazio"
              block
            />
            <FormControl.Caption>Imutável depois de criada: define a URL da editoria.</FormControl.Caption>
          </FormControl>

          <FormControl id="section-position">
            <FormControl.Label>Posição (opcional)</FormControl.Label>
            <TextInput
              contrast
              name="position"
              value={position}
              onChange={(event) => setPosition(event.target.value)}
              inputMode="numeric"
              placeholder="0"
              block
            />
          </FormControl>

          <Box>
            <Button type="submit" variant="primary" disabled={isSubmitting || !name.trim()}>
              {isSubmitting ? 'Salvando...' : 'Criar editoria'}
            </Button>
          </Box>
        </Box>

        <Heading as="h2" sx={{ fontSize: 2, mb: 2 }}>
          Editorias ativas
        </Heading>

        {sections.length === 0 ? (
          <Text>Nenhuma editoria criada ainda.</Text>
        ) : (
          <Box as="ul" sx={{ display: 'grid', gap: 2, padding: 0, margin: 0, listStyle: 'none' }}>
            {sections.map((section) => (
              <Box
                as="li"
                key={section.id}
                sx={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 2,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  p: 3,
                  borderWidth: 1,
                  borderStyle: 'solid',
                  borderColor: 'border.default',
                  borderRadius: '6px',
                }}>
                {editingId === section.id ? (
                  <Box sx={{ display: 'flex', gap: 2, flex: 1 }}>
                    <TextInput
                      value={editingName}
                      onChange={(event) => setEditingName(event.target.value)}
                      aria-label={`Novo nome de ${section.name}`}
                      block
                    />
                    <Button size="small" onClick={() => handleRename(section.id)}>
                      Salvar
                    </Button>
                    <Button
                      size="small"
                      variant="invisible"
                      onClick={() => {
                        setEditingId(null);
                        setEditingName('');
                      }}>
                      Cancelar
                    </Button>
                  </Box>
                ) : (
                  <>
                    <Box>
                      <Text sx={{ fontWeight: 'semibold' }}>{section.name}</Text>
                      <Text as="p" sx={{ fontSize: 0, color: 'fg.muted' }}>
                        /editoria/{section.slug}
                        {section.position ? ` · posição ${section.position}` : ''}
                      </Text>
                    </Box>
                    <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                      <TextInput
                        aria-label={`Posição de ${section.name}`}
                        value={section.position ?? 0}
                        onChange={(event) => handleReposition(section, event)}
                        inputMode="numeric"
                        sx={{ width: '80px' }}
                      />
                      <Button
                        size="small"
                        onClick={() => {
                          setEditingId(section.id);
                          setEditingName(section.name);
                        }}>
                        Renomear
                      </Button>
                    </Box>
                  </>
                )}
              </Box>
            ))}
          </Box>
        )}
      </Box>
    </DefaultLayout>
  );
}
