import {
  OPERATION_FEEDBACK_ASPECTS,
  OPERATION_FEEDBACK_EMOTIONS,
  OPERATION_FEEDBACK_REACTIONS,
  type OperationFeedbackReaction,
  type OperationFeedbackReading,
  type OperationFeedbackResult,
} from '@lobechat/types';
import { z } from 'zod';

import type { AgentSignalFeedbackSatisfactionResult } from '../policies/types';

/** What the judge model returns for the reading, before {@link normalizeFeedbackReading}. */
export const FeedbackReadingSchema = z.object({
  also: z.array(z.enum(OPERATION_FEEDBACK_REACTIONS)),
  aspect: z.enum(OPERATION_FEEDBACK_ASPECTS).nullable(),
  emotion: z.enum(OPERATION_FEEDBACK_EMOTIONS),
  reaction: z.enum(OPERATION_FEEDBACK_REACTIONS),
});

/** Reactions whose content / format split means something. */
const ASPECT_REACTIONS: OperationFeedbackReaction[] = ['correct', 'instruct', 'set_rule'];
/** These describe the whole message, so they cannot stand beside another reaction. */
const WHOLE_MESSAGE_REACTIONS: OperationFeedbackReaction[] = ['not_user', 'other'];

/** Repository events reach the agent as a user message that starts with this envelope. */
const SYSTEM_EVENT = /^\s*<scmEvent\b/;

const does = (
  reading: Pick<OperationFeedbackReading, 'also' | 'reaction'>,
  ...reactions: OperationFeedbackReaction[]
) => reactions.some((item) => reading.reaction === item || reading.also.includes(item));

/** Settles what the model may contradict itself on, and what the message itself decides. */
export const normalizeFeedbackReading = (
  reading: OperationFeedbackReading,
  message: string,
): OperationFeedbackReading => {
  if (reading.reaction === 'not_user' || SYSTEM_EVENT.test(message)) {
    return { also: [], aspect: null, emotion: 'calm', reaction: 'not_user' };
  }

  const also = [...new Set(reading.also)].filter(
    (item) => item !== reading.reaction && !WHOLE_MESSAGE_REACTIONS.includes(item),
  );
  const { emotion, reaction } = reading;
  const hasAspect = does({ also, reaction }, ...ASPECT_REACTIONS);

  return { also, aspect: hasAspect ? reading.aspect : null, emotion, reaction };
};

/**
 * Whether the user was satisfied with the turn. Dissatisfaction wins, so a turn counts once.
 *
 * A correction that is only about presentation (reply language, length, layout) is low urgency and
 * is reported on its own, so it does not count as dissatisfaction unless the user is upset or quits.
 *
 * `null` when the message was not the user's: there is nothing to count.
 */
export const toFeedbackResult = (
  reading: OperationFeedbackReading,
): OperationFeedbackResult | null => {
  if (reading.reaction === 'not_user') return null;
  if (does(reading, 'give_up') || reading.emotion === 'frustrated') return 'not_satisfied';
  if (does(reading, 'correct')) return reading.aspect === 'format' ? 'neutral' : 'not_satisfied';
  if (reading.reaction === 'approve' || reading.emotion === 'positive') return 'satisfied';
  if (reading.reaction === 'follow_up' || reading.reaction === 'other') return 'unstated';
  return 'neutral';
};

/**
 * What memory and skill learning should make of the turn. Differs from {@link toFeedbackResult}
 * where the user is not dissatisfied but still said what to do differently: a preference, a
 * requirement or a format correction. Learning takes `not_satisfied` as "there is something to
 * change".
 */
export const toLearningResult = (
  reading: OperationFeedbackReading,
): AgentSignalFeedbackSatisfactionResult => {
  const result = toFeedbackResult(reading);
  if (result === 'not_satisfied' || result === 'satisfied') return result;
  return result && does(reading, 'correct', 'set_rule', 'instruct') ? 'not_satisfied' : 'neutral';
};
