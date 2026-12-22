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
  const [, crm, screens] = paragraphs(roles[1].body);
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
      label: 'Support agents',
      ...project(1),
      also: [
        'How do you keep the data of each customer apart?',
        'Tell me about your customer support agents',
        'Have you built a chatbot that answers customers?',
        'Have you worked with RAG or retrieval?',
        'Have you used a knowledge graph?',
        'How do you keep the data of many companies separate?',
        'Have you built a multi-tenant platform?',
        'What is your main project?',
        'Which project are you working on?',
        'What are you building?',
        'Show me your best AI project',
        'Customers wait too long for a reply',
      ],
      from: { label: 'the founder page', href: '/founder/#support' },
      next: ['governance', 'voice', 'agents'],
    },
    {
      id: 'governance',
      label: 'AI governance',
      ...project(2),
      also: [
        'We don’t know which AI our staff use',
        'What is AI governance?',
        'How do you control the use of AI in a company?',
        'How do you trace what an agent did?',
        'How can we see which AI tools our people use?',
        'Who used which AI tool?',
        'Tell me about risk, policy and audit',
        'What is shadow AI?',
        'How do you monitor AI use for compliance?',
        'Observability for AI',
      ],
      from: { label: 'the founder page', href: '/founder/#governance' },
      next: ['support', 'agents', 'now'],
    },
    {
      id: 'voice',
      label: 'Voice agent',
      ...project(3),
      also: [
        'Tell me about the voice agent',
        'Have you built an agent that speaks on the phone?',
        'Can AI talk with our leads?',
        'How can AI help our sales team?',
        'Our leads go cold',
        'An agent to follow up with leads',
        'Customer engagement by voice',
      ],
      from: { label: 'the founder page', href: '/founder/#voice' },
      next: ['support', 'way', 'contact'],
    },
    {
      id: 'crm',
      label: 'CRM',
      question: 'What did you build for the CRM?',
      also: [
        'Have you worked with roles and permissions?',
        'How many APIs have you built?',
        'Have you worked on backend APIs in production?',
        'Have you made anything faster?',
        'What performance work have you done?',
        'Have you tuned database queries?',
        'Have you designed access control with roles and permissions?',
        'What results have you had?',
        'What is your biggest achievement?',
        'How many users did it have?',
      ],
      answer: [crm],
      from: { label: 'the founder page', href: '/founder/#production' },
      next: ['mobile', 'tools', 'last'],
    },
    {
      id: 'mobile',
      label: 'ERP and mobile',
      question: 'Have you led frontend or mobile work?',
      also: [
        'Have you built mobile apps?',
        'Did you lead a mobile team?',
        'Tell me about the ERP',
        'What did you do for the food delivery app?',
        'Have you done live tracking or wallet payments?',
        'Have you built Android or iOS apps?',
        'What frontend work have you done?',
        'What screens have you built?',
      ],
      answer: [screens],
      from: { label: 'the recruiter page', href: '/recruiter/#sheet' },
      next: ['crm', 'tools', 'last'],
    },
  ];
}

/** Sound close to a line, but the site has no answer, so the board must refuse. */
export const refuseToo = ['Do you speak Tamil, Hindi or English?', 'Do you know Tamil?'];
