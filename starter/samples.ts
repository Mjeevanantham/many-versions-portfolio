import type { Sample } from '@/data/ask-samples';

/**
 * Questions about you, and the line that must answer each one. `null` means the board must refuse.
 * Where two lines answer equally well, list both.
 */
export const samples: Sample[] = [
  ['have you won any awards', 'award'],
  ['any recognition at work', 'award'],
  ['what prizes did you win', 'award'],
  ['did you get a trophy', 'award'],
  ['what certificates do you have', 'award'],
  ['any appreciation certificate', 'award'],
  ['were you recognised for your work', 'award'],
  ['so who is alex', 'about'],
  ['customer support', 'support'],
  ['have you built a support chatbot', 'support'],
  ['which ai tools do people use', 'governance'],
  ['can an ai speak to my leads', 'voice'],
  ['bookings', 'booking'],
  ['do you know python', 'tools'],
  ['are you in rivertown', 'place'],

  ['do you know kubernetes', null],
  ['have you used rust', null],
  ['do you speak french', null],
];
