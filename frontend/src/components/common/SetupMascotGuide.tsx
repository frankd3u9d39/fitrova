import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { AnimatedMascot, MascotMood } from './AnimatedMascot';
import { theme } from '../../theme';

/**
 * The mascot as a coach for the profile setup steps: a small mascot with a speech bubble.
 * The bubble pops in again whenever the message changes, so it feels like the mascot is
 * reacting to what the user picks.
 */
interface Props {
  message: string;
  mood?: MascotMood;
  size?: number;
}

export const SetupMascotGuide: React.FC<Props> = ({ message, mood = 'wave', size = 64 }) => {
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
  }, [message, pop]);

  return (
    <View style={styles.row}>
      <AnimatedMascot size={size} mood={mood} decorative />
      <Animated.View
        style={[
          styles.bubble,
          {
            opacity: pop,
            transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          },
        ]}
        accessibilityLiveRegion="polite"
      >
        <View style={styles.tail} />
        <Text style={styles.text}>{message}</Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
  bubble: {
    flex: 1,
    backgroundColor: theme.colors.primaryAlpha,
    borderColor: 'rgba(23, 204, 23, 0.35)',
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  tail: {
    position: 'absolute',
    left: -7,
    top: '50%',
    marginTop: -6,
    width: 12,
    height: 12,
    backgroundColor: '#EBFAEB',
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(23, 204, 23, 0.35)',
    transform: [{ rotate: '45deg' }],
  },
  text: {
    ...theme.typography.body,
    fontSize: 14,
    lineHeight: 20,
    color: theme.colors.text,
    fontWeight: '600',
  },
});

export default SetupMascotGuide;
