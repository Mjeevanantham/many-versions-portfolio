import type { CollectionEntry } from 'astro:content';
import { paragraphs, type Line } from '@/lib/ask-lines';

/** The questions offered before a visitor types anything. */
export const openers = ['support', 'now', 'voice', 'board'];

/**
 * The switchboard's lines about your own work. Take the answers from src/me/work and src/me/roles,
 * so they can't claim anything the rest of the site doesn't. `also` holds other ways people ask.
 */
export function questions(
  roles: CollectionEntry<'roles'>[],
  work: CollectionEntry<'work'>[],
): Line[] {
  const project = (order: number) => {
    const { title, summary, role, stack, status } = work.find((w) => w.data.order === order)!.data;
    return {
      question: title,
      answer: [summary],
      facts: { 'My part': role, 'Built with': stack.join(', '), Status: status },
    };
  };

  return [
    {
      id: 'support',
      label: 'Help desk',
      ...project(1),
      also: [
        'Have you built a chatbot that answers customers?',
        'Tell me about customer support',
        'What is your main project?',
      ],
      from: { label: 'the founder page', href: '/founder/#support' },
      next: ['governance', 'voice', 'agents'],
    },
    {
      id: 'governance',
      label: 'Usage report',
      ...project(2),
      also: ['How can we see which AI tools our people use?', 'Tell me about the usage report'],
      from: { label: 'the founder page', href: '/founder/#governance' },
      next: ['support', 'agents', 'now'],
    },
    {
      id: 'voice',
      label: 'Voice line',
      ...project(3),
      also: ['Can AI talk with our leads?', 'Have you built something that speaks on the phone?'],
      from: { label: 'the founder page', href: '/founder/#voice' },
      next: ['support', 'way', 'contact'],
    },
    {
      id: 'booking',
      label: 'Booking tool',
      question: 'What did you do for the booking tool?',
      also: ['Have you taken software live?', 'Tell me about bookings'],
      answer: [paragraphs(roles[1].body)[1]],
      from: { label: 'the recruiter page', href: '/recruiter/#sheet' },
      next: ['tools', 'last'],
    },
  ];
}

/** Sound close to a line, but the site has no answer, so the board must refuse. */
export const refuseToo = ['Do you speak French?'];
