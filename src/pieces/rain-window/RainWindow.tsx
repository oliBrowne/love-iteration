import { AsciiCanvas } from '../../ascii/AsciiCanvas';
import type { PieceProps } from '../../gallery/registry';
import { STILL_TIME } from './rain';
import { rainField } from './rainField';

export const RAIN_WINDOW_DESCRIPTION =
  'Evening rain on a window. Behind the glass the street is a soft blur of amber, rose and pale blue lights over a wet road. A light drizzle starts; drops cling to the glass and a few run down it at different speeds, each leaving a thin wet line. The rain grows into a downpour, and a distant flash of lightning briefly shows the skyline. Then the rain eases, the glass fogs over, and a heart is wiped clear in the fog with a finger. On the sill a mug of tea sends up a slow curl of steam. The fog fades and the drizzle begins again.';

/** Rain on a window at dusk. Under reduced motion it holds the fogged glass with the heart wiped in it. */
export function RainWindow({ reducedMotion }: PieceProps) {
  return (
    <AsciiCanvas
      field={rainField}
      description={RAIN_WINDOW_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
      background="#0b0d1c"
    />
  );
}
