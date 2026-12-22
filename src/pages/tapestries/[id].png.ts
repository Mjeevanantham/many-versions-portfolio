import type { APIRoute, GetStaticPaths } from 'astro';
import { renderTapestryPng, type TapestryId } from '@/lib/jacquard';

export const getStaticPaths: GetStaticPaths = () => [
  { params: { id: 'machine-room' } },
  { params: { id: 'long-desk' } },
];

export const GET: APIRoute = ({ params }) => {
  const png = renderTapestryPng(params.id as TapestryId);
  return new Response(Uint8Array.from(png), {
    headers: { 'Content-Type': 'image/png' },
  });
};
