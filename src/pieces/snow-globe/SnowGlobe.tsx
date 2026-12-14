import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { setupSnowGlobe } from './snowGlobeScene';

export const SNOW_GLOBE_DESCRIPTION =
  'A glass snow globe sits on a wooden base against a dusk sky. Inside, a small cottage with a glowing window stands among snowy pines on a little hill while soft snow drifts down. Dragging or tapping shakes the globe and the snow swirls up and slowly settles. Now and then it stirs by itself, and as the snow settles the window glows and a small star appears above the pines.';

/** Under reduced motion, the snow hangs mid-fall around the lit cottage. */
const STILL_TIME = 9;

/** The snow globe piece. */
export function SnowGlobe({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupSnowGlobe}
      description={SNOW_GLOBE_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
