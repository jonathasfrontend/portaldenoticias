import embed from 'models/embed.js';

export default function VideoEmbed({ src, title, ...props }) {
  const parsedEmbed = embed.parseEmbed(src);

  if (!parsedEmbed) {
    return null;
  }

  if (parsedEmbed.kind === 'audio') {
    return (
      <figure className="mt-2 mb-3 grid w-full max-w-full gap-1" {...props}>
        <audio controls preload="metadata" src={parsedEmbed.src} className="w-full max-w-full">
          <track kind="captions" />
        </audio>
        {title && <figcaption className="text-xs text-muted-foreground">{title}</figcaption>}
      </figure>
    );
  }

  return (
    <figure className="mt-2 mb-3 grid w-full max-w-full gap-1" {...props}>
      <div className="relative w-full max-w-full pb-[56.25%]">
        <iframe
          src={parsedEmbed.src}
          title={title || 'Vídeo incorporado'}
          loading="lazy"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full max-w-full border-0"
        />
      </div>
      {title && <figcaption className="text-xs text-muted-foreground">{title}</figcaption>}
    </figure>
  );
}
