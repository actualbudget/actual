type VideoProps = {
  src: string;
  poster: string;
  label: string;
};

export function Video({ src, poster, label }: VideoProps) {
  return (
    <video
      controls
      muted
      playsInline
      preload="none"
      src={src}
      poster={poster}
      aria-label={label}
      style={{
        width: '100%',
        aspectRatio: '16 / 9',
        borderRadius: 8,
        marginBottom: 'var(--ifm-leading)',
      }}
    />
  );
}
