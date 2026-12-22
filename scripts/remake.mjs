// Remakes everything drawn from your words: the résumé, the home page pictures and the share
// pictures. Run it after changing src/me, then look at the result with `pnpm preview`.
import { build, preview } from 'astro';
import { spawn } from 'node:child_process';

const run = (args, env) =>
  new Promise((done, failed) => {
    const child = spawn(process.execPath, args, { env, stdio: 'inherit' });
    child.on('exit', (code) => (code ? failed(new Error(`${args.join(' ')} failed`)) : done()));
  });

/** Builds the site, serves it, and runs each script against it. */
async function against(...scripts) {
  await build({ logLevel: 'error' });
  const server = await preview({ logLevel: 'error', server: { host: '127.0.0.1', port: 4329 } });
  const env = { ...process.env, SITE_BASE: `http://127.0.0.1:${server.port}` };
  try {
    for (const args of scripts) await run(args, env);
  } finally {
    await server.stop();
  }
}

await against(['scripts/resume.mjs'], ['scripts/pictures.mjs', 'doors']);
// The home page's share picture shows the new home page pictures, so the site is built again first.
await against(['scripts/pictures.mjs', 'shares']);
await build({ logLevel: 'error' });
