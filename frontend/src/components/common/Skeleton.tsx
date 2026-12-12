import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, ViewStyle, AccessibilityInfo } from 'react-native';
import { theme } from '../../theme';

interface SkeletonProps {
  width?: import('react-native').DimensionValue;
  height?: number;
  borderRadius?: number;
  style?: ViewStyle;
}

export const Skeleton: React.FC<SkeletonProps> = ({
  width = '100%',
  height = 20,
  borderRadius = theme.borderRadius.sm,
  style,
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;

    // Respect the OS "reduce motion" setting: show a static placeholder instead of pulsing.
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduceMotion) => {
        if (cancelled) return;
        if (reduceMotion) {
          animatedValue.setValue(0.5);
          return;
        }
        loop = Animated.loop(
          Animated.sequence([
            Animated.timing(animatedValue, { toValue: 1, duration: 1000, useNativeDriver: true }),
            Animated.timing(animatedValue, { toValue: 0, duration: 1000, useNativeDriver: true }),
          ])
        );
        loop.start();
      });

    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, []);

  const opacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0.3, 0.7],
  });
  // (value 0.5 above maps to a mid opacity for the static reduce-motion state)

  return (
    <Animated.View
      style={[
        styles.skeleton,
        {
          width,
          height,
          borderRadius,
          opacity,
        },
        style,
      ]}
    />
  );
};

// Preset skeleton components
export const SkeletonCard: React.FC = () => (
  <View style={styles.card}>
    <Skeleton width="60%" height={24} style={{ marginBottom: 12 }} />
    <Skeleton width="100%" height={16} style={{ marginBottom: 8 }} />
    <Skeleton width="80%" height={16} />
  </View>
);

export const SkeletonCircle: React.FC<{ size: number }> = ({ size }) => (
  <Skeleton width={size} height={size} borderRadius={size / 2} />
);

export const SkeletonText: React.FC<{ lines?: number }> = ({ lines = 3 }) => (
  <View>
    {Array.from({ length: lines }).map((_, index) => (
      <Skeleton
        key={index}
        width={index === lines - 1 ? '60%' : '100%'}
        height={16}
        style={{ marginBottom: 8 }}
      />
    ))}
  </View>
);

const styles = StyleSheet.create({
  skeleton: {
    backgroundColor: theme.colors.borderLight,
  },
  card: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    ...theme.shadows.sm,
  },
});
