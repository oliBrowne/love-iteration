import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { setupCottage } from './cottageScene';

export const COTTAGE_DESCRIPTION =
  'A small cottage with a snowy roof stands among pine trees at dusk. Snow falls slowly past it, smoke curls from the chimney and leans in the wind, and one window glows warm gold, lighting the snow in front of the door. As the night deepens the sky darkens, stars appear and the window glows brighter.';

/** Under reduced motion, a deep-blue evening with the window lit and smoke mid-rise. */
const STILL_TIME = 15;

/** The cottage piece. */
export function Cottage({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupCottage}
      description={COTTAGE_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
