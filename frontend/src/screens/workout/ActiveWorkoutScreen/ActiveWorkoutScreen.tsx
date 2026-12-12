import { CustomAlert } from '../../../components/common/CustomAlert';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Alert,
  ActivityIndicator,
  ScrollView,
  Dimensions,
  Platform,
  StatusBar,
  TextInput,
  Linking,
  Modal
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons, Feather } from '@expo/vector-icons';
import { WebView } from 'react-native-webview';
import YoutubePlayer from 'react-native-youtube-iframe';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../navigation/types';
import { completeWorkout, getExerciseHistory, logExerciseSet, ExerciseHistory } from '../../../services/api/workoutService';
import { theme } from '../../../theme';
import { iosLight } from '../../../theme/ios';
import { Svg, Circle } from 'react-native-svg';
import { AnimatedMascot, MascotMood } from '../../../components/common/AnimatedMascot';
import { CelebrationGlitter, GlitterVariant } from '../../../components/common/CelebrationGlitter';
import { MascotThoughtPrompt } from '../../../components/common/MascotThoughtPrompt';

// iOS-token-backed palette — same key names the screen already uses
// throughout, so every existing COLORS.X reference below just picks up
// the app's real design system instead of this screen's old one-off
// Material-3-flavored greens.
const COLORS = {
  PRIMARY: iosLight.tintDark,
  PRIMARY_CONTAINER: iosLight.tint,
  ON_PRIMARY_CONTAINER: '#FFFFFF',
  BACKGROUND: iosLight.groupedBackground,
  SURFACE: iosLight.secondaryGroupedBackground,
  OUTLINE: iosLight.secondaryLabel,
  OUTLINE_VARIANT: iosLight.separator,
  TEXT: iosLight.label,
  TEXT_VARIANT: iosLight.secondaryLabel,
};


const { width } = Dimensions.get('window');

type Props = NativeStackScreenProps<RootStackParamList, 'ActiveWorkout'>;

export const ActiveWorkoutScreen = ({ route, navigation }: Props) => {
  const insets = useSafeAreaInsets();
  
  const safeGoBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Main' as any);
    }
  };
  
  // Defensive handling to prevent "undefined" convert crashes
  const params = (route.params as any) || {};
  const workout = params.workout || null;
  const userId = params.userId || 1;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [videoError, setVideoError] = useState(false);
  
  // Premium UX: Rest Mode
  const [isRestMode, setIsRestMode] = useState(false);
  const [restTimeLeft, setRestTimeLeft] = useState(30); // 30s default
  const [activeTab, setActiveTab] = useState<'How To' | 'Tips'>('How To');

  // Real set logging — weight/reps per set, prefilled from the last time
  // this exercise was performed, with PR detection against personal_records.
  const [exerciseHistory, setExerciseHistory] = useState<ExerciseHistory | null>(null);
  const [setLogs, setSetLogs] = useState<{ weight: string; reps: string; logged: boolean; isPr: boolean }[]>([]);
  const [loggingSetIndex, setLoggingSetIndex] = useState<number | null>(null);
  const [prToast, setPrToast] = useState<string | null>(null);

  // Guard against missing workout or exercises data
  if (!workout || !workout.exercises) {
    return (
      <View style={[styles.errorContainer, { paddingTop: insets.top }]}>
        <Ionicons name="alert-circle-outline" size={60} color="#EF4444" />
        <Text style={styles.errorText}>No workout data available.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.finishBtn} onPress={safeGoBack}>
          <Text style={styles.finishBtnText}>GO BACK</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const currentExercise = workout.exercises[currentIndex];

  // Provide defensive duration fallback if undefined
  const defaultDuration = typeof currentExercise !== 'string' && currentExercise.duration ? currentExercise.duration : 60;

  const [timeLeft, setTimeLeft] = useState(defaultDuration);
  const [isTimerRunning, setIsTimerRunning] = useState(false);

  // Reset timer whenever the exercise changes
  useEffect(() => {
    setIsTimerRunning(false);
    setVideoError(false);
    const fallback = typeof currentExercise !== 'string' && currentExercise.duration ? currentExercise.duration : 60;
    setTimeLeft(fallback);
  }, [currentIndex, currentExercise]);

  // Load this exercise's history and reset the set-logging rows whenever
  // the exercise changes, prefilling weight/reps from the last session.
  useEffect(() => {
    const exerciseName = typeof currentExercise === 'string' ? currentExercise : currentExercise.name;
    const rawSets = typeof currentExercise !== 'string' ? parseInt(String(currentExercise.sets ?? '3'), 10) : 3;
    const setCount = Math.min(Math.max(Number.isFinite(rawSets) && rawSets > 0 ? rawSets : 3, 1), 8);

    setSetLogs(Array.from({ length: setCount }, () => ({ weight: '', reps: '', logged: false, isPr: false })));
    setExerciseHistory(null);

    let cancelled = false;
    getExerciseHistory(userId, exerciseName).then((history) => {
      if (cancelled) return;
      setExerciseHistory(history);
      setSetLogs((prev) => prev.map((row, i) => {
        const prior = history.previous_sets.find((s) => s.set_number === i + 1);
        if (!prior) return row;
        return {
          ...row,
          weight: prior.weight_kg !== null ? String(prior.weight_kg) : row.weight,
          reps: prior.reps !== null ? String(prior.reps) : row.reps,
        };
      }));
    });

    return () => { cancelled = true; };
  }, [currentIndex]);

  const updateSetField = (index: number, field: 'weight' | 'reps', value: string) => {
    setSetLogs((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value, logged: false } : r)));
  };

  const handleLogSet = async (index: number) => {
    const exerciseName = typeof currentExercise === 'string' ? currentExercise : currentExercise.name;
    const row = setLogs[index];
    const weightNum = row.weight.trim() !== '' ? parseFloat(row.weight) : null;
    const repsNum = row.reps.trim() !== '' ? parseInt(row.reps, 10) : null;

    if (weightNum === null && repsNum === null) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    setLoggingSetIndex(index);
    try {
      const result = await logExerciseSet(userId, exerciseName, index + 1, weightNum, repsNum);
      setSetLogs((prev) => prev.map((r, i) => (i === index ? { ...r, logged: true, isPr: result.is_pr } : r)));
      if (result.is_pr) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setPrToast(`New PR! ${weightNum}kg`);
        setTimeout(() => setPrToast(null), 2500);
      } else {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      }
    } catch (e) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      CustomAlert.alert('Could not log set', 'Please check your connection and try again.');
    } finally {
      setLoggingSetIndex(null);
    }
  };

  // Handle countdown interval
  useEffect(() => {
    let interval: ReturnType<typeof setTimeout>;

    if (isRestMode && restTimeLeft > 0) {
      interval = setInterval(() => {
        setRestTimeLeft((prev) => {
          if (prev === 4) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          if (prev === 1) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          return prev - 1;
        });
      }, 1000);
    } else if (isRestMode && restTimeLeft === 0) {
      setIsRestMode(false);
      setRestTimeLeft(30);
      setIsTimerRunning(true);
    } else if (isTimerRunning && timeLeft > 0) {
      interval = setInterval(() => {
        setTimeLeft((prev) => {
           if (prev === 4) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
           return prev - 1;
        });
      }, 1000);
    } else if (timeLeft === 0 && isTimerRunning) {
      setIsTimerRunning(false);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      handleNext(); 
    }

    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timeLeft, isRestMode, restTimeLeft, currentIndex, workout.exercises.length]);

  if (!currentExercise) {
    return (
      <View style={[styles.errorContainer, { paddingTop: insets.top }]}>
        <Text style={styles.errorText}>No exercises found for this workout.</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.finishBtn} onPress={safeGoBack}>
          <Text style={styles.finishBtnText}>GO BACK</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isLastExercise = currentIndex === workout.exercises.length - 1;
  const imageUrl = typeof currentExercise !== 'string' && currentExercise.image_url
    ? currentExercise.image_url
    : 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=80';

  const videoUrl = typeof currentExercise !== 'string' && currentExercise.video_url
    ? currentExercise.video_url
    : null;

  const player = useVideoPlayer(videoUrl || '', player => {
    if (videoUrl && !videoUrl.includes('youtube.com') && !videoUrl.includes('youtu.be')) {
      player.loop = true;
      player.muted = true;
      player.play();
    }
  });

  const getYoutubeId = (url: string) => {
    if (!url) return null;
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : null;
  };

  const youtubeId = videoUrl ? getYoutubeId(videoUrl) : null;
  
  const [youtubeError, setYoutubeError] = useState(false);
  // The demo shows a clear poster with a play button first; the embedded player only loads on tap.
  const [demoStarted, setDemoStarted] = useState(false);
  const [heroWidth, setHeroWidth] = useState(width - 40);
  // Sharpest poster YouTube has; falls back to the standard one if this size doesn't exist for the video.
  const [thumbFallback, setThumbFallback] = useState(false);
  // Buffy is the way into the AI form check: she walks in and asks, and if you say "Not now" she walks
  // away and comes back to ask again 10 minutes later.
  const [nudgeVisible, setNudgeVisible] = useState(false);
  const nudgeTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const NUDGE_REPEAT_MS = 10 * 60 * 1000;
  const NUDGE_FIRST_MS = 5 * 1000;
  const NUDGE_IGNORED_MS = 30 * 1000;
  const scheduleNudge = (ms: number) => {
    if (nudgeTimer.current) clearTimeout(nudgeTimer.current);
    nudgeTimer.current = setTimeout(() => {
      setNudgeVisible(true);
      // not answered: she wanders off by herself and tries again later
      nudgeTimer.current = setTimeout(() => dismissNudge(), NUDGE_IGNORED_MS);
    }, ms);
  };
  const dismissNudge = () => {
    setNudgeVisible(false);
    scheduleNudge(NUDGE_REPEAT_MS);
  };
  useEffect(() => {
    scheduleNudge(NUDGE_FIRST_MS);
    return () => { if (nudgeTimer.current) clearTimeout(nudgeTimer.current); };
  }, []);  // Shown after the last exercise: Buffy celebrates the milestone this workout reached
  const [finished, setFinished] = useState<{ total: number | null; streak: number; badges: string[] } | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [modalPlaying, setModalPlaying] = useState(true);
  const winW = Dimensions.get('window').width;
  const expandedH = Math.min(Dimensions.get('window').height * 0.78, winW * 1.9);
  // Vertical (Shorts-style) clips are letterboxed inside a 16:9 player; ask YouTube for the clip's shape
  // so the frame can be filled by the clip itself.
  const [isPortrait, setIsPortrait] = useState(false);
  useEffect(() => {
    setIsPortrait(false);
    if (!youtubeId) return;
    let cancelled = false;
    // YouTube's metadata always reports a wide shape, so look at the poster instead: a vertical clip has
    // flat grey bars down both sides. (Web only; phones keep the standard 16:9 frame.)
    const doc: any = (globalThis as any).document;
    if (Platform.OS !== 'web' || !doc) return;
    const img: any = new (globalThis as any).Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = doc.createElement('canvas');
        c.width = 64; c.height = 48;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 64, 48);
        const lum = (x: number, y: number) => { const p = ctx.getImageData(x, y, 1, 1).data; return (p[0] + p[1] + p[2]) / 3; };
        const spread = (x0: number, x1: number) => {
          const v: number[] = [];
          for (let y = 2; y < 46; y += 4) for (let x = x0; x < x1; x += 2) v.push(lum(x, y));
          const mean = v.reduce((a, b) => a + b, 0) / v.length;
          return Math.sqrt(v.reduce((a, b) => a + (b - mean) * (b - mean), 0) / v.length);
        };
        const bars = Math.max(spread(1, 14), spread(50, 63));
        const middle = spread(22, 42);
        if (!cancelled && bars < 24 && middle > bars * 2.5) setIsPortrait(true);
      } catch (e) { }
    };
    img.src = 'https://img.youtube.com/vi/' + youtubeId + '/hqdefault.jpg';
    return () => { cancelled = true; };
  }, [youtubeId]);
  const thumbUrl = youtubeId ? 'https://img.youtube.com/vi/' + youtubeId + (thumbFallback ? '/hqdefault.jpg' : '/sddefault.jpg') : null;

  useEffect(() => {
    if (youtubeId) {
      console.log('📺 [YouTube]: Found ID:', youtubeId, 'from URL:', videoUrl);
      setYoutubeError(false);
    }
    setDemoStarted(false);
  }, [youtubeId, videoUrl, currentIndex]);

  const openFormCheck = () => navigation.navigate('FormCheck' as any, {
    userId,
    exercise: typeof currentExercise === 'string' ? currentExercise : currentExercise.name
  });

  const handleNext = async () => {
    if (isLastExercise) {
      try {
        setLoading(true);
        const result = await completeWorkout(userId || 1, workout.name, workout.duration);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setFinished({
          total: result.total_workouts ?? null,
          streak: result.streak_days ?? 0,
          badges: result.newly_unlocked || [],
        });
      } catch (err) {
        console.warn('AI service unavailable for logging', err);
        setFinished({ total: null, streak: 0, badges: [] });
      } finally {
        setLoading(false);
      }    } else {
      setIsRestMode(true);
      setRestTimeLeft(30);
      setCurrentIndex((prev) => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const toggleTimer = () => {
    if (timeLeft === 0) setTimeLeft(defaultDuration);
    setIsTimerRunning(!isTimerRunning);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const adjustRest = (delta: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setRestTimeLeft((prev) => Math.max(0, prev + delta));
  };

  // Between exercises Buffy celebrates with glitter and a few words of encouragement.
  // Each one has its own pose for Buffy, its own glitter and its own words.
  const CHEERS: { title: string; text: string; mood: MascotMood; glitter: GlitterVariant }[] = [
    { title: 'Nailed it!', text: 'That was strong. Shake it out, you are warming up nicely.', mood: 'celebrate', glitter: 'confetti' },
    { title: 'I love that effort!', text: 'Every rep counts and you just stacked a few more. Keep that energy.', mood: 'love', glitter: 'hearts' },
    { title: 'Beast mode on!', text: 'You showed up and pushed through. That is how progress is built.', mood: 'flex', glitter: 'burst' },
    { title: 'Smooth moves!', text: 'Clean form, steady breathing. You make it look easy.', mood: 'wink', glitter: 'sparkles' },
    { title: 'You are a star!', text: 'Do not stop now. The next one is waiting and you are ready.', mood: 'wave', glitter: 'stars' },
    { title: 'So proud of you!', text: 'Tough moves, real effort. Breathe, then let us go again.', mood: 'happy', glitter: 'bubbles' },
  ];

  const renderRestView = () => {
    const done = Math.max(currentIndex, 1);
    const total = workout.exercises.length;
    const cheer = CHEERS[(done - 1) % CHEERS.length];
    return (
      <View style={[styles.restContainer, { paddingTop: insets.top }]}>
        <CelebrationGlitter key={cheer.glitter} variant={cheer.glitter} />
        <View style={styles.restHeader}>
          <AnimatedMascot key={cheer.mood} size={170} mood={cheer.mood} label="Buffy celebrating with you" />
          <Text style={styles.cheerTitle}>{cheer.title}</Text>
          <Text style={styles.cheerText}>{cheer.text}</Text>
          <View style={styles.cheerPill}>
            <Ionicons name="checkmark-circle" size={16} color="#0B8A0B" />
            <Text style={styles.cheerPillText}>{`${done} of ${total} exercises done`}</Text>
          </View>
        </View>
        <TouchableOpacity accessibilityRole="button"
          activeOpacity={0.85}
          style={styles.cheerContinue}
          onPress={() => {
            setIsRestMode(false);
            setIsTimerRunning(true);
          }}
        >
          <Text style={styles.cheerContinueText}>{`Next exercise  ·  ${restTimeLeft}s`}</Text>
          <View style={styles.cheerContinueCircle}>
            <Ionicons name="arrow-up" size={16} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
        </TouchableOpacity>
      </View>
    );
  };
  const renderFinishedView = () => {
    const f = finished!;
    const ordinal = (n: number) => {
      const s = ['th', 'st', 'nd', 'rd'];
      const v = n % 100;
      return n + (s[(v - 20) % 10] || s[v] || s[0]);
    };
    const MILESTONES = [1, 5, 10, 25, 50, 75, 100, 150, 200, 250, 365, 500, 1000];
    const isMilestone = f.total !== null && MILESTONES.includes(f.total);
    const hasBadge = f.badges.length > 0;

    let headline = 'Workout complete!';
    let text = 'You finished every exercise. Rest well, you earned it.';
    let mood: MascotMood = 'celebrate';
    let glitter: GlitterVariant = 'confetti';
    let tag = 'WORKOUT DONE';

    if (hasBadge) {
      headline = f.badges.length > 1 ? 'New badges unlocked!' : 'New badge unlocked!';
      text = f.badges.join('  •  ');
      mood = 'flex';
      glitter = 'burst';
      tag = 'ACHIEVEMENT';
    } else if (isMilestone) {
      headline = f.total === 1 ? 'Your very first workout!' : `${ordinal(f.total as number)} workout done!`;
      text = f.total === 1 ? 'Every journey starts with one. I am so proud of you.' : 'That is a real milestone. Look how far you have come.';
      mood = 'love';
      glitter = 'hearts';
      tag = 'MILESTONE';
    } else if (f.streak >= 2) {
      headline = `${f.streak}-day streak!`;
      text = 'Showing up day after day is the whole secret. Keep it alive tomorrow.';
      mood = 'wink';
      glitter = 'stars';
      tag = 'STREAK';
    } else if (f.total !== null) {
      text = `That is workout number ${f.total}. Every one adds up.`;
      glitter = 'sparkles';
    }

    return (
      <View style={[styles.restContainer, { paddingTop: insets.top }]}>
        <CelebrationGlitter key={glitter} variant={glitter} />
        <View style={styles.restHeader}>
          <Text style={styles.finishTag}>{tag}</Text>
          <AnimatedMascot key={mood} size={150} mood={mood} label="Buffy celebrating your workout" />
          <Text style={styles.cheerTitle}>{headline}</Text>
          <Text style={styles.cheerText}>{text}</Text>
          <View style={styles.finishChips}>
            {f.total !== null ? (
              <View style={styles.cheerPill}>
                <Ionicons name="barbell" size={15} color="#0B8A0B" />
                <Text style={styles.cheerPillText}>{`${f.total} workout${f.total === 1 ? '' : 's'} total`}</Text>
              </View>
            ) : null}
            {f.streak >= 1 ? (
              <View style={styles.cheerPill}>
                <Ionicons name="flame" size={15} color="#0B8A0B" />
                <Text style={styles.cheerPillText}>{`${f.streak}-day streak`}</Text>
              </View>
            ) : null}
          </View>
        </View>
        <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} style={styles.cheerContinue} onPress={safeGoBack}>
          <Text style={styles.cheerContinueText}>Finish</Text>
          <View style={styles.cheerContinueCircle}>
            <Ionicons name="checkmark" size={20} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
      </View>
    );
  };

  if (finished) return renderFinishedView();
  if (isRestMode) return renderRestView();

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.BACKGROUND} />
      
      {/* Top Navigation Bar */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top, 10) + 10 }]}>
        <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" style={styles.iconButton} onPress={safeGoBack}>
          <Ionicons name="close" size={24} color={COLORS.TEXT} />
        </TouchableOpacity>
        <View style={styles.progressPill}>
          <Text style={styles.progressText}>{`${currentIndex + 1} of ${workout.exercises.length}`}</Text>
        </View>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Exercise Title */}
        <View style={styles.titleWrapper}>
          <Text style={styles.exerciseName}>
            {typeof currentExercise === 'string' ? currentExercise : currentExercise.name}
          </Text>
        </View>

        {/* Hero Video Section */}
        <View style={styles.heroOuter}>
        <View style={styles.heroWrapper} onLayout={(e) => setHeroWidth(e.nativeEvent.layout.width)}>
          {youtubeId && (!demoStarted || youtubeError) ? (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Play exercise demo"
              activeOpacity={0.9}
              style={styles.heroImage}
              onPress={() => {
                if (youtubeError) {
                  Linking.openURL(videoUrl as string);
                } else {
                  setDemoStarted(true);
                }
              }}
            >
              {/* Blurred copy fills the frame; the sharp poster sits on top */}
              <Image source={{ uri: thumbUrl || imageUrl }} style={[styles.heroImage, styles.heroBlur]} resizeMode="cover" blurRadius={22} />
              {/* Portrait clips come with grey bars baked into the poster, so crop to the clip itself */}
              {isPortrait ? (
                <View style={{ position: 'absolute', alignSelf: 'center', top: 0, height: heroWidth * (9 / 16), width: heroWidth * (9 / 16) * (9 / 16), overflow: 'hidden', backgroundColor: '#000' }}>
                  <Image
                    source={{ uri: thumbUrl || imageUrl }}
                    style={{ position: 'absolute', top: 0, height: heroWidth * (9 / 16), width: heroWidth * (9 / 16) * (4 / 3), left: -(heroWidth * (9 / 16) * (4 / 3) - heroWidth * (9 / 16) * (9 / 16)) / 2 }}
                    resizeMode="cover"
                    onError={() => setThumbFallback(true)}
                  />
                </View>
              ) : (
                <Image source={{ uri: thumbUrl || imageUrl }} style={[styles.heroImage, { position: 'absolute' }]} resizeMode="cover" onError={() => setThumbFallback(true)} />
              )}
              <View style={styles.heroPlayCircle}>
                <Ionicons name={youtubeError ? 'open-outline' : 'play'} size={30} color="#14141E" style={{ marginLeft: youtubeError ? 0 : 3 }} />
              </View>
              <View style={styles.heroCaption}>
                <Text style={styles.heroCaptionText}>{youtubeError ? 'Open demo on YouTube' : 'Watch how it is done'}</Text>
              </View>
            </TouchableOpacity>
          ) : youtubeId ? (
            <YoutubePlayer
              height={heroWidth * (9 / 16)}
              width={heroWidth}
              play={demoStarted}
              videoId={youtubeId}
              mute={true}
              host="https://www.youtube-nocookie.com"
              onChangeState={(state) => {
                if (state === 'playing') setIsTimerRunning(true);
                else if (state === 'paused') setIsTimerRunning(false);
              }}
              onError={(e) => {
                console.log('❌ [YouTube Error]:', e);
                setYoutubeError(true);
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              }}
              initialPlayerParams={{
                loop: true,
                playlist: youtubeId,
                controls: true,
                modestbranding: true,
                rel: false,
              }}
              webViewProps={{
                allowsFullscreenVideo: true,
                androidLayerType: 'hardware',
                origin: 'https://www.youtube-nocookie.com',
              }}
            />
          ) : videoUrl && !youtubeId ? (
            <VideoView
              player={player}
              style={styles.heroImage}
              contentFit="cover"
            />
          ) : (
            <Image source={{ uri: imageUrl }} style={styles.heroImage} />
          )}
        </View>

        {youtubeId && !youtubeError ? (
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Expand video"
            activeOpacity={0.85}
            style={styles.expandNotch}
            onPress={() => { setDemoStarted(false); setModalPlaying(true); setExpanded(true); }}
          >
            <Feather name="maximize-2" size={20} color="#14141E" />
          </TouchableOpacity>
        ) : null}
        </View>
        {/* Expanded video: as large as the phone allows */}
        {youtubeId ? (
          <Modal visible={expanded} animationType="fade" onRequestClose={() => setExpanded(false)} statusBarTranslucent>
            <View style={styles.expandedBackdrop}>
              <TouchableOpacity accessibilityLabel="Close video" accessibilityRole="button" style={[styles.expandedClose, { top: Math.max(insets.top, 12) + 8 }]} onPress={() => setExpanded(false)}>
                <Ionicons name="close" size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity activeOpacity={1} onPress={() => setModalPlaying((p) => !p)} style={{ width: winW, height: expandedH, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                <View pointerEvents={Platform.OS === 'web' ? 'auto' : 'none'} style={{ width: winW, height: winW * (9 / 16), transform: [{ scale: isPortrait ? expandedH / (winW * (9 / 16)) : 1 }] }}>
                  <YoutubePlayer
                    height={winW * (9 / 16)}
                    width={winW}
                    play={expanded && modalPlaying}
                    videoId={youtubeId}
                    mute={true}
                    host="https://www.youtube-nocookie.com"
                    initialPlayerParams={{ loop: true, playlist: youtubeId, controls: !isPortrait, modestbranding: true, rel: false }}
                    webViewProps={{ allowsFullscreenVideo: true, androidLayerType: 'hardware', origin: 'https://www.youtube-nocookie.com' }}
                  />
                </View>
                {isPortrait && !modalPlaying ? (
                  <View style={styles.heroPlayCircle}><Ionicons name="play" size={30} color="#14141E" style={{ marginLeft: 3 }} /></View>
                ) : null}
              </TouchableOpacity>
              <Text style={styles.expandedHint}>{isPortrait ? 'Tap the video to pause or play' : 'Use the player controls'}</Text>
            </View>
          </Modal>
        ) : null}
        {/* Metrics Grid */}
        <View style={styles.metricsGrid}>
          <View style={styles.metricCard}>
            <Text 
              style={[
                styles.metricValue, 
                typeof currentExercise !== 'string' && String(currentExercise.sets || '').length > 6 
                  ? { fontSize: 12, textAlign: 'center', paddingHorizontal: 4, lineHeight: 16 } 
                  : null
              ]}
              numberOfLines={2}
            >
              {typeof currentExercise !== 'string' && currentExercise.sets ? currentExercise.sets : '3'}
            </Text>
            <Text style={styles.metricLabel}>SETS</Text>
          </View>
          
          <View style={styles.metricCard}>
            <Text 
              style={[
                styles.metricValue, 
                typeof currentExercise !== 'string' && String(currentExercise.reps || '').length > 6 
                  ? { fontSize: 12, textAlign: 'center', paddingHorizontal: 4, lineHeight: 16 } 
                  : null
              ]}
              numberOfLines={2}
            >
              {typeof currentExercise !== 'string' && currentExercise.reps ? currentExercise.reps : '15'}
            </Text>
            <Text style={styles.metricLabel}>
              {typeof currentExercise !== 'string' && String(currentExercise.reps || '').toLowerCase().includes('hold') ? 'GOAL' : 'REPS'}
            </Text>
          </View>

          <View style={styles.metricCard}>
            <View style={styles.circularTimerContainer}>
              <Svg width="64" height="64" viewBox="0 0 64 64">
                <Circle 
                  cx="32" cy="32" r="28" 
                  stroke="#E7E8E9" strokeWidth="4" fill="none" 
                />
                <Circle 
                  cx="32" cy="32" r="28" 
                  stroke={COLORS.PRIMARY_CONTAINER} strokeWidth="4" fill="none" 
                  strokeDasharray="176" 
                  strokeDashoffset={176 * (1 - timeLeft / defaultDuration)}
                  strokeLinecap="round"
                  transform="rotate(-90 32 32)"
                />
              </Svg>
              <View style={styles.timerCenter}>
                <Text style={styles.timerTextSmall}>{formatTime(timeLeft)}</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Instructions Section */}
        <View style={styles.instructionsCard}>
          <View style={styles.tabHeader}>
            <TouchableOpacity accessibilityRole="button" 
              onPress={() => setActiveTab('How To')}
              style={[styles.tabButton, activeTab === 'How To' && styles.tabButtonActive]}
            >
              <Text style={[styles.tabText, activeTab === 'How To' && styles.tabTextActive]}>How To</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" 
              onPress={() => setActiveTab('Tips')}
              style={[styles.tabButton, activeTab === 'Tips' && styles.tabButtonActive]}
            >
              <Text style={[styles.tabText, activeTab === 'Tips' && styles.tabTextActive]}>Tips</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.instructionContent}>
            {activeTab === 'How To' ? (
              typeof currentExercise !== 'string' && currentExercise.instructions ? (
                (Array.isArray(currentExercise.instructions)
                  ? currentExercise.instructions
                  : typeof currentExercise.instructions === 'string'
                  ? currentExercise.instructions
                      .split(/\d+\.|\n|•/)
                      .map(s => s.trim())
                      .filter(s => s.length > 0)
                  : []
                ).map((step: string, idx: number) => {
                  // If the step contains a colon, use it as title:desc
                  const hasColon = step.includes(':');
                  const title = hasColon ? step.split(':')[0].trim() : step.split(' ').slice(0, 2).join(' ');
                  const description = hasColon ? step.split(':')[1].trim() : step.trim();
                  
                  return (
                    <View key={idx} style={styles.stepRow}>
                      <View style={styles.stepBadge}>
                        <Text style={styles.stepBadgeText}>{idx + 1}</Text>
                      </View>
                      <View style={styles.stepTextContainer}>
                        <Text style={styles.stepTitle}>{title}</Text>
                        <Text style={styles.stepDescription}>{description}</Text>
                      </View>
                    </View>
                  );
                })
              ) : (
                <View style={styles.emptyInstructions}>
                  <Ionicons name="information-circle-outline" size={32} color={COLORS.OUTLINE} />
                  <Text style={styles.emptyText}>Follow the video demonstration for correct form and technique. Always maintain a controlled pace.</Text>
                </View>
              )
            ) : (
              <View style={styles.tipsContainer}>
                <View style={styles.tipItem}>
                  <Ionicons name="bulb-outline" size={20} color={COLORS.PRIMARY} />
                  <Text style={styles.tipText}>Focus on slow, controlled movements for maximum engagement.</Text>
                </View>
                <View style={styles.tipItem}>
                  <Ionicons name="water-outline" size={20} color={COLORS.PRIMARY} />
                  <Text style={styles.tipText}>Remember to stay hydrated between sets.</Text>
                </View>
              </View>
            )}
          </View>
        </View>

        <View style={{ height: 240 }} />
      </ScrollView>

      <MascotThoughtPrompt
        visible={nudgeVisible}
        tag="AI FORM CHECK"
        title="Want me to check your form?"
        message="Record a few seconds and I will tell you what to fix."
        primaryLabel="Check now"
        secondaryLabel="Not now"
        onPrimary={() => { dismissNudge(); openFormCheck(); }}
        onSecondary={dismissNudge}
        cardBg="#FFFFFF"
        textColor={COLORS.TEXT}
        mutedColor={COLORS.TEXT_VARIANT}
        borderColor="#E5E7EB"
        bottomOffset={190}
      />
      {/* Fixed Footer Actions */}
      <View style={[styles.footer, { paddingBottom: insets.bottom + 16 }]}>
        <TouchableOpacity accessibilityRole="button" 
          style={styles.primaryActionButton} 
          onPress={isTimerRunning ? toggleTimer : toggleTimer}
        >
          <Text style={styles.primaryActionButtonText}>
            {isTimerRunning ? 'Pause Workout' : 'Start Workout'}
          </Text>
          <View style={styles.primaryActionCircle}>
            <Ionicons
              name={isTimerRunning ? 'pause' : 'play'}
              size={20} color="#FFFFFF"
              style={isTimerRunning ? undefined : { marginLeft: 2 }}
            />
          </View>
        </TouchableOpacity>
        
        {currentIndex > 0 && (
          <TouchableOpacity accessibilityRole="button" 
            style={styles.secondaryActionButton} 
            onPress={handleNext}
          >
            <Text style={styles.secondaryActionButtonText}>
              {isLastExercise ? 'Complete Workout' : 'Next Exercise'}
            </Text>
            <View style={styles.secondaryActionCircle}>
              <Ionicons name="arrow-up" size={15} color="#14141E" style={{ transform: [{ rotate: '45deg' }] }} />
            </View>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: COLORS.BACKGROUND,
    zIndex: 10,
  },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  progressPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 20,
  },
  progressText: {
    color: COLORS.TEXT,
    fontWeight: '600',
    fontSize: 14,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
  },
  titleWrapper: {
    marginTop: 16,
    marginBottom: 24,
  },
  exerciseName: {
    fontSize: 24,
    fontWeight: '800',
    color: COLORS.TEXT,
    textAlign: 'center',
  },
  heroWrapper: {
    width: '100%',
    aspectRatio: 16 / 9,
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
    marginBottom: 0,
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  formCheckGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nudgeWrap: {
    position: 'absolute',
    right: 0,
    bottom: '100%',
    width: 280,
    marginBottom: 6,
    zIndex: 30,
  },
  nudgeCloud: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 8,
  },
  nudgeTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.TEXT,
    marginBottom: 4,
  },
  nudgeText: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.TEXT_VARIANT,
    marginBottom: 12,
  },
  nudgeActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  nudgeYes: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#17CC17',
    borderRadius: 999,
    paddingLeft: 14,
    paddingRight: 3,
    paddingVertical: 3,
  },
  nudgeYesText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#14141E',
  },
  nudgeYesCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nudgeNo: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.TEXT_VARIANT,
  },
  nudgeTail: {
    alignItems: 'flex-end',
    gap: 3,
    marginTop: 3,
    paddingRight: 20,
  },
  nudgeBubble: {
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 4,
  },
  heroOuter: {
    marginBottom: 34,
  },
  expandNotch: {
    position: 'absolute',
    left: 18,
    bottom: -26,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#17CC17',
    borderWidth: 6,
    borderColor: COLORS.BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoActions: {
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: -12,
    marginBottom: 20,
  },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#1E2C26',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  expandPillText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  formCheckPillInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.PRIMARY_CONTAINER,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  expandedBackdrop: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedClose: {
    position: 'absolute',
    right: 16,
    zIndex: 10,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandedHint: {
    position: 'absolute',
    bottom: 40,
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
  },
  heroBlur: {
    transform: [{ scale: 1.15 }],
    ...({ filter: 'blur(22px)' } as object),
  },
  heroPlayCircle: {
    position: 'absolute',
    alignSelf: 'center',
    top: '50%',
    marginTop: -34,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#17CC17',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 6,
  },
  heroCaption: {
    position: 'absolute',
    left: 14,
    top: 14,
    backgroundColor: 'rgba(20, 30, 25, 0.78)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  heroCaptionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  formCheckPill: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    backgroundColor: COLORS.PRIMARY_CONTAINER,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 24,
    gap: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  formCheckPillText: {
    color: COLORS.ON_PRIMARY_CONTAINER,
    fontWeight: '700',
    fontSize: 14,
  },
  metricsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
    marginBottom: 32,
  },
  metricCard: {
    flex: 1,
    backgroundColor: COLORS.SURFACE,
    borderRadius: 24,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  metricValue: {
    fontSize: 24,
    fontWeight: '700',
    color: COLORS.TEXT,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.OUTLINE,
    letterSpacing: 1,
    marginTop: 2,
  },
  circularTimerContainer: {
    width: 64,
    height: 64,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerTextSmall: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.PRIMARY,
  },
  logSetsCard: {
    backgroundColor: COLORS.SURFACE,
    borderRadius: 28,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    marginBottom: 24,
  },
  logSetsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logSetsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.OUTLINE,
    letterSpacing: 1,
  },
  logSetsBest: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.PRIMARY,
  },
  logSetsLastTime: {
    fontSize: 12,
    color: COLORS.OUTLINE,
    marginTop: 4,
    marginBottom: 16,
  },
  setRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 14,
  },
  setNumberBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 109, 51, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  setNumberText: {
    color: COLORS.PRIMARY,
    fontWeight: '700',
    fontSize: 13,
  },
  setInput: {
    flex: 1,
    minWidth: 0,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.OUTLINE_VARIANT,
    backgroundColor: COLORS.BACKGROUND,
    paddingHorizontal: 12,
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.TEXT,
    textAlign: 'center',
  },
  setInputSeparator: {
    color: COLORS.OUTLINE,
    fontSize: 13,
    fontWeight: '600',
  },
  setLogBtn: {
    width: 52,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.PRIMARY_CONTAINER,
    justifyContent: 'center',
    alignItems: 'center',
  },
  setLogBtnDone: {
    backgroundColor: COLORS.PRIMARY,
  },
  setLogBtnText: {
    color: COLORS.ON_PRIMARY_CONTAINER,
    fontWeight: '700',
    fontSize: 13,
  },
  prToast: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.PRIMARY,
    borderRadius: 14,
    paddingVertical: 10,
  },
  prToastText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 13,
    letterSpacing: 0.3,
  },
  instructionsCard: {
    backgroundColor: COLORS.SURFACE,
    borderRadius: 28,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  emptyInstructions: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 16,
  },
  tabHeader: {
    flexDirection: 'row',
    backgroundColor: '#EDF6EF',
    borderRadius: 999,
    padding: 4,
    marginBottom: 22,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: 999,
  },
  tabButtonActive: {
    backgroundColor: '#1E2C26',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.OUTLINE,
  },
  tabTextActive: {
    color: '#FFFFFF',
  },
  instructionContent: {
    gap: 20,
  },
  stepRow: {
    flexDirection: 'row',
    gap: 16,
  },
  stepBadge: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepBadgeText: {
    color: COLORS.PRIMARY,
    fontWeight: '700',
    fontSize: 14,
  },
  stepTextContainer: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.TEXT,
    marginBottom: 4,
  },
  stepDescription: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.TEXT_VARIANT,
  },
  tipsContainer: {
    gap: 16,
  },
  tipItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(23, 204, 23, 0.1)',
    padding: 16,
    borderRadius: 20,
  },
  tipText: {
    flex: 1,
    fontSize: 14,
    color: COLORS.TEXT_VARIANT,
    lineHeight: 20,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(237, 247, 239, 0.94)',
    paddingHorizontal: 20,
    paddingTop: 14,
    gap: 10,
  },
  primaryActionButton: {
    height: 62,
    borderRadius: 999,
    backgroundColor: COLORS.PRIMARY_CONTAINER,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: 28,
    paddingRight: 7,
    shadowColor: COLORS.PRIMARY_CONTAINER,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 4,
  },
  primaryActionButtonText: {
    color: COLORS.ON_PRIMARY_CONTAINER,
    fontWeight: '800',
    fontSize: 17,
  },
  primaryActionCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionButton: {
    height: 54,
    borderRadius: 999,
    backgroundColor: '#1E2C26',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: 26,
    paddingRight: 6,
  },
  secondaryActionButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  secondaryActionCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#17CC17',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorContainer: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
    gap: 24,
  },
  errorText: {
    color: COLORS.OUTLINE,
    fontSize: 16,
  },
  restContainer: {
    flex: 1,
    backgroundColor: COLORS.BACKGROUND,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  finishTag: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
    color: '#0B7A0B',
    marginBottom: 6,
  },
  finishChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 18,
  },
  cheerTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.TEXT,
    marginTop: 8,
    textAlign: 'center',
  },
  cheerText: {
    fontSize: 15,
    lineHeight: 22,
    color: COLORS.TEXT_VARIANT,
    textAlign: 'center',
    marginTop: 8,
    paddingHorizontal: 12,
  },
  cheerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 18,
  },
  cheerPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0B7A0B',
  },
  cheerContinue: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#17CC17',
    borderRadius: 999,
    height: 58,
    paddingLeft: 26,
    paddingRight: 7,
    alignSelf: 'stretch',
    marginTop: 34,
  },
  cheerContinueText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14141E',
  },
  cheerContinueCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restHeader: {
    alignItems: 'center',
    marginBottom: 28,
  },
  restLabel: {
    color: COLORS.OUTLINE,
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 2,
    marginBottom: 10,
  },
  restTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  restTimer: {
    color: COLORS.PRIMARY,
    fontSize: 60,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    minWidth: 140,
    textAlign: 'center',
  },
  restAdjustBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.BACKGROUND,
    borderWidth: 1,
    borderColor: COLORS.OUTLINE_VARIANT,
    justifyContent: 'center',
    alignItems: 'center',
  },
  restAdjustText: {
    color: COLORS.TEXT,
    fontSize: 13,
    fontWeight: '700',
  },
  upNextCard: {
    backgroundColor: COLORS.SURFACE,
    width: '100%',
    borderRadius: 28,
    padding: 20,
    alignItems: 'center',
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  upNextLabel: {
    color: COLORS.OUTLINE,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 16,
  },
  upNextImage: {
    width: '100%',
    height: 170,
    borderRadius: 20,
    marginBottom: 16,
  },
  upNextTitle: {
    color: COLORS.TEXT,
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  upNextDetails: {
    color: COLORS.PRIMARY,
    fontSize: 14,
    fontWeight: '700',
  },
  skipRestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 15,
    paddingHorizontal: 30,
    borderRadius: 999,
    backgroundColor: '#1E2C26',
  },
  skipRestText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
  finishBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.PRIMARY,
    paddingHorizontal: 24,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 16,
  },
  finishBtnText: {
    color: COLORS.SURFACE,
    fontWeight: '700',
    fontSize: 14,
  },
  emptyText: {
    fontSize: 14,
    color: COLORS.OUTLINE,
    textAlign: 'center',
    lineHeight: 20,
    paddingHorizontal: 16,
  },
});

