import React, { useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import pesantrenMediaBanner from '../../assets/images/pesantren_media_banner_1796364258742.jpg';

interface SocialMediaLinksProps {
  instagram?: string;
  tiktok?: string;
  youtube?: string;
  variant?: 'compact' | 'card' | 'login';
  pondokName?: string;
}

type SocialPlatform = 'instagram' | 'tiktok' | 'youtube';

const DOMAIN_PATTERN = /^(?:https?:\/\/)?(?:www\.|m\.|vt\.|vm\.)?(?:instagram\.com|instagr\.am|tiktok\.com|youtube\.com|youtu\.be)\b/i;

export function normalizeSocialUrl(raw: string | undefined, platform: SocialPlatform): string {
  const val = String(raw || '').trim();
  if (!val) return '';
  if (/^javascript:/i.test(val) || /^data:/i.test(val)) return '';
  if (/^https?:\/\//i.test(val)) return val;
  if (DOMAIN_PATTERN.test(val) || val.includes('.com/') || val.includes('youtu.be/')) {
    return `https://${val.replace(/^\/+/, '')}`;
  }
  const handle = val.replace(/^@+/, '');
  if (!handle) return '';
  if (platform === 'instagram') return `https://instagram.com/${handle}`;
  if (platform === 'tiktok') return `https://tiktok.com/@${handle}`;
  return `https://youtube.com/@${handle}`;
}

export function extractSocialAccountName(raw: string | undefined, platform: SocialPlatform): string {
  const val = String(raw || '').trim();
  if (!val) return '';

  // Plain handle without domain (e.g. "@pondok_ku" or "pondok_ku")
  if (!/^https?:\/\//i.test(val) && !DOMAIN_PATTERN.test(val) && !val.includes('/')) {
    const clean = val.replace(/^@+/, '');
    if (!clean) return '';
    return `@${clean}`;
  }

  try {
    const urlStr = /^https?:\/\//i.test(val) ? val : `https://${val.replace(/^\/+/, '')}`;
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    const segments = parsed.pathname
      .split('/')
      .map((s) => decodeURIComponent(s).trim())
      .filter(Boolean);

    if (platform === 'instagram') {
      const reserved = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'accounts', 'tv', 'direct']);
      const first = segments[0];
      if (first && !reserved.has(first.toLowerCase())) {
        return first.startsWith('@') ? first : `@${first}`;
      }
      return 'Instagram Resmi';
    }

    if (platform === 'tiktok') {
      if (host.startsWith('vt.') || host.startsWith('vm.')) {
        return 'TikTok Resmi';
      }
      const atSeg = segments.find((s) => s.startsWith('@'));
      if (atSeg) return atSeg;
      const reserved = new Set(['t', 'v', 'video', 'explore', 'tag', 'music', 'live']);
      const first = segments[0];
      if (first && !reserved.has(first.toLowerCase())) {
        return `@${first}`;
      }
      return 'TikTok Resmi';
    }

    // YouTube
    if (host.includes('youtu.be')) {
      return 'YouTube Resmi';
    }
    if (segments.length > 0) {
      const first = segments[0];
      if (first.startsWith('@')) return first;
      if ((first.toLowerCase() === 'c' || first.toLowerCase() === 'user') && segments[1]) {
        return segments[1];
      }
      if (first.toLowerCase() === 'channel') {
        return 'Channel YouTube';
      }
      const reserved = new Set(['watch', 'shorts', 'playlist', 'results', 'feed', 'live']);
      if (!reserved.has(first.toLowerCase())) {
        return first;
      }
    }
    return 'YouTube Resmi';
  } catch {
    return platform === 'instagram' ? 'Instagram Resmi' : platform === 'tiktok' ? 'TikTok Resmi' : 'YouTube Resmi';
  }
}

function InstagramIcon({ className = 'w-4 h-4 shrink-0 text-pink-600' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" className={className}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TikTokIcon({ className = 'w-4 h-4 shrink-0 text-slate-900' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
    </svg>
  );
}

function YouTubeIcon({ className = 'w-4 h-4 shrink-0 text-red-600' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <rect x="2.5" y="5.5" width="19" height="13" rx="4" />
      <polygon points="10,9.5 15.5,12 10,14.5" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SocialMediaLinks({
  instagram,
  tiktok,
  youtube,
  variant = 'compact',
  pondokName,
}: SocialMediaLinksProps) {
  const [bannerFailed, setBannerFailed] = useState(false);

  const igUrl = normalizeSocialUrl(instagram, 'instagram');
  const ttUrl = normalizeSocialUrl(tiktok, 'tiktok');
  const ytUrl = normalizeSocialUrl(youtube, 'youtube');

  const channels = [
    igUrl
      ? {
          name: 'Instagram',
          accountName: extractSocialAccountName(instagram, 'instagram'),
          url: igUrl,
          icon: <InstagramIcon />,
          badgeIcon: <InstagramIcon className="w-4 h-4 text-white" />,
          badgeBg: 'bg-gradient-to-br from-pink-500 via-rose-500 to-amber-500',
          colorClass: 'hover:border-pink-300 hover:bg-pink-50/70',
          cardBorder: 'border-pink-200/70 hover:border-pink-300',
          labelColor: 'text-rose-600',
        }
      : null,
    ttUrl
      ? {
          name: 'TikTok',
          accountName: extractSocialAccountName(tiktok, 'tiktok'),
          url: ttUrl,
          icon: <TikTokIcon />,
          badgeIcon: <TikTokIcon className="w-4 h-4 text-white" />,
          badgeBg: 'bg-gradient-to-br from-slate-900 via-slate-800 to-teal-900',
          colorClass: 'hover:border-slate-400 hover:bg-slate-100',
          cardBorder: 'border-teal-200/70 hover:border-teal-300',
          labelColor: 'text-teal-700',
        }
      : null,
    ytUrl
      ? {
          name: 'YouTube',
          accountName: extractSocialAccountName(youtube, 'youtube'),
          url: ytUrl,
          icon: <YouTubeIcon />,
          badgeIcon: <YouTubeIcon className="w-4 h-4 text-white" />,
          badgeBg: 'bg-gradient-to-br from-red-600 to-rose-700',
          colorClass: 'hover:border-red-300 hover:bg-red-50/70',
          cardBorder: 'border-red-200/70 hover:border-red-300',
          labelColor: 'text-red-600',
        }
      : null,
  ].filter(Boolean) as Array<{
    name: string;
    accountName: string;
    url: string;
    icon: React.ReactNode;
    badgeIcon: React.ReactNode;
    badgeBg: string;
    colorClass: string;
    cardBorder: string;
    labelColor: string;
  }>;

  if (channels.length === 0) return null;

  if (variant === 'card') {
    return (
      <section className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-teal-900 text-white border border-emerald-800/80 shadow-sm">
        {/* Pola Kisi Geometris Halus */}
        <svg
          aria-hidden="true"
          className="absolute inset-0 w-full h-full opacity-[0.07] pointer-events-none text-emerald-100"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern id="sosmed-lattice" width="48" height="48" patternUnits="userSpaceOnUse">
              <path d="M24 0L48 24L24 48L0 24Z" fill="none" stroke="currentColor" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#sosmed-lattice)" />
        </svg>

        <div className="relative z-10 flex flex-col lg:flex-row items-stretch">
          {/* Gambar Pemanis Suasana Pondok */}
          <div className="relative lg:w-64 xl:w-72 shrink-0 min-h-[140px] lg:min-h-full overflow-hidden bg-emerald-950">
            {!bannerFailed ? (
              <img
                src={pesantrenMediaBanner}
                alt={`Suasana ${pondokName || 'Pondok Pesantren'}`}
                referrerPolicy="no-referrer"
                onError={() => setBannerFailed(true)}
                className="w-full h-40 lg:h-full object-cover"
              />
            ) : (
              <div className="w-full h-40 lg:h-full bg-gradient-to-br from-emerald-800 via-teal-900 to-amber-800/50 flex items-center justify-center p-4">
                <svg viewBox="0 0 64 64" className="w-12 h-12 text-amber-200/70" fill="none" stroke="currentColor" strokeWidth="1.5">
                  <path d="M12 52V28c0-10 8-18 20-22 12 4 20 12 20 22v24" />
                  <path d="M24 52V36a8 8 0 0 1 16 0v16" />
                  <path d="M8 52h48" />
                </svg>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-emerald-950/75 via-emerald-950/15 to-transparent lg:bg-gradient-to-r lg:from-transparent lg:via-emerald-950/20 lg:to-emerald-950/90 pointer-events-none" />
          </div>

          {/* Konten Judul & Akun Media Sosial Berjajar */}
          <div className="flex-1 p-5 sm:p-6 flex flex-col justify-center gap-4 min-w-0">
            <div>
              <p className="text-xs font-semibold text-amber-300">
                Kanal Informasi &amp; Dakwah
              </p>
              <h3 className="text-base sm:text-lg font-bold text-white mt-0.5 leading-snug">
                Media Sosial Resmi {pondokName || 'Pondok Pesantren'}
              </h3>
              <p className="text-xs text-emerald-100/85 mt-1 leading-relaxed">
                Ikuti dokumentasi kegiatan santri, kajian keislaman, serta pengumuman terbaru dari pondok pesantren.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-flow-col sm:auto-cols-fr gap-3">
              {channels.map((ch) => (
                <a
                  key={ch.name}
                  href={ch.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={`${ch.name}: ${ch.accountName}`}
                  className={`group flex items-center justify-between gap-2.5 px-3.5 py-2.5 min-h-[52px] rounded-xl bg-white/95 hover:bg-white border transition-transform duration-150 hover:-translate-y-0.5 shadow-sm min-w-0 ${ch.cardBorder}`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 shadow-xs ${ch.badgeBg}`}
                    >
                      {ch.badgeIcon}
                    </span>
                    <div className="min-w-0 text-left leading-tight">
                      <span className={`block text-[10px] font-semibold ${ch.labelColor}`}>
                        {ch.name}
                      </span>
                      <span className="block text-xs font-bold text-slate-900 truncate mt-0.5">
                        {ch.accountName}
                      </span>
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-700 shrink-0 transition-colors" />
                </a>
              ))}
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (variant === 'login') {
    return (
      <div className="grid grid-flow-col auto-cols-fr gap-2">
        {channels.map((ch) => (
          <a
            key={ch.name}
            href={ch.url}
            target="_blank"
            rel="noopener noreferrer"
            title={`${ch.name}: ${ch.accountName}`}
            className={`group flex items-center gap-2 px-2 sm:px-2.5 py-2 min-h-[44px] rounded-xl bg-white border transition-all duration-150 hover:-translate-y-0.5 shadow-2xs min-w-0 ${ch.cardBorder}`}
          >
            <span
              className={`w-6 h-6 sm:w-7 sm:h-7 rounded-lg flex items-center justify-center shrink-0 shadow-2xs ${ch.badgeBg}`}
            >
              {ch.badgeIcon}
            </span>
            <div className="min-w-0 text-left leading-tight flex-1">
              <span className={`block text-[10px] font-semibold truncate ${ch.labelColor}`}>
                {ch.name}
              </span>
              <span className="block text-[11px] font-bold text-slate-900 truncate mt-0.5">
                {ch.accountName}
              </span>
            </div>
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {channels.map((ch) => (
        <a
          key={ch.name}
          href={ch.url}
          target="_blank"
          rel="noopener noreferrer"
          title={`${ch.name}: ${ch.accountName}`}
          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 transition-colors max-w-full ${ch.colorClass}`}
        >
          {ch.icon}
          <span className="truncate max-w-[165px]">{ch.accountName}</span>
        </a>
      ))}
    </div>
  );
}
