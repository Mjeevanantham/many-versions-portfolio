import { ride } from './ride';

const button = document.querySelector<HTMLButtonElement>('#print')!;
button.hidden = false;
button.addEventListener('click', () => print());

void ride({
  tune: { root: 196, beat: 0.36, wave: 'triangle', density: 0.45 },
  async load(canvas, tier) {
    const { Stage } = await import('@/gl/train/Stage');
    // The station boards are painted with the page's own typeface.
    await Promise.race([
      document.fonts.load("800 100px 'Overpass Variable'"),
      new Promise((done) => setTimeout(done, 1500)),
    ]);
    const signs = [...document.querySelectorAll<HTMLElement>('[data-stop]')].map((el) => ({
      name: el.dataset.sign!,
      line: el.dataset.line!,
    }));
    const stage = new Stage(canvas, signs, tier === 'low');
    stage.warm();
    return stage;
  },
});
