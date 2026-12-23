# Security

Please don’t open a public issue for a security problem. Write to the email address at the bottom of the [live site](https://v-jeeva.vercel.app/recruiter/), and say what you found and how to repeat it.

Only the newest version of the `main` branch gets fixes.

## What to know about the site

- It is a static site: no accounts, no database, no server code of its own.
- The security headers in `vercel.json` only allow scripts from the site itself.
- What visitors type stays in their browser. A way to make it leave the browser is a security problem, so please report it.
