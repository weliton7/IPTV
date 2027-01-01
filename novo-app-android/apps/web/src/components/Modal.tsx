import { useEffect, useRef } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Focusable } from './Focusable';
import { scrollIntoViewNearest } from '../navigation/spatial';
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
    // Guarda quem abriu o modal para devolver o foco ao fechar (Voltar, Fechar
    // ou OK): sem isso o foco caía no body e as setas voltavam para o primeiro
    // item da tela, perdendo o lugar onde o usuário estava.
    const opener = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => {
      const target =
        panel.current?.querySelector<HTMLElement>('[data-autofocus="true"]') ??
        panel.current?.querySelector<HTMLElement>('[data-focusable="true"]');
      if (!target) return;
      try {
        target.focus({ preventScroll: true });
      } catch {
        target.focus();
      }
      scrollIntoViewNearest(target);
    }, 40);
    return () => {
      clearTimeout(timer);
      if (
        opener &&
        opener !== document.body &&
        opener.isConnected &&
        opener.matches('[data-focusable="true"]:not([data-disabled="true"])')
      ) {
        try {
          opener.focus({ preventScroll: true });
        } catch {
          opener.focus();
        }
        scrollIntoViewNearest(opener);
      }
    };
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
