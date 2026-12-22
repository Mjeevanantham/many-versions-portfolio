import type { APIRoute } from 'astro';
import { getWork } from '@/lib/content';
import { site } from '@me/site';

export const GET: APIRoute = async () => {
  const work = await getWork();
  const lines = work.map(({ data }) => `- ${data.title}: ${data.summary}`);
  return new Response(
    `# ${site.name}\n\n> ${site.description}\n\n## Work\n\n${lines.join('\n')}\n`,
  );
};
