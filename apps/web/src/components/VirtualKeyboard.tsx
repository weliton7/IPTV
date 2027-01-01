import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Focusable } from './Focusable';
import { setKeyboardOpen } from '../navigation/spatial';

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
const LETTERS = [
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['z', 'x', 'c', 'v', 'b', 'n', 'm']
];
// Senhas Xtream e URLs usam estes símbolos; a tecla mostra exatamente o que insere.
const SYMBOLS = [
  ['@', '#', '$', '%', '&', '*', '(', ')', '+', '=', '~', '^'],
  ['!', '?', ',', ';', ':', "'", '"', '-', '_', '.', '/']
];

// Nomes de listas e perfis em português; a tecla aplica Shift também aqui.
const ACCENTS = ['á', 'é', 'í', 'ó', 'ú', 'ç', 'ã', 'õ', 'â', 'ê', 'ô'];

const isLetter = (character: string): boolean => /^[a-záéíóúçãõâêô]$/.test(character);

interface VirtualKeyboardProps {
  value: string;
  /** Recebe o texto a anexar; o formulário deve atualizar por função (prev => next). */
  onInsert: (text: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onSubmit?: () => void;
  maxLength?: number;
  submitLabel?: string;
}

export function VirtualKeyboard(props: VirtualKeyboardProps) {
  const { value, onInsert, onBackspace, onClear, maxLength = 180, onSubmit } = props;
  const [shift, setShift] = useState(false);

  // Refs mantêm os listeners estáveis; os callbacks são funcionais no pai.
  const onInsertRef = useRef(onInsert);
  const onBackspaceRef = useRef(onBackspace);

  useEffect(() => {
    onInsertRef.current = onInsert;
    onBackspaceRef.current = onBackspace;
  });

  // useLayoutEffect: keyboardOpen precisa valer antes da primeira tecla e antes
  // de o navegador pintar o teclado.
  useLayoutEffect(() => {
    setKeyboardOpen(true);
    const onType = (event: Event) => onInsertRef.current((event as CustomEvent<string>).detail);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Backspace') {
        event.preventDefault();
        onBackspaceRef.current();
      }
    };
    window.addEventListener('leveiptv:type', onType);
    window.addEventListener('keydown', onKey);
    return () => {
      setKeyboardOpen(false);
      window.removeEventListener('leveiptv:type', onType);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const shown = (character: string): string => (shift && isLetter(character) ? character.toUpperCase() : character);
  const insert = (text: string) => {
    if (value.length + text.length > maxLength) return;
    onInsert(text);
  };

  return (
    <div class="keyboard" role="group" aria-label="Teclado na tela">
      {[DIGITS, ...LETTERS, ACCENTS, ...SYMBOLS].map((row, rowIndex) => (
        <div class="keyboard__row" key={rowIndex}>
          {row.map((character) => (
            <Focusable
              key={`${rowIndex}-${character}`}
              class="key"
              aria-label={shown(character)}
              onClick={() => insert(shown(character))}
            >
              {shown(character)}
            </Focusable>
          ))}
        </div>
      ))}
      <div class="keyboard__row">
        <Focusable
          class="key key--wide"
          aria-label="Maiúsculas"
          aria-pressed={shift}
          onClick={() => setShift((current) => !current)}
        >
          ⇧ ABC
        </Focusable>
        <Focusable class="key key--wide" onClick={() => insert(' ')} aria-label="Espaço">
          Espaço
        </Focusable>
        <Focusable class="key" onClick={onBackspace} aria-label="Apagar">
          Apagar
        </Focusable>
        <Focusable class="key" onClick={onClear} aria-label="Limpar">
          Limpar
        </Focusable>
        {onSubmit && (
          <Focusable class="key key--wide" onClick={onSubmit} aria-label={props.submitLabel ?? 'Confirmar'}>
            {props.submitLabel ?? 'OK'}
          </Focusable>
        )}
      </div>
    </div>
  );
}
