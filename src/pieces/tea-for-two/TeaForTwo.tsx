import { AsciiCanvas } from '../../ascii/AsciiCanvas';
import type { PieceProps } from '../../gallery/registry';
import { STILL_TIME } from './tea';
import { teaField } from './teaField';

export const TEA_FOR_TWO_DESCRIPTION =
  'Two cups of tea, one rose and one blue, on a checked cloth in the lamplight, with a plate of two biscuits between them. Beyond a window it is snowing at dusk. Steam rises from each cup in a slow twist. The two columns lean toward each other until the curls meet and join, and a small heart of light glows where they touch with sparkles drifting up. Then the steam parts and rises on its own again.';

/** Two cups of tea. Under reduced motion it holds the moment the curls meet. */
export function TeaForTwo({ reducedMotion }: PieceProps) {
  return (
    <AsciiCanvas
      field={teaField}
      description={TEA_FOR_TWO_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
      background="#140d10"
    />
  );
}
