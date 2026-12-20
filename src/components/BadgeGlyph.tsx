import React from 'react';
import type { BadgeDef } from '../utils/gameProgress';

interface BadgeGlyphProps {
  badge: BadgeDef;
  size?: number;
}

const PIXEL_BADGES: Record<BadgeDef['shape'], string[]> = {
  shield: [
    '...BBBBBB...',
    '..BFFFFFFB..',
    '.BFAAFFFFFB.',
    '.BFAAFFFFFB.',
    '.BFFFFFFFFB.',
    '.BFFFFFFFFB.',
    '.BFFFFFFDFB.',
    '..BFFFFDFB..',
    '..BFFFDFB...',
    '...BFFDB....',
    '....BDB.....',
    '.....B......',
  ],
  compass: [
    '....BBBB....',
    '..BBFFFFBB..',
    '.BFFAFFFFFB.',
    '.BFFAAFFFFB.',
    'BFFFAAFFFFFB',
    'BFFFFADFFFFB',
    'BFFFFDAFFFFB',
    'BFFFFDDFFFFB',
    '.BFFFDDFFFB.',
    '.BFFFFFFFFB.',
    '..BBFFFFBB..',
    '....BBBB....',
  ],
  hex: [
    '....BBBB....',
    '..BBFFFFBB..',
    '.BFFAFFFFFB.',
    'BFFFAAFFFFFB',
    'BFFFBBFFFFFB',
    'BFFDABAAFFFB',
    'BFFFBBAADFFB',
    'BFFFFBBFFFFB',
    'BFFFFDDFFFFB',
    '.BFFFDDFFFB.',
    '..BBFFFFBB..',
    '....BBBB....',
  ],
  diamond: [
    '.....BB.....',
    '....BFFB....',
    '...BFAFFB...',
    '..BFAFFFFB..',
    '.BFAFFFFFFB.',
    'BFAFFFFFFDFB',
    'BFFFFFFFFDFB',
    '.BFFFFFFDFB.',
    '..BFFFFDFB..',
    '...BFFFDB...',
    '....BFDB....',
    '.....BB.....',
  ],
  bolt: [
    '.....BBBB...',
    '....BFAFB...',
    '...BFAFFB...',
    '..BFAFFFB...',
    '.BFAFFFFBBB.',
    '.BFFFFFFAFDB',
    '..BBBBFFDFB.',
    '.....BFFDB..',
    '....BFFDB...',
    '...BFFDB....',
    '...BFDB.....',
    '...BBB......',
  ],
  wing: [
    '......BBBBB.',
    '....BBFFFFFB',
    '...BFAFFFFDB',
    '..BFAFFFDDDB',
    '.BFAFFBBBB..',
    '.BFFFFB.....',
    'BFFFFDFB....',
    'BFFDDFFB....',
    'BBBBFFDB....',
    '...BFDB.....',
    '..BBDDB.....',
    '..BBB.......',
  ],
  crown: [
    '............',
    '.B...BB...B.',
    'BFB.BFFB.BFB',
    'BFABFAFFBFAB',
    'BFFFFFFFFFFB',
    'BFFFAAFFFFDB',
    'BFFFFFFFFFDB',
    'BBBBBBBBBBBB',
    'BAAFAAAAAFDB',
    'BFFFFFFFFFFB',
    'BBBBBBBBBBBB',
    '............',
  ],
  star: [
    '.....BB.....',
    '....BFFB....',
    '....BFFB....',
    '.BBBFAAFBBB.',
    'BFFFAFFAFFFB',
    '.BFFAAAAFFB.',
    '..BFFFFFFB..',
    '..BFFDFDFB..',
    '.BFFDBBDFDB.',
    '.BFDB...BFDB',
    '.BBB.....BBB',
    '............',
  ],
};

function renderPixelGrid(
  rows: string[],
  palette: Record<string, string>,
  size: number,
  opacity = 1
) {
  const height = rows.length;
  const width = rows[0]?.length ?? 12;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${width} ${height}`}
      shapeRendering="crispEdges"
      className="pixel-art"
      aria-hidden="true"
      style={{ opacity }}
    >
      {rows.map((row, y) =>
        row.split('').map((cell, x) => {
          const fill = palette[cell];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        })
      )}
    </svg>
  );
}

export const BadgeGlyph: React.FC<BadgeGlyphProps> = ({ badge, size = 40 }) => {
  const rows = PIXEL_BADGES[badge.shape];
  const palette: Record<string, string> = badge.unlocked
    ? {
        B: '#1E2226',
        F: badge.color,
        A: badge.accent,
        D: '#2F363C',
      }
    : {
        B: '#6C757D',
        F: '#CFD4D8',
        A: '#E5E8EA',
        D: '#AEB5BB',
      };

  return renderPixelGrid(rows, palette, size, badge.unlocked ? 1 : 0.45);
};

// Original Kinetix pixel-art stride chevron emblem (no circular ball motif, simple ink + sage palette)
const KINETIX_LOGO_PIXELS = [
  '.BBBBBBBBBB.',
  'BLFFFFFFFFFB',
  'BFLFFFFFFAFB',
  'BFFFBBFFAAFB',
  'BFFFFBBFFFFB',
  'BFFFFFBBFFFB',
  'BFFFFFBBFFFB',
  'BFFFFBBFFFFB',
  'BFFFBBFFFFFB',
  'BFFDFFFFFFFB',
  'BFFFFFFFFFDB',
  '.BBBBBBBBBB.',
];

export const KinetixMark: React.FC<{ size?: number }> = ({ size = 24 }) =>
  renderPixelGrid(
    KINETIX_LOGO_PIXELS,
    {
      B: '#1E2226',
      F: '#4F6F61',
      L: '#7C9B8D',
      A: '#F3F2ED',
      D: '#354A41',
    },
    size
  );
