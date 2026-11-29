import React from 'react';
import type { Faction, RoleDef } from '../engine/types';
import { getGothicPalette, INK, renderGothicArtwork } from './gothicRoleArt';

interface RolePortraitProps {
  role: Pick<RoleDef, 'id' | 'name' | 'team' | 'artKey'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'card';
  dead?: boolean;
  blurred?: boolean;
  className?: string;
}

// Unified 2:3 Darkest Dungeon / Mike Mignola card proportions across all 67 roles
const SIZE_CLASSES: Record<NonNullable<RolePortraitProps['size']>, string> = {
  xs: 'w-8 aspect-[2/3] rounded-md',
  sm: 'w-9 aspect-[2/3] rounded-lg',
  md: 'w-11 aspect-[2/3] rounded-lg',
  lg: 'w-16 aspect-[2/3] rounded-xl',
  xl: 'w-36 aspect-[2/3] rounded-xl',
  card: 'w-52 sm:w-60 aspect-[2/3] rounded-2xl',
};

const RING_CLASSES: Record<Faction, string> = {
  wolf: 'ring-1 ring-red-700/60 shadow-sm shadow-black/50',
  villager: 'ring-1 ring-amber-600/45 shadow-sm shadow-black/50',
  third: 'ring-1 ring-stone-500/60 shadow-sm shadow-black/50',
  unknown: 'ring-1 ring-stone-600/45 shadow-sm shadow-black/50',
};

export const RolePortrait: React.FC<RolePortraitProps> = React.memo(
  ({ role, size = 'md', dead = false, blurred = false, className = '' }) => {
    const key = role.artKey || role.id;
    const pal = getGothicPalette(role.team, key);
    const uid = `dd_${key}_${size}`.replace(/[^a-zA-Z0-9_]/g, '');

    return (
      <div
        className={`relative shrink-0 overflow-hidden bg-[#0a0808] ${SIZE_CLASSES[size]} ${RING_CLASSES[role.team]} ${dead ? 'grayscale opacity-55' : ''} ${className}`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 120 180"
          preserveAspectRatio="xMidYMid slice"
          className={`w-full h-full block ${blurred ? 'privacy-blur' : ''}`}
          role="img"
          aria-label={role.name}
        >
          <defs>
            <radialGradient id={`${uid}_torch`} cx="28%" cy="22%" r="78%">
              <stop offset="0%" stopColor={pal.torch} stopOpacity="0.62" />
              <stop offset="44%" stopColor={pal.bgMid} stopOpacity="0.94" />
              <stop offset="100%" stopColor={pal.bgDeep} stopOpacity="1" />
            </radialGradient>
            <radialGradient id={`${uid}_sconce`} cx="88%" cy="22%" r="28%">
              <stop offset="0%" stopColor="#e0a44c" stopOpacity="0.58" />
              <stop offset="45%" stopColor={pal.torch} stopOpacity="0.2" />
              <stop offset="100%" stopColor={pal.bgDeep} stopOpacity="0" />
            </radialGradient>
            <pattern id={`${uid}_hatch`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="#040304" strokeWidth="1.2" opacity="0.34" />
            </pattern>
            <pattern id={`${uid}_cross`} width="11" height="11" patternUnits="userSpaceOnUse" patternTransform="rotate(-30)">
              <line x1="0" y1="0" x2="0" y2="11" stroke="#040304" strokeWidth="0.9" opacity="0.22" />
            </pattern>
          </defs>

          {/* Aged dark parchment & chiaroscuro torchlight backdrop */}
          <rect width="120" height="180" fill={pal.bgDeep} />
          <rect width="120" height="180" fill={`url(#${uid}_torch)`} />
          <rect width="120" height="180" fill={`url(#${uid}_sconce)`} />

          {/* Weathered gothic stone masonry bricks & pointed catacomb arch */}
          <g stroke={INK} strokeWidth="1.8" opacity="0.5">
            <path d="M0 24 L120 24 M0 52 L120 52 M0 82 L120 82 M0 112 L120 112" />
            <path d="M22 0 L22 24 M94 0 L94 24 M14 24 L14 52 M106 24 L106 52 M24 52 L24 82 M98 52 L98 82" />
          </g>
          <path
            d="M16 180 L16 68 Q16 18 60 12 Q104 18 104 68 L104 180 Z"
            fill={pal.bgDeep}
            opacity="0.5"
            stroke={INK}
            strokeWidth="3.2"
          />

          {/* Flickering iron wall torch sconce on upper right */}
          <g opacity="0.86">
            <path d="M104 42 L106 60 M100 44 L110 44" stroke={INK} strokeWidth="3.2" />
            <path d="M105 42 C100 34 103 24 106 18 C109 25 112 34 105 42 Z" fill="#d99a3e" stroke={INK} strokeWidth="2.2" />
            <path d="M105 39 C103 34 104 29 106 25 C107 29 108 34 105 39 Z" fill={pal.crimson} />
          </g>

          {/* Hand-inked comic cross-hatching overlay */}
          <rect width="120" height="180" fill={`url(#${uid}_hatch)`} />

          {/* Bespoke Darkest Dungeon / Mignola Character Illustration */}
          {renderGothicArtwork(key, pal)}

          {/* Foreground cross-hatch & heavy chiaroscuro vignette */}
          <rect width="120" height="180" fill={`url(#${uid}_cross)`} opacity="0.48" />
          <path d="M0 156 L120 156 L120 180 L0 180 Z" fill={INK} opacity="0.46" />
          <path
            d="M0 0 L120 0 L120 180 L0 180 Z"
            fill="none"
            stroke={INK}
            strokeWidth="6"
            opacity="0.6"
          />
        </svg>
      </div>
    );
  },
);

RolePortrait.displayName = 'RolePortrait';
