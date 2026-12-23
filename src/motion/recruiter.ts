import type { Stop } from '@/gl/train/Stage';
import { ride } from './ride';

const button = document.querySelector<HTMLButtonElement>('#print')!;
button.hidden = false;
button.addEventListener('click', () => print());

void ride({
  tune: { root: 196, beat: 0.36, wave: 'triangle', density: 0.45 },
  async load(canvas, tier) {
    const [{ Stage }, { TextureLoader }] = await Promise.all([
      import('@/gl/train/Stage'),
      import('three'),
    ]);
    // The station boards are painted with the page's own typeface.
    await Promise.race([
      document.fonts.load("800 100px 'Overpass Variable'"),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
    const list = [...document.querySelectorAll<HTMLElement>('[data-stop]')];
    const signs = list
      .filter((el) => el.dataset.sign)
      .map((el) => ({ name: el.dataset.sign!, line: el.dataset.line! }));
    // The award and the certificates have no station of their own. They stand at the one before.
    let station = -1;
    const stops = list.map(({ dataset }): Stop => {
      if (dataset.sign) station++;
      return {
        station,
        shows: dataset.award ? 'award' : dataset.certificates ? 'certificates' : undefined,
      };
    });
    // A picture that doesn't load is left out, and the ride goes on.
    const loader = new TextureLoader();
    const prints = (name: 'award' | 'certificates') =>
      Promise.all(
        (list.find(({ dataset }) => dataset[name])?.dataset[name]?.split(' ') ?? []).map((url) =>
          loader.loadAsync(url).catch(() => undefined),
        ),
      ).then((all) => all.filter((picture) => picture !== undefined));
    const [[award], certificates] = await Promise.all([prints('award'), prints('certificates')]);
    const stage = new Stage(canvas, signs, stops, tier === 'low', { award, certificates });
    stage.warm();
    return stage;
  },
});
