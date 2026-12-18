import { AsciiCanvas } from '../../ascii/AsciiCanvas';
import type { PieceProps } from '../../gallery/registry';
import { STILL_TIME } from './lighthouse';
import { lighthouseField } from './lighthouseField';

export const LIGHTHOUSE_DESCRIPTION =
  'A striped lighthouse on a dark rock at dusk. Its lamp glows and a beam of light swings slowly out over the sea, glittering on the waves where it lands. Far off on the horizon a small sailboat drifts toward the lighthouse. Each time the beam crosses it the boat lights up, and its masthead lantern flashes rose in answer. Late in the evening a few gulls cross the sky. Then the boat slips away into the dark and the evening begins again.';

/** A lighthouse beam sweeping the waves. Under reduced motion it holds the beam on the boat. */
export function Lighthouse({ reducedMotion }: PieceProps) {
  return (
    <AsciiCanvas
      field={lighthouseField}
      description={LIGHTHOUSE_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
      background="#0a0c18"
    />
  );
}
