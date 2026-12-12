import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AccessibilityInfo,
  Easing,
  Platform,
  Pressable,
  StyleProp,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import Svg, {
  ClipPath,
  Circle,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';

/**
 * Buffy, the Fitrova mascot: a shaded, jointed vector character.
 *
 * What makes it feel alive rather than like a looping video:
 *  - Volume: gradients, highlights, a glossy face screen, a soft ground shadow, and a contact
 *    shadow where the head meets the body. The body runs underneath the head so there is no seam.
 *  - Physics: poses are reached with springs (overshoot + settle). Head and hands lag behind the
 *    body (overlapping action). Idle motion is a blend of slow, non-repeating sine waves.
 *  - Floating hands travel along their own paths (to the chin, up in the air, hugging) instead of
 *    swinging like pendulums.
 *  - Faces blend: expressions cross-fade; eyes have glossy pupils that look around; brows, blush,
 *    tears and mouths all move smoothly between emotions.
 *  - It never bobs up and down.
 *
 * Emotions: idle, wave, happy, love, talking, thinking, celebrate, sad, surprised, determined,
 * sleepy, wink. Respects the OS "reduce motion" setting (shows a still pose of the emotion).
 */
export type MascotMood =
  | 'idle'
  | 'wave'
  | 'happy'
  | 'love'
  | 'talking'
  | 'thinking'
  | 'celebrate'
  | 'sad'
  | 'surprised'
  | 'determined'
  | 'push'
  | 'proud'
  | 'strain'
  | 'flex'
  | 'sleepy'
  | 'wink';

interface AnimatedMascotProps {
  size?: number;
  mood?: MascotMood;
  /** Tapping squishes the mascot and makes it fall in love for a moment; also calls this. */
  onPress?: () => void;
  /** Screen-reader description. Ignored when `decorative`. */
  label?: string;
  /** Hide from screen readers when the mascot adds no information. */
  decorative?: boolean;
  /** 0..1 stride. When given, the mascot's own two legs split from the torso and brace/stretch (back leg out, front leg planted). */
  stride?: Animated.Value;
  /** Don't draw the floating hands (a parent draws its own, e.g. fists wrapped around a bar). */
  hideHands?: boolean;
  /**
   * Physique, 0..1. Leave undefined for the normal mascot. As it rises the body broadens, arms appear and thicken,
   * a chest and six-pack show through, and the biceps grow (use mood 'flex' to show them off).
   */
  fitness?: number;
  /** Body colour. Defaults to the brand green. */
  tone?: 'green' | 'red';
  style?: StyleProp<ViewStyle>;
}

// Alternate body colour (e.g. a red 'startled' mascot): maps each green shade to a red one
const RED_TONE: Record<string, string> = {
  '#0B8F0B': '#9B1C1C',
  '#22E022': '#E83A3A',
  '#053005': '#300505',
  '#0FB20F': '#C62828',
  '#0B2A0B': '#2A0B0B',
  '#2FF02F': '#F04444',
  '#0FB80F': '#C62828',
  '#0A9E0A': '#A82222',
  '#1FD81F': '#E53935',
  '#10BC10': '#C62828',
  '#26EC26': '#EF4040',
  '#22E822': '#F04444',
  '#8BFF8B': '#FF9B9B',
  '#0B9A0B': '#A32020',
};

// ---- palette ----
const FACE_TOP = '#22223A';
const FACE_BOT = '#0B0B14';
const PINK = '#FF6B8B';
const BLUSH = '#FF7AA2';
const TEAR = '#7DD3FC';

// ---- artwork space (original image coords, cropped to the figure) ----
const OFFSET_X = 250;
const OFFSET_Y = 105;
const ART_W = 810;
const ART_H = 965;

const useNative = Platform.OS !== 'web';

type EyesKey = 'round' | 'wide' | 'sadLid' | 'angryLid' | 'halfLid' | 'arc' | 'heart' | 'wink';
type MouthKey = 'smile' | 'grin' | 'o' | 'frown' | 'flat' | 'smirk' | 'tiny';

interface Hand { x: number; y: number; r: number } // art units / degrees

interface Expr {
  eyes: EyesKey;
  mouth: MouthKey;
  browO: number;
  browLR: number;
  browRR: number;
  browLY: number;
  browRY: number;
  blush: number;
  tilt: number;
  drop: number;
  gx: number;
  gy: number;
  handL: Hand;
  handR: Hand;
  // idle-motion intensity: slow (calm) and fast (excited) components
  tiltS: number; tiltF: number;
  handS: number; handF: number;
  swayS: number; swayF: number;
  waveL: number; waveR: number; // fast hand waving
}

const H0: Hand = { x: 0, y: 0, r: 0 };
const base: Expr = {
  eyes: 'round', mouth: 'smile', browO: 0, browLR: 0, browRR: 0, browLY: 0, browRY: 0,
  blush: 0, tilt: 0, drop: 0, gx: 0, gy: 0, handL: H0, handR: H0,
  tiltS: 1.2, tiltF: 0, handS: 1, handF: 0, swayS: 0.25, swayF: 0, waveL: 0, waveR: 0,
};

const EXPR: Record<MascotMood, Expr> = {
  idle: { ...base },
  wave: { ...base, mouth: 'grin', blush: 0.5, handR: { x: 95, y: -170, r: -12 }, tiltF: 1.6, waveR: 1 },
  happy: {
    ...base, eyes: 'arc', mouth: 'grin', browO: 1, browLY: -10, browRY: -10, browLR: -6, browRR: 6, blush: 0.7,
    handL: { x: -22, y: -46, r: -12 }, handR: { x: 22, y: -46, r: 12 }, tiltF: 3.5, handF: 2.5, swayF: 0.8,
  },
  love: {
    ...base, eyes: 'heart', mouth: 'grin', browO: 1, browLY: -10, browRY: -10, browLR: -6, browRR: 6, blush: 0.9,
    handL: { x: 95, y: -30, r: 14 }, handR: { x: -95, y: -30, r: -14 }, tiltS: 2.6, swayS: 0.5,
  },
  talking: { ...base, handL: { x: -18, y: -34, r: -6 }, handR: { x: 18, y: -34, r: 6 }, tiltF: 2, handF: 2.2, swayF: 0.2 },
  thinking: {
    ...base, mouth: 'smirk', browO: 1, browLY: 2, browRY: -16, browLR: 6, browRR: -10, tilt: 7, gx: -0.8, gy: -0.8,
    handR: { x: -100, y: -78, r: -22 }, tiltS: 1.6,
  },
  celebrate: {
    ...base, eyes: 'arc', mouth: 'grin', browO: 1, browLY: -12, browRY: -12, browLR: -6, browRR: 6, blush: 0.8,
    handL: { x: -78, y: -200, r: -16 }, handR: { x: 78, y: -200, r: 16 }, tiltS: 0, tiltF: 5, handS: 0, handF: 4,
    swayS: 0, swayF: 1, waveL: 1, waveR: 1,
  },
  sad: {
    ...base, eyes: 'sadLid', mouth: 'frown', browO: 1, browLR: -18, browRR: 18, browLY: -2, browRY: -2, tilt: -5, drop: 1,
    gy: 0.7, handL: { x: 18, y: 14, r: 4 }, handR: { x: -18, y: 14, r: -4 }, tiltS: 0.8, handS: 0.4, swayS: 0.1,
  },
  surprised: {
    ...base, eyes: 'wide', mouth: 'o', browO: 1, browLY: -24, browRY: -24,
    handL: { x: -58, y: -58, r: -12 }, handR: { x: 58, y: -58, r: 12 }, tiltS: 0.4, tiltF: 0.8, handS: 0.4, handF: 0.8,
  },
  determined: {
    ...base, eyes: 'angryLid', mouth: 'flat', browO: 1, browLR: 20, browRR: -20, browLY: 4, browRY: 4, gy: -0.1,
    handL: { x: 34, y: -64, r: 6 }, handR: { x: -34, y: -64, r: -6 }, tiltS: 0.5, tiltF: 1.2, handS: 0.5,
  },
  // Happy and relaxed: grin, blush, hands resting low by its sides.
  proud: {
    ...base, eyes: 'arc', mouth: 'grin', browO: 1, browLY: -10, browRY: -10, browLR: -6, browRR: 6, blush: 0.8,
    handL: { x: -4, y: 12, r: 0 }, handR: { x: 4, y: 12, r: 0 }, tiltS: 1.6, tiltF: 0, handS: 0.5, swayS: 0.3,
  },
  // Holding something very heavy overhead: gritted teeth, squinting, hands trembling up high.
  strain: {
    ...base, eyes: 'angryLid', mouth: 'frown', browO: 1, browLR: 22, browRR: -22, browLY: 6, browRY: 6, gy: -0.4, tilt: -4,
    handL: { x: -130, y: -780, r: 0 }, handR: { x: 130, y: -780, r: 0 }, tiltS: 0.5, tiltF: 2.4, handS: 0.3, handF: 2.4,
    swayS: 0.1, swayF: 1.2,
  },
  // Showing off the muscles: grin, brows up, both fists raised in a double-biceps flex.
  flex: {
    ...base, eyes: 'round', mouth: 'grin', browO: 1, browLR: 12, browRR: -12, browLY: 2, browRY: 2, blush: 0.3,
    handL: { x: -90, y: -215, r: 0 }, handR: { x: 90, y: -215, r: 0 }, tiltS: 0.5, tiltF: 0.6, handS: 0.15, handF: 0.3,
    swayS: 0.15, swayF: 0.2,
  },
  // Both arms stretched out to the right, shoving something with all its might.
  push: {
    ...base, eyes: 'angryLid', mouth: 'flat', browO: 1, browLR: 20, browRR: -20, browLY: 4, browRY: 4, gx: 0.7, gy: 0.5,
    tilt: 6, drop: 0.4,
    handL: { x: 700, y: -400, r: -150 }, handR: { x: 560, y: -450, r: -160 }, tiltS: 0.3, tiltF: 1.2, handS: 0.2, handF: 1.4,
    swayS: 0.1, swayF: 0.6,
  },
  sleepy: {
    ...base, eyes: 'halfLid', mouth: 'tiny', blush: 0.3, tilt: -6, drop: 0.5,
    handL: { x: 0, y: 8, r: 0 }, handR: { x: 0, y: 8, r: 0 }, tiltS: 3, handS: 0.4,
  },
  wink: {
    ...base, eyes: 'wink', mouth: 'grin', browO: 1, browLY: -12, browRY: 2, blush: 0.7,
    handR: { x: 70, y: -125, r: -10 }, tiltS: 1.5, tiltF: 1,
  },
};

const L_EYE = 508;
const R_EYE = 803;
const EYE_Y = 532;
const mirrorX = (x: number) => 1311 - x;

// Smooth periodic wave from a 0..1 linear driver (seamless loop)
const SAMPLES = 20;
const sinWave = (driver: Animated.Value, phase: number) =>
  driver.interpolate({
    inputRange: Array.from({ length: SAMPLES + 1 }, (_, i) => i / SAMPLES),
    outputRange: Array.from({ length: SAMPLES + 1 }, (_, i) => Math.sin(2 * Math.PI * (i / SAMPLES + phase))),
  });

export const AnimatedMascot: React.FC<AnimatedMascotProps> = ({
  size = 160,
  mood = 'idle',
  onPress,
  label = 'Buffy',
  decorative = false,
  stride,
  hideHands = false,
  fitness,
  tone = 'green',
  style,
}) => {
  const C = (hex: string) => (tone === 'red' ? RED_TONE[hex] ?? hex : hex);
  const k = size / ART_W; // art units -> px
  const width = size;
  const height = ART_H * k;
  const cx = width / 2;
  const cy = height / 2;
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');

  // Rotate/scale a full-size layer around an art-space point.
  const pivot = (artX: number, artY: number, ...ops: any[]) => {
    const dx = artX * k - cx;
    const dy = artY * k - cy;
    return [{ translateX: dx }, { translateY: dy }, ...ops, { translateX: -dx }, { translateY: -dy }];
  };

  // ---- reduce motion ----
  const [reduceMotion, setReduceMotion] = useState(false);
  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => mounted && setReduceMotion(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', setReduceMotion);
    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  // A tap briefly overrides the mood with "love"
  const [flash, setFlash] = useState<MascotMood | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (flashTimer.current) clearTimeout(flashTimer.current); }, []);
  const active: MascotMood = flash || mood;
  const E = EXPR[active];

  // ---- animated values ----
  const v = useRef({
    // continuous drivers (0..1 linear loops) for organic idle motion
    s1: new Animated.Value(0), s2: new Animated.Value(0), f1: new Animated.Value(0), f2: new Animated.Value(0),
    // pose (springs)
    tilt: new Animated.Value(0), drop: new Animated.Value(0),
    lx: new Animated.Value(0), ly: new Animated.Value(0), lr: new Animated.Value(0),
    rx: new Animated.Value(0), ry: new Animated.Value(0), rr: new Animated.Value(0),
    // idle intensity (springs)
    tiltS: new Animated.Value(1), tiltF: new Animated.Value(0),
    handS: new Animated.Value(1), handF: new Animated.Value(0),
    swayS: new Animated.Value(0.25), swayF: new Animated.Value(0),
    waveL: new Animated.Value(0), waveR: new Animated.Value(0),
    // face
    browO: new Animated.Value(0), browLY: new Animated.Value(0), browRY: new Animated.Value(0),
    browLR: new Animated.Value(0), browRR: new Animated.Value(0), blush: new Animated.Value(0),
    gx: new Animated.Value(0), gy: new Animated.Value(0), blink: new Animated.Value(0), mouth: new Animated.Value(0),
    fade: new Animated.Value(1), tear: new Animated.Value(0), pulse: new Animated.Value(0),
    squish: new Animated.Value(0), pop: new Animated.Value(0),
  }).current;

  const ease = Easing.inOut(Easing.sin);
  const to = (val: Animated.Value, toValue: number, duration = 260) =>
    Animated.timing(val, { toValue, duration, easing: ease, useNativeDriver: useNative });
  const springTo = (val: Animated.Value, toValue: number, friction = 6, tension = 70) =>
    Animated.spring(val, { toValue, friction, tension, useNativeDriver: useNative });

  // ---- cross-fade between facial expressions ----
  const faceKey = `${E.eyes}|${E.mouth}`;
  const [face, setFace] = useState({ cur: faceKey, prev: faceKey });
  useEffect(() => {
    if (faceKey === face.cur) return;
    if (reduceMotion) {
      setFace({ cur: faceKey, prev: faceKey });
      return;
    }
    setFace({ cur: faceKey, prev: face.cur });
    v.fade.setValue(0);
    Animated.timing(v.fade, { toValue: 1, duration: 200, easing: ease, useNativeDriver: useNative }).start(({ finished }) => {
      if (finished) setFace((f) => ({ cur: f.cur, prev: f.cur }));
    });
  }, [faceKey, reduceMotion]);

  // 1) Settle into the pose: springs give overshoot and a natural, lagging follow-through
  useEffect(() => {
    // 'proud' is the 'hands down' finish: snappy, no lag, so the hands drop straight away
    const quick = active === 'proud';
    const fr = quick ? 11 : 5;
    const tn = quick ? 190 : 60;
    const hand = (x: Animated.Value, y: Animated.Value, r: Animated.Value, h: Hand, delay: number) =>
      Animated.sequence([
        Animated.delay(quick ? 0 : delay),
        Animated.parallel([springTo(x, h.x, fr, tn), springTo(y, h.y, fr, tn), springTo(r, h.r, fr, tn)]),
      ]);
    const intensity: [Animated.Value, number][] = [
      [v.tiltS, E.tiltS], [v.tiltF, E.tiltF], [v.handS, E.handS], [v.handF, E.handF],
      [v.swayS, E.swayS], [v.swayF, E.swayF], [v.waveL, E.waveL], [v.waveR, E.waveR],
    ];
    const faceVals: [Animated.Value, number][] = [
      [v.browO, E.browO], [v.browLY, E.browLY], [v.browRY, E.browRY], [v.browLR, E.browLR],
      [v.browRR, E.browRR], [v.blush, E.blush], [v.drop, E.drop], [v.gx, E.gx], [v.gy, E.gy],
    ];
    if (reduceMotion) {
      intensity.forEach(([val]) => val.setValue(0));
      faceVals.forEach(([val, t]) => val.setValue(t));
      v.tilt.setValue(E.tilt);
      v.lx.setValue(E.handL.x); v.ly.setValue(E.handL.y); v.lr.setValue(E.handL.r);
      v.rx.setValue(E.handR.x); v.ry.setValue(E.handR.y); v.rr.setValue(E.handR.r);
      return;
    }
    // quick blink hides the artwork swap; a soft "pop" accents the change of emotion
    Animated.sequence([to(v.blink, 1, 70), to(v.blink, 0, 120)]).start();
    v.pop.setValue(1);
    springTo(v.pop, 0, 5, 90).start();
    Animated.parallel([
      ...intensity.map(([val, t]) => springTo(val, t, 8, 40)),
      ...faceVals.map(([val, t]) => to(val, t, 340)),
      springTo(v.tilt, E.tilt, 4.5, 55), // head overshoots then settles
      hand(v.lx, v.ly, v.lr, E.handL, 60), // hands trail the head
      hand(v.rx, v.ry, v.rr, E.handR, 110),
    ]).start();
  }, [active, reduceMotion]);

  // 2) Continuous drivers for organic idle motion (slow + fast layers, never in lock-step)
  useEffect(() => {
    if (reduceMotion) return;
    const loops = (
      [[v.s1, 5400], [v.s2, 7700], [v.f1, 780], [v.f2, 1130]] as [Animated.Value, number][]
    ).map(([val, ms]) => {
      val.setValue(0);
      const a = Animated.loop(Animated.timing(val, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: useNative }));
      a.start();
      return a;
    });
    return () => loops.forEach((a) => a.stop());
  }, [reduceMotion]);

  // 3) Per-emotion behaviours: blinking, glancing, talking, tears, heart pulse
  useEffect(() => {
    if (reduceMotion) return;
    const running: Animated.CompositeAnimation[] = [];
    const timers: ReturnType<typeof setTimeout>[] = [];
    let alive = true;

    const canBlink = !['arc', 'heart', 'wink', 'halfLid'].includes(E.eyes);
    const scheduleBlink = () => {
      timers.push(
        setTimeout(() => {
          if (!alive) return;
          const one = Animated.sequence([to(v.blink, 1, 70), to(v.blink, 0, 120)]);
          (Math.random() < 0.2 ? Animated.sequence([one, Animated.delay(90), one]) : one).start(
            () => alive && scheduleBlink()
          );
        }, 2200 + Math.random() * 3000)
      );
    };
    if (canBlink) scheduleBlink();

    const relaxed = active === 'idle' || active === 'talking';
    const scheduleGlance = () => {
      timers.push(
        setTimeout(() => {
          if (!alive) return;
          const back = Math.random() < 0.35;
          const gx = back ? E.gx : [-0.8, -0.45, 0.45, 0.8][Math.floor(Math.random() * 4)];
          const gy = back ? E.gy : [-0.35, 0, 0.25][Math.floor(Math.random() * 3)];
          Animated.parallel([to(v.gx, gx, 200), to(v.gy, gy, 200)]).start();
          scheduleGlance();
        }, 1800 + Math.random() * 2400)
      );
    };
    if (relaxed) scheduleGlance();

    if (active === 'thinking') {
      const a = Animated.loop(Animated.sequence([to(v.gx, -0.35, 1700), to(v.gx, -0.85, 1700)]));
      timers.push(setTimeout(() => { if (alive) { a.start(); running.push(a); } }, 500));
    }
    if (active === 'talking') {
      const a = Animated.loop(Animated.sequence([to(v.mouth, 1, 190), to(v.mouth, 0, 190)]));
      a.start();
      running.push(a);
    } else {
      v.mouth.setValue(0);
    }
    if (active === 'love') {
      const a = Animated.loop(Animated.sequence([to(v.pulse, 1, 520), to(v.pulse, 0, 520)]));
      a.start();
      running.push(a);
    }
    if (active === 'sad') {
      const dropTear = () => {
        timers.push(
          setTimeout(() => {
            if (!alive) return;
            v.tear.setValue(0);
            Animated.timing(v.tear, { toValue: 1, duration: 1400, easing: Easing.in(Easing.quad), useNativeDriver: useNative })
              .start(() => alive && dropTear());
          }, 600)
        );
      };
      dropTear();
    }

    return () => {
      alive = false;
      running.forEach((a) => a.stop());
      timers.forEach(clearTimeout);
    };
  }, [active, reduceMotion]);

  const handlePress = () => {
    if (!reduceMotion) {
      Animated.sequence([
        to(v.squish, 1, 110),
        Animated.spring(v.squish, { toValue: 0, friction: 3, tension: 160, useNativeDriver: useNative }),
      ]).start();
    }
    setFlash('love');
    if (flashTimer.current) clearTimeout(flashTimer.current);
    flashTimer.current = setTimeout(() => setFlash(null), 1800);
    onPress?.();
  };

  // ---- derived animated styles ----
  const d = useMemo(() => {
    const deg = (n: any) => n.interpolate({ inputRange: [-360, 360], outputRange: ['-360deg', '360deg'] });
    const px = (n: any) => n.interpolate({ inputRange: [-400, 400], outputRange: [-400 * k, 400 * k] });
    const mul = (a: any, b: any) => Animated.multiply(a, b);
    const add = (...n: any[]) => n.reduce((a, b) => Animated.add(a, b));

    // organic multi-frequency channels
    const slowA = (ph: number) => add(sinWave(v.s1, ph), mul(sinWave(v.s2, ph + 0.3), new Animated.Value(0.6)));
    const fastA = (ph: number) => add(sinWave(v.f1, ph), mul(sinWave(v.f2, ph + 0.4), new Animated.Value(0.5)));
    const chan = (aS: any, aF: any, ph: number) => add(mul(aS, slowA(ph)), mul(aF, fastA(ph)));

    const tiltIdle = chan(v.tiltS, v.tiltF, 0);
    const headTilt = add(v.tilt, tiltIdle);
    const swayAmt = chan(v.swayS, v.swayF, 0.15); // roughly -1..1 scaled
    const swayPx = mul(swayAmt, new Animated.Value(size * 0.02));
    const headLag = chan(v.swayS, v.swayF, 0.32); // head trails the body by a quarter-beat

    // hands: independent lag + their own tiny orbits (mostly sideways/rotation, barely vertical)
    const handRotL = add(v.lr, chan(v.handS, v.handF, 0.5), mul(v.waveL, mul(sinWave(v.f1, 0), new Animated.Value(22))));
    const handRotR = add(v.rr, chan(v.handS, v.handF, 0.8), mul(v.waveR, mul(sinWave(v.f1, 0.25), new Animated.Value(22))));
    const handXL = add(px(v.lx), mul(chan(v.handS, v.handF, 0.62), new Animated.Value(size * 0.006)), mul(v.waveL, mul(sinWave(v.f1, 0.25), new Animated.Value(size * 0.012))));
    const handXR = add(px(v.rx), mul(chan(v.handS, v.handF, 0.9), new Animated.Value(size * 0.006)), mul(v.waveR, mul(sinWave(v.f1, 0.5), new Animated.Value(size * 0.012))));
    const handYL = add(px(v.ly), mul(chan(v.handS, v.handF, 0.71), new Animated.Value(size * 0.002)));
    const handYR = add(px(v.ry), mul(chan(v.handS, v.handF, 0.98), new Animated.Value(size * 0.002)));

    return {
      deg,
      headTilt,
      swayPx,
      headX: add(mul(swayPx, new Animated.Value(0.35)), mul(headLag, new Animated.Value(size * 0.006))),
      headY: v.drop.interpolate({ inputRange: [0, 1], outputRange: [0, size * 0.022] }),
      shadowX: mul(swayPx, new Animated.Value(0.6)),
      handRotL, handRotR, handXL, handXR, handYL, handYR,
      eyeScaleY: v.blink.interpolate({ inputRange: [0, 1], outputRange: [1, 0.08] }),
      gazeX: v.gx.interpolate({ inputRange: [-1, 1], outputRange: [-22 * k, 22 * k] }),
      gazeY: v.gy.interpolate({ inputRange: [-1, 1], outputRange: [-18 * k, 18 * k] }),
      pulseScale: v.pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] }),
      mouthScaleY: v.mouth.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }),
      mouthScaleX: v.mouth.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }),
      blushOpacity: v.blush.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] }),
      tearY: v.tear.interpolate({ inputRange: [0, 1], outputRange: [0, 62 * k] }),
      tearOpacity: v.tear.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }),
      squishX: v.squish.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }),
      squishY: v.squish.interpolate({ inputRange: [0, 1], outputRange: [1, 0.94] }),
      popScale: v.pop.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }),
      fadeIn: v.fade,
      fadeOut: v.fade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
      browLYpx: px(v.browLY),
      browRYpx: px(v.browRY),
    };
  }, [size, v]);

  // ---- artwork ----
  const gid = (n: string) => `${n}${uid}`;
  const defs = (
    <Defs>
      <LinearGradient id={gid('head')} x1="0.1" y1="0" x2="0.9" y2="1">
        <Stop offset="0" stopColor={C('#8BFF8B')} />
        <Stop offset="0.35" stopColor={C('#2FF02F')} />
        <Stop offset="1" stopColor={C('#0FB80F')} />
      </LinearGradient>
      <LinearGradient id={gid('body')} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={C('#1FD81F')} />
        <Stop offset="0.5" stopColor={C('#2FF02F')} />
        <Stop offset="1" stopColor={C('#10BC10')} />
      </LinearGradient>
      <RadialGradient id={gid('hand')} cx="0.35" cy="0.3" r="0.85">
        <Stop offset="0" stopColor={C('#8BFF8B')} />
        <Stop offset="0.5" stopColor={C('#26EC26')} />
        <Stop offset="1" stopColor={C('#0FB20F')} />
      </RadialGradient>
      <LinearGradient id={gid('face')} x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={FACE_TOP} />
        <Stop offset="1" stopColor={FACE_BOT} />
      </LinearGradient>
      <LinearGradient id={gid('ear')} x1="0" y1="0" x2="1" y2="1">
        <Stop offset="0" stopColor="#3C3C58" />
        <Stop offset="1" stopColor="#15151F" />
      </LinearGradient>
      <RadialGradient id={gid('sclera')} cx="0.5" cy="0.45" r="0.55">
        <Stop offset="0.6" stopColor="#FFFFFF" />
        <Stop offset="1" stopColor="#D5E2EE" />
      </RadialGradient>
      <RadialGradient id={gid('shadow')} cx="0.5" cy="0.5" r="0.5">
        <Stop offset="0" stopColor={C('#0B2A0B')} stopOpacity="0.32" />
        <Stop offset="0.7" stopColor={C('#0B2A0B')} stopOpacity="0.1" />
        <Stop offset="1" stopColor={C('#0B2A0B')} stopOpacity="0" />
      </RadialGradient>
      <RadialGradient id={gid('contact')} cx="0.5" cy="0.5" r="0.5">
        <Stop offset="0" stopColor={C('#053005')} stopOpacity="0.55" />
        <Stop offset="1" stopColor={C('#053005')} stopOpacity="0" />
      </RadialGradient>
      <ClipPath id={gid('clipTorso')}>
        <Rect x={480} y={700} width={360} height={266} />
      </ClipPath>
      <ClipPath id={gid('clipLegL')}>
        <Rect x={480} y={960} width={176} height={120} />
      </ClipPath>
      <ClipPath id={gid('clipLegR')}>
        <Rect x={656} y={960} width={184} height={120} />
      </ClipPath>
      <ClipPath id={gid('clipFace')}>
        <Rect x={362} y={272} width={586} height={458} rx={185} />
      </ClipPath>
    </Defs>
  );
  const art = (children: React.ReactNode) => (
    <Svg width={width} height={height} viewBox={`0 0 ${ART_W} ${ART_H}`}>
      {defs}
      <G transform={`translate(${-OFFSET_X} ${-OFFSET_Y})`}>{children}</G>
    </Svg>
  );

  // ---- physique ----
  const hasPhysique = fitness !== undefined;
  const fit = Math.max(0, Math.min(1, fitness ?? 0));
  const fitQ = Math.round(fit * 20) / 20; // quantised so the artwork isn't rebuilt for every tiny change
  const bodyScale = hasPhysique ? 0.86 + 0.34 * fitQ : 1;
  const flexing = active === 'flex';

  const armsArt = useMemo(() => {
    if (!hasPhysique || fitQ < 0.1) return null;
    const w = 26 + 70 * fitQ; // arm thickness
    const bw = 14 + 50 * fitQ; // bicep half-width
    const bh = 18 + 58 * fitQ; // bicep half-height
    const bicepOpacity = Math.max(0, Math.min(1, (fitQ - 0.15) * 1.8));
    const SK = C('#0B8F0B');
    const FILL = C('#22E022');
    const sx = 656 - 100 * bodyScale; // shoulder x on the left
    const side = (mirror: boolean) => {
      const X = (x: number) => (mirror ? mirrorX(x) : x);
      const sY = 812;
      const d = flexing
        ? `M${X(sx)} ${sY} L${X(sx - 150)} 852 L${X(372)} 735`
        : `M${X(sx)} ${sY} Q${X(sx - 52)} 872 ${X(470)} 900`;
      const bx = flexing ? sx - 82 : sx - 44;
      const by = flexing ? 826 : 838;
      const rot = flexing ? 10 : 24;
      return (
        <G key={mirror ? 'r' : 'l'}>
          <Path d={d} stroke={SK} strokeWidth={w + 10} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d={d} stroke={FILL} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          <Path d={d} stroke="#FFFFFF" strokeOpacity={0.28} strokeWidth={Math.max(6, w * 0.22)} strokeLinecap="round" strokeLinejoin="round" fill="none" transform={`translate(${mirror ? 6 : -6} ${-w * 0.18})`} />
          {bicepOpacity > 0 && (
            <G opacity={bicepOpacity}>
              <Ellipse cx={X(bx)} cy={by} rx={bw + 5} ry={bh + 5} fill={SK} transform={`rotate(${mirror ? -rot : rot} ${X(bx)} ${by})`} />
              <Ellipse cx={X(bx)} cy={by} rx={bw} ry={bh} fill={FILL} transform={`rotate(${mirror ? -rot : rot} ${X(bx)} ${by})`} />
              <Ellipse cx={X(bx) + (mirror ? 8 : -8)} cy={by - bh * 0.35} rx={bw * 0.45} ry={bh * 0.28} fill="#FFFFFF" opacity={0.35} />
            </G>
          )}
        </G>
      );
    };
    return art(<>{side(false)}{side(true)}</>);
  }, [size, uid, hasPhysique, fitQ, flexing]);

  const shadowArt = useMemo(() => art(<Ellipse cx={655} cy={1046} rx={290} ry={46} fill={`url(#${gid('shadow')})`} />), [size, uid]);

  // Body runs UNDER the head (starts at y=730) so tilting never opens a gap, and carries a contact shadow.
  const BODY_D = 'M528 960 C528 840 570 730 656 730 C742 730 785 840 785 960 C785 1010 760 1038 728 1038 C695 1038 690 1000 675 975 C668 962 645 962 637 975 C622 1000 618 1038 585 1038 C550 1038 528 1010 528 960 Z';
  const legArt = (side: 'L' | 'R') =>
    art(<Path d={BODY_D} fill={`url(#${gid('body')})`} clipPath={`url(#${gid('clipLeg' + side)})`} />);
  const legLArt = useMemo(() => (stride ? legArt('L') : null), [size, uid, !!stride]);
  const legRArt = useMemo(() => (stride ? legArt('R') : null), [size, uid, !!stride]);
  const bodyArt = useMemo(
    () =>
      art(
        <>
          <Path
            d={BODY_D}
            fill={`url(#${gid('body')})`}
            clipPath={stride ? `url(#${gid('clipTorso')})` : undefined}
          />
          {/* soft highlight down the chest */}
          <Path d="M588 860 C590 830 612 800 640 792" stroke="#FFFFFF" strokeOpacity={0.35} strokeWidth={14} strokeLinecap="round" fill="none" />
          {/* chest and six-pack that show through as the mascot gets fitter */}
          {hasPhysique && fitQ > 0.25 && (
            <G opacity={Math.min(1, (fitQ - 0.25) / 0.5)}>
              <Path d="M566 838 Q610 872 652 846" stroke={C('#0B9A0B')} strokeOpacity={0.55} strokeWidth={6} strokeLinecap="round" fill="none" />
              <Path d="M746 838 Q702 872 660 846" stroke={C('#0B9A0B')} strokeOpacity={0.55} strokeWidth={6} strokeLinecap="round" fill="none" />
              {[880, 918, 956].map((y) => (
                <G key={y}>
                  <Rect x={618} y={y} width={32} height={28} rx={11} fill={C('#0B9A0B')} opacity={0.38} />
                  <Rect x={662} y={y} width={32} height={28} rx={11} fill={C('#0B9A0B')} opacity={0.38} />
                </G>
              ))}
            </G>
          )}
          {/* shadow the head casts on the body */}
          <Ellipse cx={656} cy={812} rx={150} ry={34} fill={`url(#${gid('contact')})`} />
        </>
      ),
    [size, uid, !!stride, hasPhysique, fitQ]
  );

  const headArt = useMemo(
    () =>
      art(
        <>
          <Rect x={253} y={472} width={62} height={128} rx={28} fill={`url(#${gid('ear')})`} />
          <Rect x={1000} y={472} width={57} height={128} rx={28} fill={`url(#${gid('ear')})`} />
          <Rect x={262} y={486} width={14} height={100} rx={7} fill="#FFFFFF" opacity={0.12} />
          <Path
            d="M300 560 C300 380 400 300 560 235 L850 112 C890 100 925 110 912 135 L880 195 C872 220 880 240 910 270 C975 330 1008 420 1008 560 L1008 640 C1008 740 920 795 810 795 L500 795 C380 795 300 720 300 600 Z"
            fill={`url(#${gid('head')})`}
          />
          {/* rim light + leaf-tip highlight + underside shade */}
          <Path d="M322 540 C322 420 372 350 450 312" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={16} strokeLinecap="round" fill="none" />
          <Path d="M585 236 L840 128" stroke="#FFFFFF" strokeOpacity={0.4} strokeWidth={10} strokeLinecap="round" fill="none" />
          <Path
            d="M330 700 C400 780 480 795 560 795 L810 795 C900 795 980 740 1005 640 C960 720 880 740 800 740 L520 740 C440 740 380 720 330 700 Z"
            fill={C('#0A9E0A')}
            opacity={0.55}
          />
          {/* glossy face screen */}
          <Rect x={362} y={272} width={586} height={458} rx={185} fill={`url(#${gid('face')})`} />
          <G clipPath={`url(#${gid('clipFace')})`}>
            <Path d="M340 260 L640 260 L400 560 L340 560 Z" fill="#FFFFFF" opacity={0.07} />
            <Path d="M380 700 C560 640 760 640 940 700 L940 740 L380 740 Z" fill={C('#22E822')} opacity={0.08} />
          </G>
          <Rect x={362} y={272} width={586} height={458} rx={185} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={6} />
        </>
      ),
    [size, uid]
  );

  const eyesArtFor = (key: EyesKey) => {
    const arc = (cxe: number) => (
      <Path d={`M${cxe - 53} 552 Q${cxe} 482 ${cxe + 53} 552`} stroke="#FFFFFF" strokeWidth={24} strokeLinecap="round" fill="none" />
    );
    const heart = (cxe: number) => (
      <G transform={`translate(${cxe} ${EYE_Y + 6}) scale(1.25)`}>
        <Path d="M0 26 C-70 -22 -46 -70 0 -34 C46 -70 70 -22 0 26 Z" fill={PINK} />
        <Path d="M-30 -38 C-42 -30 -48 -14 -40 0" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={7} strokeLinecap="round" fill="none" />
      </G>
    );
    const circle = (cxe: number, r = 60) => <Circle cx={cxe} cy={EYE_Y} r={r} fill={`url(#${gid('sclera')})`} />;
    switch (key) {
      case 'wide':
        return <>{circle(L_EYE, 72)}{circle(R_EYE, 72)}</>;
      case 'sadLid':
        return (
          <>
            {circle(L_EYE)}{circle(R_EYE)}
            <Polygon points="430,430 586,430 586,466 430,516" fill={FACE_TOP} />
            <Polygon points={`${mirrorX(430)},430 ${mirrorX(586)},430 ${mirrorX(586)},466 ${mirrorX(430)},516`} fill={FACE_TOP} />
          </>
        );
      case 'angryLid':
        return (
          <>
            {circle(L_EYE)}{circle(R_EYE)}
            <Polygon points="430,430 586,430 586,516 430,466" fill={FACE_TOP} />
            <Polygon points={`${mirrorX(430)},430 ${mirrorX(586)},430 ${mirrorX(586)},516 ${mirrorX(430)},466`} fill={FACE_TOP} />
          </>
        );
      case 'halfLid':
        return (
          <>
            {circle(L_EYE)}{circle(R_EYE)}
            <Polygon points="430,440 586,440 586,534 430,534" fill={FACE_TOP} />
            <Polygon points={`${mirrorX(430)},440 ${mirrorX(586)},440 ${mirrorX(586)},534 ${mirrorX(430)},534`} fill={FACE_TOP} />
          </>
        );
      case 'arc':
        return <>{arc(L_EYE)}{arc(R_EYE)}</>;
      case 'heart':
        return <>{heart(L_EYE)}{heart(R_EYE)}</>;
      case 'wink':
        return <>{circle(L_EYE)}{arc(R_EYE)}</>;
      default:
        return <>{circle(L_EYE)}{circle(R_EYE)}</>;
    }
  };
  const hasPupils = (key: EyesKey) => ['round', 'wide', 'sadLid', 'angryLid', 'wink'].includes(key);
  const pupilsArtFor = (key: EyesKey) => {
    const pr = key === 'wide' ? 22 : 31;
    const pupil = (cxe: number) => (
      <>
        <Circle cx={cxe} cy={EYE_Y + 3} r={pr} fill="#0A0A12" />
        <Circle cx={cxe} cy={EYE_Y + 3} r={pr - 7} fill="#1A1A2C" />
        <Circle cx={cxe - 11} cy={EYE_Y - 10} r={10} fill="#FFFFFF" />
        <Circle cx={cxe + 10} cy={EYE_Y + 14} r={4.5} fill="#FFFFFF" opacity={0.85} />
      </>
    );
    return <>{pupil(L_EYE)}{key === 'wink' ? null : pupil(R_EYE)}</>;
  };
  const mouthArtFor = (key: MouthKey) => {
    switch (key) {
      case 'grin':
        return (
          <>
            <Path d="M598 552 H712 C712 600 688 628 655 628 C622 628 598 600 598 552 Z" fill="#FFFFFF" />
            <Path d="M630 612 C638 600 672 600 680 612 C674 624 636 624 630 612 Z" fill={PINK} />
          </>
        );
      case 'o':
        return <Ellipse cx={655} cy={592} rx={22} ry={28} fill="#FFFFFF" />;
      case 'frown':
        return <Path d="M620 602 Q655 566 690 602" stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round" fill="none" />;
      case 'flat':
        return <Rect x={626} y={580} width={58} height={14} rx={7} fill="#FFFFFF" />;
      case 'smirk':
        return <Path d="M624 592 Q650 578 668 582 Q684 586 692 572" stroke="#FFFFFF" strokeWidth={12} strokeLinecap="round" fill="none" />;
      case 'tiny':
        return <Ellipse cx={655} cy={586} rx={12} ry={15} fill="#FFFFFF" />;
      default:
        return <Path d="M625 560 H687 C687 580 670 592 656 592 C640 592 625 580 625 560 Z" fill="#FFFFFF" />;
    }
  };

  const [curEyes, curMouth] = face.cur.split('|') as [EyesKey, MouthKey];
  const [prevEyes, prevMouth] = face.prev.split('|') as [EyesKey, MouthKey];
  const fading = face.cur !== face.prev;

  const eyesCur = useMemo(() => art(eyesArtFor(curEyes)), [size, uid, curEyes]);
  const eyesPrev = useMemo(() => art(eyesArtFor(prevEyes)), [size, uid, prevEyes]);
  const pupilsCur = useMemo(() => (hasPupils(curEyes) ? art(pupilsArtFor(curEyes)) : null), [size, uid, curEyes]);
  const pupilsPrev = useMemo(() => (hasPupils(prevEyes) ? art(pupilsArtFor(prevEyes)) : null), [size, uid, prevEyes]);
  const mouthCur = useMemo(() => art(mouthArtFor(curMouth)), [size, uid, curMouth]);
  const mouthPrev = useMemo(() => art(mouthArtFor(prevMouth)), [size, uid, prevMouth]);

  const cheeksArt = useMemo(
    () => art(<><Ellipse cx={444} cy={598} rx={38} ry={20} fill={BLUSH} /><Ellipse cx={866} cy={598} rx={38} ry={20} fill={BLUSH} /></>),
    [size, uid]
  );
  const browArtL = useMemo(() => art(<Rect x={452} y={423} width={112} height={16} rx={8} fill="#FFFFFF" />), [size, uid]);
  const browArtR = useMemo(() => art(<Rect x={747} y={423} width={112} height={16} rx={8} fill="#FFFFFF" />), [size, uid]);
  const tearArt = useMemo(
    () => art(<Path d="M470 586 C456 606 453 620 470 628 C487 620 484 606 470 586 Z" fill={TEAR} />),
    [size, uid]
  );
  const handArt = (cxArt: number, left: boolean) =>
    art(
      <>
        {/* soft contact shadow so the floating hand feels like it has weight */}
        <Ellipse cx={cxArt} cy={1002} rx={44} ry={9} fill={C('#0B2A0B')} opacity={0.0} />
        <Ellipse cx={cxArt} cy={916} rx={48} ry={78} fill={`url(#${gid('hand')})`} />
        {/* thumb on the inner side + highlight */}
        <Ellipse cx={cxArt + (left ? 38 : -38)} cy={900} rx={17} ry={27} fill={`url(#${gid('hand')})`} />
        <Ellipse cx={cxArt - (left ? 14 : -14)} cy={876} rx={11} ry={30} fill="#FFFFFF" opacity={0.3} />
      </>
    );
  const handLArt = useMemo(() => handArt(460, true), [size, uid]);
  const handRArt = useMemo(() => handArt(850, false), [size, uid]);

  const layer = (children: React.ReactNode, transform?: any[], opacity?: any) => (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, transform ? { transform } : null, opacity !== undefined ? { opacity } : null]}
    >
      {children}
    </Animated.View>
  );

  const eyePivot = (...extra: any[]) =>
    pivot(405, EYE_Y - OFFSET_Y, { scale: curEyes === 'heart' ? d.pulseScale : 1 }, { scaleY: d.eyeScaleY }, ...extra);
  const talking = active === 'talking';

  const figure = (
    <Animated.View
      style={{
        width,
        height,
        // sway is sideways only; squish and pop are anchored at the feet / centre, so it never lifts off the ground
        transform: [
          { translateX: d.swayPx },
          ...pivot(405, 930, { scaleX: d.squishX }, { scaleY: d.squishY }),
          ...pivot(405, 520, { scale: d.popScale }),
        ],
      }}
    >
      {layer(shadowArt, [{ translateX: Animated.multiply(d.swayPx, -0.4) }])}
      {layer(bodyArt, hasPhysique ? pivot(406, 800, { scaleX: bodyScale }) : undefined)}
      {armsArt && layer(armsArt)}
      {stride && legLArt && layer(legLArt, pivot(406, 855, { rotate: stride.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '44deg'] }) }, { scaleY: stride.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }))}
      {stride && legRArt && layer(legRArt, pivot(406, 855, { rotate: stride.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-14deg'] }) }, { scaleY: stride.interpolate({ inputRange: [0, 1], outputRange: [1, 1.3] }) }))}

      {/* head group: tilts around the neck, trails the body slightly */}
      {layer(
        <>
          {headArt}
          {layer(cheeksArt, undefined, d.blushOpacity)}

          {/* eyes: previous expression fades out while the new one fades in */}
          {fading && layer(eyesPrev, eyePivot(), d.fadeOut)}
          {layer(eyesCur, eyePivot(), fading ? d.fadeIn : undefined)}
          {fading && pupilsPrev && layer(pupilsPrev, [...eyePivot(), { translateX: d.gazeX }, { translateY: d.gazeY }], d.fadeOut)}
          {pupilsCur && layer(pupilsCur, [...eyePivot(), { translateX: d.gazeX }, { translateY: d.gazeY }], fading ? d.fadeIn : undefined)}

          {layer(browArtL, pivot(508 - OFFSET_X, 431 - OFFSET_Y, { translateY: d.browLYpx }, { rotate: d.deg(v.browLR) }), v.browO)}
          {layer(browArtR, pivot(803 - OFFSET_X, 431 - OFFSET_Y, { translateY: d.browRYpx }, { rotate: d.deg(v.browRR) }), v.browO)}

          {fading && layer(mouthPrev, undefined, d.fadeOut)}
          {layer(
            mouthCur,
            talking ? pivot(405, 471, { scaleX: d.mouthScaleX }, { scaleY: d.mouthScaleY }) : undefined,
            fading ? d.fadeIn : undefined
          )}
          {active === 'sad' && layer(tearArt, [{ translateY: d.tearY }], d.tearOpacity)}
        </>,
        [
          { translateX: d.headX },
          { translateY: d.headY },
          ...pivot(405, 700, { rotate: d.deg(d.headTilt) }),
        ]
      )}

      {/* floating hands travel on their own paths, in front of the body */}
      {!hideHands && layer(handLArt, [
        { translateX: d.handXL },
        { translateY: d.handYL },
        ...pivot(460 - OFFSET_X, 916 - OFFSET_Y, { rotate: d.deg(d.handRotL) }),
      ])}
      {!hideHands && layer(handRArt, [
        { translateX: d.handXR },
        { translateY: d.handYR },
        ...pivot(850 - OFFSET_X, 916 - OFFSET_Y, { rotate: d.deg(d.handRotR) }),
      ])}
    </Animated.View>
  );

  const a11y = decorative
    ? { accessible: false, importantForAccessibility: 'no-hide-descendants' as const }
    : { accessible: true, accessibilityRole: (onPress ? 'button' : 'image') as 'button' | 'image', accessibilityLabel: label };

  return onPress ? (
    <Pressable onPress={handlePress} hitSlop={8} {...a11y}>
      <View style={[{ width, height }, style]}>{figure}</View>
    </Pressable>
  ) : (
    <View style={[{ width, height }, style]} {...a11y}>
      {figure}
    </View>
  );
};

export default AnimatedMascot;
