import { signal } from '@preact/signals';
import { requiresPin } from '../store';

interface PinRequest {
  rating?: string;
  group?: string;
  resolve: (allowed: boolean) => void;
}

export const pinRequest = signal<PinRequest | null>(null);

export function requireParental(rating?: string, group?: string): Promise<boolean> {
  if (!requiresPin(rating, group)) return Promise.resolve(true);
  return new Promise((resolve) => {
    pinRequest.value = { rating, group, resolve };
  });
}

export function resolvePin(allowed: boolean): void {
  const request = pinRequest.value;
  pinRequest.value = null;
  request?.resolve(allowed);
}
