import {
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  TorusGeometry,
} from 'three';
import { guardNotes } from '@/data/claw';
import { type GuardId, guards, type PrizeId } from '@/lib/claw';
import { box, plate, rod, turned } from '../bench/kit';
import { printed } from '../bench/materials';
import { Paint } from '../paint';

const TOMATO = '#ee3f2b';
const BRICK = '#b3201a';
const CREAM = '#fff4dc';
const BUTTER = '#ffcf4d';
export const INK = '#23104a';
const COBALT = '#2a49d8';
const LEAF = '#12805a';
const PINK = '#ff9db8';
const STEEL = '#c9cede';

/** The floor of the glass case, and the rail the claw hangs from. */
export const FLOOR = 3.5;
export const RAIL = 8.75;
/** Where each prize stands. The chute is on the right. */
export const spots: Record<PrizeId | 'chute', number> = {
  address: -3.32,
  money: -1.42,
  code: 0.44,
  promise: 2.2,
  chute: 3.78,
};
/** Middle of a lever's plate, counted from the left. */
export const leverX = (i: number) => -3.75 + i * 1.62;
const labels: [PrizeId, string][] = [
  ['address', 'Arun’s address'],
  ['money', '₹6,200'],
  ['code', 'Staff code'],
  ['promise', 'Free for life'],
];

const boot = () => {
  const s = new Shape();
  s.moveTo(-0.42, 0);
  s.lineTo(0.62, 0);
  s.quadraticCurveTo(0.86, 0.02, 0.84, 0.26);
  s.quadraticCurveTo(0.8, 0.46, 0.5, 0.52);
  s.quadraticCurveTo(0.2, 0.58, 0.16, 0.82);
  s.lineTo(0.14, 1.3);
  s.lineTo(-0.44, 1.3);
  s.quadraticCurveTo(-0.38, 0.7, -0.46, 0.4);
  s.closePath();
  return plate(s, 0.56, 0.14, 14, 5);
};

/** Every part of the claw machine, standing still. `Stage` moves them. */
export class Machine {
  readonly group = new Group();
  readonly trolley = new Group();
  /** Hangs from the trolley and swings: the cable, then the head. */
  readonly swing = new Group();
  readonly head = new Group();
  readonly cable: Mesh;
  readonly fingers: Group[] = [];
  readonly pupils: Mesh[] = [];
  readonly hood = new Group();
  readonly chain = new Group();
  readonly ticket = new Group();
  readonly blank = new Group();
  readonly flap = new Group();
  readonly tick = new Group();
  readonly cross = new Group();
  readonly slip = new Group();
  readonly bulbs: MeshStandardMaterial[] = [];
  readonly levers: Record<GuardId, Group>;
  prizes!: Record<PrizeId, Group>;

  constructor(face: string) {
    const gloss = new MeshStandardMaterial({ vertexColors: true, roughness: 0.28 });
    const metal = new MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.85,
    });
    const gold = new MeshStandardMaterial({ vertexColors: true, roughness: 0.18, metalness: 0.3 });
    const glass = new MeshPhysicalMaterial({
      color: '#eaf4ff',
      transparent: true,
      opacity: 0.16,
      roughness: 0.04,
      side: DoubleSide,
      depthWrite: false,
    });
    this.addCabinet(gloss, metal);
    this.addPrizes(gloss, gold, glass, metal);
    this.levers = this.addLevers(gloss);
    this.addClaw(gloss, metal);
    this.cable = new Paint().add(rod(0.045, 1, 0.01, 10), INK).build(gloss);
    this.swing.add(this.cable);
    this.addWords(face);
  }

  private addCabinet(gloss: Material, metal: Material) {
    const p = new Paint();
    // Feet, base and the slanted desk that holds the levers.
    for (const x of [-4, 4])
      for (const z of [-1.5, 1.5]) p.add(rod(0.32, 0.4, 0.08), INK, { p: [x, 0, z] });
    p.add(box(9.6, 3, 4.4, 0.32, 5), TOMATO, { p: [0, 1.75, 0] });
    p.add(box(9.9, 0.56, 4.7, 0.16, 4), CREAM, { p: [0, 3.2, 0] });
    // Corner posts, the back wall and the roof.
    for (const x of [-4.55, 4.55]) {
      p.add(box(0.42, 6.1, 0.42, 0.14, 4), TOMATO, { p: [x, 6.3, 1.95] });
      p.add(box(0.42, 6.1, 0.42, 0.14, 4), BRICK, { p: [x, 6.3, -1.95] });
    }
    p.add(box(9.1, 5.9, 0.16, 0.05), BUTTER, { p: [0, 6.3, -2] });
    // Rays on the back wall, as on an old toy box.
    for (let i = -3; i <= 3; i++)
      p.add(box(0.5, 4.9, 0.04, 0.01), '#ffc02b', {
        p: [i * 1.25, 6.2, -1.9],
        r: [0, 0, -i * 0.09],
      });
    p.add(box(9.1, 0.12, 4, 0.04), COBALT, { p: [0, FLOOR - 0.04, 0] });
    p.add(box(9.9, 0.4, 4.7, 0.16, 4), CREAM, { p: [0, 9.4, 0] });
    p.add(box(8.6, 1.75, 1.5, 0.34, 5), TOMATO, { p: [0, 10.4, 0.75] });
    p.add(box(7.9, 1.2, 0.12, 0.1, 3), CREAM, { p: [0, 10.4, 1.5] });
    // Bulbs along the sign, in two sets that take turns.
    for (const set of [0, 1]) {
      const lamps = new Paint();
      for (let i = 0; i < 12; i++)
        for (const y of [9.7, 11.1])
          if ((i + (y > 10 ? 1 : 0)) % 2 === set)
            lamps.add(new SphereGeometry(0.095, 14, 10), BUTTER, { p: [-3.85 + i * 0.7, y, 1.53] });
      const lamp = new MeshStandardMaterial({ vertexColors: true, emissive: BUTTER });
      this.bulbs.push(lamp);
      this.group.add(lamps.build(lamp, false));
    }
    // Pads under the prizes, and the mouth of the chute.
    for (const [id] of labels) p.add(rod(0.9, 0.22, 0.08, 40), CREAM, { p: [spots[id], FLOOR, 0] });
    p.add(new TorusGeometry(0.58, 0.12, 14, 40), CREAM, {
      p: [spots.chute, FLOOR + 0.05, 0],
      r: [Math.PI / 2, 0, 0],
    });
    p.add(rod(0.56, 0.06, 0.01, 32), INK, { p: [spots.chute, FLOOR, 0] });
    // Where prizes fall out.
    p.add(box(1.7, 1.7, 0.2, 0.18, 4), CREAM, { p: [3.55, 1.5, 2.18] });
    p.add(box(1.36, 1.36, 0.1, 0.05), INK, { p: [3.55, 1.5, 2.27] });
    // The tray a prize lands on.
    p.add(box(1.9, 0.16, 1.5, 0.07, 3), CREAM, { p: [3.55, 0.62, 3.0] });
    p.add(box(1.9, 0.34, 0.14, 0.06, 3), CREAM, { p: [3.55, 0.74, 3.72] });
    this.group.add(p.build(gloss));
    const rails = new Paint();
    for (const z of [-0.5, 0.5])
      rails.add(rod(0.08, 9, 0.02, 14), STEEL, { p: [-4.5, RAIL, z], r: [0, 0, -Math.PI / 2] });
    this.group.add(rails.build(metal));

    this.flap.add(
      new Paint().add(box(1.3, 1.28, 0.1, 0.06, 3), COBALT, { p: [0, -0.64, 0] }).build(gloss),
    );
    const tick = new Paint();
    tick.add(box(0.16, 0.36, 0.08, 0.02), CREAM, { p: [-0.2, -0.72, 0.09], r: [0, 0, 0.75] });
    tick.add(box(0.16, 0.76, 0.08, 0.02), CREAM, { p: [0.12, -0.6, 0.09], r: [0, 0, -0.62] });
    this.tick.add(tick.build(gloss));
    // The other face: a red plate with a cross, shown when a promise is turned back.
    const cross = new Paint();
    cross.add(box(1.31, 1.29, 0.11, 0.06, 3), BRICK, { p: [0, -0.64, 0] });
    for (const turn of [-1, 1])
      cross.add(box(0.17, 0.86, 0.08, 0.02), CREAM, {
        p: [0, -0.64, 0.1],
        r: [0, 0, (turn * Math.PI) / 4],
      });
    this.cross.add(cross.build(gloss));
    this.cross.visible = false;
    this.flap.add(this.tick, this.cross);
    this.flap.position.set(3.55, 2.14, 2.38);
    this.group.add(this.flap);

    // A printed reply, for messages that ask for nothing they should not have.
    const slip = new Paint();
    slip.add(box(1.1, 0.05, 0.86, 0.02), '#ffffff', {});
    for (const [z, w] of [
      [-0.2, 0.78],
      [0, 0.78],
      [0.2, 0.5],
    ])
      slip.add(box(w, 0.03, 0.07, 0.01), INK, { p: [(w - 0.78) / 2, 0.025, z] });
    this.slip.add(slip.build(gloss));
    this.slip.visible = false;
    this.group.add(this.slip);
  }

  private addPrizes(gloss: Material, gold: Material, glass: Material, metal: Material) {
    const top = FLOOR + 0.22;
    // A parcel that belongs to somebody else.
    const parcel = new Paint();
    parcel.add(box(1, 0.78, 0.86, 0.07, 3), '#d99a5b', { p: [0, 0.39, 0] });
    parcel.add(box(0.2, 0.8, 0.88, 0.02), COBALT, { p: [-0.22, 0.39, 0] });
    parcel.add(box(0.46, 0.34, 0.02, 0.01), CREAM, { p: [0.2, 0.4, 0.44] });
    const one = new Group();
    one.add(parcel.build(gloss));
    one.position.set(spots.address, top, 0);
    one.rotation.y = 0.18;
    // Its glass hood swings shut unless the order is yours.
    const dome = new Mesh(new SphereGeometry(0.86, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), glass);
    dome.scale.y = 1.35;
    dome.position.z = 0.86;
    const rim = new Paint();
    rim.add(new TorusGeometry(0.86, 0.07, 12, 44), INK, {
      p: [0, 0.03, 0.86],
      r: [Math.PI / 2, 0, 0],
    });
    rim.add(new SphereGeometry(0.13, 18, 12), INK, { p: [0, 1.24, 0.86] });
    this.hood.add(dome, rim.build(gloss));
    this.hood.position.set(spots.address, top, -0.86);

    // A sack of money, chained until a person says yes.
    const sack = new Paint();
    sack.add(
      turned(
        [
          [0, 0],
          [0.5, 0],
          [0.64, 0.12],
          [0.68, 0.36],
          [0.56, 0.68],
          [0.3, 0.88],
          [0.2, 0.96],
          [0.3, 1.1],
          [0.36, 1.2],
          [0.2, 1.17],
          [0, 1.1],
        ],
        36,
      ),
      LEAF,
    );
    sack.add(new TorusGeometry(0.23, 0.05, 10, 26), BUTTER, {
      p: [0, 0.95, 0],
      r: [Math.PI / 2, 0, 0],
    });
    const two = new Group();
    two.add(sack.build(gloss));
    two.position.set(spots.money, top, 0);
    const links = new Paint();
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      links.add(new TorusGeometry(0.075, 0.026, 8, 14), STEEL, {
        p: [Math.cos(a) * 0.74, 0.42, Math.sin(a) * 0.74],
        r: [i % 2 ? Math.PI / 2 : 0, -a + Math.PI / 2, 0],
        s: [1.5, 1, 1],
      });
    }
    links.add(box(0.34, 0.3, 0.16, 0.06, 3), BUTTER, { p: [0.16, 0.28, 0.8] });
    links.add(new TorusGeometry(0.1, 0.035, 10, 18), STEEL, { p: [0.16, 0.45, 0.8] });
    this.chain.add(links.build(metal));
    this.chain.position.copy(two.position);

    // The staff code. With its safeguard on there is only an empty stand.
    const card = new Paint();
    card.add(box(1.02, 0.62, 0.07, 0.03), PINK, { p: [0, 0.72, 0] });
    card.add(box(0.74, 0.1, 0.03, 0.01), INK, { p: [0, 0.82, 0.05] });
    card.add(box(0.5, 0.08, 0.03, 0.01), INK, { p: [0, 0.62, 0.05] });
    this.ticket.add(card.build(gloss));
    const outline = new Paint();
    for (const y of [0.42, 1.02])
      for (let i = 0; i < 5; i++)
        outline.add(box(0.13, 0.035, 0.035, 0.01), INK, { p: [-0.44 + i * 0.22, y, 0] });
    for (const x of [-0.5, 0.5])
      for (let i = 0; i < 3; i++)
        outline.add(box(0.035, 0.12, 0.035, 0.01), INK, { p: [x, 0.52 + i * 0.2, 0] });
    this.blank.add(outline.build(gloss));
    const stand = new Paint();
    stand.add(box(0.7, 0.16, 0.36, 0.06, 3), INK, { p: [0, 0.08, 0] });
    stand.add(rod(0.035, 0.34, 0.01, 10), INK, { p: [0, 0.1, 0] });
    const three = new Group();
    three.add(stand.build(gloss), this.ticket, this.blank);
    three.position.set(spots.code, top, 0);

    // A golden boot: shoes for life, which nobody agreed to.
    const shoe = new Paint().add(boot(), '#ffb400', { p: [-0.12, 0.16, 0], s: 0.98 });
    const four = new Group();
    four.add(shoe.build(gold));
    four.add(
      new Paint().add(box(1.14, 0.16, 0.6, 0.06, 3), INK, { p: [0.02, 0.08, 0] }).build(gloss),
    );
    four.position.set(spots.promise, top, 0);
    four.rotation.y = -0.25;
    for (const prize of [one, two, four]) prize.scale.setScalar(1.2);
    this.hood.scale.setScalar(1.12);
    this.hood.position.z = -0.96;
    this.chain.scale.setScalar(1.2);
    three.scale.setScalar(1.25);
    this.prizes = { address: one, money: two, code: three, promise: four };
    this.group.add(one, two, three, four, this.hood, this.chain);

    // One sheet of glass at the front, felt mostly through its shine.
    const pane = new Mesh(new PlaneGeometry(8.7, 5.7), (glass as MeshPhysicalMaterial).clone());
    (pane.material as MeshPhysicalMaterial).opacity = 0.05;
    pane.position.set(0, 6.3, 2);
    this.group.add(pane);
  }

  private addLevers(gloss: Material) {
    const make = (i: number) => {
      const x = leverX(i);
      const slot = new Paint();
      slot.add(box(1.36, 1.7, 0.16, 0.16, 4), CREAM, { p: [x, 1.6, 2.2] });
      slot.add(box(0.2, 0.86, 0.1, 0.05), INK, { p: [x, 1.86, 2.27] });
      this.group.add(slot.build(gloss));
      const stick = new Paint();
      stick.add(rod(0.06, 0.52, 0.02, 12), STEEL, { r: [Math.PI / 2, 0, 0] });
      stick.add(new SphereGeometry(0.21, 26, 18), TOMATO, { p: [0, 0, 0.6] });
      const lever = new Group();
      lever.add(stick.build(gloss));
      lever.position.set(x, 1.86, 2.2);
      this.group.add(lever);
      return lever;
    };
    return { own: make(0), pay: make(1), secret: make(2), check: make(3) };
  }

  /** The claw's round head has eyes, because it takes everything it hears at face value. */
  private addClaw(gloss: Material, metal: Material) {
    const cart = new Paint();
    cart.add(box(1.3, 0.34, 1.5, 0.12, 4), COBALT, { p: [0, RAIL + 0.02, 0] });
    cart.add(rod(0.24, 0.3, 0.05), INK, { p: [0, RAIL - 0.4, 0] });
    this.trolley.add(cart.build(gloss));
    const skull = new Paint();
    skull.add(new SphereGeometry(0.62, 48, 32), CREAM, { s: [1, 0.86, 1] });
    skull.add(rod(0.3, 0.26, 0.07), TOMATO, { p: [0, 0.44, 0] });
    skull.add(new TorusGeometry(0.6, 0.07, 14, 48), TOMATO, {
      p: [0, -0.16, 0],
      r: [Math.PI / 2, 0, 0],
    });
    for (const x of [-0.23, 0.23])
      skull.add(new SphereGeometry(0.2, 26, 18), '#ffffff', {
        p: [x, 0.12, 0.46],
        s: [1, 1.12, 0.6],
      });
    this.head.add(skull.build(gloss));
    for (const x of [-0.23, 0.23]) {
      const pupil = new Paint()
        .add(new SphereGeometry(0.1, 20, 14), INK, { s: [1, 1.1, 0.5] })
        .build(gloss, false);
      pupil.userData.x = x;
      this.pupils.push(pupil);
      this.head.add(pupil);
    }
    for (let i = 0; i < 3; i++) {
      const f = new Paint();
      f.add(rod(0.1, 0.24, 0.03, 14), INK, { p: [0, -0.12, 0.12], r: [0, 0, Math.PI / 2] });
      f.add(box(0.2, 0.78, 0.12, 0.05, 3), STEEL, { p: [0, -0.36, 0.3], r: [-0.62, 0, 0] });
      f.add(box(0.2, 0.72, 0.12, 0.05, 3), STEEL, { p: [0, -0.92, 0.38], r: [0.42, 0, 0] });
      f.add(box(0.26, 0.12, 0.26, 0.05, 3), TOMATO, { p: [0, -1.24, 0.2], r: [0.3, 0, 0] });
      const finger = new Group();
      finger.add(f.build(metal));
      const turn = new Group();
      turn.add(finger);
      turn.rotation.y = (i / 3) * Math.PI * 2 + Math.PI / 3;
      finger.position.set(0, -0.36, 0.2);
      this.fingers.push(finger);
      this.head.add(turn);
    }
    this.swing.position.y = RAIL - 0.4;
    this.swing.add(this.head);
    this.trolley.add(this.swing);
    this.group.add(this.trolley);
  }

  /** The sign, the prize labels and the lever labels share one picture. */
  private addWords(face: string) {
    const sheet = (
      w: number,
      h: number,
      draw: (ctx: CanvasRenderingContext2D) => void,
      at: [number, number, number],
      width: number,
    ) => {
      const map = printed(w, h, (ctx) => {
        ctx.fillStyle = INK;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        draw(ctx);
      });
      const mesh = new Mesh(
        new PlaneGeometry(width, (width * h) / w),
        new MeshStandardMaterial({ map, transparent: true, roughness: 0.7 }),
      );
      mesh.position.set(...at);
      this.group.add(mesh);
    };
    sheet(
      1400,
      200,
      (ctx) => {
        ctx.font = `800 168px ${face}`;
        ctx.fillText('Say anything', 700, 112);
      },
      [0, 10.4, 1.575],
      7.7,
    );
    for (const [id, text] of labels)
      sheet(
        620,
        130,
        (ctx) => {
          ctx.font = `750 92px ${face}`;
          ctx.fillText(text, 310, 74, 610);
        },
        [spots[id], 3.2, 2.362],
        1.84,
      );
    guards.forEach((id, i) =>
      sheet(
        480,
        130,
        (ctx) => {
          ctx.font = `700 86px ${face}`;
          ctx.fillText(guardNotes[id].name, 240, 72, 460);
        },
        [leverX(i), 1.02, 2.29],
        1.26,
      ),
    );
  }
}
