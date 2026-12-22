import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const draft = z.enum(['plain', 'twill', 'satin', 'herringbone', 'diamond']);

const roles = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/me/roles' }),
  schema: z.object({
    order: z.number(),
    title: z.string(),
    place: z.string(),
    period: z.string(),
    /** How the role started, for places that do not show the full story. */
    began: z.string().optional(),
    draft,
    tapestry: z.enum(['machine-room', 'long-desk']).optional(),
    tapestryAlt: z.string().optional(),
  }),
});

const work = defineCollection({
  loader: glob({ pattern: '**/*.mdx', base: './src/me/work' }),
  schema: z.object({
    order: z.number(),
    /** Describe the project. Never use its product or client name. */
    title: z.string(),
    summary: z.string(),
    role: z.string().optional(),
    stack: z.array(z.string()).default([]),
    status: z.string().optional(),
    draft,
    /** Turn on once the MDX body holds a finished case study. */
    caseStudy: z.boolean().default(false),
  }),
});

export const collections = { roles, work };
