import React from 'react';
import { getAvatarSpec, isValidCustomAvatarData } from '../shared/avatars';

interface AvatarBadgeProps {
  avatarId?: string;
  customAvatarData?: string;
  name?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarBadgeProps['size']>, string> = {
  xs: 'w-6 h-6',
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-12 h-12',
  xl: 'w-16 h-16',
};

function renderAvatarSvg(id: string) {
  switch (id) {
    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="12,10 24,22 14,28" fill="#f472b6" />
          <polygon points="52,10 40,22 50,28" fill="#f472b6" />
          <circle cx="32" cy="35" r="18" fill="#fce7f3" />
          <circle cx="25" cy="33" r="3" fill="#1e1b4b" />
          <circle cx="39" cy="33" r="3" fill="#1e1b4b" />
          <polygon points="32,39 29,36 35,36" fill="#ec4899" />
          <path d="M27 43 Q32 47 37 43" stroke="#1e1b4b" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M12 36 L22 37 M12 41 L22 40 M52 36 L42 37 M52 41 L42 40" stroke="#9d174d" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'giraffe':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <line x1="25" y1="8" x2="27" y2="19" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <line x1="39" y1="8" x2="37" y2="19" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <circle cx="25" cy="8" r="3" fill="#92400e" />
          <circle cx="39" cy="8" r="3" fill="#92400e" />
          <ellipse cx="17" cy="22" rx="6" ry="3.5" fill="#fbbf24" />
          <ellipse cx="47" cy="22" rx="6" ry="3.5" fill="#fbbf24" />
          <rect x="20" y="18" width="24" height="32" rx="11" fill="#fde047" />
          <circle cx="26" cy="25" r="3" fill="#b45309" opacity="0.55" />
          <circle cx="39" cy="29" r="2.5" fill="#b45309" opacity="0.55" />
          <circle cx="26" cy="30" r="2.6" fill="#1c1917" />
          <circle cx="38" cy="30" r="2.6" fill="#1c1917" />
          <ellipse cx="32" cy="43" rx="9" ry="6" fill="#f59e0b" />
          <circle cx="28" cy="42" r="1.5" fill="#451a03" />
          <circle cx="36" cy="42" r="1.5" fill="#451a03" />
        </svg>
      );
    case 'lion':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="34" r="24" fill="#b45309" />
          <circle cx="32" cy="34" r="20" fill="#d97706" />
          <circle cx="20" cy="19" r="5" fill="#fbbf24" />
          <circle cx="44" cy="19" r="5" fill="#fbbf24" />
          <circle cx="32" cy="35" r="14" fill="#fde68a" />
          <circle cx="26.5" cy="32" r="2.6" fill="#1c1917" />
          <circle cx="37.5" cy="32" r="2.6" fill="#1c1917" />
          <polygon points="32,39 28,35 36,35" fill="#7c2d12" />
          <path d="M27 43 Q32 46 37 43" stroke="#7c2d12" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'wolf':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="14,10 26,22 14,32" fill="#64748b" />
          <polygon points="50,10 38,22 50,32" fill="#64748b" />
          <polygon points="32,16 49,34 42,52 22,52 15,34" fill="#94a3b8" />
          <polygon points="32,30 43,40 32,52 21,40" fill="#e2e8f0" />
          <polygon points="23,31 29,34 24,35" fill="#38bdf8" />
          <polygon points="41,31 35,34 40,35" fill="#38bdf8" />
          <polygon points="32,45 28,40 36,40" fill="#0f172a" />
        </svg>
      );
    case 'tiger':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="17" cy="20" r="6" fill="#ea580c" />
          <circle cx="47" cy="20" r="6" fill="#ea580c" />
          <circle cx="32" cy="35" r="19" fill="#f97316" />
          <path d="M32 17 L32 25 M26 19 L29 24 M38 19 L35 24" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M15 32 L22 33 M15 38 L22 38 M49 32 L42 33 M49 38 L42 38" stroke="#18181b" strokeWidth="2.4" strokeLinecap="round" />
          <ellipse cx="32" cy="42" rx="9" ry="7" fill="#fff7ed" />
          <circle cx="25" cy="32" r="2.7" fill="#18181b" />
          <circle cx="39" cy="32" r="2.7" fill="#18181b" />
          <polygon points="32,41 28,37 36,37" fill="#7c2d12" />
        </svg>
      );
    case 'bear':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="17" cy="19" r="7" fill="#78716c" />
          <circle cx="47" cy="19" r="7" fill="#78716c" />
          <circle cx="17" cy="19" r="3.5" fill="#d6d3d1" />
          <circle cx="47" cy="19" r="3.5" fill="#d6d3d1" />
          <circle cx="32" cy="36" r="19" fill="#78716c" />
          <ellipse cx="32" cy="41" rx="9" ry="7" fill="#d6d3d1" />
          <circle cx="25" cy="32" r="2.6" fill="#1c1917" />
          <circle cx="39" cy="32" r="2.6" fill="#1c1917" />
          <ellipse cx="32" cy="39" rx="3.5" ry="2.4" fill="#1c1917" />
        </svg>
      );
    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="12,11 26,22 14,33" fill="#ea580c" />
          <polygon points="52,11 38,22 50,33" fill="#ea580c" />
          <polygon points="32,17 50,34 32,52 14,34" fill="#f97316" />
          <polygon points="14,34 32,52 24,38" fill="#fff7ed" />
          <polygon points="50,34 32,52 40,38" fill="#fff7ed" />
          <circle cx="25" cy="33" r="2.6" fill="#1c1917" />
          <circle cx="39" cy="33" r="2.6" fill="#1c1917" />
          <circle cx="32" cy="48" r="3" fill="#1c1917" />
        </svg>
      );
    case 'panda':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="16" cy="18" r="7" fill="#18181b" />
          <circle cx="48" cy="18" r="7" fill="#18181b" />
          <circle cx="32" cy="36" r="19" fill="#f8fafc" />
          <ellipse cx="24" cy="34" rx="5.5" ry="6.5" transform="rotate(-16 24 34)" fill="#18181b" />
          <ellipse cx="40" cy="34" rx="5.5" ry="6.5" transform="rotate(16 40 34)" fill="#18181b" />
          <circle cx="24.5" cy="33.5" r="2.1" fill="#f8fafc" />
          <circle cx="39.5" cy="33.5" r="2.1" fill="#f8fafc" />
          <ellipse cx="32" cy="42" rx="3.4" ry="2.2" fill="#18181b" />
        </svg>
      );
    case 'eagle':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="34" r="20" fill="#e2e8f0" />
          <path d="M14 26 L32 14 L50 26 L44 33 L20 33 Z" fill="#0284c7" />
          <polygon points="22,31 29,34 23,36" fill="#0f172a" />
          <polygon points="42,31 35,34 41,36" fill="#0f172a" />
          <polygon points="32,34 26,44 32,51 38,44" fill="#facc15" />
        </svg>
      );
    case 'falcon':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="32,12 52,29 44,50 20,50 12,29" fill="#334155" />
          <polygon points="18,26 30,31 20,34" fill="#f59e0b" />
          <polygon points="46,26 34,31 44,34" fill="#f59e0b" />
          <polygon points="32,33 26,44 32,52 38,44" fill="#fbbf24" />
        </svg>
      );
  }
}

export const AvatarBadge: React.FC<AvatarBadgeProps> = ({
  avatarId,
  customAvatarData,
  name,
  size = 'md',
  className = '',
}) => {
  const spec = getAvatarSpec(avatarId);
  const hasCustom = isValidCustomAvatarData(customAvatarData);
  const label = name || spec.nameAr;

  return (
    <div
      title={label}
      className={`rounded-full overflow-hidden shrink-0 flex items-center justify-center border-2 ${SIZE_CLASSES[size]} ${className}`}
      style={{
        backgroundColor: spec.bgHex,
        borderColor: spec.ringHex,
      }}
    >
      {hasCustom ? (
        <img
          src={customAvatarData}
          alt={label}
          className="w-full h-full object-cover"
        />
      ) : (
        renderAvatarSvg(spec.id)
      )}
    </div>
  );
};
