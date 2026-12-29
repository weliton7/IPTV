import type { ComponentChildren } from 'preact';
import { Focusable } from './Focusable';

interface ButtonProps {
  children: ComponentChildren;
  onClick: () => void;
  variant?: 'default' | 'primary' | 'ghost' | 'danger';
  autofocus?: boolean;
  focusKey?: string;
  class?: string;
  ariaLabel?: string;
}

export function Button(props: ButtonProps) {
  const variant = props.variant && props.variant !== 'default' ? `btn--${props.variant}` : '';
  return (
    <Focusable
      class={`btn ${variant} ${props.class ?? ''}`}
      onClick={props.onClick}
      autofocus={props.autofocus}
      focusKey={props.focusKey}
      aria-label={props.ariaLabel}
    >
      {props.children}
    </Focusable>
  );
}
