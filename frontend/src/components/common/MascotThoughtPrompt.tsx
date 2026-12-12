import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { AnimatedMascot } from './AnimatedMascot';
import { theme } from '../../theme';

interface Props {
  visible: boolean;
  tag?: string;
  title: string;
  message: string;
  primaryLabel: string;
  secondaryLabel: string;
  onPrimary: () => void;
  onSecondary: () => void;
  /** Wait this long (ms) before the mascot walks in, so another mascot can walk off first. */
  enterDelay?: number;
  cardBg: string;
  textColor: string;
  mutedColor: string;
  borderColor: string;
  /** Distance from the bottom of the screen (keeps it above the tab bar). */
  bottomOffset?: number;
}

const MASCOT = 64;

/**
 * A small mascot walks in from the right and "thinks" a speech cloud that carries
 * the message and its buttons. Replaces a blocking modal with something friendlier.
 */
export const MascotThoughtPrompt: React.FC<Props> = ({
  visible, tag, title, message, primaryLabel, secondaryLabel, onPrimary, onSecondary,
  enterDelay = 0, cardBg, textColor, mutedColor, borderColor, bottomOffset = 110,
}) => {
  const { width } = useWindowDimensions();
  const [mounted, setMounted] = useState(visible);
  const [walking, setWalking] = useState(false);
  const x = useRef(new Animated.Value(width)).current;
  const stride = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const cloud = useRef(new Animated.Value(0)).current;
  const loops = useRef<Animated.CompositeAnimation[]>([]).current;

  const startWalkCycle = () => {
    setWalking(true);
    const s = Animated.loop(
      Animated.sequence([
        Animated.timing(stride, { toValue: 1, duration: 230, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
        Animated.timing(stride, { toValue: 0, duration: 230, easing: Easing.inOut(Easing.quad), useNativeDriver: false }),
      ]),
    );
    const h = Animated.loop(
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 115, useNativeDriver: false }),
        Animated.timing(hop, { toValue: 0, duration: 115, useNativeDriver: false }),
      ]),
    );
    loops.push(s, h);
    s.start();
    h.start();
  };
  const stopWalkCycle = () => {
    loops.splice(0).forEach((l) => l.stop());
    stride.setValue(0);
    hop.setValue(0);
    setWalking(false);
  };

  useEffect(() => {
    let cancelled = false;
    if (visible) {
      setMounted(true);
      x.setValue(width);
      cloud.setValue(0);
      const timer = setTimeout(() => {
        if (cancelled) return;
        startWalkCycle();
        Animated.timing(x, { toValue: 0, duration: 1700, easing: Easing.out(Easing.quad), useNativeDriver: false }).start(({ finished }) => {
          if (!finished || cancelled) return;
          stopWalkCycle();
          Animated.spring(cloud, { toValue: 1, friction: 6, tension: 90, useNativeDriver: false }).start();
        });
      }, enterDelay);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }
    if (mounted) {
      Animated.timing(cloud, { toValue: 0, duration: 180, useNativeDriver: false }).start(() => {
        if (cancelled) return;
        startWalkCycle();
        Animated.timing(x, { toValue: width, duration: 1100, easing: Easing.in(Easing.quad), useNativeDriver: false }).start(() => {
          stopWalkCycle();
          if (!cancelled) setMounted(false);
        });
      });
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  if (!mounted) return null;

  const hopY = hop.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
  const cloudScale = cloud.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: bottomOffset }]}>
      {/* the thought cloud: main bubble plus two trailing bubbles pointing down to the mascot's head */}
      <Animated.View
        pointerEvents={visible ? 'auto' : 'none'}
        style={{ opacity: cloud, transform: [{ scale: cloudScale }], transformOrigin: 'bottom right' as any }}
      >
        <View style={[styles.cloud, { backgroundColor: cardBg, borderColor }]}>
          {tag ? <Text style={styles.tag}>{tag}</Text> : null}
          <Text style={[styles.title, { color: textColor }]}>{title}</Text>
          <Text style={[styles.message, { color: mutedColor }]}>{message}</Text>
          <View style={styles.actions}>
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} style={styles.primary} onPress={onPrimary}>
              <Text style={styles.primaryText}>{primaryLabel}</Text>
              <View style={styles.primaryArrow}>
                <Feather name="arrow-up-right" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.7} style={styles.secondary} onPress={onSecondary}>
              <Text style={[styles.secondaryText, { color: mutedColor }]}>{secondaryLabel}</Text>
            </TouchableOpacity>
          </View>
        </View>
        <View style={styles.tail}>
          <View style={[styles.bubble, { width: 14, height: 14, backgroundColor: cardBg, borderColor }]} />
          <View style={[styles.bubble, { width: 8, height: 8, backgroundColor: cardBg, borderColor, marginRight: 14 }]} />
        </View>
      </Animated.View>

      <Animated.View style={{ alignSelf: 'flex-end', transform: [{ translateX: x }, { translateY: hopY }] }}>
        <AnimatedMascot
          key={walking ? 'walk' : 'think'}
          size={MASCOT}
          mood={walking ? 'happy' : 'thinking'}
          stride={walking ? stride : undefined}
          decorative
        />
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    paddingBottom: 12,
    overflow: 'hidden', // the mascot walks in/out past the screen edge without widening the page
    zIndex: 50,
  },
  cloud: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 18,
    ...theme.shadows.md,
  },
  tag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    color: theme.colors.primaryText,
    marginBottom: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    marginBottom: 6,
  },
  message: {
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 14,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  primary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: theme.colors.primary,
    borderRadius: 999,
    paddingLeft: 18,
    paddingRight: 4,
    paddingVertical: 4,
  },
  primaryText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.onPrimary,
  },
  primaryArrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondary: {
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  secondaryText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tail: {
    alignItems: 'flex-end',
    gap: 3,
    marginTop: 4,
    paddingRight: 26,
  },
  bubble: {
    borderRadius: 10,
    borderWidth: 1,
  },
});

export default MascotThoughtPrompt;
