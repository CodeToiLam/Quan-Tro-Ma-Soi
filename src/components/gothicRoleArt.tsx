import React from 'react';
import type { Faction } from '../engine/types';

export interface GothicPalette {
  torch: string;
  parchment: string;
  bgMid: string;
  bgDeep: string;
  cloak: string;
  cloakLit: string;
  skin: string;
  skinShade: string;
  crimson: string;
  brass: string;
}

export const INK = '#060507';

export function getGothicPalette(team: Faction, artKey: string): GothicPalette {
  if (artKey === 'hidden') {
    return {
      torch: '#8a7352',
      parchment: '#b7a68a',
      bgMid: '#1f1b18',
      bgDeep: '#090809',
      cloak: '#1a181a',
      cloakLit: '#3a342f',
      skin: '#9d907b',
      skinShade: '#4a4239',
      crimson: '#7d1e24',
      brass: '#a68245',
    };
  }
  if (team === 'wolf') {
    return {
      torch: '#b54632',
      parchment: '#c2ab8b',
      bgMid: '#261414',
      bgDeep: '#080506',
      cloak: '#1c1415',
      cloakLit: '#3d2825',
      skin: '#a49583',
      skinShade: '#4e423b',
      crimson: '#961d24',
      brass: '#b88342',
    };
  }
  if (team === 'third') {
    return {
      torch: '#9c7844',
      parchment: '#bfb096',
      bgMid: '#201a1e',
      bgDeep: '#080709',
      cloak: '#1b1820',
      cloakLit: '#3c333b',
      skin: '#b0a698',
      skinShade: '#534c49',
      crimson: '#8f1b26',
      brass: '#b68f4c',
    };
  }
  return {
    torch: '#c48a3a',
    parchment: '#ccb998',
    bgMid: '#261e16',
    bgDeep: '#090707',
    cloak: '#1d1b18',
    cloakLit: '#42382c',
    skin: '#bfa989',
    skinShade: '#5a4b3b',
    crimson: '#8a2224',
    brass: '#be8e44',
  };
}

/**
 * Shared gaunt Darkest Dungeon / Mignola head with organic cranium,
 * gaunt angular cheekbones, chiaroscuro ink shadow, and COMPLETELY PITCH-BLACK EYE SOCKETS.
 */
function GauntHead({
  cx = 60,
  cy = 60,
  skin,
  shade,
  hood,
  scar = false,
  beard = false,
  hair = true,
  beardColor = '#6e655b',
}: {
  cx?: number;
  cy?: number;
  skin: string;
  shade: string;
  hood?: string;
  scar?: boolean;
  beard?: boolean;
  hair?: boolean;
  beardColor?: string;
}) {
  return (
    <g>
      {hood && (
        <>
          <path
            d={`M${cx - 32} ${cy + 36} C${cx - 34} ${cy - 14} ${cx - 18} ${cy - 34} ${cx} ${cy - 40} C${cx + 18} ${cy - 34} ${cx + 34} ${cy - 14} ${cx + 32} ${cy + 36} L${cx + 22} ${cy + 30} L${cx - 22} ${cy + 30} Z`}
            fill={hood}
            stroke={INK}
            strokeWidth="3.8"
            strokeLinejoin="miter"
          />
          <path
            d={`M${cx - 22} ${cy + 22} C${cx - 24} ${cy - 8} ${cx - 12} ${cy - 26} ${cx} ${cy - 28} C${cx + 12} ${cy - 26} ${cx + 24} ${cy - 8} ${cx + 22} ${cy + 22} Z`}
            fill={INK}
          />
          <path
            d={`M${cx - 26} ${cy - 4} Q${cx - 14} ${cy - 26} ${cx} ${cy - 34} M${cx + 25} ${cy + 2} Q${cx + 16} ${cy - 20} ${cx + 4} ${cy - 32}`}
            fill="none"
            stroke={INK}
            strokeWidth="2.2"
          />
        </>
      )}
      {!hood && hair && (
        <path
          d={`M${cx - 21} ${cy + 8} C${cx - 23} ${cy - 18} ${cx - 12} ${cy - 28} ${cx} ${cy - 27} C${cx + 12} ${cy - 28} ${cx + 23} ${cy - 18} ${cx + 21} ${cy + 8} L${cx + 17} ${cy + 16} L${cx - 17} ${cy + 16} Z`}
          fill="#1b1614"
          stroke={INK}
          strokeWidth="3.4"
        />
      )}
      <path
        d={`M${cx - 8} ${cy + 18} L${cx - 10} ${cy + 34} L${cx + 10} ${cy + 34} L${cx + 8} ${cy + 18} Z`}
        fill={shade}
        stroke={INK}
        strokeWidth="3"
      />
      <path
        d={`M${cx - 14} ${cy - 13} Q${cx} ${cy - 20} ${cx + 14} ${cy - 13} L${cx + 16} ${cy + 2} L${cx + 12} ${cy + 10} L${cx + 8} ${cy + 20} L${cx} ${cy + 24} L${cx - 8} ${cy + 20} L${cx - 12} ${cy + 10} L${cx - 16} ${cy + 2} Z`}
        fill={skin}
        stroke={INK}
        strokeWidth="3.4"
        strokeLinejoin="miter"
      />
      <path
        d={`M${cx + 1} ${cy - 16} Q${cx + 9} ${cy - 16} ${cx + 14} ${cy - 13} L${cx + 16} ${cy + 2} L${cx + 12} ${cy + 10} L${cx + 8} ${cy + 20} L${cx} ${cy + 24} L${cx + 2} ${cy + 10} L${cx + 5} ${cy} Z`}
        fill={shade}
        opacity="0.78"
      />
      {!hood && hair && (
        <path
          d={`M${cx - 16} ${cy - 8} L${cx - 10} ${cy - 16} L${cx - 4} ${cy - 9} L${cx + 2} ${cy - 17} L${cx + 9} ${cy - 10} L${cx + 16} ${cy - 14} L${cx + 14} ${cy - 21} Q${cx} ${cy - 26} ${cx - 14} ${cy - 21} Z`}
          fill={INK}
        />
      )}
      {/* Pitch-black hollow eye sockets — ZERO visible eyes, ZERO glowing dots */}
      <path
        d={`M${cx - 14} ${cy - 6} L${cx - 2} ${cy - 3} L${cx - 3} ${cy + 5} L${cx - 12} ${cy + 4} Z`}
        fill={INK}
      />
      <path
        d={`M${cx + 14} ${cy - 6} L${cx + 2} ${cy - 3} L${cx + 3} ${cy + 5} L${cx + 12} ${cy + 4} Z`}
        fill={INK}
      />
      <path
        d={`M${cx - 13} ${cy - 7} Q${cx} ${cy - 4} ${cx + 13} ${cy - 7}`}
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
      />
      <path
        d={`M${cx} ${cy - 2} L${cx - 2} ${cy + 8} L${cx + 2} ${cy + 9}`}
        fill="none"
        stroke={INK}
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <path
        d={`M${cx - 12} ${cy + 7} L${cx - 8} ${cy + 15} M${cx - 9} ${cy + 8} L${cx - 6} ${cy + 14} M${cx + 11} ${cy + 7} L${cx + 7} ${cy + 15}`}
        stroke={INK}
        strokeWidth="1.5"
      />
      <path
        d={`M${cx - 6} ${cy + 15} Q${cx} ${cy + 13} ${cx + 6} ${cy + 15}`}
        fill="none"
        stroke={INK}
        strokeWidth="2.2"
      />
      <path d={`M${cx - 3} ${cy + 19} L${cx + 3} ${cy + 19}`} stroke={INK} strokeWidth="1.6" />
      {scar && (
        <path
          d={`M${cx - 10} ${cy - 10} L${cx - 3} ${cy + 13}`}
          stroke="#7f1d1d"
          strokeWidth="2.2"
        />
      )}
      {beard && (
        <path
          d={`M${cx - 13} ${cy + 10} L${cx - 11} ${cy + 34} L${cx - 4} ${cy + 27} L${cx} ${cy + 42} L${cx + 5} ${cy + 28} L${cx + 12} ${cy + 34} L${cx + 13} ${cy + 10} L${cx + 6} ${cy + 18} L${cx - 6} ${cy + 18} Z`}
          fill={beardColor}
          stroke={INK}
          strokeWidth="3"
          strokeLinejoin="miter"
        />
      )}
    </g>
  );
}

/**
 * Heavy gothic cloak & tattered mantle folds in 2:3 vertical framing (120x180).
 */
function CloakBody({
  cloak,
  lit,
  crimson,
  collar = false,
}: {
  cloak: string;
  lit: string;
  crimson?: string;
  collar?: boolean;
}) {
  return (
    <g>
      <path
        d="M8 182 L16 106 L36 90 L60 97 L84 90 L104 106 L112 182 Z"
        fill={cloak}
        stroke={INK}
        strokeWidth="4"
        strokeLinejoin="miter"
      />
      <path d="M16 106 L36 90 L50 100 L42 182 L8 182 Z" fill={lit} opacity="0.72" />
      <path d="M62 97 L104 106 L112 182 L68 182 L74 134 Z" fill={INK} opacity="0.82" />
      <path
        d="M28 118 L20 178 M42 112 L38 178 M54 114 L54 178 M80 116 L86 178 M92 122 L98 178"
        stroke={INK}
        strokeWidth="2.8"
      />
      <path
        d="M20 132 L32 136 M22 148 L36 150 M72 138 L88 134 M74 156 L92 152"
        stroke={INK}
        strokeWidth="1.6"
        opacity="0.85"
      />
      {collar && (
        <path
          d="M32 96 L46 82 L60 100 L74 82 L88 96 L72 110 L60 103 L48 110 Z"
          fill={crimson || lit}
          stroke={INK}
          strokeWidth="3.2"
          strokeLinejoin="miter"
        />
      )}
    </g>
  );
}

/**
 * Snarling Mike Mignola lycanthrope head & hunched beast shoulders helper.
 * Always keeps COMPLETELY PITCH-BLACK EYE SOCKETS (zero glowing dots).
 */
function WolfBeast({
  furMain,
  furDark,
  fangColor = '#ccb998',
  scale = 1,
  ty = 0,
  snarl = true,
  scar = false,
  longFangs = false,
  earSpan = 0,
}: {
  furMain: string;
  furDark: string;
  fangColor?: string;
  scale?: number;
  ty?: number;
  snarl?: boolean;
  scar?: boolean;
  longFangs?: boolean;
  earSpan?: number;
}) {
  const transform = scale !== 1 || ty !== 0 ? `translate(${60 * (1 - scale)}, ${ty + 75 * (1 - scale)}) scale(${scale})` : undefined;
  return (
    <g transform={transform}>
      {/* Hunched jagged fur shoulders */}
      <path
        d="M6 184 L15 104 L34 86 L60 94 L86 86 L105 104 L114 184 Z"
        fill={furDark}
        stroke={INK}
        strokeWidth="4.2"
        strokeLinejoin="miter"
      />
      <path d="M15 104 L34 86 L54 102 L44 184 L6 184 Z" fill={furMain} opacity="0.68" />
      <path d="M26 118 L18 178 M86 114 L96 178 M64 114 L68 178" stroke={INK} strokeWidth="3" />
      {/* Angular wolf cranium & jagged cheek tufts */}
      <path
        d={`M30 68 L${22 - earSpan} ${22 - earSpan} L45 42 L75 42 L${98 + earSpan} ${22 - earSpan} L90 68 L96 78 L80 94 L60 112 L40 94 L24 78 Z`}
        fill={furMain}
        stroke={INK}
        strokeWidth="4"
        strokeLinejoin="miter"
      />
      {/* Half-face Mignola ink shadow */}
      <path d={`M60 42 L${98 + earSpan} ${22 - earSpan} L90 68 L96 78 L80 94 L60 112 Z`} fill={INK} opacity="0.56" />
      {/* Inner ears */}
      <polygon points={`32,46 ${27 - earSpan * 0.5},${30 - earSpan * 0.5} 40,44`} fill={INK} />
      <polygon points={`88,46 ${93 + earSpan * 0.5},${30 - earSpan * 0.5} 80,44`} fill={INK} />
      {/* Pitch-black hollowed eye sockets — ZERO glowing eyes */}
      <polygon points="37,59 55,65 51,73 36,68" fill={INK} />
      <polygon points="83,59 65,65 69,73 84,68" fill={INK} />
      {/* Bridge & snout */}
      <polygon points="55,74 65,74 60,82" fill={INK} />
      {snarl ? (
        <>
          <polygon points="46,85 74,85 68,104 52,104" fill={INK} />
          <polygon points={`49,85 54,${longFangs ? 105 : 97} 58,85`} fill={fangColor} />
          <polygon points={`71,85 66,${longFangs ? 105 : 97} 62,85`} fill={fangColor} />
          <polygon points="56,104 60,96 64,104" fill={fangColor} />
        </>
      ) : (
        <path d="M49 90 Q60 95 71 90" fill="none" stroke={INK} strokeWidth="3.2" />
      )}
      {scar && <path d="M34 46 L56 84 M41 44 L61 80" stroke="#961d24" strokeWidth="2.8" />}
    </g>
  );
}

/**
 * Renders a 100% unique Darkest Dungeon / Mike Mignola 2:3 gothic comic artwork
 * for every single one of the 67 official roles + hidden + custom.
 */
export function renderGothicArtwork(artKey: string, pal: GothicPalette): React.ReactNode {
  switch (artKey) {
    /* ==================== HIDDEN ==================== */
    case 'hidden':
      return (
        <g>
          <CloakBody cloak={pal.cloak} lit={pal.cloakLit} />
          <path
            d="M30 98 C28 50 40 24 60 22 C80 24 92 50 90 98 L78 106 L42 106 Z"
            fill={pal.cloakLit}
            stroke={INK}
            strokeWidth="4.2"
          />
          <path d="M40 94 C39 58 46 38 60 36 C74 38 81 58 80 94 Z" fill={INK} />
          <circle cx="60" cy="134" r="15" fill={pal.crimson} stroke={INK} strokeWidth="3.6" />
          <circle cx="60" cy="131" r="3.8" fill={INK} />
          <polygon points="57,134 63,134 64,143 56,143" fill={INK} />
        </g>
      );

    /* ==================== 6 FLAGSHIP ROLES (UNIFIED BOLD INK STYLE) ==================== */
    case 'soi':
      return (
        <g>
          {/* Blood moon behind classic werewolf */}
          <circle cx="60" cy="48" r="34" fill={pal.crimson} opacity="0.52" stroke={INK} strokeWidth="2.4" />
          <WolfBeast furMain="#52453e" furDark="#1d1615" fangColor={pal.parchment} />
          {/* Torn bloodstained cloak shreds */}
          <path d="M22 126 L44 142 L34 176 M98 126 L76 142 L86 176" stroke={pal.crimson} strokeWidth="4.2" fill="none" />
        </g>
      );

    case 'tientri':
      return (
        <g>
          {/* Faint mystic arc */}
          <path d="M24 56 A36 36 0 0 1 96 56" fill="none" stroke={pal.brass} strokeWidth="2" strokeDasharray="5 4" opacity="0.65" />
          <CloakBody cloak="#1b1820" lit="#473330" crimson={pal.crimson} collar />
          <GauntHead cy={56} skin={pal.skin} shade={pal.skinShade} hood="#2e2321" />
          {/* Cracked obsidian crystal orb above dripping candle */}
          <circle cx="60" cy="118" r="18" fill="#21242b" stroke={INK} strokeWidth="3.8" />
          <path d="M48 112 Q60 102 72 112" fill="none" stroke={pal.parchment} strokeWidth="2" opacity="0.7" />
          <path d="M54 108 L62 120 L57 132" fill="none" stroke={INK} strokeWidth="2.4" />
          {/* Dripping candle flame beneath orb */}
          <path d="M60 150 C54 142 57 134 60 129 C63 134 66 142 60 150 Z" fill="#dfa042" stroke={INK} strokeWidth="2.2" />
          <rect x="54" y="150" width="12" height="24" fill={pal.parchment} stroke={INK} strokeWidth="3.2" />
        </g>
      );

    case 'baove':
      return (
        <g>
          {/* Broadsword pommel behind left shoulder (clear of right wall torch) */}
          <path d="M14 28 L36 22 M24 14 L32 52" stroke={INK} strokeWidth="9" strokeLinecap="square" />
          <path d="M14 28 L36 22 M24 14 L32 52" stroke="#857d75" strokeWidth="4.4" strokeLinecap="square" />
          {/* Heavy iron plate shoulders */}
          <path d="M10 182 L16 100 L38 86 L60 92 L82 86 L104 100 L110 182 Z" fill="#3a3734" stroke={INK} strokeWidth="4" />
          <path d="M16 100 L38 86 L50 104 L42 182 L10 182 Z" fill="#635c55" opacity="0.7" />
          {/* Fluted gothic knight bascinet helmet with pitch-black visor slit */}
          <path d="M38 42 Q60 18 82 42 L84 78 L60 92 L36 78 Z" fill="#6e6860" stroke={INK} strokeWidth="4" />
          <path d="M60 28 L82 42 L84 78 L60 92 Z" fill="#292624" opacity="0.7" />
          <path d="M40 56 L80 56 L77 63 L43 63 Z" fill={INK} />
          <path d="M60 32 L60 88" stroke={INK} strokeWidth="3" />
          {/* Massive battered heater shield with crimson cross */}
          <path d="M30 104 L90 104 L86 154 L60 176 L34 154 Z" fill="#4f4943" stroke={INK} strokeWidth="4" />
          <path d="M60 106 L60 172 M36 130 L84 130" stroke={pal.crimson} strokeWidth="9" />
          <path d="M60 106 L60 172 M36 130 L84 130" stroke={INK} strokeWidth="2.2" />
          <circle cx="60" cy="130" r="6" fill={pal.brass} stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'phuthuy':
      return (
        <g>
          <CloakBody cloak="#18161a" lit="#383034" />
          {/* Crooked wide-brimmed gothic witch hat */}
          <path d="M12 52 L108 52 L84 42 L68 12 L42 36 L34 44 Z" fill="#221d1f" stroke={INK} strokeWidth="4" />
          <path d="M40 42 L80 42" stroke={pal.crimson} strokeWidth="4" />
          <GauntHead cy={66} skin="#a89e89" shade="#4a443b" hair={false} />
          {/* Left hand: Healing elixir flask (muted olive-gold) */}
          <path d="M24 128 L36 128 L42 158 L18 158 Z" fill="#6d824b" stroke={INK} strokeWidth="3.4" />
          <rect x="26" y="118" width="8" height="10" fill={pal.parchment} stroke={INK} strokeWidth="2.6" />
          {/* Right hand: Crimson poison phial */}
          <circle cx="88" cy="144" r="14" fill={pal.crimson} stroke={INK} strokeWidth="3.6" />
          <rect x="84" y="120" width="8" height="12" fill="#595047" stroke={INK} strokeWidth="2.6" />
          <path d="M84 140 L92 148 M92 140 L84 148" stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'thosan':
      return (
        <g>
          <CloakBody cloak="#211b17" lit="#4b3b2c" collar />
          <GauntHead cy={66} skin={pal.skin} shade={pal.skinShade} scar hair={false} />
          {/* Weathered gothic tricorne / monster-hunter hat */}
          <path d="M16 54 L104 54 L92 40 L76 26 L44 26 L28 40 Z" fill="#2b231d" stroke={INK} strokeWidth="4" />
          <path d="M40 44 L80 44" stroke={pal.brass} strokeWidth="3.4" />
          {/* Bandolier strap */}
          <path d="M26 102 L84 176" stroke="#59432d" strokeWidth="7" />
          <path d="M26 102 L84 176" stroke={INK} strokeWidth="1.8" />
          {/* Heavy iron flintlock musket diagonal across chest */}
          <path d="M16 158 L104 102" stroke="#5e5954" strokeWidth="7" strokeLinecap="square" />
          <path d="M16 158 L104 102" stroke={INK} strokeWidth="2" />
          <path d="M14 160 L44 140 L40 152 L22 172 Z" fill="#593f28" stroke={INK} strokeWidth="3.2" />
        </g>
      );

    case 'macarong':
      return (
        <g>
          {/* Swirling dark bats in background */}
          <path d="M20 34 L28 28 L34 34 L40 28 L46 34 L34 38 Z" fill={INK} />
          <path d="M78 26 L84 22 L88 26 L92 22 L98 26 L88 30 Z" fill={INK} />
          {/* High crimson-lined nosferatu collar */}
          <path d="M12 182 L20 74 L46 94 L60 84 L74 94 L100 74 L108 182 Z" fill="#181216" stroke={INK} strokeWidth="4.2" />
          <path d="M24 80 L46 96 L46 134 L22 120 Z" fill={pal.crimson} opacity="0.88" />
          <path d="M96 80 L74 96 L74 134 L98 120 Z" fill="#4f1016" />
          {/* Pointed nosferatu ears */}
          <polygon points="44,58 30,48 42,68" fill="#bdb3a4" stroke={INK} strokeWidth="3" />
          <polygon points="76,58 90,48 78,68" fill="#59504a" stroke={INK} strokeWidth="3" />
          <GauntHead cy={58} skin="#c7beb0" shade="#59504a" hair={false} />
          {/* Twin bared fangs dripping dried crimson */}
          <polygon points="54,73 56,82 58,73" fill="#e6dfd2" />
          <polygon points="62,73 64,82 66,73" fill="#e6dfd2" />
          <path d="M64 82 L64 90" stroke={pal.crimson} strokeWidth="2.4" />
          {/* Blood ruby clasp */}
          <polygon points="60,114 70,128 60,142 50,128" fill={pal.crimson} stroke={pal.brass} strokeWidth="3" />
        </g>
      );

    /* ==================== ALL 16 WOLF / LYCANTHROPE / PREDATOR VARIANTS ==================== */
    case 'soidaudan':
      return (
        <g>
          <WolfBeast furMain="#5a4942" furDark="#1d1414" fangColor={pal.parchment} scar />
          {/* Forged iron & brass Alpha crown */}
          <path
            d="M38 40 L42 16 L52 30 L60 10 L68 30 L78 16 L82 40 Z"
            fill={pal.brass}
            stroke={INK}
            strokeWidth="3.4"
            strokeLinejoin="miter"
          />
          {/* Alpha blood rune on chest */}
          <path d="M60 120 L74 156 L46 156 Z M50 144 L70 144" fill="none" stroke={pal.crimson} strokeWidth="3.8" />
        </g>
      );

    case 'soitrum':
      return (
        <g>
          <WolfBeast furMain="#3b3432" furDark="#120e0f" fangColor={pal.parchment} scale={1.08} ty={-4} />
          {/* Spiked iron collar & snapped chains */}
          <path d="M28 110 Q60 128 92 110 L96 122 Q60 140 24 122 Z" fill="#595552" stroke={INK} strokeWidth="3.4" />
          <polygon points="38,118 34,132 45,123" fill={pal.parchment} stroke={INK} strokeWidth="2" />
          <polygon points="60,126 60,142 66,128" fill={pal.parchment} stroke={INK} strokeWidth="2" />
          <polygon points="82,118 86,132 75,123" fill={pal.parchment} stroke={INK} strokeWidth="2" />
          <path d="M32 132 L22 154 M88 132 L98 154" stroke="#75706b" strokeWidth="5" strokeDasharray="7 4" />
        </g>
      );

    case 'soicon':
      return (
        <g>
          {/* Pale crescent moon above cub (left sky, balanced with right torch) */}
          <path d="M26 16 A18 18 0 1 0 40 42 A14 14 0 1 1 26 16 Z" fill={pal.parchment} opacity="0.7" />
          <WolfBeast furMain="#706052" furDark="#29211d" fangColor={pal.parchment} scale={0.82} ty={16} earSpan={6} />
          {/* Ragged red pup bandana */}
          <path d="M36 120 L60 144 L84 120 L76 112 L44 112 Z" fill={pal.crimson} stroke={INK} strokeWidth="3.4" />
        </g>
      );

    case 'soicodon':
      return (
        <g>
          {/* Solitary pale ash full moon & dark pine silhouette */}
          <circle cx="60" cy="44" r="32" fill="#827b72" opacity="0.38" stroke={INK} strokeWidth="2.4" />
          <path d="M12 124 L22 92 L32 124 M90 126 L100 94 L110 126" fill={INK} opacity="0.7" />
          <WolfBeast furMain="#4d4a4c" furDark="#18171a" fangColor={pal.parchment} scale={0.94} ty={4} />
          {/* Lone wanderer windswept ragged cloak scarf */}
          <path d="M22 114 Q60 132 98 112 L112 136 L76 138 L42 138 L10 130 Z" fill="#2e2a2d" stroke={INK} strokeWidth="3.6" />
        </g>
      );

    case 'soidaukho':
      return (
        <g>
          {/* Drifting ash-snow & frost streaks */}
          <g stroke={pal.parchment} strokeWidth="1.8" opacity="0.55">
            <line x1="16" y1="26" x2="24" y2="34" />
            <line x1="94" y1="22" x2="102" y2="30" />
            <line x1="18" y1="74" x2="26" y2="82" />
            <line x1="92" y1="68" x2="100" y2="76" />
          </g>
          <WolfBeast furMain="#a8a39b" furDark="#4a4846" fangColor="#e6e1d8" />
          {/* Frozen crimson twin-bond amulet */}
          <circle cx="52" cy="138" r="9" fill="none" stroke={pal.crimson} strokeWidth="3.4" />
          <circle cx="68" cy="138" r="9" fill="none" stroke={pal.parchment} strokeWidth="3.4" />
        </g>
      );

    case 'soianchay':
      return (
        <g>
          <WolfBeast furMain="#6c665a" furDark="#292620" snarl={false} />
          {/* Withered wheat sheaf & dark roots held across chest */}
          <path d="M26 158 Q58 134 94 114" fill="none" stroke={pal.brass} strokeWidth="4.2" />
          <path d="M56 138 L46 122 M68 130 L60 112 M80 122 L76 106 M72 130 L88 128" stroke={pal.brass} strokeWidth="3.2" />
          <path d="M34 150 L86 150 L76 172 L44 172 Z" fill="#4f4232" stroke={INK} strokeWidth="3.6" />
        </g>
      );

    case 'nanhsoi':
      return (
        <g>
          <WolfBeast furMain="#443c38" furDark="#141112" fangColor="#e0d6c5" longFangs />
          {/* Necklace of three elongated ivory wolf fangs */}
          <path d="M30 116 Q60 144 90 116" fill="none" stroke={INK} strokeWidth="4" />
          <polygon points="44,126 48,148 53,128" fill={pal.parchment} stroke={INK} strokeWidth="2.4" />
          <polygon points="56,132 60,158 64,132" fill={pal.parchment} stroke={INK} strokeWidth="2.4" />
          <polygon points="67,128 72,148 76,126" fill={pal.parchment} stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'chonwolverine':
      return (
        <g>
          <WolfBeast furMain="#594534" furDark="#1f1712" fangColor={pal.parchment} earSpan={-4} />
          {/* Three forged steel-ash claws slashing across foreground */}
          <path d="M16 164 L54 112 M30 172 L68 120 M44 178 L82 128" stroke={INK} strokeWidth="9" strokeLinecap="square" />
          <path d="M16 164 L54 112 M30 172 L68 120 M44 178 L82 128" stroke="#b5b2ac" strokeWidth="4" strokeLinecap="square" />
          <path d="M74 114 L88 106 M82 122 L96 118" stroke={pal.crimson} strokeWidth="3" />
        </g>
      );

    case 'wolfman':
      return (
        <g>
          {/* Torn human-wolf hybrid shirt */}
          <CloakBody cloak="#29231e" lit="#574a3b" />
          {/* Left half: gaunt human face; Right half: snarling wolf face */}
          <path d="M44 46 Q52 40 60 42 L60 84 L50 80 L44 64 Z" fill={pal.skin} stroke={INK} strokeWidth="3.4" />
          <path d="M60 42 L74 42 L94 22 L88 68 L78 86 L60 94 Z" fill="#4f4139" stroke={INK} strokeWidth="3.6" />
          {/* Pitch-black hollow eye sockets on both halves */}
          <polygon points="46,56 57,58 55,65 46,64" fill={INK} />
          <polygon points="82,56 64,60 67,68 82,64" fill={INK} />
          {/* Half-snarl fangs on wolf side */}
          <polygon points="60,76 74,76 70,88 60,88" fill={INK} />
          <polygon points="64,76 67,85 70,76" fill={pal.parchment} />
          {/* Ripped tunic & hairy claw over chest */}
          <path d="M46 112 L58 144 L74 118" fill="none" stroke={pal.crimson} strokeWidth="4" />
        </g>
      );

    case 'soichiembao':
      return (
        <g>
          {/* Suspended occult crescent & dream-sigil halo */}
          <path d="M44 14 A20 20 0 1 0 76 14 A15 15 0 1 1 44 14 Z" fill={pal.brass} opacity="0.85" />
          <path d="M60 0 L60 16" stroke={pal.brass} strokeWidth="2.4" />
          <WolfBeast furMain="#4d4854" furDark="#1a1721" snarl={false} scale={0.92} ty={10} />
          {/* Drifting dark dream-mist ribbons */}
          <path d="M14 140 Q42 124 60 142 T106 136" fill="none" stroke="#857d8c" strokeWidth="3.4" opacity="0.7" />
          <path d="M18 158 Q50 146 84 162" fill="none" stroke={pal.brass} strokeWidth="2.4" opacity="0.65" />
        </g>
      );

    case 'soituoiteen':
      return (
        <g>
          <WolfBeast furMain="#5e5249" furDark="#211a18" fangColor={pal.parchment} scale={0.9} ty={8} />
          {/* Shaggy messy ink hair tuft over brow */}
          <path d="M38 44 L44 26 L56 38 L66 22 L76 42 Z" fill={INK} />
          {/* Rolled collar crimson-striped tunic */}
          <path d="M26 114 L60 132 L94 114 L84 142 L60 150 L36 142 Z" fill={pal.crimson} stroke={INK} strokeWidth="3.4" />
          <path d="M42 130 L78 130" stroke={pal.parchment} strokeWidth="3" />
        </g>
      );

    case 'nguoilaisoi':
      return (
        <g>
          {/* Giant looming pitch-black wolf shadow towering behind a gaunt villager */}
          <path
            d="M16 112 L18 18 L44 42 L76 42 L102 18 L104 112 Z"
            fill={INK}
            opacity="0.88"
            stroke={pal.crimson}
            strokeWidth="2.2"
          />
          <CloakBody cloak="#25211c" lit="#4b3f30" />
          <GauntHead cy={74} skin={pal.skin} shade={pal.skinShade} />
          {/* Blood-red moon crescent pinned at throat */}
          <path d="M56 114 A10 10 0 1 0 68 126 A8 8 0 1 1 56 114 Z" fill={pal.crimson} />
        </g>
      );

    case 'bigfoot':
      return (
        <g>
          {/* Towering shaggy cryptid shoulders */}
          <path d="M4 182 L10 90 L30 68 L60 76 L90 68 L110 90 L116 182 Z" fill="#36281f" stroke={INK} strokeWidth="4.4" />
          <path d="M10 90 L30 68 L52 86 L42 182 L4 182 Z" fill="#594233" opacity="0.72" />
          {/* Heavy domed ape-beast head & overhanging brow */}
          <path d="M36 66 C34 32 46 22 60 22 C74 22 86 32 84 66 L76 86 L44 86 Z" fill="#4f3b2d" stroke={INK} strokeWidth="4" />
          <path d="M38 48 L82 48 L78 60 L42 60 Z" fill={INK} />
          {/* Flat wide snout & gritted teeth */}
          <path d="M48 72 L72 72 L70 80 L50 80 Z" fill={INK} />
          <path d="M52 76 L68 76" stroke={pal.parchment} strokeWidth="2.6" strokeDasharray="3 2" />
          {/* Giant footprint sigil on chest/foreground */}
          <ellipse cx="60" cy="144" rx="14" ry="20" fill={INK} opacity="0.65" stroke={pal.parchment} strokeWidth="2" />
          <circle cx="50" cy="118" r="3.5" fill={pal.parchment} />
          <circle cx="57" cy="115" r="3.5" fill={pal.parchment} />
          <circle cx="64" cy="116" r="3.5" fill={pal.parchment} />
          <circle cx="71" cy="120" r="3" fill={pal.parchment} />
        </g>
      );

    case 'kephanboi':
      return (
        <g>
          <CloakBody cloak="#1c1114" lit="#471d23" crimson={pal.crimson} collar />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#261216" />
          {/* Serrated crimson-stained dagger held across torso */}
          <path d="M32 138 L86 116 L94 126 L40 150 Z" fill="#827b74" stroke={INK} strokeWidth="3.4" />
          <path d="M24 128 L44 158" stroke={pal.brass} strokeWidth="5.2" />
          <path d="M84 122 L90 144" stroke={pal.crimson} strokeWidth="3.6" />
        </g>
      );

    case 'phapsusoi':
      return (
        <g>
          {/* Gnarled bone staff with crimson eye-sigil */}
          <path d="M96 178 L98 38" stroke="#635342" strokeWidth="5.5" />
          <circle cx="98" cy="30" r="11" fill={pal.crimson} stroke={INK} strokeWidth="3.2" />
          <polygon points="98,22 103,30 98,38 93,30" fill={INK} />
          <CloakBody cloak="#1f1317" lit="#452229" />
          <GauntHead cy={68} skin={pal.skin} shade={pal.skinShade} hood="#28161b" />
          {/* Bleached wolf-skull headdress crowning hood */}
          <path d="M34 52 L28 24 L46 38 L74 38 L92 24 L86 52 L74 62 L60 56 L46 62 Z" fill={pal.parchment} stroke={INK} strokeWidth="3.6" />
          <polygon points="44,44 54,48 50,54 43,51" fill={INK} />
          <polygon points="76,44 66,48 70,54 77,51" fill={INK} />
        </g>
      );

    case 'ongke':
      return (
        <g>
          {/* Tall shadowy bogeyman in tattered stovepipe hat & long spindly claws */}
          <CloakBody cloak="#111014" lit="#2b272e" collar />
          <GauntHead cy={66} skin="#878079" shade="#2e2a29" hair={false} />
          {/* Tall crooked stovepipe top hat */}
          <path d="M22 52 L98 52 L84 46 L88 12 L34 16 L36 46 Z" fill="#17151a" stroke={INK} strokeWidth="4" />
          <path d="M36 42 L84 42" stroke={pal.crimson} strokeWidth="4" />
          {/* Long skeletal grasping fingers emerging from foreground */}
          <path d="M14 176 L34 128 L44 156 M24 178 L46 134 M106 176 L86 128 L76 156 M96 178 L74 134" fill="none" stroke={pal.parchment} strokeWidth="3.8" />
        </g>
      );

    /* ==================== PHE DÂN LÀNG (BASE) ==================== */
    case 'danlang':
      return (
        <g>
          <path
            d="M92 178 L98 54 M84 26 L86 58 L110 56 L108 24 M97 22 L97 57"
            fill="none"
            stroke="#736a60"
            strokeWidth="4.2"
            strokeLinecap="square"
          />
          <CloakBody cloak="#25211c" lit="#4b3f30" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M37 52 C40 31 80 31 83 52 L88 57 L32 57 Z" fill="#3d3126" stroke={INK} strokeWidth="3.8" />
          <path d="M22 178 L28 118" stroke="#5c4631" strokeWidth="6" />
          <path d="M28 118 C16 108 22 92 28 84 C34 93 40 108 28 118 Z" fill={pal.brass} stroke={INK} strokeWidth="3.2" />
          <path d="M28 114 C23 107 25 99 28 94 C31 99 33 107 28 114 Z" fill={pal.crimson} />
        </g>
      );

    case 'tientritapsu':
      return (
        <g>
          <CloakBody cloak="#1b1c24" lit="#3d3942" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#2c2833" />
          {/* Open leather grimoire & brass moon-bookmark */}
          <path d="M26 122 L60 130 L94 122 L90 162 L60 170 L30 162 Z" fill={pal.parchment} stroke={INK} strokeWidth="3.8" />
          <line x1="60" y1="130" x2="60" y2="170" stroke={INK} strokeWidth="3.2" />
          <path d="M36 136 L52 140 M36 146 L52 150 M68 140 L84 136 M68 150 L84 146" stroke={INK} strokeWidth="2.2" />
          <path d="M60 130 L60 156" stroke={pal.crimson} strokeWidth="3" />
        </g>
      );

    case 'tientrihaoquang':
      return (
        <g>
          {/* Radiant concentric brass & bone aura halo */}
          <circle cx="60" cy="60" r="42" fill="none" stroke={pal.brass} strokeWidth="2.4" strokeDasharray="7 4" />
          <circle cx="60" cy="60" r="32" fill="none" stroke={pal.parchment} strokeWidth="1.6" opacity="0.6" />
          <path d="M60 10 L60 22 M12 60 L24 60 M96 60 L108 60 M24 26 L34 36 M96 26 L86 36" stroke={pal.brass} strokeWidth="2.4" />
          <CloakBody cloak="#1c1924" lit="#40374a" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} hood="#292330" />
          {/* Floating faceted prism crystal */}
          <polygon points="60,112 76,136 60,162 44,136" fill="#525a66" stroke={INK} strokeWidth="3.8" />
          <polygon points="60,112 76,136 60,162" fill={INK} opacity="0.45" />
          <polygon points="60,122 68,136 60,150 52,136" fill={pal.brass} opacity="0.7" />
        </g>
      );

    case 'cupid':
      return (
        <g>
          <path d="M52 104 L10 58 L14 86 L26 96 L14 114 L38 122 Z" fill="#5c5145" stroke={INK} strokeWidth="3.8" />
          <path d="M68 104 L110 58 L106 86 L94 96 L106 114 L82 122 Z" fill="#38302a" stroke={INK} strokeWidth="3.8" />
          <CloakBody cloak="#29171a" lit="#592629" crimson={pal.crimson} collar />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} />
          <path d="M22 152 Q60 108 98 152" fill="none" stroke={pal.parchment} strokeWidth="4.2" />
          <path d="M24 152 L96 152" stroke={INK} strokeWidth="2.2" />
          <path d="M60 104 L60 164" stroke={pal.brass} strokeWidth="3.2" />
          <polygon points="60,96 53,109 67,109" fill={pal.crimson} stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'conbenh':
      return (
        <g>
          <CloakBody cloak="#24221b" lit="#4a4434" />
          <GauntHead cy={60} skin="#9e9985" shade="#4d4a3d" hood="#2f2c22" />
          <path d="M43 68 L77 65 L75 78 L45 80 Z" fill="#a89f87" stroke={INK} strokeWidth="3" />
          <path d="M30 116 L90 126 M28 134 L92 142" stroke="#8f8670" strokeWidth="5" />
          <path d="M30 116 L90 126 M28 134 L92 142" stroke={INK} strokeWidth="1.6" />
          <path d="M52 132 L68 132 L72 158 L48 158 Z" fill="#4f5e3e" stroke={INK} strokeWidth="3.4" />
        </g>
      );

    case 'honma':
      return (
        <g>
          <path
            d="M24 178 C20 114 28 30 60 26 C92 30 100 114 96 178 L80 160 L66 178 L54 158 L38 178 Z"
            fill="#857f76"
            stroke={INK}
            strokeWidth="4.2"
          />
          <path d="M60 26 C84 30 96 114 92 170 L60 154 Z" fill={INK} opacity="0.58" />
          <polygon points="44,62 56,66 53,77 42,72" fill={INK} />
          <polygon points="76,62 64,66 67,77 78,72" fill={INK} />
          <path d="M52 88 L60 84 L68 88 L65 104 L55 104 Z" fill={INK} />
          {/* Spectral quill pen */}
          <path d="M42 148 L88 114 Q76 106 66 122 L42 148 Z" fill={pal.parchment} stroke={INK} strokeWidth="3" />
        </g>
      );

    case 'danngoc':
      return (
        <g>
          <CloakBody cloak="#22191e" lit="#57262a" crimson={pal.crimson} collar />
          <GauntHead cy={68} skin="#c2b59b" shade="#574e44" hair={false} />
          <path
            d="M42 54 C24 38 18 18 32 22 C44 26 52 40 60 44 C68 40 76 26 88 22 C102 18 96 38 78 54 Z"
            fill={pal.crimson}
            stroke={INK}
            strokeWidth="3.8"
          />
          <circle cx="24" cy="24" r="4.5" fill={pal.brass} stroke={INK} strokeWidth="2.4" />
          <circle cx="96" cy="24" r="4.5" fill={pal.brass} stroke={INK} strokeWidth="2.4" />
          <path d="M48 80 L54 85 L60 82 L66 85 L72 80" fill="none" stroke={INK} strokeWidth="2.8" />
          {/* Wooden jester bauble */}
          <path d="M84 176 L92 120" stroke="#5e4730" strokeWidth="5" />
          <circle cx="93" cy="114" r="8" fill={pal.brass} stroke={INK} strokeWidth="3" />
        </g>
      );

    case 'hoitamdiem':
      return (
        <g>
          <path d="M6 182 L12 110 L36 96 L58 110 L62 182 Z" fill="#1e1b18" stroke={INK} strokeWidth="4" />
          <path d="M58 182 L62 110 L84 96 L108 110 L114 182 Z" fill="#2c2620" stroke={INK} strokeWidth="4" />
          <GauntHead cx={36} cy={64} skin={pal.skin} shade={pal.skinShade} hood="#2a241f" />
          <GauntHead cx={84} cy={64} skin={pal.skin} shade={pal.skinShade} hood="#1c1917" />
          <path d="M36 124 Q60 144 84 124" fill="none" stroke={pal.crimson} strokeWidth="4.2" />
        </g>
      );

    case 'thitruong':
      return (
        <g>
          <CloakBody cloak="#1b1c22" lit="#473c32" crimson={pal.crimson} collar />
          <GauntHead cy={64} skin={pal.skin} shade={pal.skinShade} beard beardColor="#4d453d" />
          {/* Burgomeister tall velvet cap */}
          <path d="M36 52 L40 28 L80 28 L84 52 Z" fill="#2e2320" stroke={INK} strokeWidth="3.8" />
          {/* Heavy brass mayoral chain & double wax seal */}
          <path d="M32 104 Q60 134 88 104" fill="none" stroke={pal.brass} strokeWidth="4.5" strokeDasharray="6 3" />
          <circle cx="54" cy="134" r="11" fill={pal.crimson} stroke={INK} strokeWidth="3.2" />
          <circle cx="67" cy="138" r="11" fill={pal.brass} stroke={INK} strokeWidth="3.2" />
        </g>
      );

    case 'bagia':
      return (
        <g>
          {/* Gnarled exile oak cane */}
          <path d="M94 178 L98 44 C98 32 82 32 84 44" fill="none" stroke="#594633" strokeWidth="5.5" />
          <CloakBody cloak="#1a1719" lit="#3d3230" />
          <path d="M24 56 L96 56 L78 44 L64 12 L44 44 Z" fill="#261f21" stroke={INK} strokeWidth="4" />
          <GauntHead cy={68} skin="#9d937e" shade="#453f37" hair={false} />
          {/* Heavy iron exile key */}
          <circle cx="48" cy="132" r="9" fill="none" stroke={pal.brass} strokeWidth="3.8" />
          <path d="M56 132 L82 132 M72 132 L72 142 M80 132 L80 140" stroke={pal.brass} strokeWidth="3.8" />
        </g>
      );

    case 'yeuhoabinh':
      return (
        <g>
          <CloakBody cloak="#22231e" lit="#474637" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} hood="#2e2e26" />
          <path d="M32 152 Q60 124 88 114" fill="none" stroke="#7c8064" strokeWidth="3.8" />
          <path d="M52 134 L44 122 M66 124 L62 110 M78 118 L86 106" stroke="#7c8064" strokeWidth="3.2" />
          <rect x="49" y="138" width="22" height="26" fill={pal.brass} stroke={INK} strokeWidth="3.6" />
        </g>
      );

    case 'thamtu':
      return (
        <g>
          <CloakBody cloak="#1c1916" lit="#473c2e" collar />
          <GauntHead cy={66} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M18 53 L102 53 L86 46 L78 24 L42 24 L34 46 Z" fill="#26201b" stroke={INK} strokeWidth="4" />
          <rect x="44" y="40" width="32" height="7" fill={pal.crimson} stroke={INK} strokeWidth="2.2" />
          <circle cx="80" cy="128" r="16" fill="#232528" stroke={pal.brass} strokeWidth="4.2" />
          <circle cx="80" cy="128" r="16" fill="none" stroke={INK} strokeWidth="2" />
          <path d="M91 140 L106 162" stroke={INK} strokeWidth="6" strokeLinecap="square" />
          <path d="M91 140 L106 162" stroke={pal.brass} strokeWidth="2.5" />
        </g>
      );

    case 'thaytu':
      return (
        <g>
          <CloakBody cloak="#1c1918" lit="#423930" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#29231d" />
          <path d="M60 100 L60 166 M38 122 L82 122" stroke={INK} strokeWidth="10" strokeLinecap="square" />
          <path d="M60 102 L60 164 M40 122 L80 122" stroke={pal.brass} strokeWidth="4.5" strokeLinecap="square" />
          <circle cx="60" cy="122" r="5" fill={pal.crimson} stroke={INK} strokeWidth="2" />
        </g>
      );

    case 'hoangtu':
      return (
        <g>
          <CloakBody cloak="#1d1a24" lit="#57262a" crimson={pal.crimson} collar />
          <GauntHead cy={64} skin={pal.skin} shade={pal.skinShade} />
          <path
            d="M38 50 L40 24 L51 38 L60 18 L69 38 L80 24 L82 50 Z"
            fill={pal.brass}
            stroke={INK}
            strokeWidth="3.6"
            strokeLinejoin="miter"
          />
          {/* Ornate rapier hilt held upright */}
          <path d="M60 104 L60 168" stroke="#9c968e" strokeWidth="4.2" />
          <path d="M44 138 Q60 148 76 138" fill="none" stroke={pal.brass} strokeWidth="4.2" />
          <circle cx="60" cy="166" r="5" fill={pal.crimson} stroke={INK} strokeWidth="2" />
        </g>
      );

    case 'nguoiphuphep':
      return (
        <g>
          <CloakBody cloak="#18151d" lit="#3c2f42" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} hood="#251d2b" />
          {/* Stitched silence-bandage across lower face + heavy iron padlock */}
          <path d="M45 71 L75 71 M51 67 L51 75 M60 67 L60 75 M69 67 L69 75" stroke={pal.parchment} strokeWidth="2.4" />
          <rect x="46" y="122" width="28" height="26" fill="#4f4942" stroke={INK} strokeWidth="3.6" />
          <path d="M52 122 C52 106 68 106 68 122" fill="none" stroke={pal.brass} strokeWidth="4" />
          <circle cx="60" cy="135" r="3.5" fill={INK} />
        </g>
      );

    case 'nguoicungcoi':
      return (
        <g>
          <path d="M22 174 L94 34" stroke="#59432d" strokeWidth="6" />
          <path d="M84 48 L108 36 L106 68 L80 62 Z" fill="#706b66" stroke={INK} strokeWidth="3.8" />
          <CloakBody cloak="#261f1a" lit="#524030" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} scar beard />
        </g>
      );

    case 'kepharoi':
      return (
        <g>
          <CloakBody cloak="#261816" lit="#572c21" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M36 50 L28 30 L45 38 L58 18 L72 37 L90 26 L84 50 Z" fill={INK} />
          {/* Blazing firebrand torch & flying parchment */}
          <path d="M36 174 L68 104" stroke="#59412b" strokeWidth="6.5" />
          <path d="M68 106 C56 94 64 78 72 68 C78 80 86 94 68 106 Z" fill="#df9b3c" stroke={INK} strokeWidth="3.2" />
          <path d="M69 102 C64 95 66 86 71 80 C75 87 76 95 69 102 Z" fill={pal.crimson} />
          <polygon points="88,128 106,120 102,146 84,152" fill={pal.parchment} stroke={INK} strokeWidth="2.8" />
        </g>
      );

    case 'onggia':
      return (
        <g>
          <CloakBody cloak="#1f1d1a" lit="#423d35" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} hood="#292622" beard beardColor="#999286" />
          {/* Dim hanging brass lantern */}
          <path d="M84 114 L84 130" stroke={INK} strokeWidth="3" />
          <rect x="74" y="130" width="20" height="28" fill="#3a3328" stroke={INK} strokeWidth="3.4" />
          <path d="M84 150 C79 144 81 138 84 134 C87 138 89 144 84 150 Z" fill="#d99a3e" />
        </g>
      );

    /* ==================== DÂN LÀNG MỞ RỘNG (CHARACTERS) ==================== */
    case 'tientribian':
      return (
        <g>
          <CloakBody cloak="#1a1622" lit="#3e3147" />
          {/* Tall pointed arcane oracle cowl */}
          <path d="M26 94 L38 36 L60 12 L82 36 L94 94 Z" fill="#2a2133" stroke={INK} strokeWidth="4" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} hair={false} />
          {/* Fanned tarot cards */}
          <rect x="34" y="122" width="18" height="30" transform="rotate(-18 43 137)" fill={pal.parchment} stroke={INK} strokeWidth="3" />
          <rect x="51" y="118" width="18" height="32" fill={pal.crimson} stroke={INK} strokeWidth="3.2" />
          <rect x="68" y="122" width="18" height="30" transform="rotate(18 77 137)" fill={pal.parchment} stroke={INK} strokeWidth="3" />
        </g>
      );

    case 'nuthosan':
      return (
        <g>
          <CloakBody cloak="#221c18" lit="#4c382a" crimson={pal.crimson} collar />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#2e231c" />
          <path d="M22 128 Q60 108 98 128" fill="none" stroke="#6b645c" strokeWidth="5" />
          <path d="M24 128 L60 148 L96 128" fill="none" stroke={pal.parchment} strokeWidth="2" />
          <path d="M60 106 L60 166" stroke="#57412d" strokeWidth="6" />
          <polygon points="60,96 54,108 66,108" fill={pal.crimson} stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'nguoikhampha':
      return (
        <g>
          <CloakBody cloak="#211917" lit="#4e3428" collar />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} scar />
          {/* Sharp wooden stake & inquisitor flare */}
          <path d="M28 166 L88 106 L96 98 L82 120 L38 172 Z" fill="#6b5138" stroke={INK} strokeWidth="3.4" />
          <polygon points="96,98 84,104 90,112" fill={pal.crimson} />
          <circle cx="34" cy="118" r="10" fill={pal.brass} stroke={INK} strokeWidth="3" />
        </g>
      );

    case 'nhatinhthanhoc':
      return (
        <g>
          <CloakBody cloak="#191b22" lit="#3a3d4a" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} />
          {/* Dark blindfold cloth across eye sockets */}
          <path d="M40 52 L80 52 L78 63 L42 63 Z" fill={pal.parchment} stroke={INK} strokeWidth="3.2" />
          {/* Twin opposing faction scales / pendulum */}
          <line x1="60" y1="106" x2="60" y2="152" stroke={pal.brass} strokeWidth="3.4" />
          <line x1="34" y1="122" x2="86" y2="122" stroke={pal.brass} strokeWidth="3.4" />
          <circle cx="34" cy="138" r="9" fill={pal.parchment} stroke={INK} strokeWidth="3" />
          <circle cx="86" cy="138" r="9" fill={pal.crimson} stroke={INK} strokeWidth="3" />
        </g>
      );

    case 'beholder':
      return (
        <g>
          <CloakBody cloak="#1c1e24" lit="#3f404a" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#282930" />
          {/* Brass spyglass held diagonally & crescent watcher amulet */}
          <path d="M24 152 L88 118 L94 128 L30 162 Z" fill={pal.brass} stroke={INK} strokeWidth="3.4" />
          <circle cx="91" cy="123" r="7" fill="#232528" stroke={INK} strokeWidth="2.6" />
        </g>
      );

    case 'kematngu':
      return (
        <g>
          <CloakBody cloak="#1f1f24" lit="#434145" />
          <GauntHead cy={58} skin="#b3a896" shade="#4e4942" />
          <rect x="52" y="122" width="16" height="42" fill={pal.parchment} stroke={INK} strokeWidth="3.6" />
          <path d="M60 122 C52 110 56 96 60 90 C64 96 68 110 60 122 Z" fill={pal.brass} stroke={INK} strokeWidth="2.8" />
          <path d="M40 164 L80 164 L74 172 L46 172 Z" fill="#635644" stroke={INK} strokeWidth="3.2" />
        </g>
      );

    case 'leprechaun':
      return (
        <g>
          <CloakBody cloak="#1c241b" lit="#384732" />
          <GauntHead cy={68} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M26 56 L94 56 L80 48 L76 18 L44 18 L40 48 Z" fill="#293625" stroke={INK} strokeWidth="4" />
          <rect x="44" y="42" width="32" height="8" fill={INK} />
          <rect x="54" y="41" width="12" height="10" fill={pal.brass} stroke={INK} strokeWidth="2" />
          <path d="M88 178 L88 116 C88 104 104 104 104 116" fill="none" stroke="#5e4730" strokeWidth="5.5" />
          {/* Tarnished coin pouch */}
          <circle cx="48" cy="144" r="13" fill="#59472e" stroke={INK} strokeWidth="3.4" />
          <circle cx="44" cy="130" r="4" fill={pal.brass} stroke={INK} strokeWidth="1.8" />
          <circle cx="52" cy="128" r="4" fill={pal.brass} stroke={INK} strokeWidth="1.8" />
        </g>
      );

    case 'gialang':
      return (
        <g>
          {/* Rune-carved village elder staff */}
          <path d="M94 178 L98 34 L86 22 L106 20" fill="none" stroke="#634e37" strokeWidth="5.5" />
          <circle cx="96" cy="24" r="6" fill={pal.brass} stroke={INK} strokeWidth="2.4" />
          {/* Fur-trimmed heavy elder mantle */}
          <CloakBody cloak="#211d18" lit="#4f4232" />
          <path d="M22 104 Q60 120 98 104 L92 120 Q60 132 28 120 Z" fill="#736a5e" stroke={INK} strokeWidth="3.2" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} beard beardColor="#8c8478" />
        </g>
      );

    case 'ketudao':
      return (
        <g>
          <CloakBody cloak="#291719" lit="#57292c" />
          <path d="M26 108 L36 34 L60 24 L84 34 L94 108 L78 96 L42 96 Z" fill="#9c907b" stroke={INK} strokeWidth="4" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <polygon points="60,114 72,134 60,154 48,134" fill={pal.crimson} stroke={INK} strokeWidth="3.6" />
        </g>
      );

    case 'kecuopthoigian':
      return (
        <g>
          <CloakBody cloak="#1d1a21" lit="#413845" />
          <GauntHead cy={56} skin={pal.skin} shade={pal.skinShade} hood="#28222e" />
          <path d="M42 108 L78 108 M42 164 L78 164" stroke={pal.brass} strokeWidth="5" />
          <path d="M46 110 L74 110 L60 136 L74 162 L46 162 L60 136 Z" fill="#2c2824" stroke={INK} strokeWidth="3.6" />
          <polygon points="52,158 68,158 60,145" fill={pal.parchment} />
        </g>
      );

    case 'nubatuoc':
      return (
        <g>
          <CloakBody cloak="#24141c" lit="#522533" crimson={pal.crimson} collar />
          <GauntHead cy={64} skin={pal.skin} shade={pal.skinShade} hair={false} />
          {/* Gothic horned countess veil */}
          <path d="M28 74 L36 32 L50 42 L60 24 L70 42 L84 32 L92 74 L76 54 L60 46 L44 54 Z" fill="#2e1820" stroke={INK} strokeWidth="3.8" />
          {/* Split circle village compass rose */}
          <circle cx="60" cy="136" r="16" fill="#242024" stroke={pal.brass} strokeWidth="3.4" />
          <path d="M60 120 A16 16 0 0 1 60 152 Z" fill={pal.crimson} opacity="0.75" />
          <line x1="60" y1="118" x2="60" y2="154" stroke={INK} strokeWidth="3" />
        </g>
      );

    /* ==================== ĐỔI PHE & PHE THỨ 3 (MONSTERS) ==================== */
    case 'kebinguyen':
      return (
        <g>
          <CloakBody cloak="#221d1a" lit="#4a3e33" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} scar />
          <path d="M32 106 L86 146 M44 100 L94 136 M24 118 L76 156" stroke={pal.crimson} strokeWidth="4.5" />
          <path d="M34 108 L86 148" stroke={INK} strokeWidth="2" />
        </g>
      );

    case 'nostradamus':
      return (
        <g>
          <CloakBody cloak="#1b1a24" lit="#3f394d" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} beard beardColor="#7d766e" hair={false} />
          {/* Scholar velvet flat cap */}
          <path d="M32 48 L40 30 L80 30 L88 48 Z" fill="#3b262c" stroke={INK} strokeWidth="3.6" />
          {/* Brass armillary sphere / astrolabe */}
          <circle cx="60" cy="138" r="19" fill="none" stroke={pal.brass} strokeWidth="3.4" />
          <ellipse cx="60" cy="138" rx="19" ry="7" fill="none" stroke={pal.brass} strokeWidth="2.6" />
          <ellipse cx="60" cy="138" rx="7" ry="19" fill="none" stroke={pal.parchment} strokeWidth="2.4" />
        </g>
      );

    case 'bloodymary':
      return (
        <g>
          {/* Antique cracked mirror frame */}
          <rect x="20" y="20" width="80" height="142" fill="#191114" stroke={pal.brass} strokeWidth="4.2" />
          <path
            d="M28 160 C26 112 34 38 60 34 C86 38 94 112 92 160 Z"
            fill="#4a1d24"
            stroke={INK}
            strokeWidth="3.8"
          />
          <polygon points="45,68 56,72 53,82 44,78" fill={INK} />
          <polygon points="75,68 64,72 67,82 76,78" fill={INK} />
          <path d="M53 94 L60 90 L67 94 L64 106 L56 106 Z" fill={INK} />
          {/* Crimson tears & mirror crack */}
          <path d="M48 80 L48 122 M72 80 L72 126" stroke={pal.crimson} strokeWidth="3.2" />
          <path d="M22 36 L52 70 L38 112 L68 148" fill="none" stroke={pal.parchment} strokeWidth="2" opacity="0.7" />
        </g>
      );

    case 'nhanban':
      return (
        <g>
          <CloakBody cloak="#1e1c20" lit="#423d42" />
          <path d="M38 42 L60 36 L82 42 L80 82 L60 94 L40 82 Z" fill={pal.parchment} stroke={INK} strokeWidth="4" />
          <path d="M60 36 L82 42 L80 82 L60 94 Z" fill="#3a3533" />
          <path d="M60 34 L57 58 L63 72 L59 94" fill="none" stroke={INK} strokeWidth="3.4" />
          <polygon points="44,58 55,61 52,69 44,66" fill={INK} />
          <polygon points="76,58 65,61 68,69 76,66" fill={INK} />
        </g>
      );

    case 'sayruou':
      return (
        <g>
          <CloakBody cloak="#292118" lit="#57442d" />
          <GauntHead cy={60} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M32 48 L88 40 L82 26 L38 32 Z" fill="#3b2f23" stroke={INK} strokeWidth="3.8" />
          <path d="M46 118 L74 118 L78 158 L42 158 Z" fill="#6e573e" stroke={INK} strokeWidth="3.8" />
          <path d="M75 126 C88 126 88 148 76 148" fill="none" stroke={INK} strokeWidth="4.2" />
          <path d="M48 118 Q60 110 72 118" fill={pal.parchment} stroke={INK} strokeWidth="2.4" />
        </g>
      );

    case 'kedanhbom':
      return (
        <g>
          <CloakBody cloak="#241816" lit="#4e2e23" />
          <GauntHead cy={56} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <path d="M38 48 L30 30 L46 38 L58 20 L70 37 L88 28 L82 48 Z" fill={INK} />
          <circle cx="60" cy="136" r="22" fill="#1e1d20" stroke={INK} strokeWidth="4.2" />
          <path d="M40 132 L80 132 M40 142 L80 142" stroke="#574e46" strokeWidth="2.8" />
          <path d="M60 114 C68 98 84 96 90 108" fill="none" stroke={pal.parchment} strokeWidth="3.2" />
          <polygon points="90,100 96,108 88,116 82,107" fill={pal.brass} stroke={INK} strokeWidth="2" />
          <polygon points="91,103 94,108 89,112" fill={pal.crimson} />
        </g>
      );

    case 'metre':
      return (
        <g>
          <CloakBody cloak="#1e1a1b" lit="#423738" />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#2e2627" />
          <ellipse cx="60" cy="134" rx="14" ry="18" fill={pal.brass} stroke={INK} strokeWidth="3.6" />
          <ellipse cx="60" cy="134" rx="8" ry="11" fill={pal.crimson} stroke={INK} strokeWidth="2.2" />
        </g>
      );

    case 'frankenstein':
      return (
        <g>
          <CloakBody cloak="#21221e" lit="#45473e" />
          {/* Heavy squared flat-topped monster skull */}
          <path d="M40 36 L80 36 L78 82 L60 90 L42 82 Z" fill="#828775" stroke={INK} strokeWidth="4" />
          <path d="M60 36 L80 36 L78 82 L60 90 Z" fill="#3d4038" opacity="0.7" />
          <path d="M40 36 L80 36 L80 46 L40 46 Z" fill={INK} />
          <polygon points="44,54 57,57 55,65 44,63" fill={INK} />
          <polygon points="76,54 63,57 65,65 76,63" fill={INK} />
          {/* Neck bolts & stitched brow */}
          <rect x="30" y="70" width="11" height="7" fill="#707378" stroke={INK} strokeWidth="2.6" />
          <rect x="79" y="70" width="11" height="7" fill="#707378" stroke={INK} strokeWidth="2.6" />
          <path d="M46 49 L74 49 M52 46 L52 52 M60 46 L60 52 M68 46 L68 52" stroke={INK} strokeWidth="2.2" />
          <path d="M48 76 L72 76" stroke={INK} strokeWidth="2.8" />
        </g>
      );

    case 'mummy':
      return (
        <g>
          <CloakBody cloak="#635949" lit="#9e9078" />
          {/* Ancient pharaoh nemes shroud */}
          <path d="M24 94 L34 32 L60 24 L86 32 L96 94 L78 86 L42 86 Z" fill="#7d705c" stroke={INK} strokeWidth="4" />
          <GauntHead cy={60} skin="#aba088" shade="#4d463a" hair={false} />
          <path
            d="M42 46 L78 52 M42 68 L78 64 M26 112 L94 124 M24 134 L96 144 M22 154 L98 164"
            stroke={INK}
            strokeWidth="3.2"
          />
        </g>
      );

    case 'dracula':
      return (
        <g>
          <path
            d="M14 182 L22 72 L46 92 L60 80 L74 92 L98 72 L106 182 Z"
            fill="#191115"
            stroke={INK}
            strokeWidth="4.4"
          />
          <path d="M24 78 L46 94 L46 138 L22 122 Z" fill={pal.crimson} opacity="0.85" />
          <path d="M96 78 L74 94 L74 138 L98 122 Z" fill="#4f1016" />
          <GauntHead cy={58} skin="#c2b9ac" shade="#524b46" hair={false} />
          <path d="M43 46 L52 40 L60 50 L68 40 L77 46 L76 34 L44 34 Z" fill={INK} />
          <path d="M48 122 L72 122 L66 142 L54 142 Z" fill={pal.brass} stroke={INK} strokeWidth="3.4" />
          <path d="M60 142 L60 162 M48 162 L72 162" stroke={pal.brass} strokeWidth="4" />
          <path d="M51 124 L69 124 L65 132 L55 132 Z" fill={pal.crimson} />
        </g>
      );

    case 'chupacabra':
      return (
        <g>
          <path
            d="M12 182 L20 98 L40 74 L60 82 L80 74 L100 98 L108 182 Z"
            fill="#181518"
            stroke={INK}
            strokeWidth="4.4"
          />
          <path d="M36 74 L26 48 L44 64 M84 74 L94 48 L76 64 M54 40 L60 18 L66 40" fill="#5e544b" stroke={INK} strokeWidth="3.2" />
          <path d="M38 48 L60 36 L82 48 L78 82 L60 96 L42 82 Z" fill="#7d746a" stroke={INK} strokeWidth="4" />
          <polygon points="44,60 56,64 53,74 43,68" fill={INK} />
          <polygon points="76,60 64,64 67,74 77,68" fill={INK} />
          <path d="M50 82 L54 94 M70 82 L66 94" stroke={pal.parchment} strokeWidth="3" />
          <path d="M26 140 L44 124 L38 156 M94 140 L76 124 L82 156" stroke={pal.parchment} strokeWidth="3.8" fill="none" />
        </g>
      );

    case 'zombie':
      return (
        <g>
          <CloakBody cloak="#24231e" lit="#474538" />
          <GauntHead cy={58} skin="#898c78" shade="#3d4036" />
          {/* Exposed crimson jaw & reaching grave-stained hand */}
          <path d="M49 74 L71 74 L67 84 L53 84 Z" fill={pal.crimson} stroke={INK} strokeWidth="2.4" />
          <path d="M53 74 L53 82 M60 74 L60 82 M67 74 L67 82" stroke={pal.parchment} strokeWidth="2.2" />
          <path d="M34 176 L46 132 L42 116 M46 132 L54 114 M46 132 L62 120" fill="none" stroke="#898c78" strokeWidth="4.2" />
        </g>
      );

    case 'theblob':
      return (
        <g>
          <path
            d="M14 180 C6 130 22 96 34 70 C40 42 54 28 66 36 C82 44 92 66 96 92 C110 116 112 152 104 180 Z"
            fill="#2b1418"
            stroke={INK}
            strokeWidth="4.4"
          />
          <path
            d="M28 176 C24 136 38 100 54 78 C66 64 78 86 82 116 C88 142 84 166 78 176 Z"
            fill={pal.crimson}
            opacity="0.55"
          />
          <path d="M44 76 L60 68 L76 76 L72 102 L60 108 L48 102 Z" fill={pal.parchment} stroke={INK} strokeWidth="3.4" />
          <polygon points="49,82 57,84 55,91 48,88" fill={INK} />
          <polygon points="71,82 63,84 65,91 72,88" fill={INK} />
          <path d="M54 99 L66 99" stroke={INK} strokeWidth="2.5" />
        </g>
      );

    case 'kethoisao':
      return (
        <g>
          <CloakBody cloak="#1d141b" lit="#472836" crimson={pal.crimson} collar />
          <path d="M28 92 L36 36 L60 16 L84 36 L92 92 Z" fill="#2a1922" stroke={INK} strokeWidth="4.2" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} hair={false} />
          <circle cx="60" cy="134" r="17" fill="none" stroke={pal.brass} strokeWidth="3.6" />
          <polygon points="60,114 75,146 45,146" fill="none" stroke={pal.crimson} strokeWidth="3.2" />
        </g>
      );

    case 'ducon':
      return (
        <g>
          <path d="M22 162 L92 38" stroke="#594632" strokeWidth="7" />
          <polygon points="84,32 98,26 94,44" fill="#827b73" stroke={INK} strokeWidth="2.4" />
          <CloakBody cloak="#211b19" lit="#4b3a32" />
          <GauntHead cy={62} skin={pal.skin} shade={pal.skinShade} scar hair={false} />
          <path d="M34 50 L86 48 L78 36 L40 38 Z" fill="#2c2521" stroke={INK} strokeWidth="3.6" />
        </g>
      );

    case 'thangngo':
      return (
        <g>
          {/* Frayed hangman's noose behind gaunt condemned man */}
          <line x1="60" y1="0" x2="60" y2="26" stroke="#8a7454" strokeWidth="5" />
          <ellipse cx="60" cy="48" rx="26" ry="20" fill="none" stroke="#8a7454" strokeWidth="4.6" />
          <CloakBody cloak="#24201c" lit="#4d4238" />
          <GauntHead cy={68} skin="#bfb39c" shade="#524a40" />
          {/* Rope knot around collar */}
          <path d="M44 96 L76 96 L72 110 L48 110 Z" fill="#7d694b" stroke={INK} strokeWidth="3.2" />
          <path d="M52 96 L52 110 M60 96 L60 110 M68 96 L68 110" stroke={INK} strokeWidth="2.2" />
        </g>
      );

    /* ==================== CUSTOM USER ROLE FALLBACK ==================== */
    default:
      return (
        <g>
          <CloakBody cloak={pal.cloak} lit={pal.cloakLit} crimson={pal.crimson} collar />
          <GauntHead cy={58} skin={pal.skin} shade={pal.skinShade} hood="#24201d" />
          <polygon points="60,118 72,134 60,150 48,134" fill={pal.brass} stroke={INK} strokeWidth="3.6" />
        </g>
      );
  }
}
