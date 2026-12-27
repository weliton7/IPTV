import { useEffect, useState } from 'preact/hooks';
import { Modal } from './Modal';
import { PinPad } from './PinPad';
import { checkParentalPin } from '../store';
import { pinRequest, resolvePin } from '../ui/parental';
import { t } from '../i18n';

export function PinPrompt() {
  const request = pinRequest.value;
  const [digits, setDigits] = useState('');
  const [error, setError] = useState(false);

  useEffect(() => {
    setDigits('');
    setError(false);
  }, [request]);

  useEffect(() => {
    if (!request || digits.length !== 4) return;
    let cancelled = false;
    void checkParentalPin(digits).then((allowed) => {
      if (cancelled) return;
      if (allowed) resolvePin(true);
      else {
        setError(true);
        setDigits('');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [digits, request]);

  if (!request) return null;

  return (
    <Modal title={t('parental.title')} hint={t('parental.ask')} onClose={() => resolvePin(false)}>
      {error && <div class="alert alert--error">{t('parental.wrong')}</div>}
      <PinPad value={digits} onChange={setDigits} onSubmit={() => undefined} />
    </Modal>
  );
}
