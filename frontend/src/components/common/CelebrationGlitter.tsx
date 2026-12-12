import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

/**
 * Celebration effects. Each variant is a different animation so every finished exercise feels new:
 *  - confetti: paper confetti and sparkles rain down
 *  - hearts:   hearts float up and sway
 *  - burst:    pieces explode outward from the mascot, again and again
 *  - sparkles: four-point sparkles twinkle in place
 *  - stars:    gold stars drift up while spinning
 *  - bubbles:  soft bubbles rise and fade
 */
export type GlitterVariant = 'confetti' | 'hearts' | 'burst' | 'sparkles' | 'stars' | 'bubbles';

const PALETTES: Record<GlitterVariant, string[]> = {
  confetti: ['#17CC17', '#7CF07C', '#FFD54A', '#FFFFFF', '#FF8FB1', '#7FD6FF'],
  hearts: ['#FF5C8A', '#FF8FB1', '#FFB3C7', '#E53935', '#FF7AA2'],
  burst: ['#17CC17', '#FFD54A', '#FF8A3D', '#FFFFFF', '#7FD6FF', '#B28DFF'],
  sparkles: ['#FFD54A', '#FFFFFF', '#7CF07C', '#7FD6FF', '#FFF3B0'],
  stars: ['#FFD54A', '#FFC107', '#FFE98A', '#FFFFFF', '#FFB300'],
  bubbles: ['#7FD6FF', '#B8F0FF', '#7CF07C', '#CFFFD0', '#FFFFFF'],
};

interface Piece {
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
  duration: number;
  sway: number;
  spin: number;
  angle: number;
  dist: number;
  star: boolean;
}

export const CelebrationGlitter: React.FC<{ variant?: GlitterVariant; count?: number }> = ({ variant = 'confetti', count }) => {
  const { width, height } = useWindowDimensions();
  const n = count ?? (variant === 'burst' ? 30 : variant === 'sparkles' ? 26 : variant === 'hearts' ? 18 : 30);

  const pieces = useMemo<Piece[]>(
    () =>
      Array.from({ length: n }, (_, i) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        size: 8 + Math.random() * (variant === 'hearts' || variant === 'stars' ? 14 : 9),
        color: PALETTES[variant][i % PALETTES[variant].length],
        delay: Math.random() * (variant === 'burst' ? 500 : 2600),
        duration: variant === 'burst' ? 1500 + Math.random() * 700 : 2800 + Math.random() * 2600,
        sway: 14 + Math.random() * 26,
        spin: (Math.random() > 0.5 ? 1 : -1) * (360 + Math.random() * 540),
        angle: (i / n) * Math.PI * 2 + Math.random() * 0.4,
        dist: 110 + Math.random() * Math.min(width, height) * 0.45,
        star: i % 4 === 0,
      })),
    [n, width, height, variant],
  );

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Glitter key={variant + i} piece={p} variant={variant} width={width} height={height} />
      ))}
    </View>
  );
};

const Glitter: React.FC<{ piece: Piece; variant: GlitterVariant; width: number; height: number }> = ({ piece, variant, width, height }) => {
  const t = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(piece.delay),
        Animated.timing(t, {
          toValue: 1,
          duration: piece.duration,
          easing: variant === 'burst' ? Easing.out(Easing.quad) : Easing.linear,
          useNativeDriver: false,
        }),
        Animated.timing(t, { toValue: 0, duration: 0, useNativeDriver: false }),
        ...(variant === 'burst' ? [Animated.delay(450)] : []),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [piece, t, variant]);

  const sway = t.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, piece.sway, 0, -piece.sway, 0] });
  const rotate = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${piece.spin}deg`] });

  let left = piece.x;
  let top = 0;
  let opacity: Animated.AnimatedInterpolation<number> | number = 1;
  const transforms: any[] = [];

  if (variant === 'confetti') {
    transforms.push({ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [-30, height + 30] }) }, { translateX: sway }, { rotate });
    opacity = t.interpolate({ inputRange: [0, 0.08, 0.85, 1], outputRange: [0, 1, 1, 0] });
  } else if (variant === 'hearts' || variant === 'stars' || variant === 'bubbles') {
    // rise from the bottom
    transforms.push({ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [height + 30, -40] }) }, { translateX: sway });
    if (variant === 'stars') transforms.push({ rotate });
    if (variant === 'bubbles') transforms.push({ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.3] }) });
    opacity = t.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 0.9, 0] });
  } else if (variant === 'sparkles') {
    // twinkle in place
    left = piece.x;
    top = piece.y;
    transforms.push({ scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1.15, 0] }) }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) });
    opacity = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] });
  } else {
    // burst from the mascot's chest
    left = width / 2;
    top = height * 0.3;
    transforms.push(
      { translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(piece.angle) * piece.dist] }) },
      { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(piece.angle) * piece.dist + 40 * 1] }) },
      { rotate },
    );
    opacity = t.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] });
  }

  let body: React.ReactNode;
  if (variant === 'hearts') {
    body = <Ionicons name="heart" size={piece.size + 6} color={piece.color} />;
  } else if (variant === 'stars') {
    body = <Ionicons name="star" size={piece.size + 4} color={piece.color} />;
  } else if (variant === 'bubbles') {
    body = (
      <View
        style={{
          width: piece.size * 1.8,
          height: piece.size * 1.8,
          borderRadius: piece.size,
          borderWidth: 2,
          borderColor: piece.color,
          backgroundColor: piece.color + '33',
        }}
      />
    );
  } else if (variant === 'sparkles' || piece.star) {
    const s = piece.size * 1.6;
    body = (
      <View style={{ width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ position: 'absolute', width: s, height: 2.5, borderRadius: 2, backgroundColor: piece.color }} />
        <View style={{ position: 'absolute', width: 2.5, height: s, borderRadius: 2, backgroundColor: piece.color }} />
      </View>
    );
  } else {
    body = <View style={{ width: piece.size, height: piece.size * 0.55, borderRadius: 2, backgroundColor: piece.color }} />;
  }

  return (
    <Animated.View style={{ position: 'absolute', left, top, opacity, transform: transforms }}>
      {body}
    </Animated.View>
  );
};

export default CelebrationGlitter;
