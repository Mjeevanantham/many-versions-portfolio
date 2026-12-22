import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { pickTier, tiers } from '@/gl/quality';
import { shuttleEase, tensionEase } from './eases';
import type { Loom } from '@/gl/Loom';

gsap.registerPlugin(ScrollTrigger, SplitText);

const SESSION_KEY = 'loom:strung';
const LOADER_FAILSAFE_MS = 4000;

const params = new URLSearchParams(location.search);
const canvas = document.querySelector<HTMLCanvasElement>('#loom');
const toggle = document.querySelector<HTMLButtonElement>('#motion-toggle');
const selvedgeMeta = document.querySelector<HTMLElement>('#selvedge-meta');

const reducedMotionQuery = matchMedia('(prefers-reduced-motion: reduce)');
if (reducedMotionQuery.matches) {
  document.documentElement.classList.add('is-reduced-motion');
}
reducedMotionQuery.addEventListener('change', (e) => {
  document.documentElement.classList.toggle('is-reduced-motion', e.matches);
});

const expectedWarp = tiers[pickTier(params.get('tier'))].warp;
let loom: Loom | undefined;
let activeRolePeriod = '';
let loaderActive = false;
let motionPaused = false;
let syncScrollState: (() => void) | undefined;

if (toggle && !reducedMotionQuery.matches) {
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    motionPaused = toggle.getAttribute('aria-pressed') !== 'true';
    toggle.setAttribute('aria-pressed', String(motionPaused));
    document.documentElement.classList.toggle('is-motion-paused', motionPaused);
    loom?.setPaused(motionPaused);
    syncScrollState?.();
  });
}

function readSessionStrung(): boolean {
  if (params.has('loader')) return false;
  try {
    return sessionStorage.getItem(SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

function writeSessionStrung() {
  try {
    sessionStorage.setItem(SESSION_KEY, '1');
  } catch {
    // Private browsing or blocked storage: ignore quietly.
  }
}

function updateSelvedgeMeta(text: string, active = false) {
  if (!selvedgeMeta) return;
  selvedgeMeta.textContent = text;
  if (active) selvedgeMeta.dataset.active = 'true';
  else delete selvedgeMeta.dataset.active;
}

function renderWarpCount(progress: number) {
  const count = Math.min(expectedWarp, Math.max(0, Math.round(progress * expectedWarp)));
  updateSelvedgeMeta(`warp ${count} / ${expectedWarp}`, progress < 1);
}

gsap
  .matchMedia()
  .add(
    { any: 'all', still: '(prefers-reduced-motion: reduce)', wide: '(min-width: 801px)' },
    (context) => {
      if (context.conditions?.still) return;

      const lenis = new Lenis({ anchors: true });
      const tick = (time: number) => lenis.raf(time * 1000);
      lenis.on('scroll', () => {
        loom?.setScroll(window.scrollY);
        ScrollTrigger.update();
      });
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);

      const onNativeScroll = () => loom?.setScroll(window.scrollY);
      addEventListener('scroll', onNativeScroll, { passive: true });

      const wide = Boolean(context.conditions?.wide);

      // --- 7.1 Hero & 7.2 About unified top-to-bottom shuttle choreography ---
      let heroProgress = 0;
      let entryProgress = 0;
      let aboutProgress = 0;
      let inAboutPin = false;
      let aboutPinTrigger: ScrollTrigger | undefined;
      const tapestryTriggers: ScrollTrigger[] = [];

      const aboutSection = document.querySelector<HTMLElement>('#about');
      const aboutFrame = document.querySelector<HTMLElement>('[data-about-frame]');
      const paragraphs = gsap.utils.toArray<HTMLParagraphElement>('[data-about-prose] p');
      const originals = paragraphs.map((p) => ({
        el: p,
        html: p.innerHTML,
        text: p.textContent ?? '',
      }));
      const visualSpans: HTMLSpanElement[] = [];

      for (const { el, html, text } of originals) {
        el.innerHTML = '';
        const sr = document.createElement('span');
        sr.className = 'sr-only';
        sr.textContent = text.trim();
        const visual = document.createElement('span');
        visual.className = 'about-visual';
        visual.setAttribute('aria-hidden', 'true');
        visual.innerHTML = html;
        el.append(sr, visual);
        visualSpans.push(visual);
      }

      const split = SplitText.create(visualSpans, {
        type: 'lines',
        mask: 'lines',
        tag: 'span',
        aria: 'none',
        linesClass: 'about-line',
        masksClass: 'about-line-mask',
      });
      let lines = split.lines as HTMLElement[];

      // Cached geometry relative to the `#loom` canvas and `aboutSection` (never read in frame loop).
      let lineFrameY: number[] = [];
      let linePinScreenY: number[] = [];
      let frameLeftFrac = 0.05;
      let frameRightFrac = 0.65;

      const cacheAboutGeometry = () => {
        if (!aboutSection || !aboutFrame) return;
        const canvasBounds = canvas?.getBoundingClientRect();
        const cLeft = canvasBounds && canvasBounds.width > 0 ? canvasBounds.left : 0;
        const cWidth = Math.max(
          1,
          canvasBounds && canvasBounds.width > 0 ? canvasBounds.width : innerWidth,
        );
        const cHeight = Math.max(
          1,
          canvasBounds && canvasBounds.height > 0 ? canvasBounds.height : innerHeight,
        );

        const secRect = aboutSection.getBoundingClientRect();
        const frameRect = aboutFrame.getBoundingClientRect();

        frameLeftFrac = Math.min(0.92, Math.max(0.0, (frameRect.left - cLeft) / cWidth));
        frameRightFrac = Math.min(
          1.0,
          Math.max(frameLeftFrac + 0.08, (frameRect.right - cLeft) / cWidth),
        );

        // Measure untransformed `.about-line-mask` parents so active yPercent transforms never skew cached Y.
        lineFrameY = lines.map((line) => {
          const mask = line.parentElement ?? line;
          const r = mask.getBoundingClientRect();
          return r.top - frameRect.top + r.height * 0.84;
        });
        linePinScreenY = lines.map((line) => {
          const mask = line.parentElement ?? line;
          const r = mask.getBoundingClientRect();
          return (r.top - secRect.top + r.height * 0.84) / cHeight;
        });
      };

      cacheAboutGeometry();

      const hideAllLines = () => {
        for (const line of lines) {
          gsap.set(line, { yPercent: 108 });
        }
      };

      const revealAllLines = () => {
        for (const line of lines) {
          gsap.set(line, { yPercent: 0 });
        }
      };

      const applyHeroAbout = () => {
        if (params.has('progress')) return;
        const count = Math.max(1, lines.length);
        const firstLineY = Math.max(0.18, (linePinScreenY[0] ?? 0.46) - 0.035);
        const lastLineY = Math.min(0.92, linePinScreenY[count - 1] ?? 0.78);

        // When motion is paused, unlock all text immediately.
        if (motionPaused) {
          revealAllLines();
          if (aboutFrame) aboutFrame.style.setProperty('--shuttle-on', '0');
          if (aboutProgress >= 1) {
            loom?.setLoomState({
              rake: 1,
              relief: 0,
              alpha: 1,
              wovenTopScreenY: 1.05,
              activeScreenY: 1.05,
              shuttleScreenX: 1,
              shuttleDir: 1,
              shuttleActive: 0,
            });
          }
          return;
        }

        // Once scrolled past About pin, keep every line locked and the full cloth finished.
        if (aboutProgress >= 1) {
          revealAllLines();
          if (aboutFrame) aboutFrame.style.setProperty('--shuttle-on', '0');
          loom?.setLoomState({
            rake: 1,
            relief: 0,
            alpha: 1,
            wovenTopScreenY: 1.05,
            activeScreenY: 1.05,
            shuttleScreenX: 1,
            shuttleDir: 1,
            shuttleActive: 0,
          });
          return;
        }

        // Phase A: Hero pin (0..1) + About rising into pin (0..1).
        // Weaves 10 tight top-to-bottom foundation courses from the top edge down to right above Line 1.
        if (!inAboutPin) {
          hideAllLines();
          if (aboutFrame) aboutFrame.style.setProperty('--shuttle-on', '0');

          const preP = Math.min(1, Math.max(0, heroProgress * 0.56 + entryProgress * 0.44));
          const rake = Math.min(1, heroProgress * 0.65 + entryProgress * 0.35);
          const relief = Math.max(0, 1 - heroProgress * 0.75 - entryProgress * 0.25);

          if (preP <= 0.008) {
            loom?.setLoomState({
              rake: 0,
              relief: 1,
              alpha: 1,
              wovenTopScreenY: 0,
              activeScreenY: -1,
              shuttleScreenX: 0,
              shuttleDir: 1,
              shuttleActive: 0,
            });
            return;
          }

          const foundationPasses = 10;
          const norm = (preP - 0.008) / 0.992;
          const cursor = norm * foundationPasses;
          const passIdx = Math.min(foundationPasses - 1, Math.floor(cursor));
          const rawWithin = norm >= 1 ? 1 : cursor - passIdx;
          const within = shuttleEase(rawWithin);
          const dir: 1 | -1 = passIdx % 2 === 0 ? 1 : -1;

          const topY = (passIdx / foundationPasses) * firstLineY;
          const currY = ((passIdx + 1) / foundationPasses) * firstLineY;
          const shuttleScreenX = dir === 1 ? -0.03 + within * 1.06 : 1.03 - within * 1.06;

          loom?.setLoomState({
            rake,
            relief,
            alpha: 1,
            wovenTopScreenY: topY,
            activeScreenY: currY,
            shuttleScreenX,
            shuttleDir: dir,
            shuttleActive: 1,
          });
          return;
        }

        // Phase B: About is pinned at top=0.
        // 0..0.78: one shuttle pass per SplitText line, matched in both screen Y and screen X.
        // 0.78..0.88: 2 finishing passes below `.about-frame` to complete the lower margin.
        // 0.88..1.00: still reading dwell over the completed raked cloth.
        const LINE_END = 0.78;
        const TAIL_END = 0.88;

        if (aboutProgress < LINE_END) {
          const weavePhase = Math.min(1, Math.max(0, aboutProgress / LINE_END));
          const cursor = weavePhase * count;
          const activePass = Math.min(count - 1, Math.floor(cursor));
          const rawWithin = cursor - activePass;
          const within = shuttleEase(rawWithin);
          // Foundation ended with passIdx=9 (right-to-left, resting on left), so pass 0 starts left-to-right.
          const dir: 1 | -1 = activePass % 2 === 0 ? 1 : -1;
          const shuttleScreenX = dir === 1 ? -0.03 + within * 1.06 : 1.03 - within * 1.06;

          const prevY =
            activePass === 0 ? firstLineY : (linePinScreenY[activePass - 1] ?? firstLineY);
          const currY = linePinScreenY[activePass] ?? firstLineY;

          // Map the 3D shuttle's exact horizontal canvas position onto `.about-frame`'s [left, right] bounds.
          const spanX = Math.max(0.08, frameRightFrac - frameLeftFrac);
          const boxProgress =
            dir === 1
              ? Math.min(1, Math.max(0, (shuttleScreenX - frameLeftFrac) / spanX))
              : Math.min(1, Math.max(0, (frameRightFrac - shuttleScreenX) / spanX));

          for (let i = 0; i < lines.length; i++) {
            const line = lines[i]!;
            if (i < activePass) {
              gsap.set(line, { yPercent: 0 });
            } else if (i > activePass || boxProgress <= 0.001) {
              gsap.set(line, { yPercent: 108 });
            } else if (boxProgress >= 0.999) {
              gsap.set(line, { yPercent: 0 });
            } else {
              const rise = tensionEase(boxProgress);
              gsap.set(line, { yPercent: (1 - rise) * 108 });
            }
          }

          if (aboutFrame) {
            const inBox = boxProgress > 0.002 && boxProgress < 0.999;
            const yPx = lineFrameY[activePass] ?? 24;
            const carPct = dir === 1 ? boxProgress * 100 : (1 - boxProgress) * 100;
            aboutFrame.style.setProperty('--shuttle-on', inBox ? '1' : '0');
            aboutFrame.style.setProperty('--shuttle-y', `${yPx.toFixed(1)}px`);
            aboutFrame.style.setProperty('--shuttle-x', `${carPct.toFixed(1)}%`);
            aboutFrame.style.setProperty('--shuttle-origin', dir === 1 ? 'left' : 'right');
            aboutFrame.style.setProperty('--shuttle-fill', inBox ? boxProgress.toFixed(3) : '0');
          }

          loom?.setLoomState({
            rake: 1,
            relief: 0,
            alpha: 1,
            wovenTopScreenY: prevY,
            activeScreenY: currY,
            shuttleScreenX,
            shuttleDir: dir,
            shuttleActive: 1,
          });
          return;
        }

        // All text lines are now locked in and still; finish weaving the lower margin below `.about-frame`.
        revealAllLines();
        if (aboutFrame) {
          aboutFrame.style.setProperty('--shuttle-on', '0');
          aboutFrame.style.setProperty('--shuttle-fill', '0');
        }

        if (aboutProgress < TAIL_END) {
          const tailPasses = 2;
          const tailNorm = (aboutProgress - LINE_END) / (TAIL_END - LINE_END);
          const cursor = tailNorm * tailPasses;
          const idx = Math.min(tailPasses - 1, Math.floor(cursor));
          const within = shuttleEase(cursor - idx);
          const dir: 1 | -1 = (count + idx) % 2 === 0 ? 1 : -1;
          const shuttleScreenX = dir === 1 ? -0.03 + within * 1.06 : 1.03 - within * 1.06;
          const spanY = 1.04 - lastLineY;
          const prevY = lastLineY + (idx / tailPasses) * spanY;
          const currY = lastLineY + ((idx + 1) / tailPasses) * spanY;

          loom?.setLoomState({
            rake: 1,
            relief: 0,
            alpha: 1,
            wovenTopScreenY: prevY,
            activeScreenY: currY,
            shuttleScreenX,
            shuttleDir: dir,
            shuttleActive: 1,
          });
          return;
        }

        // Pure reading dwell (0.88..1.0): full crimson raked cloth, zero shuttle distraction.
        loom?.setLoomState({
          rake: 1,
          relief: 0,
          alpha: 1,
          wovenTopScreenY: 1.05,
          activeScreenY: 1.05,
          shuttleScreenX: 1,
          shuttleDir: 1,
          shuttleActive: 0,
        });
      };

      const syncAll = () => {
        applyHeroAbout();
        tapestryTriggers.forEach((st, idx) => loom?.setTapestryProgress(idx, st.progress));
      };
      syncScrollState = syncAll;

      ScrollTrigger.create({
        trigger: '.hero-stage',
        start: 'top top',
        end: '+=60%',
        pin: true,
        onUpdate: ({ progress }) => {
          heroProgress = progress;
          applyHeroAbout();
        },
      });

      if (aboutSection) {
        ScrollTrigger.create({
          trigger: aboutSection,
          start: 'top bottom',
          end: 'top top',
          onUpdate: ({ progress }) => {
            entryProgress = progress;
            applyHeroAbout();
          },
        });

        aboutPinTrigger = ScrollTrigger.create({
          trigger: aboutSection,
          start: 'top top',
          end: wide ? '+=155%' : '+=105%',
          pin: true,
          onToggle: ({ isActive }) => {
            inAboutPin = isActive;
            applyHeroAbout();
          },
          onUpdate: ({ progress }) => {
            aboutProgress = progress;
            applyHeroAbout();
          },
          onLeave: () => {
            aboutProgress = 1;
            inAboutPin = false;
            applyHeroAbout();
          },
          onLeaveBack: () => {
            aboutProgress = 0;
            inAboutPin = false;
            applyHeroAbout();
          },
        });
      }

      // Clicking `#about` in the selvedge lands on the completed reading dwell so all 4 paragraphs are legible.
      const aboutLink = document.querySelector<HTMLAnchorElement>('.selvedge a[href="#about"]');
      const scrollToAboutReadingState = (immediate = false) => {
        if (!aboutPinTrigger) return;
        const target = aboutPinTrigger.start + (aboutPinTrigger.end - aboutPinTrigger.start) * 0.92;
        lenis.scrollTo(target, { immediate });
      };
      const onAboutClick = (event: MouseEvent) => {
        if (!aboutPinTrigger) return;
        event.preventDefault();
        event.stopPropagation();
        history.replaceState(null, '', '#about');
        scrollToAboutReadingState(false);
      };
      aboutLink?.addEventListener('click', onAboutClick);

      // --- 7.3 Roles: bottom-to-top weaving for 3D Jacquard tapestries and flat drafts ---
      gsap.utils.toArray<HTMLElement>('[data-tapestry]').forEach((el, index) => {
        const tween = gsap.fromTo(
          el,
          { '--weave-clip': '100%' },
          {
            '--weave-clip': '0%',
            ease: 'none',
            scrollTrigger: {
              trigger: el,
              start: 'top 92%',
              end: 'top 30%',
              scrub: 0.6,
              onUpdate: ({ progress }) => loom?.setTapestryProgress(index, progress),
              onLeave: () => loom?.setTapestryProgress(index, 1),
              onLeaveBack: () => loom?.setTapestryProgress(index, 0),
            },
          },
        );
        if (tween.scrollTrigger) tapestryTriggers[index] = tween.scrollTrigger;
      });

      gsap.utils.toArray<HTMLElement>('[data-weave-in]').forEach((el) => {
        gsap.fromTo(
          el,
          { clipPath: 'inset(100% 0 0 0)' },
          {
            clipPath: 'inset(0% 0 0 0)',
            ease: 'none',
            scrollTrigger: { trigger: el, start: 'top 90%', end: 'bottom 75%', scrub: 0.6 },
          },
        );
      });

      // Each new bolt unrolls over the one before it.
      if (wide) {
        const projects = gsap.utils.toArray<HTMLElement>('.project');
        gsap.utils
          .toArray<HTMLElement>('.bolt')
          .slice(1)
          .forEach((bolt, i) => {
            gsap.fromTo(
              bolt,
              { clipPath: 'inset(0 0 100% 0)' },
              {
                clipPath: 'inset(0 0 0% 0)',
                ease: 'none',
                scrollTrigger: {
                  trigger: projects[i + 1],
                  start: 'top 80%',
                  end: 'top 20%',
                  scrub: 0.6,
                },
              },
            );
          });
      }

      let lastWidth = innerWidth;
      let lastHeight = innerHeight;
      const onRefresh = () => {
        if (innerWidth !== lastWidth || innerHeight !== lastHeight) {
          if (innerWidth !== lastWidth) {
            split.split({
              type: 'lines',
              mask: 'lines',
              tag: 'span',
              aria: 'none',
              linesClass: 'about-line',
              masksClass: 'about-line-mask',
            });
            lines = split.lines as HTMLElement[];
          }
          lastWidth = innerWidth;
          lastHeight = innerHeight;
        }
        cacheAboutGeometry();
        loom?.refreshLayout();
        syncAll();
      };
      ScrollTrigger.addEventListener('refresh', onRefresh);
      syncAll();

      if (location.hash === '#about') {
        requestAnimationFrame(() => scrollToAboutReadingState(true));
      }

      return () => {
        syncScrollState = undefined;
        aboutLink?.removeEventListener('click', onAboutClick);
        ScrollTrigger.removeEventListener('refresh', onRefresh);
        removeEventListener('scroll', onNativeScroll);
        split.revert();
        for (const { el, html } of originals) el.innerHTML = html;
        gsap.ticker.remove(tick);
        lenis.destroy();
      };
    },
  );

// Selvedge active chapter highlight & role period readout ("The date lives in the selvedge").
document.querySelectorAll<HTMLElement>('.chapter').forEach((chapter) => {
  const link = document.querySelector(`.selvedge a[href="#${chapter.id}"]`);
  ScrollTrigger.create({
    trigger: chapter,
    start: 'top 50%',
    end: 'bottom 50%',
    onToggle: ({ isActive }) => {
      if (isActive) {
        link?.setAttribute('aria-current', 'true');
        if (chapter.id !== 'roles' && !loaderActive) {
          activeRolePeriod = '';
          updateSelvedgeMeta('');
        }
      } else {
        link?.removeAttribute('aria-current');
      }
    },
  });
});

document.querySelectorAll<HTMLElement>('.role[data-role-period]').forEach((role) => {
  const period = role.dataset.rolePeriod ?? '';
  ScrollTrigger.create({
    trigger: role,
    start: 'top 62%',
    end: 'bottom 38%',
    onToggle: ({ isActive }) => {
      if (isActive) {
        activeRolePeriod = period;
        if (!loaderActive) updateSelvedgeMeta(period, true);
      } else if (activeRolePeriod === period && !loaderActive) {
        activeRolePeriod = '';
        updateSelvedgeMeta('');
      }
    },
  });
});

document.fonts.ready.then(() => {
  ScrollTrigger.refresh();
  loom?.refreshLayout();
});

/** Section 7.0 Loader: stringing the warp left-to-right. Never blocks or traps a visitor. */
async function startExperience() {
  const still = reducedMotionQuery.matches;
  const nogl = !canvas || params.has('nogl');
  const forcedProgress = params.get('progress');
  const skipIntro = still || nogl || forcedProgress !== null || readSessionStrung();

  if (skipIntro) {
    document.documentElement.dataset.loader = 'settled';
    if (nogl) return;
  } else {
    loaderActive = true;
    document.documentElement.dataset.loader = 'stringing';
    renderWarpCount(0);
  }

  let assetTarget = 0.12;
  let visualStrung = skipIntro ? 1 : 0;
  let settled = skipIntro;

  const finishLoader = (withHint: boolean) => {
    if (settled) return;
    settled = true;
    loaderActive = false;
    visualStrung = 1;
    loom?.setStrung(1);
    renderWarpCount(1);
    writeSessionStrung();
    document.documentElement.dataset.loader = 'settled';
    if (withHint && window.scrollY < 10) loom?.twitchShuttle();
    setTimeout(() => {
      if (!loaderActive) {
        if (activeRolePeriod) updateSelvedgeMeta(activeRolePeriod, true);
        else updateSelvedgeMeta('');
      }
    }, 650);
  };

  // Hard 4s safety cutoff: if loading takes past 4s, release loader UI immediately.
  const failsafe = window.setTimeout(() => {
    if (!settled) {
      settled = true;
      loaderActive = false;
      document.documentElement.dataset.loader = 'settled';
      updateSelvedgeMeta(activeRolePeriod, Boolean(activeRolePeriod));
    }
  }, LOADER_FAILSAFE_MS);

  const stepLoader = (_time: number, delta: number) => {
    if (settled) {
      gsap.ticker.remove(stepLoader);
      return;
    }
    // If the visitor begins scrolling immediately, snap warp taut right away.
    const rate = window.scrollY > 8 ? 3.4 : 1.05;
    const cap = assetTarget >= 1 ? 1 : Math.min(0.92, assetTarget);
    visualStrung = Math.min(cap, visualStrung + (delta / 1000) * rate);
    renderWarpCount(visualStrung);
    loom?.setStrung(visualStrung);
    if (assetTarget >= 1 && visualStrung >= 0.999) {
      gsap.ticker.remove(stepLoader);
      finishLoader(true);
    }
  };

  if (!skipIntro) {
    gsap.ticker.add(stepLoader);
  }

  if (nogl) {
    clearTimeout(failsafe);
    return;
  }

  try {
    const fontPromise = document.fonts
      .load('800 100px "Anybody Variable"')
      .then(() => {
        assetTarget = Math.max(assetTarget, 0.45);
      })
      .catch(() => {
        assetTarget = Math.max(assetTarget, 0.45);
      });

    const glPromise = import('@/gl/Loom').then((mod) => {
      assetTarget = Math.max(assetTarget, 0.8);
      return mod;
    });

    // Optional artificial delay hook (`?loaderDelay=4500`) to test the 4s never-trap guarantee.
    const simulatedDelay = Number(params.get('loaderDelay') || 0);
    if (simulatedDelay > 0) {
      await new Promise((resolve) => setTimeout(resolve, simulatedDelay));
    }

    const [{ Loom }] = await Promise.all([glPromise, fontPromise]);

    loom = new Loom(canvas, {
      tier: params.get('tier'),
      still,
      onLost: () => document.documentElement.classList.remove('has-loom'),
      onRestored: () => document.documentElement.classList.add('has-loom'),
    });
    loom.setPaused(motionPaused);
    loom.setStrung(settled ? 1 : visualStrung);
    loom.attachTapestries(gsap.utils.toArray<HTMLElement>('[data-tapestry]'));
    loom.setScroll(window.scrollY);
    document.documentElement.classList.add('has-loom');

    if (forcedProgress !== null) {
      const p = Number(forcedProgress);
      loom.setStrung(1);
      loom.weave(p);
      gsap.utils.toArray<HTMLElement>('[data-tapestry]').forEach((_, idx) => {
        loom?.setTapestryProgress(idx, 1);
      });
    } else {
      ScrollTrigger.refresh();
      loom.refreshLayout();
      syncScrollState?.();
    }

    assetTarget = 1;
    clearTimeout(failsafe);
    if (params.has('fps')) (await import('./speed')).showSpeed(canvas);
  } catch (error) {
    clearTimeout(failsafe);
    settled = true;
    loaderActive = false;
    document.documentElement.dataset.loader = 'settled';
    updateSelvedgeMeta(activeRolePeriod, Boolean(activeRolePeriod));
    console.info('3D loom unavailable, showing the flat version.', error);
  }
}

requestAnimationFrame(() => {
  void startExperience();
});
