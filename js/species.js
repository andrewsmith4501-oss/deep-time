// Species data. Shapes are chains of [x, y, z, vertical radius, side radius, bone?] in metres; +x is forward, +z is the animal's right.
import { extend } from './species2.js';
const hind = (z, s, toes) => ({ mirror: 1, parent: 'pelvis', k: .16, s: s.map((q, i) => [q[0], q[1], z[Math.min(i, z.length - 1)], q[2], q[3], q[4]]), toes });
export const SPECIES = {
  rex: {
    name: 'Tyrannosaurus rex', short: 'T. rex', diet: 'meat', gait: 'biped', len: 12.4, hip: 3.3, mass: 8000, voice: 'rex',
    blurb: 'Apex predator. Crushing bite, a roar that scatters herds, and an appetite to match.',
    stat: { hp: 1000, bite: 190, walk: 3.0, run: 10.5, stam: 90, cd: 1.15, hunger: 1.15 }, bars: [5, 5, 3], ability: 'Roar',
    fine: .042, step: .095, k: .22,
    col: { back: [.105, .070, .045], base: [.235, .155, .095], belly: [.46, .37, .26], mark: [.045, .030, .024], accent: [.27, .105, .055], pat: 0, freq: .95, amt: .75, scale: .85 }, eye: [.95, .52, .08], slit: 1,
    front: [[0, 3.38, 0, .98, .66, 'pelvis'], [.9, 3.20, 0, 1.22, .94, 'spine1'], [1.8, 3.24, 0, 1.24, 1.02, 'chest'], [2.52, 3.56, 0, 1.04, .82], [3.00, 3.98, 0, .84, .62, 'neck1'], [3.36, 4.40, 0, .70, .54, 'neck2'], [3.74, 4.68, 0, .56, .49]],
    tail: [[0, 3.38, 0, .98, .66], [-1, 3.38, 0, .86, .59, 'tail1'], [-2.1, 3.34, 0, .68, .48, 'tail2'], [-3.2, 3.30, 0, .51, .36, 'tail3'], [-4.4, 3.28, 0, .35, .25, 'tail4'], [-5.6, 3.3, 0, .20, .15, 'tail5'], [-7, 3.42, 0, .05, .045]],
    head: [3.74, 4.66], skull: [[3.74, 4.74, 0, .36, .40], [4.05, 4.84, 0, .42, .47], [4.40, 4.85, 0, .375, .335], [4.78, 4.785, 0, .305, .235], [5.10, 4.70, 0, .255, .205], [5.28, 4.635, 0, .19, .165]],
    jaw: [[3.92, 4.38, 0, .22, .33], [4.35, 4.12, 0, .195, .235], [4.78, 3.95, 0, .145, .165], [5.10, 3.86, 0, .115, .125]], jawJoint: [3.86, 4.50], open: .40,
    extra: [{ e: [4.30, 5.10, .20], r: [.22, .085, .085], rot: -.12, bone: 'head', k: .06, accent: .3 }, { e: [4.72, 5.045, 0], r: [.34, .055, .070], rot: -.24, bone: 'head', k: .06, accent: .25 }, { e: [4.00, 4.60, .30], r: [.28, .30, .15], bone: 'head', k: .2 }, { e: [.15, 2.95, .44], r: [.74, .88, .32], bone: 'pelvis', k: .28 }],
    dents: [{ e: [4.62, 4.86, .355], r: [.17, .11, .10], k: .05 }, { e: [5.24, 4.77, .13], r: [.05, .035, .05], k: .02 }],
    hind: hind([.46, .54, .56, .52, .48, .46], [[.02, 3.15, .72, .40, 'hThigh'], [.32, 2.52, .62, .36], [.64, 1.95, .33, .25, 'hShin'], [.38, 1.55, .32, .23], [-.16, 1.02, .175, .145, 'hMeta'], [.10, .22, .15, .15, 'hToe']], 'bird'), toe: [.80, .15, .09],
    arm: { mirror: 1, parent: 'chest', k: .1, s: [[2.42, 3.02, .44, .19, .13, 'aUp'], [2.30, 2.62, .52, .11, .09, 'aFo'], [2.58, 2.46, .52, .07, .06, 'aHa'], [2.72, 2.36, .52, .05, .045]] },
    eyeAt: [4.27, 4.93, .285, .068], teeth: { n: 11, len: .16, w: .040 }, claws: .17, ridge: { n: 44, h: .045 }, headK: 1.2, legK: 1.14, graze: { pelvis: .75, neck: .42, head: .1 },
  },
  raptor: {
    name: 'Dakotaraptor', short: 'Raptor', diet: 'meat', gait: 'biped', len: 5.5, hip: 1.6, mass: 300, voice: 'raptor', feather: 1, pack: 2,
    blurb: 'Fast and feathered. Leap onto prey and hunt with two packmates at your side.',
    stat: { hp: 330, bite: 52, walk: 2.4, run: 14.5, stam: 120, cd: .55, hunger: .95 }, bars: [2, 2, 5], ability: 'Pounce',
    fine: .019, step: .042, k: .08,
    col: { back: [.060, .040, .030], base: [.200, .110, .055], belly: [.50, .42, .32], mark: [.035, .028, .030], accent: [.05, .16, .24], pat: 0, freq: 2.6, amt: .7, scale: 1.8 }, eye: [.95, .75, .12], slit: 1,
    front: [[0, 1.62, 0, .30, .20, 'pelvis'], [.35, 1.61, 0, .335, .235, 'spine1'], [.72, 1.67, 0, .33, .235, 'chest'], [1.02, 1.80, 0, .25, .175], [1.2, 1.97, 0, .175, .125, 'neck1'], [1.36, 2.19, 0, .14, .105, 'neck2'], [1.52, 2.38, 0, .125, .10]],
    tail: [[0, 1.62, 0, .30, .20], [-.4, 1.62, 0, .20, .14, 'tail1'], [-.95, 1.63, 0, .12, .095, 'tail2'], [-1.6, 1.66, 0, .078, .066, 'tail3'], [-2.3, 1.71, 0, .05, .045, 'tail4'], [-3.1, 1.78, 0, .02, .02]],
    head: [1.53, 2.40], skull: [[1.52, 2.43, 0, .115, .10], [1.66, 2.47, 0, .118, .105], [1.84, 2.45, 0, .086, .066], [2.03, 2.41, 0, .062, .046], [2.16, 2.385, 0, .042, .034]],
    jaw: [[1.60, 2.345, 0, .050, .075], [1.82, 2.245, 0, .042, .050], [2.09, 2.155, 0, .030, .032]], jawJoint: [1.58, 2.38], open: .36,
    extra: [{ e: [1.76, 2.535, .058], r: [.075, .026, .024], rot: -.15, bone: 'head', k: .02 }, { e: [.05, 1.48, .12], r: [.22, .24, .09], bone: 'pelvis', k: .09 }], dents: [{ e: [1.93, 2.45, .075], r: [.06, .03, .03], k: .02 }, { e: [2.12, 2.41, .03], r: [.018, .012, .018], k: .008 }],
    hind: hind([.15, .18, .19, .18, .16, .15], [[.02, 1.52, .24, .12, 'hThigh'], [.15, 1.24, .18, .105], [.30, .97, .10, .075, 'hShin'], [.16, .73, .085, .062], [-.06, .46, .05, .045, 'hMeta'], [.03, .09, .042, .042, 'hToe']], 'raptor'), toe: [.30, .042, .024],
    arm: { mirror: 1, parent: 'chest', k: .05, s: [[.92, 1.56, .18, .085, .06, 'aUp'], [.68, 1.33, .26, .05, .045, 'aFo'], [1.0, 1.24, .29, .036, .034, 'aHa'], [1.2, 1.13, .29, .025, .025]] }, wing: 1,
    eyeAt: [1.725, 2.49, .080, .027], teeth: { n: 12, len: .035, w: .009 }, claws: .07, graze: { pelvis: .7, neck: .6, head: .0 },
  },
  trike: {
    name: 'Triceratops', short: 'Triceratops', diet: 'plants', gait: 'quad', len: 8.6, hip: 2.4, mass: 7000, voice: 'trike',
    blurb: 'A living battering ram. Charge with metre-long horns and shelter in a herd.',
    stat: { hp: 1050, bite: 135, walk: 2.4, run: 9.2, stam: 85, cd: 1.1, hunger: 1 }, bars: [5, 4, 2], ability: 'Charge',
    fine: .046, step: .095, k: .22,
    col: { back: [.105, .100, .070], base: [.225, .195, .135], belly: [.42, .37, .28], mark: [.065, .055, .042], accent: [.46, .15, .055], pat: 1, freq: 1.0, amt: .55, scale: .85 }, eye: [.45, .24, .08], slit: 0,
    front: [[0, 2.35, 0, .95, .76, 'pelvis'], [.9, 2.36, 0, 1.06, 1.0, 'spine1'], [1.7, 2.22, 0, 1.05, 1.0], [2.2, 2.12, 0, .95, .86, 'chest'], [2.8, 2.05, 0, .72, .60], [3.1, 2.05, 0, .60, .50, 'neck1'], [3.5, 2.08, 0, .50, .46]],
    tail: [[0, 2.35, 0, .95, .76], [-.9, 2.2, 0, .62, .48, 'tail1'], [-1.7, 1.96, 0, .40, .32, 'tail2'], [-2.4, 1.70, 0, .24, .20, 'tail3'], [-3.3, 1.48, 0, .06, .06]],
    head: [3.45, 2.08], skull: [[3.5, 2.12, 0, .50, .48], [4.0, 2.0, 0, .49, .42], [4.5, 1.78, 0, .37, .27], [4.9, 1.58, 0, .25, .14], [5.14, 1.40, 0, .13, .065]],
    jaw: [[3.85, 1.60, 0, .20, .30], [4.3, 1.40, 0, .17, .20], [4.85, 1.22, 0, .10, .085]], jawJoint: [3.8, 1.72], open: .24,
    extra: [{ e: [3.28, 2.92, 0], r: [.13, .98, 1.06], rot: .52, bone: 'head', k: .16, accent: 1 }, { e: [4.05, 2.32, .28], r: [.22, .16, .16], bone: 'head', k: .1 }, { e: [3.85, 1.82, .48], r: [.16, .13, .17], bone: 'head', k: .08 }, { e: [.1, 2.0, .55], r: [.68, .72, .3], bone: 'pelvis', k: .25 }, { e: [2.2, 1.9, .55], r: [.5, .62, .3], bone: 'chest', k: .25 }, { c: [[4.92, 1.56, 0, .19, .10], [5.14, 1.38, 0, .12, .055], [5.21, 1.18, 0, .035, .022]], bone: 'head', k: .06 }], dents: [{ e: [4.72, 1.72, .22], r: [.12, .09, .07], k: .04 }],
    hind: hind([.55, .64, .66, .64, .62, .62], [[0, 2.15, .60, .36, 'hThigh'], [.22, 1.62, .46, .32], [.36, 1.25, .29, .24, 'hShin'], [.16, .85, .24, .21], [0, .52, .19, .185, 'hMeta'], [.08, .20, .23, .23, 'hToe']], 'pad'), toe: [.40, .16, .16],
    fore: { mirror: 1, parent: 'chest', k: .16, s: [[2.3, 1.85, .60, .46, .30, 'fThigh'], [2.18, 1.42, .72, .32, .25], [2.08, 1.15, .76, .24, .20, 'fShin'], [2.20, .78, .72, .19, .175], [2.32, .46, .68, .165, .16, 'fMeta'], [2.38, .17, .68, .19, .20, 'fToe']], toes: 'pad' }, ftoe: [.24, .15, .15],
    eyeAt: [4.13, 2.13, .405, .056], horns: [[[4.02, 2.42, .26, .125], [4.40, 2.72, .33, .10], [4.75, 2.98, .39, .065], [5.05, 3.12, .41, .012]], [[4.72, 1.98, 0, .13], [4.82, 2.16, 0, .085], [4.93, 2.36, 0, .012]]], frill: 1, beak: 1, claws: .0, graze: { pelvis: .06, neck: .5, head: .55 },
  },
  anky: {
    name: 'Ankylosaurus', short: 'Ankylosaurus', diet: 'plants', gait: 'quad', len: 8, hip: 1.5, mass: 6000, voice: 'anky',
    blurb: 'Armoured and unhurried. A bone club on the tail breaks the legs of anything that tries.',
    stat: { hp: 1300, bite: 210, walk: 1.9, run: 6.6, stam: 75, cd: 1.5, hunger: .85 }, bars: [5, 5, 1], ability: 'Brace',
    fine: .040, step: .085, k: .2,
    col: { back: [.120, .085, .055], base: [.240, .175, .110], belly: [.43, .36, .26], mark: [.070, .050, .036], accent: [.33, .22, .11], pat: 1, freq: 1.5, amt: .6, scale: .95 }, eye: [.35, .2, .08], slit: 0,
    front: [[0, 1.45, 0, .60, .98, 'pelvis'], [.8, 1.40, 0, .68, 1.14, 'spine1'], [1.6, 1.32, 0, .64, 1.06], [2.1, 1.22, 0, .54, .80, 'chest'], [2.6, 1.17, 0, .37, .44, 'neck1'], [3.0, 1.17, 0, .30, .35]],
    tail: [[0, 1.45, 0, .60, .98], [-.8, 1.36, 0, .42, .62, 'tail1'], [-1.5, 1.22, 0, .27, .35, 'tail2'], [-2.2, 1.12, 0, .18, .20, 'tail3'], [-2.9, 1.07, 0, .14, .15, 'tail4'], [-3.5, 1.06, 0, .12, .13, 'tail5'], [-4.05, 1.06, 0, .11, .12]],
    head: [2.95, 1.17], skull: [[3.0, 1.18, 0, .28, .37], [3.35, 1.13, 0, .265, .37], [3.68, 1.01, 0, .20, .25], [3.9, .93, 0, .11, .15]],
    jaw: [[3.15, .92, 0, .11, .26], [3.5, .82, 0, .09, .20], [3.82, .76, 0, .055, .12]], jawJoint: [3.1, .98], open: .2,
    extra: [{ e: [-4.05, 1.07, .20], r: [.44, .19, .30], bone: 'tail5', k: .06, accent: .6 }, { e: [-4.42, 1.07, 0], r: [.20, .16, .22], bone: 'tail5', k: .06, accent: .6 }, { e: [.1, 1.2, .72], r: [.5, .45, .3], bone: 'pelvis', k: .2 }], dents: [{ e: [3.84, 1.0, .10], r: [.05, .04, .04], k: .02 }],
    hind: hind([.66, .72, .74, .72, .70, .70], [[0, 1.25, .42, .32, 'hThigh'], [.16, .95, .34, .27], [.24, .74, .24, .21, 'hShin'], [.10, .54, .19, .18], [0, .36, .16, .16, 'hMeta'], [.05, .15, .18, .19, 'hToe']], 'pad'), toe: [.28, .12, .13],
    fore: { mirror: 1, parent: 'chest', k: .14, s: [[2.05, 1.12, .66, .30, .24, 'fThigh'], [1.98, .85, .74, .23, .2], [1.94, .68, .76, .18, .17, 'fShin'], [2.0, .48, .73, .15, .15], [2.06, .32, .70, .14, .14, 'fMeta'], [2.1, .13, .70, .15, .17, 'fToe']], toes: 'pad' }, ftoe: [.2, .12, .13],
    eyeAt: [3.45, 1.19, .325, .042], armor: 1, beak: 1, horns: [[[3.12, 1.32, .30, .10], [2.98, 1.42, .44, .07], [2.86, 1.48, .54, .01]], [[3.2, .98, .32, .09], [3.1, .88, .46, .06], [3.05, .80, .54, .01]]], graze: { pelvis: .04, neck: .4, head: .5 },
  },
  alamo: {
    name: 'Alamosaurus', short: 'Alamosaurus', diet: 'plants', gait: 'quad', len: 26, hip: 4.6, mass: 35000, voice: 'alamo',
    blurb: 'Twenty-six metres of titanosaur. Strip the treetops, and let your footfalls do the talking.',
    stat: { hp: 3200, bite: 330, walk: 2.8, run: 6.8, stam: 100, cd: 2.0, hunger: 1.35 }, bars: [5, 5, 1], ability: 'Stomp',
    fine: .062, step: .19, k: .42,
    col: { back: [.115, .110, .100], base: [.215, .200, .175], belly: [.40, .37, .31], mark: [.075, .072, .068], accent: [.30, .20, .13], pat: 1, freq: .42, amt: .5, scale: .55 }, eye: [.4, .25, .1], slit: 0,
    front: [[0, 4.6, 0, 1.5, 1.15, 'pelvis'], [1.8, 4.6, 0, 1.78, 1.52, 'spine1'], [3.4, 4.72, 0, 1.72, 1.5], [4.6, 4.95, 0, 1.4, 1.15, 'chest'], [5.4, 5.35, 0, 1.02, .80], [6.1, 5.85, 0, .80, .62, 'neck1'], [7.6, 7.1, 0, .60, .47, 'neck2'], [9.0, 8.55, 0, .47, .38, 'neck3'], [10.1, 9.95, 0, .38, .32, 'neck4'], [10.9, 10.9, 0, .32, .28]],
    tail: [[0, 4.6, 0, 1.5, 1.15], [-1.6, 4.42, 0, 1.0, .8, 'tail1'], [-3.4, 4.02, 0, .65, .52, 'tail2'], [-5.4, 3.6, 0, .40, .34, 'tail3'], [-7.6, 3.2, 0, .24, .20, 'tail4'], [-10, 2.9, 0, .13, .12, 'tail5'], [-13, 2.8, 0, .035, .035]],
    head: [10.86, 10.88], skull: [[10.88, 10.95, 0, .33, .30], [11.35, 10.92, 0, .35, .31], [11.9, 10.70, 0, .23, .22], [12.25, 10.58, 0, .14, .17]],
    jaw: [[11.12, 10.58, 0, .13, .23], [11.6, 10.32, 0, .115, .18], [12.15, 10.14, 0, .08, .14]], jawJoint: [11.05, 10.7], open: .28,
    extra: [{ e: [11.55, 11.12, 0], r: [.22, .10, .13], rot: -.3, bone: 'head', k: .1 }, { e: [.2, 4.0, .85], r: [1.1, 1.2, .45], bone: 'pelvis', k: .45 }, { e: [4.6, 4.5, .85], r: [.9, 1.1, .45], bone: 'chest', k: .45 }], dents: [{ e: [11.62, 11.06, .17], r: [.1, .07, .06], k: .04 }],
    hind: hind([.88, .98, 1.0, .98, .96, .95], [[0, 4.2, 1.0, .62, 'hThigh'], [.24, 3.1, .74, .54], [.40, 2.4, .48, .42, 'hShin'], [.26, 1.6, .38, .35], [.05, .86, .33, .32, 'hMeta'], [.12, .33, .40, .41, 'hToe']], 'pad'), toe: [.5, .28, .33],
    fore: { mirror: 1, parent: 'chest', k: .34, s: [[4.6, 4.35, .95, .78, .52, 'fThigh'], [4.52, 3.2, 1.04, .52, .42], [4.48, 2.5, 1.06, .41, .36, 'fShin'], [4.58, 1.6, 1.03, .31, .30], [4.64, .90, 1.0, .29, .28, 'fMeta'], [4.68, .30, 1.0, .33, .35, 'fToe']], toes: 'pad' }, ftoe: [.22, .24, .30],
    eyeAt: [11.42, 11.0, .285, .058], ridge: { n: 90, h: .08 }, headK: 1.15, claws: .0, graze: { pelvis: .0, neck: .95, head: .3 },
  },
  para: {
    name: 'Parasaurolophus', short: 'Parasaurolophus', diet: 'plants', gait: 'quad', len: 9.8, hip: 2.6, mass: 2800, voice: 'para',
    blurb: 'Swift grazer with a resonating crest. Its call rallies the herd and carries for miles.',
    stat: { hp: 560, bite: 60, walk: 2.6, run: 12.2, stam: 130, cd: .9, hunger: .9 }, bars: [3, 1, 4], ability: 'Rally call',
    fine: .034, step: .078, k: .18,
    col: { back: [.075, .095, .070], base: [.195, .195, .130], belly: [.50, .45, .33], mark: [.040, .055, .050], accent: [.52, .13, .04], pat: 0, freq: 1.7, amt: .65, scale: 1.25 }, eye: [.5, .28, .08], slit: 0,
    front: [[0, 2.55, 0, .72, .48, 'pelvis'], [.8, 2.55, 0, .82, .68, 'spine1'], [1.6, 2.46, 0, .80, .66], [2.2, 2.42, 0, .65, .50, 'chest'], [2.7, 2.57, 0, .46, .34], [3.05, 2.82, 0, .35, .25, 'neck1'], [3.38, 3.15, 0, .28, .20, 'neck2'], [3.65, 3.45, 0, .25, .19]],
    tail: [[0, 2.55, 0, .72, .48], [-.8, 2.5, 0, .60, .36, 'tail1'], [-1.8, 2.42, 0, .46, .23, 'tail2'], [-2.9, 2.32, 0, .33, .15, 'tail3'], [-4, 2.22, 0, .20, .10, 'tail4'], [-5.4, 2.15, 0, .05, .04]],
    head: [3.62, 3.44], skull: [[3.62, 3.50, 0, .255, .215], [4.0, 3.52, 0, .24, .20], [4.4, 3.38, 0, .17, .14], [4.72, 3.24, 0, .10, .15], [4.92, 3.16, 0, .055, .15]],
    jaw: [[3.78, 3.19, 0, .10, .16], [4.2, 3.0, 0, .09, .12], [4.76, 2.85, 0, .045, .125]], jawJoint: [3.74, 3.27], open: .24,
    extra: [{ c: [[4.2, 3.60, 0, .10, .08], [3.65, 3.90, 0, .135, .095], [3.0, 4.16, 0, .125, .085], [2.5, 4.24, 0, .08, .06]], bone: 'head', k: .07, accent: 1 }, { e: [.1, 2.25, .32], r: [.52, .62, .22], bone: 'pelvis', k: .2 }], dents: [{ e: [4.55, 3.36, .11], r: [.10, .035, .04], k: .02 }],
    hind: hind([.36, .42, .44, .42, .40, .40], [[0, 2.4, .52, .29, 'hThigh'], [.24, 1.86, .41, .25], [.44, 1.45, .23, .17, 'hShin'], [.23, 1.1, .20, .145], [-.10, .72, .115, .105, 'hMeta'], [.06, .19, .13, .14, 'hToe']], 'pad'), toe: [.42, .09, .11],
    fore: { mirror: 1, parent: 'chest', k: .1, s: [[2.2, 2.0, .36, .28, .16, 'fThigh'], [2.08, 1.62, .42, .17, .12], [2.0, 1.35, .44, .125, .10, 'fShin'], [2.12, .95, .42, .095, .085], [2.22, .60, .40, .075, .07, 'fMeta'], [2.28, .14, .40, .08, .09, 'fToe']], toes: 'pad' }, ftoe: [.16, .07, .08],
    eyeAt: [4.02, 3.56, .185, .046], ridge: { n: 60, h: .045 }, claws: 0, graze: { pelvis: .06, neck: .75, head: .25 },
  },
  thes: {
    name: 'Thescelosaurus', short: 'Thescelosaurus', diet: 'plants', gait: 'biped', len: 3.6, hip: .95, mass: 200, voice: 'thes', hard: 1,
    blurb: 'Hard mode. You are lunch. Stay low, stay quick, and never stop listening.',
    stat: { hp: 120, bite: 16, walk: 2.0, run: 13.6, stam: 150, cd: .5, hunger: .7 }, bars: [1, 1, 5], ability: 'Dash',
    fine: .013, step: .029, k: .06,
    col: { back: [.075, .062, .035], base: [.200, .160, .080], belly: [.52, .47, .36], mark: [.040, .034, .022], accent: [.10, .22, .16], pat: 2, freq: 4.2, amt: .75, scale: 3.4 }, eye: [.5, .3, .1], slit: 0,
    front: [[0, .95, 0, .21, .16, 'pelvis'], [.26, .94, 0, .24, .20, 'spine1'], [.55, .97, 0, .22, .18, 'chest'], [.75, 1.05, 0, .155, .12], [.87, 1.14, 0, .11, .085, 'neck1'], [.97, 1.25, 0, .09, .072, 'neck2'], [1.05, 1.33, 0, .083, .070]],
    tail: [[0, .95, 0, .21, .16], [-.25, .95, 0, .17, .13, 'tail1'], [-.7, .95, 0, .11, .09, 'tail2'], [-1.2, .97, 0, .066, .056, 'tail3'], [-1.7, .99, 0, .036, .034, 'tail4'], [-2.2, 1.02, 0, .012, .012]],
    head: [1.04, 1.32], skull: [[1.04, 1.34, 0, .085, .076], [1.17, 1.35, 0, .080, .072], [1.31, 1.31, 0, .052, .046], [1.40, 1.275, 0, .030, .030]],
    jaw: [[1.10, 1.24, 0, .034, .055], [1.23, 1.185, 0, .028, .040], [1.36, 1.145, 0, .015, .022]], jawJoint: [1.08, 1.27], open: .24,
    extra: [{ e: [.03, .85, .10], r: [.16, .18, .07], bone: 'pelvis', k: .06 }], dents: [],
    hind: hind([.11, .135, .14, .13, .12, .12], [[0, .88, .16, .09, 'hThigh'], [.09, .71, .125, .08], [.18, .54, .07, .054, 'hShin'], [.09, .41, .058, .043], [-.05, .245, .034, .030, 'hMeta'], [.02, .06, .032, .032, 'hToe']], 'bird'), toe: [.17, .028, .016],
    arm: { mirror: 1, parent: 'chest', k: .04, s: [[.62, .86, .13, .05, .04, 'aUp'], [.55, .70, .17, .032, .028, 'aFo'], [.67, .62, .17, .022, .02, 'aHa'], [.75, .57, .17, .016, .016]] },
    eyeAt: [1.20, 1.372, .062, .021], claws: .03, beak: 1, graze: { pelvis: .7, neck: .5, head: .15 },
  },
  quetz: {
    name: 'Quetzalcoatlus', short: 'Quetzalcoatlus', diet: 'meat', gait: 'fly', len: 5.4, hip: 2.05, mass: 250, voice: 'quetz', feather: .8,
    blurb: 'A ten-metre wingspan. Ride thermals over the whole valley and snatch fish from the shallows.',
    stat: { hp: 260, bite: 55, walk: 2.0, run: 6.5, stam: 140, cd: .7, hunger: .85 }, bars: [2, 2, 5], ability: 'Take off',
    fine: .024, step: .050, k: .07,
    col: { back: [.080, .062, .052], base: [.42, .36, .29], belly: [.62, .58, .50], mark: [.060, .048, .044], accent: [.62, .16, .05], pat: 1, freq: 2.0, amt: .5, scale: 1.4 }, eye: [.95, .6, .1], slit: 0,
    front: [[0, 2.10, 0, .20, .17, 'pelvis'], [.55, 2.16, 0, .30, .26, 'chest'], [.85, 2.27, 0, .25, .20], [1.05, 2.43, 0, .165, .125, 'neck1'], [1.7, 2.95, 0, .125, .098, 'neck2'], [2.3, 3.45, 0, .115, .092, 'neck3'], [2.76, 3.80, 0, .13, .10]],
    tail: [[0, 2.1, 0, .20, .17], [-.25, 2.08, 0, .09, .075, 'tail1'], [-.5, 2.05, 0, .02, .02]],
    head: [2.72, 3.78], skull: [[2.75, 3.82, 0, .15, .118], [3.05, 3.83, 0, .135, .10], [3.5, 3.74, 0, .088, .058], [4.2, 3.58, 0, .046, .032], [4.86, 3.42, 0, .014, .014]],
    jaw: [[2.92, 3.64, 0, .055, .075], [3.5, 3.44, 0, .044, .042], [4.65, 3.12, 0, .013, .013]], jawJoint: [2.88, 3.7], open: .16,
    extra: [{ e: [3.05, 4.04, 0], r: [.30, .14, .028], rot: -.25, bone: 'head', k: .04, accent: 1 }], dents: [], bill: 3.25,
    hind: hind([.14, .18, .19, .18, .17, .17], [[-.02, 2.0, .12, .085, 'hThigh'], [.08, 1.62, .085, .065], [.16, 1.2, .055, .05, 'hShin'], [.08, .86, .048, .042], [-.05, .52, .034, .034, 'hMeta'], [.04, .08, .034, .045, 'hToe']], 'bird'), toe: [.26, .026, .016],
    arm: { mirror: 1, parent: 'chest', k: .07, s: [[.72, 2.26, .20, .13, .13, 'wUp'], [.60, 2.27, .95, .072, .072, 'wFo'], [1.0, 2.27, 2.2, .055, .055, 'wF1'], [.62, 2.27, 3.7, .034, .034, 'wF2'], [0, 2.27, 5.1, .010, .010]] },
    eyeAt: [3.02, 3.89, .088, .024], claws: 0, graze: { pelvis: .25, neck: .8, head: -.2 },
  },
};
extend(SPECIES);
/** abilities, wild numbers and cooldowns of the original eight: w weight, c group size, cap most alive at once */
const FIRST = { rex: ['roar', { w: .75, c: [1, 1], cap: 2 }], raptor: ['pounce', { w: .8, c: [2, 3], cap: 4 }], trike: ['charge', { w: 1.6, c: [2, 4], cap: 6, open: 1.5 }], anky: ['brace', { w: .8, c: [1, 1], cap: 2, swamp: 1.5, forest: 1.3 }], alamo: ['stomp', { w: .4, c: [1, 3], cap: 3, open: 1.6, swamp: 1.6 }], para: ['rally', { w: 2.4, c: [4, 7], cap: 8, open: 1.4 }], thes: ['dash', { w: 2.0, c: [2, 5], cap: 7, small: 1.5 }], quetz: ['fly', { w: .7, c: [1, 2], cap: 3 }] };
for (const k in FIRST) [SPECIES[k].abil, SPECIES[k].pop] = FIRST[k]; SPECIES.trike.ram = 1; SPECIES.anky.tailhit = 1;
export const COOLDOWN = { roar: 14, pounce: 3.5, charge: 9, brace: 11, stomp: 8, rally: 25, dash: 7, fly: 1, bite: 9, ram: 9, display: 16, whip: 8, butt: 6, sweep: 8 };
export const GROUPS = [['Hunters', ['rex', 'spino', 'allo', 'carno', 'yuty', 'raptor', 'dilo', 'ovi', 'compy']], ['Plant eaters', ['trike', 'styra', 'stego', 'anky', 'alamo', 'brachio', 'diplo', 'theri', 'igua', 'para', 'pachy', 'galli', 'thes']], ['Fliers', ['quetz', 'ptera']]];
export const PLAYABLE = GROUPS.flatMap(g => g[1]);

// scale heads and thicken legs where a species asks for it
for (const s of Object.values(SPECIES)) {
  if (s.headK) { const k = s.headK, [hx, hy] = s.head, S = q => { q[0] = hx + (q[0] - hx) * k; q[1] = hy + (q[1] - hy) * k; for (let i = 2; i < q.length; i++) if (typeof q[i] === 'number') q[i] *= k; }; s.skull.forEach(S); s.jaw.forEach(S); S(s.jawJoint); S(s.eyeAt); for (const e of [...s.extra, ...s.dents]) if (!e.bone || e.bone === 'head') { if (e.e) { S(e.e); e.r = e.r.map(v => v * k); } } if (s.teeth) { s.teeth.len *= k; s.teeth.w *= k; } }
  if (s.legK) s.hind.s.forEach((q, i) => { q[3] *= s.legK; q[4] *= s.legK; });
}

/** Lower jaws are fitted to the upper lip so a closed mouth is closed along its whole length. */
for (const s of Object.values(SPECIES)) {
  if (!s.teeth && s.gait !== 'fly') s.eyeAt[3] *= 1.30; if (s.teeth && s.hip > 2) s.eyeAt[3] = Math.max(s.eyeAt[3], s.hip * .0225); if (s.gait === 'fly') continue; const K = s.skull, J = s.jaw, [jx, jy] = s.jawJoint, a = K.at(-1), b = J.at(-1), C = Math.atan2(a[1] - a[3] * .8 - jy, a[0] - jx) - Math.atan2(b[1] + b[3] * .8 - jy, b[0] - jx) + .055, c = Math.cos(C), n = Math.sin(C);
  const under = x => { let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; const t = Math.max(0, Math.min(1, (x - K[i][0]) / (K[i + 1][0] - K[i][0]))); return K[i][1] + (K[i + 1][1] - K[i][1]) * t - (K[i][3] + (K[i + 1][3] - K[i][3]) * t) * .9; };
  const wide = x => { let i = 0; while (i < K.length - 2 && x > K[i + 1][0]) i++; const t = Math.max(0, Math.min(1, (x - K[i][0]) / (K[i + 1][0] - K[i][0]))); return [3, 4].map(v => K[i][v] + (K[i + 1][v] - K[i][v]) * t); };
  { const dx = b[0] - jx, dy = b[1] - jy, tip = dx * Math.cos(C) - dy * Math.sin(C) + b[3] * .6, lim = a[0] + a[3] * .45 - jx; if (tip > lim) for (const q of J) q[0] = jx + (q[0] - jx) * (1 - (tip - lim) / dx); }
  s.jaw = J.map((q, i) => { if (i === J.length - 1) return q; const dx = q[0] - jx, dy = q[1] - jy, x = jx + dx * c - dy * n, y = jy + dx * n + dy * c, P = !s.teeth, g = Math.min(under(x) + (P ? .55 * wide(x)[0] : 0) - (y + q[3] * .95), q[3] * 2.2); if (g <= 0) return q; const p = [...q]; if (P) p[4] = Math.max(q[4], Math.min(q[4] * 1.3, wide(x)[1] * .92)); p[1] += g * .5 * c; p[0] += g * .5 * n; p[3] += g * .5; return p; });
}
