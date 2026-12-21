import { useState } from 'react';

import { ButtonWithLoader } from '@/TabNewsUI';
import { Input } from '@/ui/input';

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
    <form onSubmit={handleSubmit} className="flex flex-wrap items-center gap-2">
      <Input
        type="datetime-local"
        aria-label="Data e hora do agendamento"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        disabled={disabled || isLoading}
        className="w-auto"
      />
      <ButtonWithLoader type="submit" isLoading={isLoading} disabled={disabled} size="small" variant="primary">
        Agendar
      </ButtonWithLoader>
      {errorMessage && (
        <span role="alert" className="text-sm text-destructive">
          {errorMessage}
        </span>
      )}
    </form>
  );
}
