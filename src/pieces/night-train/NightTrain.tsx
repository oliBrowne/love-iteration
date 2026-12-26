import { AsciiCanvas } from '../../ascii/AsciiCanvas';
import type { PieceProps } from '../../gallery/registry';
import { STILL_TIME } from './nightTrain';
import { nightTrainField } from './nightTrainField';

export const NIGHT_TRAIN_DESCRIPTION =
  'A quiet valley at night, clouds drifting across a bright moon. A small steam train rolls in from the left and crosses a stone viaduct over a river. Its carriage windows glow warm, with a few passengers at the glass, and one window glows rose. Smoke trails from the chimney and the headlamp lights the rails ahead. As the train crosses, the clouds part and the moon turns the valley silver and glitters on the water. A shooting star falls as the train leaves, and the valley is left quiet again.';

/** A night train over a moonlit valley. Under reduced motion it holds the train mid-crossing. */
export function NightTrain({ reducedMotion }: PieceProps) {
  return (
    <AsciiCanvas
      field={nightTrainField}
      description={NIGHT_TRAIN_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
      background="#070a16"
    />
  );
}
