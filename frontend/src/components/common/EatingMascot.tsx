import React, { useEffect, useRef } from 'react';
import { Animated, Easing, View, StyleProp, ViewStyle } from 'react-native';
import Svg, { Circle, Path, Ellipse, Defs, LinearGradient, Stop } from 'react-native-svg';
import { AnimatedMascot } from './AnimatedMascot';

interface Props {
  size?: number;
  style?: StyleProp<ViewStyle>;
}

/**
 * The mascot munching an apple: the apple floats up to its mouth, gets
 * bitten down in three chomps, then a fresh one appears. Used on loading screens.
 */
export const EatingMascot: React.FC<Props> = ({ size = 150, style }) => {
  const t = useRef(new Animated.Value(0)).current; // 0..1 per apple
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 3200, easing: Easing.linear, useNativeDriver: false }),
    );
    const bobLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 400, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(bob, { toValue: 0, duration: 400, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]),
    );
    loop.start();
    bobLoop.start();
    return () => {
      loop.stop();
      bobLoop.stop();
    };
  }, [t, bob]);

  const appleSize = size * 0.34;
  const handSize = size * 0.2;
  // Hands stay put; apple fades in, three bites (0.35, 0.55, 0.75), gone, repeat
  const appleY = t.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0],
  });
  const appleOpacity = t.interpolate({ inputRange: [0, 0.1, 0.8, 0.86, 1], outputRange: [0, 1, 1, 0, 0] });
  const appleScale = t.interpolate({
    inputRange: [0, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.86, 0.9, 1],
    outputRange: [1, 1, 0.8, 0.8, 0.58, 0.58, 0.34, 0.34, 1, 1],
  });
  const chomp = t.interpolate({
    inputRange: [0.3, 0.35, 0.4, 0.5, 0.55, 0.6, 0.7, 0.75, 0.8],
    outputRange: [0, 1, 0, 0, 1, 0, 0, 1, 0],
    extrapolate: 'clamp',
  });
  const mascotScaleY = Animated.add(1, Animated.multiply(chomp, -0.05));
  const bobY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });

  return (
    <View style={[{ width: size * 1.3, height: size * 1.15, alignItems: 'center' }, style]}>
      <Animated.View style={{ transform: [{ translateY: bobY }, { scaleY: mascotScaleY }] }}>
        <AnimatedMascot size={size} mood="happy" hideHands decorative />
      </Animated.View>
      {/* hands stay at the mouth; the apple is eaten down bite by bite, then a fresh one appears */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          left: size * 0.65 - appleSize / 2 + size * 0.04,
          top: size * 0.5,
          width: appleSize,
          height: appleSize,
          transform: [{ translateY: appleY }],
        }}
      >
        <Animated.View style={{ opacity: appleOpacity, transform: [{ scale: appleScale }] }}>
          <Svg width={appleSize} height={appleSize} viewBox="0 0 40 40">
            <Path d="M20 10 C 14 5, 4 9, 5 21 C 6 32, 14 37, 20 34 C 26 37, 34 32, 35 21 C 36 9, 26 5, 20 10 Z" fill="#E5383B" />
            <Ellipse cx="13" cy="19" rx="3" ry="6" fill="#FFFFFF" opacity={0.28} />
            <Path d="M20 10 C 20 6, 21 4, 23 2" stroke="#6B3E1B" strokeWidth={2.2} strokeLinecap="round" fill="none" />
            <Path d="M22 6 C 26 2, 31 3, 32 5 C 29 8, 25 8, 22 6 Z" fill="#17CC17" />
          </Svg>
        </Animated.View>
        {[-1, 1].map((side) => (
          <Svg
            key={side}
            width={handSize}
            height={handSize}
            viewBox="0 0 30 30"
            style={{
              position: 'absolute',
              top: appleSize * 0.42,
              left: side < 0 ? -handSize * 0.55 : appleSize - handSize * 0.45,
            }}
          >
            <Defs>
              <LinearGradient id={`skin${side}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#7CF97C" />
                <Stop offset="1" stopColor="#12B812" />
              </LinearGradient>
            </Defs>
            <Circle cx="15" cy="15" r="13" fill={`url(#skin${side})`} stroke="#0A7A0A" strokeOpacity={0.5} strokeWidth={1.6} />
            <Ellipse cx="10" cy="9" rx="4" ry="2.4" fill="#FFFFFF" opacity={0.4} />
            <Path d="M9 18 Q15 22 21 18" stroke="#0A7A0A" strokeOpacity={0.45} strokeWidth={1.6} strokeLinecap="round" fill="none" />
          </Svg>
        ))}
      </Animated.View>    </View>
  );
};

export default EatingMascot;
