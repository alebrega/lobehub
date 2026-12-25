import type { OperationFeedbackReading } from '@lobechat/types';
import { describe, expect, it } from 'vitest';

import { normalizeFeedbackReading, toFeedbackResult, toLearningResult } from '../feedbackReading';

const reading = (overrides: Partial<OperationFeedbackReading> = {}): OperationFeedbackReading => ({
  also: [],
  aspect: null,
  emotion: 'calm',
  reaction: 'proceed',
  ...overrides,
});

describe('toFeedbackResult', () => {
  it.each([
    ['approve', 'satisfied'],
    ['correct', 'not_satisfied'],
    ['give_up', 'not_satisfied'],
    ['proceed', 'neutral'],
    ['instruct', 'neutral'],
    ['set_rule', 'neutral'],
    ['choose', 'neutral'],
    ['provide', 'neutral'],
    ['follow_up', 'unstated'],
    ['other', 'unstated'],
    ['not_user', null],
  ] as const)('maps %s to %s', (reaction, expected) => {
    expect(toFeedbackResult(reading({ reaction }))).toBe(expected);
  });

  it('counts a correction said along the way', () => {
    expect(toFeedbackResult(reading({ also: ['correct'], reaction: 'follow_up' }))).toBe(
      'not_satisfied',
    );
  });

  it('keeps a format-only correction out of dissatisfaction, unless the user is upset', () => {
    const format = reading({ aspect: 'format', reaction: 'correct' });
    expect(toFeedbackResult(format)).toBe('neutral');
    expect(toFeedbackResult({ ...format, emotion: 'frustrated' })).toBe('not_satisfied');
    expect(toFeedbackResult({ ...format, aspect: 'content' })).toBe('not_satisfied');
  });

  it('lets tone decide when the action says nothing, and dissatisfaction win over praise', () => {
    expect(toFeedbackResult(reading({ emotion: 'frustrated' }))).toBe('not_satisfied');
    expect(toFeedbackResult(reading({ emotion: 'positive', reaction: 'choose' }))).toBe(
      'satisfied',
    );
    expect(toFeedbackResult(reading({ also: ['correct'], reaction: 'approve' }))).toBe(
      'not_satisfied',
    );
  });
});

describe('toLearningResult', () => {
  it('keeps preferences and requirements worth learning from', () => {
    expect(toLearningResult(reading({ reaction: 'set_rule' }))).toBe('not_satisfied');
    expect(toLearningResult(reading({ also: ['instruct'] }))).toBe('not_satisfied');
    expect(toLearningResult(reading({ aspect: 'format', reaction: 'correct' }))).toBe(
      'not_satisfied',
    );
    // "Much better, keep this structure" reinforces what already works.
    expect(toLearningResult(reading({ also: ['set_rule'], reaction: 'approve' }))).toBe(
      'satisfied',
    );
  });

  it('learns nothing from a question, plain progress or a message nobody wrote', () => {
    for (const reaction of ['follow_up', 'proceed', 'not_user', 'other'] as const)
      expect(toLearningResult(reading({ reaction }))).toBe('neutral');
  });
});

describe('normalizeFeedbackReading', () => {
  it('drops repeats and whole-message reactions from `also`', () => {
    const raw = reading({ also: ['proceed', 'correct', 'correct', 'other', 'not_user'] });
    expect(normalizeFeedbackReading(raw, 'hi').also).toEqual(['correct']);
  });

  it('keeps an aspect only where there is a correction or requirement', () => {
    expect(normalizeFeedbackReading(reading({ aspect: 'content' }), 'hi').aspect).toBeNull();
    const nested = reading({ also: ['correct'], aspect: 'format' });
    expect(normalizeFeedbackReading(nested, 'hi').aspect).toBe('format');
  });

  it('never reads a repository event as the user, but does read a tagged speaker', () => {
    const raw = reading({ aspect: 'content', emotion: 'frustrated', reaction: 'correct' });
    expect(normalizeFeedbackReading(raw, '<scmEvent kind="ci_failed">')).toEqual(
      reading({ reaction: 'not_user' }),
    );
    expect(normalizeFeedbackReading(raw, '<speaker id="U1" />\n不对').reaction).toBe('correct');
  });
});
