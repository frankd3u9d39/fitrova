import React, { useEffect, useId, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleProp, View, ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, G, Line, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { AnimatedMascot } from './AnimatedMascot';

/**
 * The mascot straining to hold a very heavy dumbbell over its head.
 * The whole figure trembles, slowly sags under the weight and fights back up, the bar wobbles, legs brace
 * and a drop of sweat rolls down. Decorative only; honours the OS "reduce motion" setting.
 */
interface Props {
  /** Mascot width in px (the dumbbell scales with it). */
  size?: number;
  style?: StyleProp<ViewStyle>;
}

const useNative = Platform.OS !== 'web';

/** A green fist clamped around a horizontal bar: curled fingers over the top, thumb locked across the front. */
const Fist: React.FC<{ k: number; x: number; flip: boolean; uid: string }> = ({ k, x, flip, uid }) => (
  <View style={{ position: 'absolute', left: x + 16 * k - 11 * k, top: 30 * k - 12.5 * k, width: 22 * k, height: 25 * k }}>
    <Svg width={22 * k} height={25 * k} viewBox="0 0 64 72" style={flip ? { transform: [{ scaleX: -1 }] } : undefined}>
      <Defs>
        <RadialGradient id={`skin-${uid}`} cx="0.35" cy="0.25" r="0.9">
          <Stop offset="0" stopColor="#9BFF9B" />
          <Stop offset="0.5" stopColor="#26EC26" />
          <Stop offset="1" stopColor="#0B9E0B" />
        </RadialGradient>
        <LinearGradient id={`thumb-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#7CF97C" />
          <Stop offset="1" stopColor="#12B812" />
        </LinearGradient>
      </Defs>
      {/* wrist stub */}
      <Rect x={20} y={52} width={24} height={20} rx={10} fill="#0FA80F" />
      {/* fist body: fingers curled over the bar */}
      <Rect x={5} y={6} width={54} height={52} rx={22} fill={`url(#skin-${uid})`} stroke="#0A7A0A" strokeOpacity={0.55} strokeWidth={2} />
      {/* finger separations */}
      <Line x1={19} y1={12} x2={19} y2={38} stroke="#0A7A0A" strokeOpacity={0.6} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={32} y1={10} x2={32} y2={40} stroke="#0A7A0A" strokeOpacity={0.6} strokeWidth={2.6} strokeLinecap="round" />
      <Line x1={45} y1={12} x2={45} y2={38} stroke="#0A7A0A" strokeOpacity={0.6} strokeWidth={2.6} strokeLinecap="round" />
      {/* knuckle highlights */}
      <Ellipse cx={12} cy={14} rx={5} ry={3} fill="#FFFFFF" opacity={0.4} />
      <Ellipse cx={26} cy={11} rx={5} ry={3} fill="#FFFFFF" opacity={0.4} />
      <Ellipse cx={39} cy={11} rx={5} ry={3} fill="#FFFFFF" opacity={0.35} />
      <Ellipse cx={52} cy={14} rx={4} ry={3} fill="#FFFFFF" opacity={0.3} />
      {/* fingertips tucked in below the bar */}
      <Rect x={10} y={42} width={44} height={13} rx={6.5} fill="#0FB60F" opacity={0.85} />
      {/* thumb pressing across the front */}
      <Ellipse cx={22} cy={44} rx={15} ry={9} fill={`url(#thumb-${uid})`} stroke="#0A7A0A" strokeOpacity={0.5} strokeWidth={1.8} transform="rotate(-22 22 44)" />
      <Ellipse cx={17} cy={41} rx={5} ry={2.4} fill="#FFFFFF" opacity={0.4} transform="rotate(-22 17 41)" />
    </Svg>
  </View>
);

export const StrugglingLifter: React.FC<Props> = ({ size = 110, style }) => {
  // SVG gradient ids are global on web: give every lifter its own, or a second copy (e.g. during a
  // screen transition) makes the first one lose its fills when either unmounts.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const k = size / 110; // everything below was laid out for size 110
  const W = 170 * k;
  const TOP = 30 * k; // room above the mascot for the raised dumbbell
  const mascotH = (size * 965) / 810;
  const H = TOP + mascotH;

  const shake = useRef(new Animated.Value(0)).current; // fast tremor, -1..1
  const sag = useRef(new Animated.Value(0)).current; // slow sink (+) and push back up (-)
  const tilt = useRef(new Animated.Value(0)).current; // bar wobble -1..1
  const sweat = useRef(new Animated.Value(0)).current; // 0..1 drop falling
  const stride = useRef(new Animated.Value(0.45)).current; // legs braced apart

  useEffect(() => {
    let loops: Animated.CompositeAnimation[] = [];
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled || reduce) return;
      const t = (v: Animated.Value, to: number, ms: number, easing = Easing.inOut(Easing.quad)) =>
        Animated.timing(v, { toValue: to, duration: ms, easing, useNativeDriver: useNative });
      loops = [
        Animated.loop(Animated.sequence([t(shake, 1, 55, Easing.linear), t(shake, -1, 55, Easing.linear)])),
        Animated.loop(
          Animated.sequence([
            t(sag, 6, 1100), // arms give way
            t(sag, -1.5, 750, Easing.out(Easing.cubic)), // heave it back up
            t(sag, 0, 350),
            Animated.delay(150),
          ])
        ),
        Animated.loop(Animated.sequence([t(tilt, 1, 700), t(tilt, -1, 900), t(tilt, 0.4, 600), t(tilt, -0.6, 800)])),
        Animated.loop(
          Animated.sequence([
            Animated.delay(500),
            t(sweat, 1, 1100, Easing.in(Easing.quad)),
            t(sweat, 0, 0),
          ])
        ),
      ];
      loops.forEach((l) => l.start());
    });
    return () => {
      cancelled = true;
      loops.forEach((l) => l.stop());
    };
  }, []);

  const shakeX = shake.interpolate({ inputRange: [-1, 1], outputRange: [-1.3 * k, 1.3 * k] });
  const squash = sag.interpolate({ inputRange: [-1.5, 6], outputRange: [1.006, 0.972] });
  const barRot = tilt.interpolate({ inputRange: [-1, 1], outputRange: ['-4deg', '4deg'] });
  const dropY = sweat.interpolate({ inputRange: [0, 1], outputRange: [0, 26 * k] });
  const dropOpacity = sweat.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 0.9, 0] });

  const dumbbell = (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: 2 * k - 0,
        width: 170 * k,
        height: 60 * k,
        transform: [{ rotate: barRot }],
      }}
    >
      <Svg width={170 * k} height={60 * k} viewBox="0 0 340 120">
        <Defs>
          {/* chrome bar: bright top reflection, dark core, soft bounce light at the bottom */}
          <LinearGradient id={`chrome-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#FAFBFC" />
            <Stop offset="0.22" stopColor="#BFC5CF" />
            <Stop offset="0.5" stopColor="#6A7381" />
            <Stop offset="0.78" stopColor="#A9B0BC" />
            <Stop offset="1" stopColor="#4A5260" />
          </LinearGradient>
          {/* cast-iron plate seen from the side (a cylinder): lit from above */}
          <LinearGradient id={`iron-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#6B7080" />
            <Stop offset="0.12" stopColor="#454957" />
            <Stop offset="0.5" stopColor="#22252F" />
            <Stop offset="0.88" stopColor="#14161D" />
            <Stop offset="1" stopColor="#2B2E3A" />
          </LinearGradient>
          <LinearGradient id={`iron2-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#7B8191" />
            <Stop offset="0.15" stopColor="#505564" />
            <Stop offset="0.55" stopColor="#2A2D38" />
            <Stop offset="1" stopColor="#191B23" />
          </LinearGradient>
          <LinearGradient id={`greenBand-${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#5BF05B" />
            <Stop offset="0.5" stopColor="#17CC17" />
            <Stop offset="1" stopColor="#0B7F0B" />
          </LinearGradient>
        </Defs>

        {/* bar + knurled grip (drawn once, centred) */}
        <Rect x={30} y={52} width={280} height={16} rx={8} fill={`url(#chrome-${uid})`} />
        {Array.from({ length: 31 }).map((_, i) => (
          <Line key={i} x1={112 + i * 3.8} y1={53} x2={112 + i * 3.8} y2={67} stroke="#2F3540" strokeOpacity={0.55} strokeWidth={1.1} />
        ))}
        <Rect x={112} y={53.5} width={116} height={2.6} fill="#FFFFFF" opacity={0.45} />

        {/* left end, mirrored for the right */}
        {[false, true].map((mirror) => (
          <G key={String(mirror)} transform={mirror ? 'translate(340 0) scale(-1 1)' : undefined}>
            {/* outer end cap + sleeve */}
            <Rect x={0} y={46} width={8} height={28} rx={3.5} fill={`url(#chrome-${uid})`} />
            {/* big plate */}
            <Rect x={6} y={2} width={38} height={116} rx={15} fill={`url(#iron-${uid})`} />
            <Rect x={6} y={55} width={38} height={10} fill={`url(#greenBand-${uid})`} />
            <Rect x={9} y={10} width={5} height={100} rx={2.5} fill="#FFFFFF" opacity={0.2} />
            <Rect x={12} y={5} width={26} height={4} rx={2} fill="#FFFFFF" opacity={0.28} />
            <Rect x={38} y={8} width={6} height={104} rx={3} fill="#000000" opacity={0.28} />
            {/* smaller plate */}
            <Rect x={44} y={20} width={28} height={80} rx={11} fill={`url(#iron2-${uid})`} />
            <Rect x={47} y={25} width={4} height={70} rx={2} fill="#FFFFFF" opacity={0.18} />
            <Rect x={50} y={22} width={16} height={3} rx={1.5} fill="#FFFFFF" opacity={0.25} />
            <Rect x={67} y={24} width={5} height={72} rx={2.5} fill="#000000" opacity={0.25} />
            {/* chrome collar that locks the plates on */}
            <Rect x={72} y={38} width={14} height={44} rx={5} fill={`url(#chrome-${uid})`} />
            <Rect x={74} y={41} width={3} height={38} rx={1.5} fill="#FFFFFF" opacity={0.55} />
            <Rect x={83} y={40} width={3} height={40} rx={1.5} fill="#000000" opacity={0.2} />
          </G>
        ))}
      </Svg>
    </Animated.View>
  );

  return (
    <View
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[{ width: W, height: H }, style]}
    >
      <Animated.View
        style={{
          width: W,
          height: H,
          transform: [{ translateX: shakeX }, { translateY: sag }, { scaleY: squash }],
          // squash from the feet so the knees "buckle" instead of the head dropping through the floor
          transformOrigin: 'bottom center',
        } as any}
      >
        {/* dumbbell sits behind the mascot so its hands wrap around the bar */}
        {dumbbell}
        <View style={{ position: 'absolute', left: (W - size) / 2, top: TOP }}>
          <AnimatedMascot size={size} mood="strain" stride={stride} hideHands decorative />
        </View>

        {/* fists wrapped around the bar; they ride on the same wobble as the bar so they never slip */}
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', left: 0, top: 2 * k, width: 170 * k, height: 60 * k, transform: [{ rotate: barRot }] }}
        >
          <Fist k={k} x={52 * k - 16 * k} flip={false} uid={`${uid}l`} />
          <Fist k={k} x={118 * k - 16 * k} flip uid={`${uid}r`} />
        </Animated.View>

        {/* a bead of sweat running down the forehead */}
        <Animated.View
          style={{
            position: 'absolute',
            left: W / 2 - 40 * k,
            top: TOP + 42 * k,
            width: 8 * k,
            height: 8 * k,
            backgroundColor: '#7DD3FC',
            borderRadius: 4 * k,
            borderTopRightRadius: 0,
            opacity: dropOpacity,
            transform: [{ translateY: dropY }, { rotate: '-45deg' }],
          }}
        />
      </Animated.View>
    </View>
  );
};
