import { useRouter } from 'next/router';
import { useEffect, useState } from 'react';
import useSWR from 'swr';

import { DefaultLayout } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Button } from '@/ui/button';
import { Card, CardContent } from '@/ui/card';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { createErrorMessage, useUser } from 'pages/interface';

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
        <p className="text-sm text-muted-foreground">Carregando...</p>
      </DefaultLayout>
    );
  }

  if (!user || !canManage) {
    return (
      <DefaultLayout metadata={{ title: 'Editorias' }}>
        <Alert variant="destructive">
          <AlertDescription>Você não possui permissão para gerenciar editorias.</AlertDescription>
        </Alert>
      </DefaultLayout>
    );
  }

  return (
    <DefaultLayout metadata={{ title: 'Editorias' }}>
      <div className="w-full space-y-6">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-semibold tracking-tight">Editorias</h1>
          <p className="text-sm text-muted-foreground">
            Editorias organizam as matérias da redação e aparecem na navegação e no editor de conteúdo. O slug é
            imutável: define a URL <code>/editoria/[slug]</code>.
          </p>
        </div>

        {message && (
          <Alert variant={message.variant === 'danger' ? 'destructive' : 'default'}>
            <AlertDescription>{message.text}</AlertDescription>
          </Alert>
        )}

        <Card>
          <CardContent className="p-4">
            <form onSubmit={handleCreate} className="grid gap-4">
              <h2 className="font-display text-xl font-semibold tracking-tight">Criar editoria</h2>

              <div className="space-y-2">
                <Label htmlFor="section-name">Nome da editoria</Label>
                <Input
                  id="section-name"
                  name="name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Ex.: Economia"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="section-slug">Slug (opcional)</Label>
                <Input
                  id="section-slug"
                  name="slug"
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                  placeholder="Gerado do nome quando vazio"
                />
                <p className="text-xs text-muted-foreground">Imutável depois de criada: define a URL da editoria.</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="section-position">Posição (opcional)</Label>
                <Input
                  id="section-position"
                  name="position"
                  value={position}
                  onChange={(event) => setPosition(event.target.value)}
                  inputMode="numeric"
                  placeholder="0"
                />
              </div>

              <div>
                <Button type="submit" disabled={isSubmitting || !name.trim()}>
                  {isSubmitting ? 'Salvando...' : 'Criar editoria'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-3">
          <h2 className="font-display text-2xl font-semibold tracking-tight">Editorias ativas</h2>

          {sections.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhuma editoria criada ainda.</p>
          ) : (
            <ul className="m-0 grid list-none gap-2 p-0">
              {sections.map((section) => (
                <li key={section.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                      {editingId === section.id ? (
                        <div className="flex flex-1 flex-wrap gap-2">
                          <Input
                            value={editingName}
                            onChange={(event) => setEditingName(event.target.value)}
                            aria-label={`Novo nome de ${section.name}`}
                            className="min-w-[220px] flex-1"
                          />
                          <Button size="sm" onClick={() => handleRename(section.id)}>
                            Salvar
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setEditingId(null);
                              setEditingName('');
                            }}>
                            Cancelar
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div>
                            <p className="font-semibold">{section.name}</p>
                            <p className="text-sm text-muted-foreground">
                              /editoria/{section.slug}
                              {section.position ? ` • posição ${section.position}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Input
                              aria-label={`Posição de ${section.name}`}
                              value={section.position ?? 0}
                              onChange={(event) => handleReposition(section, event)}
                              inputMode="numeric"
                              className="w-20"
                            />
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingId(section.id);
                                setEditingName(section.name);
                              }}>
                              Renomear
                            </Button>
                          </div>
                        </>
                      )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DefaultLayout>
  );
}
