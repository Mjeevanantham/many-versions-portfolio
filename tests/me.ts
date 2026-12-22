import { readdirSync, readFileSync } from 'node:fs';

/** Reads the files in src/me/roles or src/me/work the way the site does, in the same order. */
function read(folder: 'roles' | 'work') {
  return readdirSync(`src/me/${folder}`)
    .map((file) => {
      const [, head, body] = readFileSync(`src/me/${folder}/${file}`, 'utf8').split(/^---$/m);
      const field = (name: string) =>
        head!.match(new RegExp(`^${name}: (.+)$`, 'm'))?.[1]!.replace(/^(['"])(.*)\1$/, '$2');
      return {
        order: Number(field('order')),
        title: field('title')!,
        period: field('period'),
        role: field('role'),
        story: body!.trim().split(/\n\s*\n/),
      };
    })
    .sort((a, b) => a.order - b.order);
}
export const roles = read('roles');
export const work = read('work');
