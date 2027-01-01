import type { ComponentChildren } from 'preact';
import { Button } from './Button';

export function EmptyState({ title, hint, action }: { title: string; hint?: string; action?: ComponentChildren }) {
  return (
    <div class="state">
      <div class="state__icon" aria-hidden="true">
        📺
      </div>
      <h2>{title}</h2>
      {hint && <p class="muted">{hint}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ title, message, onRetry }: { title: string; message?: string; onRetry?: () => void }) {
  return (
    <div class="state">
      <div class="state__icon" aria-hidden="true">
        ⚠️
      </div>
      <h2>{title}</h2>
      {message && <p class="muted">{message}</p>}
      {onRetry && (
        <Button variant="primary" onClick={onRetry} autofocus>
          Tentar novamente
        </Button>
      )}
    </div>
  );
}
