import { stillTimeAt } from '../../ascii/helpers';
import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { PHASES } from './orbit';
import { setupOrbit } from './orbitScene';

export const ORBIT_DESCRIPTION =
  'Two small stars, one warm gold and one cool blue, circle each other in a deep night sky with a faint nebula and drifting dust. Each leaves a soft trail. They slowly draw closer and swing faster, then flare together in a burst of light, a ring of glow and a spray of sparks, before easing back into a wide, slow orbit. Moving a finger or the pointer tilts the view a little.';

const STILL_TIME = stillTimeAt(PHASES, 'flare') - 2.4;

/** The two-stars piece. Under reduced motion it holds the moment of the flare. */
export function Orbit({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupOrbit}
      description={ORBIT_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
