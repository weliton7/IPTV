import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Focusable } from './Focusable';
import { t } from '../i18n';

interface ModalProps {
  title: string;
  hint?: string;
  onClose: () => void;
  children: ComponentChildren;
  footer?: ComponentChildren;
  wide?: boolean;
}

export function Modal(props: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      const target =
        panel.current?.querySelector<HTMLElement>('[data-autofocus="true"]') ??
        panel.current?.querySelector<HTMLElement>('[data-focusable="true"]');
      target?.focus();
    }, 40);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div class="modal-backdrop" role="dialog" aria-modal="true" aria-label={props.title}>
      <div class="modal" ref={panel} style={props.wide ? { width: '58rem', maxWidth: '100%' } : undefined}>
        <h2>{props.title}</h2>
        {props.hint && <p class="modal__hint">{props.hint}</p>}
        {props.children}
        <div class="modal__actions">
          {props.footer}
          <Focusable class="btn btn--ghost" onClick={props.onClose} aria-label={t('common.close')}>
            {t('common.close')}
          </Focusable>
        </div>
      </div>
    </div>
  );
}
