import type { ComponentChildren, JSX } from 'preact';

export interface FocusableProps extends Omit<JSX.HTMLAttributes<HTMLDivElement>, 'onClick'> {
  children?: ComponentChildren;
  autofocus?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  onFocus?: () => void;
}

export function Focusable(props: FocusableProps) {
  const { children, autofocus, disabled, class: className, onClick, ...rest } = props;
  return (
    <div
      {...rest}
      tabIndex={0}
      role={rest.role ?? 'button'}
      data-focusable="true"
      data-autofocus={autofocus ? 'true' : undefined}
      data-disabled={disabled ? 'true' : undefined}
      class={`focusable ${className ?? ''}`}
      onClick={disabled ? undefined : onClick}
    >
      {children}
    </div>
  );
}
