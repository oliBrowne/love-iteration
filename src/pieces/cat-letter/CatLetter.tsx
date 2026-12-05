import { AsciiCanvas } from '../../ascii/AsciiCanvas';
import type { PieceProps } from '../../gallery/registry';
import { STILL_TIME } from './cat';
import { catField } from './catField';

export const CAT_LETTER_DESCRIPTION =
  'A ginger cat asleep on an unfolded letter on a wooden desk, in the warm glow of a lamp. The paper has rows of unreadable ink and a rose wax seal in one corner; a pencil lies at the front. The cat breathes slowly, its sides rising and falling, while dust drifts up through the light. Now and then an ear flicks. Then the cat stretches, front paws reaching out and back arching, and curls up again, tail swaying.';

/** A cat asleep on a letter. Under reduced motion it holds the curled-up cat mid breath. */
export function CatLetter({ reducedMotion }: PieceProps) {
  return (
    <AsciiCanvas
      field={catField}
      description={CAT_LETTER_DESCRIPTION}
      reducedMotion={reducedMotion}
      stillTime={STILL_TIME}
      background="#140e0e"
    />
  );
}
