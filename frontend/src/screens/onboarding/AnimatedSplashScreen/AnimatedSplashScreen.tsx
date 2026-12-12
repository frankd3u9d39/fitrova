import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Image, Animated, Easing, View, Dimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { theme } from '../../../theme';
import { AnimatedMascot, MascotMood } from '../../../components/common/AnimatedMascot';

const { width } = Dimensions.get('window');

const LOGO_SIZE = width * 0.5;
const MASCOT_SIZE = width * 0.3;
// Mascot stands just behind the logo (slight overlap so it reads as pushing it).
const MASCOT_GAP = MASCOT_SIZE * 0.7;
// Start far enough left that both mascot and logo are fully off-screen.
const START_X = -(width / 2 + LOGO_SIZE / 2 + MASCOT_GAP + 20);

interface AnimatedSplashScreenProps {
  onAnimationComplete: () => void;
}

export const AnimatedSplashScreen: React.FC<AnimatedSplashScreenProps> = ({ onAnimationComplete }) => {
  const [mood, setMood] = useState<MascotMood>('push');

  const pushX = useRef(new Animated.Value(START_X)).current; // group travel
  const lean = useRef(new Animated.Value(0)).current; // 0..1 forward lean while pushing
  const logoPop = useRef(new Animated.Value(1)).current; // little bump when the logo lands
  const fadeAnimScreen = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    SplashScreen.hideAsync().catch((error) => {
      console.warn('Could not hide native splash screen:', error);
    });

    Animated.sequence([
      Animated.delay(250),

      // Step 1: mascot leans in and shoves the logo to the centre of the screen.
      Animated.parallel([
        Animated.timing(lean, {
          toValue: 1,
          duration: 350,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pushX, {
          toValue: 0,
          duration: 1700,
          easing: Easing.bezier(0.22, 0.8, 0.3, 1), // strong start, soft landing
          useNativeDriver: true,
        }),
      ]),

      // Step 2: logo lands (tiny bump), mascot straightens up and celebrates.
      Animated.parallel([
        Animated.timing(lean, {
          toValue: 0,
          duration: 450,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(logoPop, {
            toValue: 1.06,
            duration: 160,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.spring(logoPop, {
            toValue: 1,
            friction: 4,
            tension: 120,
            useNativeDriver: true,
          }),
        ]),
      ]),

      // Step 3: hold, then fade everything out.
      Animated.delay(1400),
      Animated.timing(fadeAnimScreen, {
        toValue: 0,
        duration: 400,
        useNativeDriver: true,
      }),
    ]).start(() => {
      onAnimationComplete();
    });

    // Mood changes line up with the choreography (250ms delay + 1700ms push).
    const arrive = setTimeout(() => setMood('proud'), 250 + 1500);
    return () => clearTimeout(arrive);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const leanRotate = lean.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '0deg'] });
  const leanShift = lean.interpolate({ inputRange: [0, 1], outputRange: [-18, 0] });

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnimScreen }]}>
      <LinearGradient
        colors={[theme.colors.white, '#F0F4F2']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* Group is sized to the logo so the logo ends exactly at screen centre. */}
      <Animated.View style={[styles.group, { transform: [{ translateX: pushX }] }]}>
        <Animated.View style={[styles.logoWrap, { transform: [{ scale: logoPop }] }]}>
          <Image
            source={require('../../../../assets/Logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.mascotWrap,
            { transform: [{ translateX: leanShift }, { rotate: leanRotate }] },
          ]}
        >
          <AnimatedMascot key={mood} size={MASCOT_SIZE} mood={mood} stride={lean} decorative />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  group: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  mascotWrap: {
    position: 'absolute',
    right: LOGO_SIZE - 4, // sits against the logo's left edge
    bottom: LOGO_SIZE * 0.5 - MASCOT_SIZE * 0.5 - LOGO_SIZE * 0.05,
    marginRight: -(MASCOT_SIZE - MASCOT_GAP),
    transformOrigin: 'bottom center',
  } as any,
});
