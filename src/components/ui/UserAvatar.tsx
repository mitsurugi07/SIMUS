import { useEffect, useState } from 'react';

export function normalizeSafePhotoUrl(raw?: string): string {
  const val = String(raw || '').trim();
  if (!val) return '';

  if (/^(javascript|vbscript):/i.test(val)) return '';
  if (/^data:/i.test(val)) {
    return /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(val) ? val : '';
  }

  const driveMatch =
    val.match(/drive\.google\.com\/file\/d\/([^/]+)/i) ||
    val.match(/drive\.google\.com\/open\?id=([^&]+)/i) ||
    val.match(/drive\.google\.com\/uc\?.*id=([^&]+)/i);
  if (driveMatch && driveMatch[1]) {
    return `https://lh3.googleusercontent.com/d/${driveMatch[1]}`;
  }

  if (/^https?:\/\//i.test(val) || val.startsWith('/')) {
    return val;
  }
  return '';
}

function getInitials(name?: string): string {
  const parts = String(name || 'U').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
}

interface UserAvatarProps {
  name?: string;
  fotoUrl?: string;
  sizeClass?: string;
  roundedClass?: string;
  textClass?: string;
}

export function UserAvatar({
  name,
  fotoUrl,
  sizeClass = 'w-8 h-8',
  roundedClass = 'rounded-lg',
  textClass = 'text-xs',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolved = normalizeSafePhotoUrl(fotoUrl);

  useEffect(() => {
    setImgFailed(false);
  }, [resolved]);

  if (resolved && !imgFailed) {
    return (
      <div className={`${sizeClass} ${roundedClass} overflow-hidden border border-slate-200 bg-slate-100 shrink-0`}>
        <img
          src={resolved}
          alt={name ? `Foto profil ${name}` : 'Foto profil pengguna'}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} ${roundedClass} bg-emerald-700 text-white flex items-center justify-center ${textClass} font-semibold shrink-0 select-none`}
      aria-label={name || 'Pengguna'}
    >
      {getInitials(name)}
    </div>
  );
}
