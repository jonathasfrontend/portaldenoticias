import { useState } from 'react';

import { Box, ButtonWithLoader, Flash, FormControl, Heading, Text, TextInput } from '@/TabNewsUI';
import { createErrorMessage } from 'pages/interface';

export default function NewsletterForm() {
  const [email, setEmail] = useState('');
  const [frequency, setFrequency] = useState('daily');
  const [isLoading, setIsLoading] = useState(false);
  const [message, setMessage] = useState(null);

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
    <Box
      as="section"
      aria-labelledby="newsletter-title"
      sx={{
        width: '100%',
        mt: 4,
        p: 4,
        borderWidth: 1,
        borderStyle: 'solid',
        borderColor: 'border.default',
        borderRadius: '6px',
      }}>
      <Heading as="h2" id="newsletter-title" sx={{ fontSize: 2, mb: 1 }}>
        Receba o resumo diário
      </Heading>
      <Text as="p" sx={{ mb: 3, color: 'fg.muted' }}>
        As principais notícias do dia no seu e-mail. Sem spam; cancele com um clique.
      </Text>

      {message && (
        <Flash variant={message.variant} sx={{ mb: 3 }}>
          {message.text}
        </Flash>
      )}

      <Box as="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexWrap: 'wrap', gap: 3, alignItems: 'end' }}>
        <FormControl sx={{ flex: '1 1 260px' }}>
          <FormControl.Label>E-mail</FormControl.Label>
          <TextInput
            type="email"
            name="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            sx={{ width: '100%' }}
          />
        </FormControl>

        <FormControl sx={{ flex: '0 1 150px' }}>
          <FormControl.Label htmlFor="newsletter-frequency">Frequência</FormControl.Label>
          <Box
            as="select"
            id="newsletter-frequency"
            name="frequency"
            aria-label="Frequência do resumo"
            value={frequency}
            onChange={(event) => setFrequency(event.target.value)}
            sx={{
              width: '100%',
              p: 2,
              borderRadius: '6px',
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'border.default',
              backgroundColor: 'canvas.default',
              color: 'fg.default',
            }}>
            <option value="daily">Diária</option>
            <option value="weekly">Semanal</option>
          </Box>
        </FormControl>

        <ButtonWithLoader type="submit" isLoading={isLoading} variant="primary">
          Assinar
        </ButtonWithLoader>
      </Box>
    </Box>
  );
}
