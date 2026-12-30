import type { ComponentType } from 'react';
import { Cranes } from '../pieces/cranes/Cranes';
import { Garden } from '../pieces/garden/Garden';
import { CatLetter } from '../pieces/cat-letter/CatLetter';
import { Lanterns } from '../pieces/lanterns/Lanterns';
import { Orbit } from '../pieces/orbit/Orbit';
import { Cottage } from '../pieces/cottage/Cottage';
import { Fireflies } from '../pieces/fireflies/Fireflies';
import { Lighthouse } from '../pieces/lighthouse/Lighthouse';
import { NightTrain } from '../pieces/night-train/NightTrain';
import { PaperBoat } from '../pieces/paper-boat/PaperBoat';
import { SnowGlobe } from '../pieces/snow-globe/SnowGlobe';
import { RainWindow } from '../pieces/rain-window/RainWindow';
import { TeaForTwo } from '../pieces/tea-for-two/TeaForTwo';
import { TwoWindows } from '../pieces/two-windows/TwoWindows';

export type PieceMedium = 'ascii' | 'three';

/** Props every piece component receives. Pieces hold a still when `reducedMotion` is true. */
export interface PieceProps {
  reducedMotion: boolean;
}

export interface Piece {
  /** Stable lowercase slug, used in the address (`#/piece/<id>`). */
  id: string;
  title: string;
  medium: PieceMedium;
  /** One short line shown under the title and read out for screen readers. */
  caption: string;
  component: ComponentType<PieceProps>;
}

/** The one list of pieces. Add a new piece here when it meets the craft bar in README.md. */
export const pieces: readonly Piece[] = [
  {
    id: 'paper-boat',
    title: 'Paper boat on a slow river',
    medium: 'ascii',
    caption: 'One small boat, one long day, drifting.',
    component: PaperBoat,
  },
  {
    id: 'lanterns',
    title: 'Drifting lanterns',
    medium: 'three',
    caption: 'Light one, then a crowd. Touch the sky to nudge them.',
    component: Lanterns,
  },
  {
    id: 'two-windows',
    title: 'Two windows at night',
    medium: 'ascii',
    caption: 'Far apart, one sky. Wait for the shooting star.',
    component: TwoWindows,
  },
  {
    id: 'two-stars',
    title: 'Two stars in orbit',
    medium: 'three',
    caption: 'Two small lights, circling closer. Lean toward them.',
    component: Orbit,
  },
  {
    id: 'rain-window',
    title: 'Rain on the window',
    medium: 'ascii',
    caption: 'The street blurs. Wait for the fog, and a small heart.',
    component: RainWindow,
  },
  {
    id: 'floating-garden',
    title: 'Tiny floating garden',
    medium: 'three',
    caption:
      'A small island, turning slowly. Touch it and the breeze picks up.',
    component: Garden,
  },
  {
    id: 'cat-letter',
    title: 'Cat asleep on a letter',
    medium: 'ascii',
    caption: 'A slow breath, a flick of an ear, and a long stretch.',
    component: CatLetter,
  },
  {
    id: 'paper-cranes',
    title: 'Paper cranes',
    medium: 'three',
    caption: 'A loose flock, gliding. Tap, and they scatter.',
    component: Cranes,
  },
  {
    id: 'tea-for-two',
    title: 'Tea for two',
    medium: 'ascii',
    caption: 'Two cups, two curls of steam, drifting until they meet.',
    component: TeaForTwo,
  },
  {
    id: 'snow-globe',
    title: 'Snow globe',
    medium: 'three',
    caption: 'A cottage under glass. Shake it, then watch the snow settle.',
    component: SnowGlobe,
  },
  {
    id: 'lighthouse',
    title: 'Lighthouse',
    medium: 'ascii',
    caption: 'A slow beam over dark water, and a small boat that answers.',
    component: Lighthouse,
  },
  {
    id: 'fireflies',
    title: 'Jar of fireflies',
    medium: 'three',
    caption: 'Small lights blink alone, then, for a moment, together.',
    component: Fireflies,
  },
  {
    id: 'night-train',
    title: 'Night train',
    medium: 'ascii',
    caption: 'A small train crosses the valley with every window lit.',
    component: NightTrain,
  },
  {
    id: 'cottage',
    title: 'Cottage',
    medium: 'three',
    caption: 'Snow falls, smoke curls, and one window stays lit.',
    component: Cottage,
  },
];

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Returns a message for every problem in a list of pieces; empty means the list is valid. */
export function checkPieces(list: readonly Piece[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const piece of list) {
    if (!ID_PATTERN.test(piece.id))
      problems.push(`"${piece.id}" is not a lowercase slug`);
    if (seen.has(piece.id)) problems.push(`"${piece.id}" is used twice`);
    seen.add(piece.id);
    if (!piece.title.trim()) problems.push(`"${piece.id}" needs a title`);
    if (!piece.caption.trim()) problems.push(`"${piece.id}" needs a caption`);
    if (piece.medium !== 'ascii' && piece.medium !== 'three') {
      problems.push(`"${piece.id}" has an unknown medium`);
    }
  }
  return problems;
}

export function findPiece(
  id: string,
  list: readonly Piece[] = pieces,
): Piece | undefined {
  return list.find((piece) => piece.id === id);
}
