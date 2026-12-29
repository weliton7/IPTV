import { initials } from '@leveiptv/core';
import type { Channel } from '@leveiptv/core';
import { AppImage } from './AppImage';
import { Focusable } from './Focusable';

const TMDB_PATH = /^(https?:\/\/image\.tmdb\.org\/t\/p\/)(?:original|w\d+(?:_and_h\d+_bestv2)?)(\/)/i;

/**
 * Capa em tamanho de card (~280 px): no TMDB o provedor entrega 600x900
 * ("w600_and_h900_bestv2"); decodificar isso na TV custava 200-400 ms por
 * linha nova. w342 tem a mesma proporção e cobre o card 280x420.
 */
export function thumbUrl(url?: string): string | undefined {
  if (!url) return url;
  return url.replace(TMDB_PATH, '$1w342$2');
}

interface MediaCardProps {
  title: string;
  image?: string;
  meta?: string;
  badge?: string;
  badgeTone?: 'live' | 'warm';
  progress?: number;
  wide?: boolean;
  favorite?: boolean;
  autofocus?: boolean;
  focusKey?: string;
  onClick: () => void;
  onFocus?: () => void;
}

export function MediaCard(props: MediaCardProps) {
  return (
    <Focusable
      class={`card ${props.wide ? 'card--wide' : ''}`}
      onClick={props.onClick}
      onFocus={props.onFocus}
      autofocus={props.autofocus}
      focusKey={props.focusKey}
      aria-label={props.title}
    >
      {props.badge && (
        <span class={`card__badge ${props.badgeTone === 'live' ? 'card__badge--live' : ''}`}>{props.badge}</span>
      )}
      {props.favorite && <span class="card__badge card__badge--fav">★</span>}
      {props.image ? (
        <AppImage
          class="card__poster"
          src={thumbUrl(props.image)}
          fallback={initials(props.title)}
          fallbackClass="card__poster card__poster--fallback"
        />
      ) : (
        <div class="card__poster card__poster--fallback" aria-hidden="true">
          {initials(props.title)}
        </div>
      )}
      {typeof props.progress === 'number' && props.progress > 0 && (
        <div class="card__progress">
          <span style={{ width: `${Math.round(props.progress * 100)}%` }} />
        </div>
      )}
      <div class="card__body">
        <p class="card__title">{props.title}</p>
        {props.meta && <p class="card__meta">{props.meta}</p>}
      </div>
    </Focusable>
  );
}

interface ChannelCardProps {
  channel: Channel;
  now?: string;
  next?: string;
  autofocus?: boolean;
  focusKey?: string;
  onClick: () => void;
  onFocus?: () => void;
}

export function ChannelCard(props: ChannelCardProps) {
  return (
    <Focusable
      class="card card--channel"
      onClick={props.onClick}
      onFocus={props.onFocus}
      autofocus={props.autofocus}
      focusKey={props.focusKey}
    >
      {props.channel.logo ? (
        <AppImage
          class="card__logo"
          src={props.channel.logo}
          fallback={initials(props.channel.name)}
          fallbackClass="card__logo card__poster--fallback"
        />
      ) : (
        <div class="card__logo card__poster--fallback" aria-hidden="true">
          {initials(props.channel.name)}
        </div>
      )}
      <div class="card__text">
        <p class="card__title">{props.channel.name}</p>
        <p class="card__meta">{props.now ?? props.channel.group ?? ''}</p>
      </div>
    </Focusable>
  );
}
