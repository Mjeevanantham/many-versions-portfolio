import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { site } from './src/me/site.ts';

export default defineConfig({
  site: process.env.PUBLIC_SITE_URL || site.url,
  output: 'static',
  integrations: [mdx(), sitemap()],
  vite: {
    plugins: [tailwindcss()],
    // Never inline scripts: the Content Security Policy only allows files.
    build: { assetsInlineLimit: 0 },
  },
});
