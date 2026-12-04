import { stillTimeAt } from '../../ascii/helpers';
import type { PieceProps } from '../../gallery/registry';
import { ThreeStage } from '../../three/ThreeStage';
import { PHASES } from './garden';
import { setupGarden } from './gardenScene';

export const GARDEN_DESCRIPTION =
  'A tiny low-poly island floats in the sky, turning slowly. On it stand a blossoming tree, a pond, a small lantern post and a scatter of flowers that open one by one at dawn. Butterflies wander round it by day, clouds drift past, and a breeze makes the tree and flowers sway and shakes pink petals loose. As the sky deepens to dusk the flowers close, the lantern glows, and fireflies and stars come out. Touching the scene tilts the island and raises a small gust.';

const STILL_TIME = stillTimeAt(PHASES, 'bloom') + 1;

/** The floating garden piece. Under reduced motion it holds the garden in full bloom. */
export function Garden({ reducedMotion }: PieceProps) {
  return (
    <ThreeStage
      setup={setupGarden}
      description={GARDEN_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
    />
  );
}
