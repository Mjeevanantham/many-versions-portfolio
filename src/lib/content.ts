import { getCollection, render } from 'astro:content';

/** One problem on the founder page. It rests on a project, or on a role with its own words. */
export type Problem = {
  id: string;
  problem: string;
  /** Also list this project at the end of the agent page. Needs a `role` and a `status`. */
  onAgentPage?: boolean;
  /** Also list it at the end of the control room page. The same two are needed. */
  onControlPage?: boolean;
} & ({ work: number } | { role: number; title: string; summary: string });

/** The scenes are drawn for exactly this much, so a build with more or less stops here. */
const NEEDS = { roles: 2, work: 3 };

async function sorted<Name extends 'roles' | 'work'>(name: Name) {
  const entries = await getCollection(name);
  if (entries.length !== NEEDS[name])
    throw new Error(
      `src/me/${name} holds ${entries.length} files. The 3D scenes are drawn for ${NEEDS[name]}.`,
    );
  return entries.sort((a, b) => a.data.order - b.data.order);
}

/** Your roles, newest first. */
export const getRoles = () => sorted('roles');
/** Your projects, most important first. */
export const getWork = () => sorted('work');
/** Your roles with their stories ready to place on a page. */
export const getStories = async () =>
  Promise.all(
    (await getRoles()).map(async (entry) => ({
      ...entry.data,
      hasBody: Boolean(entry.body?.trim()),
      Content: (await render(entry)).Content,
    })),
  );
