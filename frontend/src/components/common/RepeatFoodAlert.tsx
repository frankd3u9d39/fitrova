import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AnimatedMascot } from './AnimatedMascot';
import { theme } from '../../theme';

const ALERT_RED = '#E53935';

interface Props {
  foodName: string;
  count: number;
  cardBg: string;
  textColor: string;
  mutedColor: string;
  onDismiss?: () => void;
}

/**
 * Shown when the same food has been logged several times in a day.
 * The mascot wobbles with a startled face while one little food token pops up
 * per repeat, so the repetition is visible at a glance, not just stated.
 */
export const RepeatFoodAlert: React.FC<Props> = ({ foodName, count, cardBg, textColor, mutedColor, onDismiss }) => {
  const wobble = useRef(new Animated.Value(0)).current;
  const pops = useRef(Array.from({ length: Math.min(count, 5) }, () => new Animated.Value(0))).current;

  useEffect(() => {
    const wob = Animated.loop(
      Animated.sequence([
        Animated.timing(wobble, { toValue: 1, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(wobble, { toValue: -1, duration: 520, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(wobble, { toValue: 0, duration: 260, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.delay(900),
      ]),
    );
    // tokens pop in one after another, hold, then reset
    const popLoop = Animated.loop(
      Animated.sequence([
        Animated.stagger(
          260,
          pops.map((p) => Animated.spring(p, { toValue: 1, friction: 4, tension: 140, useNativeDriver: false })),
        ),
        Animated.delay(1800),
        Animated.parallel(pops.map((p) => Animated.timing(p, { toValue: 0, duration: 220, useNativeDriver: false }))),
        Animated.delay(500),
      ]),
    );
    wob.start();
    popLoop.start();
    return () => {
      wob.stop();
      popLoop.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rotate = wobble.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-7deg', '0deg', '7deg'] });

  return (
    <View
      style={[styles.card, { backgroundColor: cardBg }]}
      accessible
      accessibilityLabel={`${foodName} logged ${count} times today. Try mixing up your meals.`}
    >
      <View style={styles.mascotWrap}>
        <Animated.View style={{ transform: [{ rotate }] }}>
          <AnimatedMascot key="repeat" size={68} mood="surprised" tone="red" decorative />
        </Animated.View>
      </View>

      <View style={styles.body}>
        <Text style={[styles.title, { color: ALERT_RED }]} numberOfLines={2}>
          {foodName} again?
        </Text>
        <Text style={[styles.message, { color: mutedColor }]}>
          That is {count} times today. Mix it up so you get a wider range of nutrients.
        </Text>
        <View style={styles.tokens}>
          {pops.map((p, i) => (
            <Animated.View
              key={i}
              style={[
                styles.token,
                { opacity: p, transform: [{ scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] },
              ]}
            >
              <Ionicons name="restaurant" size={12} color={ALERT_RED} />
            </Animated.View>
          ))}
          {count > pops.length ? <Text style={styles.more}>+{count - pops.length}</Text> : null}
        </View>
      </View>

      {onDismiss ? (
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={10} onPress={onDismiss} style={styles.close}>
          <Ionicons name="close" size={18} color={mutedColor} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    padding: 16,
    marginBottom: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    ...theme.shadows.sm,
  },
  mascotWrap: {
    width: 76,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    paddingLeft: 8,
    paddingRight: 18,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  message: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 10,
  },
  tokens: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  token: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  more: {
    fontSize: 12,
    fontWeight: '700',
    color: ALERT_RED,
  },
  close: {
    position: 'absolute',
    top: 12,
    right: 12,
  },
});

export default RepeatFoodAlert;
