import { gsap } from 'gsap';
import { CustomEase } from 'gsap/CustomEase';

gsap.registerPlugin(CustomEase);

/** Fast snap into tension, tight mechanical settle. */
export const tensionEase = CustomEase.create('tension', 'M0,0 C0.12,0.86 0.24,1 1,1');

/** Accelerate out of the shuttle box, coast across the shed, brake cleanly on entry. */
export const shuttleEase = CustomEase.create('shuttle', 'M0,0 C0.28,0.02 0.36,0.98 1,1');

/** Slow, heavy cloth settle. */
export const drapeEase = CustomEase.create('drape', 'M0,0 C0.22,0.61 0.36,1 1,1');
