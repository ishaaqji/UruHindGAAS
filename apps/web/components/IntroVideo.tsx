import { youTubeEmbedUrl } from '@/lib/youtube';
import type { LanguageConfig } from '@/lib/languages';

export function IntroVideo({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const embed = youTubeEmbedUrl(lang.introductionVideoUrl);
  return (
    <div className="card">
      <h3 className="font-display text-xl text-white">{c.introTitle}</h3>
      {embed ? (
        <>
          <div className="mt-4 aspect-video w-full overflow-hidden rounded-xl border border-white/10">
            <iframe
              src={embed}
              title={c.introTitle}
              className="h-full w-full"
              loading="lazy"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          {lang.youtubeUrl && (
            <div className="mt-4">
              <a href={lang.youtubeUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                YouTube
              </a>
            </div>
          )}
        </>
      ) : (
        <div className="mt-4 flex aspect-video w-full items-center justify-center rounded-xl border border-dashed border-white/20 bg-panel2 text-center text-silver/70">
          <div>
            <p className="text-lg">{c.introComingSoon}</p>
          </div>
        </div>
      )}
    </div>
  );
}
