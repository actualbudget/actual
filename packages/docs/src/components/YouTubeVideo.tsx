import { useState } from 'react';
import type { CSSProperties, MouseEvent } from 'react';

type YouTubeVideoProps = {
  id: string;
  poster: string;
  title: string;
};

const frameStyle: CSSProperties = {
  display: 'block',
  position: 'relative',
  width: '100%',
  aspectRatio: '16 / 9',
  border: 0,
  borderRadius: 8,
  overflow: 'hidden',
  marginBottom: 'var(--ifm-leading)',
};

// The player loads on click so that opening the page sends nothing to YouTube.
export function YouTubeVideo({ id, poster, title }: YouTubeVideoProps) {
  const [isPlaying, setIsPlaying] = useState(false);

  if (isPlaying) {
    return (
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`}
        title={title}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        referrerPolicy="strict-origin-when-cross-origin"
        allowFullScreen
        style={frameStyle}
      />
    );
  }

  function play(event: MouseEvent) {
    if (event.metaKey || event.ctrlKey || event.shiftKey) {
      return;
    }
    event.preventDefault();
    setIsPlaying(true);
  }

  return (
    <a
      href={`https://www.youtube.com/watch?v=${id}`}
      aria-label={`Play video: ${title}`}
      onClick={play}
      style={frameStyle}
    >
      <img
        src={poster}
        alt=""
        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
      />
      <svg
        aria-hidden="true"
        viewBox="0 0 96 96"
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '5%',
          width: '11%',
          transform: 'translateX(-50%)',
        }}
      >
        <circle cx="48" cy="48" r="48" fill="#8719e0" />
        <path d="M38 29v38l31-19z" fill="#fff" />
      </svg>
    </a>
  );
}
