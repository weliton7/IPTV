import { useEffect } from 'preact/hooks';
import { Focusable } from './Focusable';

interface PinPadProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
  length?: number;
}

export function PinPad({ value, onChange, onSubmit, length = 4 }: PinPadProps) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (/^\d$/.test(event.key) && value.length < length) onChange(value + event.key);
      else if (event.key === 'Backspace') onChange(value.slice(0, -1));
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [value, onChange, length]);

  const press = (key: string) => {
    if (key === 'back') onChange(value.slice(0, -1));
    else if (key === 'ok') onSubmit?.();
    else if (value.length < length) onChange(value + key);
  };

  return (
    <div class="stack" style={{ gap: '0.5rem', maxWidth: '16rem' }}>
      <div class="search-bar" aria-live="polite">
        <span class="search-bar__value">
          {'●'.repeat(value.length)}
          {'○'.repeat(Math.max(0, length - value.length))}
        </span>
      </div>
      {[
        ['1', '2', '3'],
        ['4', '5', '6'],
        ['7', '8', '9'],
        ['back', '0', 'ok']
      ].map((row, index) => (
        <div class="keyboard__row" key={index}>
          {row.map((key) => (
            <Focusable
              key={key}
              class="key"
              onClick={() => press(key)}
              aria-label={key === 'back' ? 'Apagar' : key === 'ok' ? 'Confirmar' : key}
            >
              {key === 'back' ? '⌫' : key === 'ok' ? 'OK' : key}
            </Focusable>
          ))}
        </div>
      ))}
    </div>
  );
}
