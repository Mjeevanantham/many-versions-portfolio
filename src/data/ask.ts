import { firstWord as first, paragraphs, type Line } from '@/lib/ask-lines';
import type { CollectionEntry } from 'astro:content';
import { award, certificates, degree, site, skills, way } from '@me/site';
import { questions, refuseToo } from '@me/questions';
import { agentSteps } from './agent';
import { contacts } from './contacts';

const pages = {
  recruiter: { label: 'the recruiter page', href: '/recruiter/#sheet' },
  founder: { label: 'the founder page', href: '/founder/' },
};

/**
 * Every line on the switchboard. The ones here suit anybody and are built from src/me, so they
 * can't claim anything new. The ones about your own work are in src/me/questions.ts.
 */
export function askLines(
  roles: CollectionEntry<'roles'>[],
  work: CollectionEntry<'work'>[],
  versions: number,
  samples: number,
): Line[] {
  const [now, last] = roles;
  const began = last.data.period.split(' to ')[0];
  const started = now.data.period.split(' to ')[0];
  const lines: Line[] = [
    {
      id: 'about',
      label: 'About me',
      question: 'Who are you?',
      also: [
        'What do people call you?',
        'Tell me about yourself',
        'What do you do?',
        'Introduce yourself',
        `Who is ${site.shortName}?`,
        `Who is ${first(site.name)}?`,
        'What is your name?',
        'Introduce yourself in one line',
        'Give me a quick summary',
        'What kind of developer are you?',
        'Hello',
      ],
      answer: [`I’m ${site.name}. Most people call me ${site.shortName}.`, site.pitch],
      from: pages.recruiter,
      next: ['now', 'support', 'contact'],
    },
    {
      id: 'now',
      label: 'Current job',
      question: 'What’s your current job?',
      also: [
        'Where do you work these days?',
        'What are your responsibilities?',
        'Where do you work now?',
        'What are you working on today?',
        'What is your role at your present company?',
        'Who is your employer?',
        'What is your job title?',
        `What do you do at ${first(now.data.place)}?`,
        'Do you lead a team or review code?',
      ],
      answer: [`I’m a ${now.data.title} at ${now.data.place}.`, ...paragraphs(now.body)],
      facts: { Dates: now.data.period },
      from: pages.recruiter,
      next: ['support', 'governance', 'last'],
    },
    {
      id: 'last',
      label: 'Last job',
      question: 'Where did you work before?',
      also: [
        'What was your previous job?',
        'What was your last company?',
        `What did you do at ${first(last.data.place)}?`,
        'Tell me about your past roles',
        ...(last.data.began ? ['Did you do an internship?', 'Were you an intern?'] : []),
        'What was your first job?',
      ],
      answer: [`I was a ${last.data.title} at ${last.data.place}.`, paragraphs(last.body)[0]],
      facts: { Dates: last.data.period },
      from: pages.recruiter,
      next: ['crm', 'mobile', 'now'],
    },
    {
      id: 'experience',
      label: 'Experience',
      question: 'How much experience do you have?',
      also: [
        'Are you a fresher?',
        'How many years have you worked?',
        'How long have you been a developer?',
        'When did you start working?',
        'Since when are you working?',
        'Are you a junior or a senior?',
        'Walk me through your career',
        'Tell me your work history',
      ],
      answer: [
        `I’ve worked as a developer since ${began}. I started at ${last.data.place} and joined ${now.data.place}, in ${started}.`,
      ],
      from: pages.recruiter,
      next: ['last', 'now', 'resume'],
    },
    {
      id: 'degree',
      label: 'Degree',
      question: 'What did you study?',
      also: [
        'Where did you go to college?',
        'Which university did you attend?',
        'What is your degree?',
        'What is your education or qualification?',
        'When did you graduate?',
      ],
      answer: [`${degree.title}, at ${degree.place}.`],
      facts: { Dates: degree.period },
      from: pages.recruiter,
      next: ['experience', 'tools', 'about'],
    },
    ...(award || certificates.length
      ? [
          {
            id: 'award',
            label: award ? 'Award' : 'Certificates',
            question: award ? 'Have you won an award?' : 'Do you have any certificates?',
            also: [
              'What awards do you have?',
              'Has your company recognised your work?',
              'What was the award for?',
              'Any prizes, honours or recognition?',
              ...(certificates.length
                ? ['Do you have a certificate of appreciation?', 'What certificates do you have?']
                : []),
            ],
            answer: [
              ...(award ? [`Yes, the ${award.kind} for ${award.title}, from ${award.from}.`] : []),
              ...(certificates.length
                ? [
                    `I ${award ? 'also ' : ''}have ${certificates.length > 1 ? 'certificates' : 'a certificate'} of appreciation: ${certificates
                      .map(({ title, note }) => (note ? `${title} (${note})` : title))
                      .join(', ')}.`,
                  ]
                : []),
            ],
            from: pages.recruiter,
            next: ['now', 'support', 'resume'],
          },
        ]
      : []),
    {
      id: 'place',
      label: 'Location',
      question: 'Where are you based?',
      also: [
        'Where do you live?',
        'What city are you in?',
        'Which country are you from?',
        'What is your location?',
        ...[site.city, ...site.region.split(', ')].map((place) => `Are you in ${place}?`),
      ],
      answer: [`${site.city}, ${site.region}.`],
      from: pages.recruiter,
      next: ['contact', 'now', 'way'],
    },
    ...questions(roles, work),
    {
      id: 'tools',
      label: 'Tools',
      question: 'Which tools do you use?',
      also: [
        'What is your tech stack?',
        'What are your skills?',
        'Which programming languages do you know?',
        'Which frameworks do you use?',
        'Which databases do you know?',
        'What technologies do you work with?',
      ],
      answer: ['These are the tools behind the work on this site.'],
      facts: Object.fromEntries(skills.map(({ area, tools }) => [area, tools.join(', ')])),
      from: pages.recruiter,
      next: ['support', 'crm', 'mobile'],
    },
    {
      id: 'agents',
      label: 'How agents work',
      question: 'How does an AI agent work?',
      also: [
        'What is an AI agent?',
        'Explain agents to me',
        'What are the steps an agent takes?',
        'How does an agent decide what to do?',
        'What is tool calling?',
        'What is agentic AI?',
      ],
      answer: [agentSteps.join(' ')],
      from: { label: 'the agent page', href: '/agent/#parts' },
      next: ['support', 'governance', 'board'],
    },
    {
      id: 'way',
      label: 'Working with me',
      question: 'What’s it like to work with you?',
      also: [
        'How do you usually work with a client?',
        'How do you work?',
        'What is your process?',
        'What do I get if I work with you?',
        'Why should we hire you?',
        'Who will I talk to?',
        'Who will build my software?',
        'Do you do design as well as code?',
      ],
      answer: [way],
      from: pages.founder,
      next: ['support', 'contact', 'crm'],
    },
    {
      id: 'contact',
      label: 'Contact',
      question: 'How do I reach you?',
      also: [
        'How can I contact you?',
        'What is your email address?',
        'Email ID',
        'Are you on LinkedIn?',
        'Do you have a GitHub?',
        'I want to hire you',
        'How do I send you a message?',
        'Can we get in touch?',
      ],
      answer: ['Email is the best way. It comes straight to me.'],
      links: contacts.map(({ label, href }) => ({
        label: label === 'Email' ? site.email : label,
        href,
      })),
      from: pages.recruiter,
      next: ['resume', 'way', 'place'],
    },
    {
      id: 'resume',
      label: 'Résumé',
      question: 'Can I get your résumé?',
      also: ['Download your CV', 'Do you have a resume PDF?', 'Send me your curriculum vitae'],
      answer: ['Yes. It’s one page.'],
      links: [{ label: 'Download résumé (PDF)', href: site.resume }],
      from: pages.recruiter,
      next: ['contact', 'now', 'experience'],
    },
    {
      id: 'site',
      label: 'This website',
      question: 'How was this website made?',
      also: [
        'What is this site built with?',
        'What tech does this website use?',
        'How did you build this portfolio?',
        'How did you make the 3D?',
        'Why does this website have many versions?',
        'Can I see the other versions?',
      ],
      answer: [
        `It’s one site with ${versions} versions, so each visitor gets the one that suits them.`,
        'Each 3D world is modelled in code with three.js. The pages are built with Astro and TypeScript.',
      ],
      links: [{ label: 'See the other versions', href: '/#choose' }],
      from: { label: 'this page', href: '#directory' },
      next: ['board', 'tools', 'about'],
    },
    {
      id: 'board',
      label: 'This board',
      question: 'How does this switchboard work?',
      also: [
        'How do you find the answers?',
        'Am I talking to a real person?',
        'Is this ChatGPT?',
        'Is this an AI or a language model?',
        'Are you a bot?',
        'Do you store my question?',
        'Do you keep what I type?',
        'Is my question private?',
        'Do you track visitors?',
        'Are you tracking me?',
        'Is my visit tracked or counted?',
        'Do you collect data about me?',
        'Do you use cookies?',
        'What can I ask?',
        'Help',
      ],
      answer: [
        'It’s a small search, not a language model. It compares your words with the lines on this board and plugs in the closest one. If nothing is close enough, it says so instead of guessing.',
        `It runs in your browser, so your question isn’t sent anywhere. I test it with ${samples} sample questions, including ones it has to refuse.`,
        ...(site.analytics
          ? [
              'The site does count page visits, without cookies. The count never includes your question.',
            ]
          : []),
      ],
      from: { label: 'this page', href: '#directory' },
      next: ['agents', 'governance', 'site'],
    },
  ];
  // A line may suggest one of your own questions. Leave out any that you removed.
  const ids = new Set(lines.map(({ id }) => id));
  return lines.map((line) => ({ ...line, next: line.next.filter((id) => ids.has(id)) }));
}

/** These sound close to a line above, but the site has no answer, so the board must refuse. */
export const refuse = [
  ...refuseToo,
  'Who are your clients?',
  'What is your phone number?',
  'Can I call you?',
  'How many people are on your team?',
  'Who is on your team?',
  'What is the name of the company’s product?',
  'What does your company pay you?',
  'What is your current salary?',
  'Is your company hiring?',
  'How big is your company?',
  'Why did you leave your last job?',
  'When can you start a new job?',
  'Are you looking for a new job?',
  'Do you work from home or in an office?',
  'What is your home address?',
];
