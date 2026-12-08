import { useState } from 'react';

import { Box, ButtonWithLoader, Text } from '@/TabNewsUI';

export default function SchedulePicker({ onSchedule, isLoading, disabled }) {
  const [value, setValue] = useState('');
  const [errorMessage, setErrorMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();

    if (!value) {
      setErrorMessage('Escolha data e hora para agendar.');
      return;
    }

    const scheduledAt = new Date(value);

    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      setErrorMessage('A data de agendamento precisa estar no futuro.');
      return;
    }

    setErrorMessage(null);
    await onSchedule(scheduledAt.toISOString());
  }

  return (
    <Box as="form" onSubmit={handleSubmit} sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, alignItems: 'center' }}>
      <Box
        as="input"
        type="datetime-local"
        aria-label="Data e hora do agendamento"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled || isLoading}
        sx={{
          p: 2,
          borderRadius: '6px',
          borderWidth: 1,
          borderStyle: 'solid',
          borderColor: 'border.default',
          backgroundColor: 'canvas.default',
          color: 'fg.default',
        }}
      />
      <ButtonWithLoader type="submit" isLoading={isLoading} disabled={disabled} size="small" variant="primary">
        Agendar
      </ButtonWithLoader>
      {errorMessage && (
        <Text as="span" role="alert" sx={{ color: 'danger.fg', fontSize: 0 }}>
          {errorMessage}
        </Text>
      )}
    </Box>
  );
}
