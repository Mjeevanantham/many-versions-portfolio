# Contributing

Thank you for looking. Small fixes can go straight to a pull request. For a new version or a big change, open an issue first, so nobody builds something that can’t go in.

## Set up

```sh
pnpm install
pnpm exec playwright install chromium
pnpm dev
```

Before you open a pull request, run what CI runs:

```sh
pnpm verify
```

## What makes a change fit

- **Words live in HTML.** A page must make sense with 3D or JavaScript turned off.
- **3D is a bonus.** When it can’t load, the page carries on without a message.
- **Facts about a person go in `src/me`,** never in the code. When you change the shape of a file there, change its twin in `starter`.
- **Nothing invented.** No made-up numbers, customers or praise. Made-up examples say that they are.
- **Everyone can use it.** Every control works with a keyboard and a screen reader, and motion stops for people who ask for less.
- **It stays light.** `pnpm check:budget` fails when a page grows too big.
- **Behaviour comes with a test.** For a bug, first write a test that fails because of it.

For anything you can see, add pictures at 390 and 1440 pixels wide.

## Add a whole version

Each one has its own world and one clear idea. The steps are in the [README](README.md#add-a-version), and `src/pages/control.astro` is a good one to read first.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Your contribution is shared under the [MIT licence](LICENSE).
