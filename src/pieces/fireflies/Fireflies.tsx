import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { setupFireflies } from './firefliesScene';

export const FIREFLIES_DESCRIPTION =
  'A glass jar with a cork lid and a rose ribbon stands on a mossy stump in a dusk meadow. Inside, small fireflies drift and blink each at their own pace, lighting the jar a warm gold. Midway they fall into step and glow together, and the lid lifts a hair before they drift apart again. Far-off fireflies blink in the grass behind. Tapping the jar makes them flare.';

/** Under reduced motion, the fireflies hang mid-glow in step. */
const STILL_TIME = 20.67;

/** The jar of fireflies piece. */
export function Fireflies({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupFireflies}
      description={FIREFLIES_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
