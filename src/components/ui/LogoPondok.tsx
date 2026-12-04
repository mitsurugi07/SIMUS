import { useEffect, useState } from 'react';

const DEFAULT_LOGO_URL = '/assets/aistudio/logo_hitam_albirru_2bb7d91c.jpeg';

interface LogoPondokProps {
  logoUrl?: string;
  sizeClass?: string;
  alt?: string;
}

export function LogoPondok({
  logoUrl,
  sizeClass = 'w-9 h-9',
  alt = 'Logo Pondok Pesantren',
}: LogoPondokProps) {
  const [failed, setFailed] = useState(false);
  const effectiveUrl = String(logoUrl || '').trim() || DEFAULT_LOGO_URL;
  const isDefaultLogo = effectiveUrl === DEFAULT_LOGO_URL;

  useEffect(() => {
    setFailed(false);
  }, [effectiveUrl]);

  if (effectiveUrl && !failed) {
    return (
      <img
        src={effectiveUrl}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`${sizeClass} ${
          isDefaultLogo ? 'rounded-full bg-slate-950' : 'rounded-lg bg-white'
        } object-cover border border-slate-200/80 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} rounded-lg bg-emerald-700 text-white flex items-center justify-center shrink-0 border border-emerald-800/30`}
      aria-label={alt}
    >
      <svg
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="w-[70%] h-[70%]"
      >
        <rect
          x="8"
          y="8"
          width="20"
          height="20"
          rx="2"
          stroke="currentColor"
          strokeWidth="1.75"
          transform="rotate(45 18 18)"
          opacity="0.45"
        />
        <rect
          x="7.5"
          y="7.5"
          width="21"
          height="21"
          rx="2.5"
          stroke="currentColor"
          strokeWidth="1.75"
        />
        <path
          d="M18 12.5C15.8 11.4 13.4 11.4 11.5 12.3V22.8C13.4 22 15.8 22 18 23.2C20.2 22 22.6 22 24.5 22.8V12.3C22.6 11.4 20.2 11.4 18 12.5Z"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M18 12.5V23.2" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    </div>
  );
}
