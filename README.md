# One portfolio, many versions

A personal site that asks who is looking, then shows the version made for them.

[![The home page asks “Who’s looking?” above eight doors, one for each version](public/share/home.jpg)](https://v-jeeva.vercel.app)

**[See it live](https://v-jeeva.vercel.app)**, or go straight to a version:

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/recruiter/"><img src="public/share/recruiter.jpg" alt="A steam train crossing a stone viaduct towards a hill station"></a>
      <br><b>People hiring</b><br>A hill railway with a stop for each job, and a résumé
    </td>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/founder/"><img src="public/share/founder.jpg" alt="A pop-up book open at a paper robot wearing a headset, with people at desks"></a>
      <br><b>Business owners</b><br>A pop-up book that opens at the problem they pick
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/developer/"><img src="public/share/developer.jpg" alt="A machine pulled apart into its panel, circuit boards and case"></a>
      <br><b>Developers</b><br>A repair bench where machines come apart as you scroll
    </td>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/agent/"><img src="public/share/agent.jpg" alt="A marble run with labelled parts: question, plan, records, limits, write and check"></a>
      <br><b>The curious</b><br>A marble run that shows how an AI agent works
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/ask/"><img src="public/share/ask.jpg" alt="A green telephone switchboard with two cords plugged in"></a>
      <br><b>People with questions</b><br>A telephone switchboard that finds the answer, or refuses
    </td>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/break/"><img src="public/share/break.jpg" alt="A red claw machine with a sign that reads “Say anything” and a claw with two eyes"></a>
      <br><b>People who break things</b><br>A claw machine that believes any trick, and the safeguards that stop it
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/control/"><img src="public/share/control.jpg" alt="An office with its front off: four rooms, glass pipes, and a control room with dials below"></a>
      <br><b>People who worry about AI</b><br>An office where you set the AI rules and watch one day go by
    </td>
    <td width="50%" valign="top">
      <a href="https://v-jeeva.vercel.app/explore/"><img src="public/share/explore.jpg" alt="A name woven in white thread on a dark blue loom"></a>
      <br><b>Everyone else</b><br>A loom that weaves the page
    </td>
  </tr>
</table>

Every world is modelled in code. The words are plain HTML, so every page also works with 3D or JavaScript turned off.

Built with Astro, TypeScript, three.js, GSAP and Lenis.

## Start

Needs Node 22.23.4 or later and pnpm 10.

```sh
pnpm install
pnpm exec playwright install chromium   # once, for the tests and pictures
pnpm dev
```

## Make it yours

Everything about the owner is in `src/me`. This command replaces it with a made-up person, so none of my life ends up on your site. The pictures above go too, until you make your own:

```sh
pnpm start-fresh
```

Then fill in these files:

| File in `src/me`             | What it holds                                               |
| ---------------------------- | ----------------------------------------------------------- |
| `site.ts`                    | Name, place, links, degree, skills and results              |
| `words.ts`                   | Headings and the About paragraphs                           |
| `roles/`, `work/`            | One file for each job and project                           |
| `problems.ts`                | The problems on the founder page, and what answers them     |
| `questions.ts`, `samples.ts` | Switchboard answers about your work, and questions to test  |
| `pages.ts`                   | Titles and descriptions for search engines and shared links |

When the words are right:

```sh
pnpm remake   # your résumé, home page pictures, and the pictures above. Takes a minute or two
pnpm verify
```

Good to know:

- The scenes are drawn for two jobs, one degree, three projects and four problems. The build stops if `roles` or `work` holds a different number.
- The pop-up book and the bench monitor show a help desk, an overview of AI use, a phone agent and a launch. If your work is different, redraw those scenes in `src/gl/book/scenes.ts` and `src/gl/bench/monitor.ts`, or leave those versions out.
- To leave a version out, remove its entries in `src/data/viewers.ts` and `src/me/pages.ts`, its page in `src/pages` and its tests, then search for links to it.

## Commands

| Command              | What it does                                                       |
| -------------------- | ------------------------------------------------------------------ |
| `pnpm verify`        | Everything CI runs: lint, types, private names, build, size, tests |
| `pnpm remake`        | Remakes the résumé and pictures from the site                      |
| `pnpm check:launch`  | Lists what is missing before going live                            |
| `pnpm check:private` | Fails if a private name appears in any file                        |

To protect a name, such as a client's, run `node scripts/check-private.mjs --hash "Name"` and add the result to `scripts/private-names.json`. In a public repository, remember that anyone can test a guess against that list.

## Add a version

1. Add an entry to `src/data/viewers.ts`. The home page lists it from there.
2. Add the page at `src/pages/<id>.astro`. Use `Head` and `ViewerBar`, and take the words from `src/me`.
3. Add its title to `src/me/pages.ts`, and its share picture to `scripts/pictures.mjs`.
4. Add a picture and colours for its door in `src/pages/index.astro` and `src/styles/chooser.css`.

Two engines do the shared work. `src/motion/ride.ts` drives a scene from the scroll position, and `src/motion/live.ts` runs one that answers clicks.

## Look at a specific state

Add these to the address of any 3D version: `?tier=low|medium|high`, `?nogl`. `/explore/` also takes `?progress=0.5`. `?fps` shows the frame rate on screen, for checking a real phone.

## Deploy

Import the repository in Vercel. It detects Astro, and `vercel.json` sets the security headers. Set the live address as `url` in `src/me/site.ts`, or as `PUBLIC_SITE_URL` in the host's settings.

To count visits, turn on Web Analytics for the project in Vercel, then set `analytics: true` in `src/me/site.ts`. Only the page and any `utm_` tags are sent, never what a visitor typed.

## Licence

The code is under the [MIT licence](LICENSE): use it, change it, sell it. Two things to know:

- What’s in `src/me`, my résumé, and the pictures that show my name are about me. They are here so the site runs, not as a template, so please replace them before you publish.
- Dependencies keep their own licences. GSAP is free to use but has [its own terms](https://gsap.com/standard-license), and the fonts are under the SIL Open Font Licence.
