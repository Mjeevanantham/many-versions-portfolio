/** One line on the switchboard: a question it can answer, and where the answer comes from. */
export interface Line {
  id: string;
  /** What the paper strip under the jack says. Two short words at most. */
  label: string;
  question: string;
  /** Other ways people ask it. */
  also: string[];
  answer: string[];
  facts?: Record<string, string | undefined>;
  links?: { label: string; href: string }[];
  /** The page that says the same thing. */
  from: { label: string; href: string };
  /** Lines worth asking about afterwards. */
  next: string[];
}

export const paragraphs = (body = '') => body.trim().split(/\n\s*\n/);
export const firstWord = (name: string) => name.split(' ')[0];
