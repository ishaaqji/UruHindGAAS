import type { LanguageConfig } from '@/lib/languages';

type Item = { key: string; label: string; url?: string; handle?: string; enabled?: boolean };

export function SocialPanel({ lang }: { lang: LanguageConfig }) {
  const c = lang.content;
  const items: Item[] = [
    { key: 'youtube', label: 'YouTube', url: lang.youtubeUrl, handle: lang.socialHandles?.youtube, enabled: lang.socialEnabled?.youtube ?? !!lang.youtubeUrl },
    { key: 'facebook', label: 'Facebook', url: lang.facebookUrl, handle: lang.socialHandles?.facebook, enabled: lang.socialEnabled?.facebook ?? !!lang.facebookUrl },
    { key: 'instagram', label: 'Instagram', url: lang.instagramUrl, handle: lang.socialHandles?.instagram, enabled: lang.socialEnabled?.instagram ?? !!lang.instagramUrl },
    { key: 'threads', label: 'Threads', url: lang.threadsUrl, handle: lang.socialHandles?.threads, enabled: lang.socialEnabled?.threads ?? !!lang.threadsUrl },
    { key: 'whatsapp', label: 'WhatsApp', url: lang.whatsappUrl, handle: lang.socialHandles?.whatsapp, enabled: lang.socialEnabled?.whatsapp ?? !!lang.whatsappUrl },
  ];
  return (
    <div className="card">
      <h3 className="font-display text-xl text-white">{c.socialTitle}</h3>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {items.map((it) => (
          <div key={it.key} className="flex items-center justify-between rounded-xl border border-white/10 bg-panel2 px-4 py-3">
            <div>
              <span className="text-sm text-silver">{it.label}</span>
              {it.handle && <span className="ml-2 text-xs text-silver/50">{it.handle}</span>}
            </div>
            {it.enabled && it.url ? (
              <a
                href={it.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-gold hover:underline"
              >
                Open
              </a>
            ) : (
              <span className="text-xs text-silver/60">{c.socialComingSoon}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
