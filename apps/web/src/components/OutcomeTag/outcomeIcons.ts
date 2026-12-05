import type { Outcome } from '@civic/core';
import { CircleCheck, CircleQuestionMark, OctagonX, SquareMinus, type LucideIcon } from 'lucide-react';

// The sign shape of each outcome, shared by every component that shows one: a tick circle, a stop octagon,
// a square with a dash and a question circle. Each outcome has its own shape, so it reads without colour.

export const outcomeIcons: Record<Outcome, LucideIcon> = {
  route_open: CircleCheck,
  blocked: OctagonX,
  excluded: SquareMinus,
  unknown: CircleQuestionMark,
};
