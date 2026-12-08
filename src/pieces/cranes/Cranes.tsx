import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { setupCranes } from './cranesScene';

export const CRANES_DESCRIPTION =
  'A loose flock of folded paper cranes, cream, rose, peach and pale blue, glides in a wide circle across a soft sky above misty hills, their wings flapping now and then. Every so often the flock scatters gently outward and drifts back together. Touching the scene flushes the cranes apart.';

/** Under reduced motion, the flock is held mid-glide in its loose V. */
const STILL_TIME = 11;

/** The paper cranes piece. */
export function Cranes({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupCranes}
      description={CRANES_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
