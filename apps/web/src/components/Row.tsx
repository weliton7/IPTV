import { toChildArray, type ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Focusable } from './Focusable';
import { t } from '../i18n';
import { WINDOW_SIZE } from './window';

interface SectionRowProps {
  title: string;
  more?: { label?: string; onClick: () => void; focusKey?: string };
  children: ComponentChildren;
}

export function SectionRow(props: SectionRowProps) {
  const items = toChildArray(props.children).filter((child) => child !== null && child !== undefined);
  const [limit, setLimit] = useState(Math.min(items.length, WINDOW_SIZE));

  useEffect(() => {
    setLimit(Math.min(items.length, WINDOW_SIZE));
  }, [items.length]);

  const visible = items.slice(0, limit);
  const hasMore = limit < items.length;

  return (
    <section class="row" aria-label={props.title}>
      <div class="section-title">
        <h2>{props.title}</h2>
        {props.more && (
          <Focusable
            class="row__more"
            focusKey={props.more.focusKey ?? `more:${props.title}`}
            onClick={props.more.onClick}
          >
            {props.more.label ?? `${t('common.seeAll')} →`}
          </Focusable>
        )}
      </div>
      <div
        class="row__scroller"
        onScroll={(event) => {
          if (!hasMore) return;
          const element = event.currentTarget;
          if (element.scrollLeft + element.clientWidth > element.scrollWidth - 320) {
            setLimit((current) => Math.min(current + WINDOW_SIZE, items.length));
          }
        }}
      >
        {visible}
      </div>
    </section>
  );
}
