import { languages } from '@/lib/languages';

export function ChannelGrid() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {languages.filter((c) => c.enabled).map((c) => {
        const hasYt = !!c.youtubeUrl;
        const hasSocial = !!(c.facebookUrl || c.instagramUrl || c.threadsUrl || c.whatsappUrl);
        return (
          <article
            key={c.code}
            dir={c.rtl ? 'rtl' : 'ltr'}
            className="card group flex flex-col"
          >
            <div className="flex items-start justify-between gap-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-silver/70">
                {c.name}
              </span>
              <span className="text-gold/60 transition group-hover:text-gold">★</span>
            </div>
            <p className="mt-4 font-display text-2xl text-white">{c.nativeBrand}</p>
            <p className="mt-1 text-xs text-silver/60">Star Hindis · {c.name}</p>
            <p className="mt-2 text-xs text-silver/50">{c.subdomain}</p>
            <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
              <span className={`rounded-full px-2 py-0.5 ${hasYt ? 'bg-gold/20 text-gold' : 'bg-white/5 text-silver/60'}`}>
                YouTube: {hasYt ? 'Live' : 'Coming Soon'}
              </span>
              <span className={`rounded-full px-2 py-0.5 ${hasSocial ? 'bg-gold/20 text-gold' : 'bg-white/5 text-silver/60'}`}>
                Social: {hasSocial ? 'Live' : 'Coming Soon'}
              </span>
            </div>
            <div className="mt-5">
              <a
                href={`https://${c.subdomain}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-ghost !px-4 !py-2 text-xs"
              >
                Visit Channel
              </a>
            </div>
          </article>
        );
      })}
    </div>
  );
}
