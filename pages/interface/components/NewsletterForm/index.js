import { useState } from 'react';

import { ButtonWithLoader } from '@/TabNewsUI';
import { Alert, AlertDescription } from '@/ui/alert';
import { Input } from '@/ui/input';
import { Label } from '@/ui/label';
import { createErrorMessage } from 'pages/interface';

const initialMessage = null;

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState(initialMessage);

  async function handleSubmit(event) {
    event.preventDefault();

    setIsLoading(true);
    setMessage(null);

    const response = await fetch('/api/v1/subscriptions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email, frequency }),
    });

    const responseBody = await response.json();

    setIsLoading(false);

    if (response.ok) {
      setMessage({
        variant: 'success',
        text: 'Enviamos um e-mail de confirmação. Confirme a inscrição para começar a receber o resumo diário.',
      });
      setEmail('');
      return;
    }

    setMessage({
      variant: 'danger',
      text: createErrorMessage(responseBody),
    });
  }

  return (
    <section
      aria-labelledby="newsletter-title"
      className="mt-6 w-full rounded-2xl border border-border bg-card p-6 text-card-foreground">
      <h2 id="newsletter-title" className="font-display text-xl font-semibold tracking-tight">
        Receba o resumo diário
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        As principais notícias do dia no seu e-mail. Sem spam; cancele com um clique.
      </p>

      {message ? (
        <Alert
          className={`mt-4 ${message.variant === 'danger' ? 'border-destructive/50 text-destructive' : 'border-primary/30 text-foreground'}`}>
          <AlertDescription>{message.text}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-4 flex flex-wrap items-end gap-3">
        <div className="min-w-[260px] flex-1 space-y-2">
          <Label htmlFor="newsletter-email">E-mail</Label>
          <Input
            id="newsletter-email"
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        <div className="w-full space-y-2 sm:w-[180px] sm:flex-none">
          <Label htmlFor="newsletter-frequency">Frequência</Label>
          <select
            id="newsletter-frequency"
            name="frequency"
            aria-label="Frequência do resumo"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value)}
            className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
            <option value="daily">Diária</option>
            <option value="weekly">Semanal</option>
          </select>
        </div>

        <ButtonWithLoader type="submit" isLoading={isLoading} variant="primary">
          Assinar
        </ButtonWithLoader>
      </form>
    </section>
  );
}
