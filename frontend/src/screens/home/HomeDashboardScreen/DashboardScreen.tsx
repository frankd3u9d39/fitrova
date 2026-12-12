import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator, Image, TouchableOpacity, Modal, TextInput, KeyboardAvoidingView, Platform, Alert, ImageBackground, Animated } from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { theme } from '../../../theme';
import { ArrowBadge } from '../../../components/buttons/Button';
import { useRoute, RouteProp, useFocusEffect, useNavigation } from '@react-navigation/native';
import { MainTabParamList } from '../../../navigation/types';
import { getDashboardData, DashboardData, logWeight, joinChallenge } from '../../../services/api/dashboardService';
import { notificationService, Notification } from '../../../services/api/notificationService';
import { AICoachModal } from '../../../components/common/AICoachModal';
import LottieView from 'lottie-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { localNotificationService } from '../../../services/notifications/localNotificationService';
import { useTheme } from '../../../theme/ThemeProvider';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { MascotThoughtPrompt } from '../../../components/common/MascotThoughtPrompt';
import { WeightTrendChart } from '../../../components/charts/WeightTrendChart';

type DashboardRouteProp = RouteProp<MainTabParamList, 'Home'>;


export const DashboardScreen = () => {
  const route = useRoute<DashboardRouteProp>();
  const navigation = useNavigation<any>();
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showWeightModal, setShowWeightModal] = useState(false);
  const [weightInput, setWeightInput] = useState('');
  const [loggingWeight, setLoggingWeight] = useState(false);
  const [joiningChallengeKey, setJoiningChallengeKey] = useState<string | null>(null);
  const [showSuccessAnimation, setShowSuccessAnimation] = useState(false);

  // Notification states
  const [unreadCount, setUnreadCount] = useState(0);
  const [latestNotification, setLatestNotification] = useState<Notification | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [showAIPromptModal, setShowAIPromptModal] = useState(false);

  // The Calories-card mascot walks off to the right while the weight prompt's mascot is out, then walks back
  const cardMascotX = useRef(new Animated.Value(0)).current;
  const cardMascotHop = useRef(new Animated.Value(0)).current;
  const cardMascotStride = useRef(new Animated.Value(0)).current;
  const [cardMascotWalking, setCardMascotWalking] = useState(false);
  const firstPromptRender = useRef(true);
  useEffect(() => {
    if (firstPromptRender.current) {
      firstPromptRender.current = false;
      return;
    }
    let cancelled = false;
    const gait = Animated.parallel([
      Animated.loop(Animated.sequence([
        Animated.timing(cardMascotStride, { toValue: 1, duration: 230, useNativeDriver: false }),
        Animated.timing(cardMascotStride, { toValue: 0, duration: 230, useNativeDriver: false }),
      ])),
      Animated.loop(Animated.sequence([
        Animated.timing(cardMascotHop, { toValue: -3, duration: 115, useNativeDriver: false }),
        Animated.timing(cardMascotHop, { toValue: 0, duration: 115, useNativeDriver: false }),
      ])),
    ]);
    const walkTo = (toValue: number, delay: number) => {
      setTimeout(() => {
        if (cancelled) return;
        setCardMascotWalking(true);
        gait.start();
        Animated.timing(cardMascotX, { toValue, duration: 1000, useNativeDriver: false }).start(() => {
          gait.stop();
          cardMascotStride.setValue(0);
          cardMascotHop.setValue(0);
          if (!cancelled) setCardMascotWalking(false);
        });
      }, delay);
    };
    if (showAIPromptModal) walkTo(190, 0);
    else walkTo(0, 1300); // wait for the prompt mascot to leave first
    return () => {
      cancelled = true;
    };
  }, [showAIPromptModal]);
  // Get userId from route params or use default, then update dynamically from AsyncStorage session
  const [userId, setUserId] = useState<number>(route.params?.userId || 1);

  // Real app-wide theme (system appearance + persisted preference), replacing
  // the old per-screen dark-mode boolean that nothing ever actually toggled.
  const { colors: ios, scheme } = useTheme();
  const darkTheme = scheme === 'dark';
  const colors = {
    background: ios.groupedBackground,
    cardBg: ios.secondaryGroupedBackground,
    text: ios.label,
    textSecondary: ios.secondaryLabel,
    border: ios.separator,
    surface: ios.secondaryGroupedBackground,
    barEmpty: ios.fill,
  };

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  };

  useFocusEffect(
    React.useCallback(() => {
      let isMounted = true;

      const getActiveSessionAndLoad = async () => {
        let activeUserId = userId;
        try {
          const savedSession = await AsyncStorage.getItem('user_session');
          if (savedSession) {
            const session = JSON.parse(savedSession);
            if (session.id) {
              activeUserId = session.id;
              if (session.id !== userId) {
                if (isMounted) {
                  setUserId(session.id);
                  return; // State change will trigger re-run
                }
              }
            }
          }
        } catch (e) {
          console.error('Error loading session in Dashboard focus effect:', e);
        }

        if (!isMounted) return;

        // Fetch data
        loadDashboardData(activeUserId);
        fetchNotifications(activeUserId);
        localNotificationService.resetReminders();
      };

      getActiveSessionAndLoad();

      return () => {
        isMounted = false;
      };
    }, [userId])
  );

  useEffect(() => {
    let timer: any;

    const checkDismissalAndSchedule = async () => {
      if (!loading && dashboardData) {
        try {
          const dismissedVal = await AsyncStorage.getItem(`weight_prompt_dismissed_${userId}`);
          if (dismissedVal) {
            const dismissedDate = new Date(dismissedVal);
            const now = new Date();
            const diffTime = Math.abs(now.getTime() - dismissedDate.getTime());
            const diffDays = diffTime / (1000 * 60 * 60 * 24);
            if (diffDays < 4) {
              return;
            }
          }
        } catch (e) {
          console.error('Error reading weight prompt dismissal status:', e);
        }

        const today = new Date();
        const year = today.getFullYear();
        const month = String(today.getMonth() + 1).padStart(2, '0');
        const day = String(today.getDate()).padStart(2, '0');
        const todayDateStr = `${year}-${month}-${day}`;

        const loggedToday = dashboardData.weight.history.some(w => w.recorded_date === todayDateStr);

        if (!loggedToday) {
          timer = setTimeout(() => {
            setShowAIPromptModal(true);
          }, 7000);
        }
      }
    };

    checkDismissalAndSchedule();

    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [loading, dashboardData, userId]);

  const fetchNotifications = async (verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      const data = await notificationService.getNotifications(activeUserId);
      setUnreadCount(data.unreadCount);
      const unreads = data.notifications.filter(n => !n.is_read);
      if (unreads.length > 0) {
        setLatestNotification(unreads[0]);
        setShowAIModal(true);
      }
    } catch (error) {
      console.error('Error fetching notifications:', error);
    }
  };

  const handleDismissAIModal = async () => {
    setShowAIModal(false);
    if (latestNotification) {
      await notificationService.markAsRead(userId, latestNotification.id);
      setLatestNotification(null);
      // Refresh count
      const data = await notificationService.getNotifications(userId);
      setUnreadCount(data.unreadCount);
    }
  };

  const handleDismissPrompt = async () => {
    setShowAIPromptModal(false);
    try {
      await AsyncStorage.setItem(`weight_prompt_dismissed_${userId}`, new Date().toISOString());
    } catch (e) {
      console.error('Error saving weight prompt dismissal status:', e);
    }
  };

  const loadDashboardData = async (verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      setLoading(true);
      setError(null);
      const data = await getDashboardData(activeUserId);
      setDashboardData(data);
    } catch (err: any) {
      let msg = err?.message || 'Failed to load dashboard data';
      if (msg.includes('Network request failed') || msg.includes('Failed to fetch') || msg.includes('AbortError') || msg.includes('timed out')) {
        msg = 'Network connection failed. Please check your internet connection and try again.';
      }
      setError(msg);
      console.error('Dashboard error:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleLogWeight = async () => {
    const w = parseFloat(weightInput);
    if (isNaN(w) || w < 20 || w > 500) {
      Alert.alert('Invalid Weight', 'Please enter a valid weight (20–500 kg).');
      return;
    }
    try {
      setLoggingWeight(true);
      await logWeight(userId, w);
      setShowWeightModal(false);
      setWeightInput('');
      await loadDashboardData(); // refresh chart
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Could not log weight.');
    } finally {
      setLoggingWeight(false);
    }
  };

  const handleJoinChallenge = async (challengeKey: string, currentJoined: boolean) => {
    try {
      setJoiningChallengeKey(challengeKey);
      const action = currentJoined ? 'leave' : 'join';
      await joinChallenge(userId, challengeKey, action);

      // Update local state to feel snappy
      if (dashboardData) {
        const updatedChallenges = dashboardData.challenges.map((c) => {
          if (c.key === challengeKey) {
            const countOffset = currentJoined ? -1 : 1;
            const updatedJoined = !currentJoined;

            // Recompute mock participants slice for me
            let updatedParticipants = [...c.participants];
            if (updatedJoined) {
              const myInitial = ((firstName?.[0] || 'Y') + (lastName?.[0] || '')).toUpperCase() || 'U';
              updatedParticipants.unshift({
                first_name: firstName || 'You',
                last_name: lastName || '',
                initials: myInitial,
                color: '#17CC17',
                is_me: true
              });
              if (updatedParticipants.length > 3) {
                updatedParticipants.pop();
              }
            } else {
              updatedParticipants = updatedParticipants.filter(p => !p.is_me);
            }

            return {
              ...c,
              joined: updatedJoined,
              participants_count: c.participants_count + countOffset,
              participants: updatedParticipants,
            };
          }
          return c;
        });
        setDashboardData({
          ...dashboardData,
          challenges: updatedChallenges,
        });
      }

      if (action === 'join') {
        setShowSuccessAnimation(true);
        setTimeout(() => {
          setShowSuccessAnimation(false);
        }, 2000);
      }
    } catch (e: any) {
      Alert.alert('Error', e.message || 'Could not update challenge.');
    } finally {
      setJoiningChallengeKey(null);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingContainer}>
          <AnimatedMascot size={72} mood="thinking" label="Loading" />
          <Text style={{ marginTop: 16, color: colors.textSecondary, fontWeight: '600', fontSize: 16 }}>Loading...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !dashboardData) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.errorContainer}>
          <LottieView
            source={require('../../../../assets/animations/PinJump.json')}
            autoPlay
            loop
            style={{ width: 140, height: 140, marginBottom: 16 }}
          />
          <Text style={[styles.errorText, { color: colors.textSecondary, fontWeight: '600', fontSize: 16 }]}>
            {error || 'No dashboard data available.'}
          </Text>
          <TouchableOpacity accessibilityRole="button"
            onPress={() => loadDashboardData()}
            style={{ marginTop: 16, height: 52, paddingLeft: 24, paddingRight: 8, backgroundColor: theme.colors.primary, borderRadius: 999, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}
          >
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 15, textAlign: 'left' }} numberOfLines={1}>Retry</Text>
            <ArrowBadge size={38} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }


  const firstName = dashboardData.user.first_name;
  const lastName = dashboardData.user.last_name;
  const profilePicture = dashboardData.user.profile_picture;
  const healthScore = dashboardData.health_score;
  const caloriesConsumed = dashboardData.calories.consumed;
  const caloriesGoal = dashboardData.calories.goal;

  const healthTier = healthScore >= 85 ? 'Excellent' : healthScore >= 70 ? 'Good shape' : healthScore >= 50 ? 'Fair' : 'Needs work';
  const healthTip =
    healthScore >= 85
      ? 'Amazing consistency. Keep the streak going!'
      : healthScore >= 70
      ? 'Log a meal and finish a workout to climb higher.'
      : 'Small steps count: log today’s meals and move a little.';

  // Mascot physique: burning BURN_TARGET kcal in a day gives it full muscles.
  const BURN_TARGET = 500;
  const burnedToday = Math.max(0, dashboardData.calories.burned ?? 0);
  const fitness = Math.min(1, burnedToday / BURN_TARGET);
  const mascotMood = fitness < 0.2 ? 'sleepy' : fitness < 0.6 ? 'idle' : 'flex';
  const mascotTier =
    fitness < 0.2 ? 'Warming up' : fitness < 0.45 ? 'Getting fit' : fitness < 0.8 ? 'Getting strong' : 'Beast mode';
  const currentWeight = dashboardData.weight.current || 0;
  const weightHistory = dashboardData.weight.history;
  const todayWorkout = dashboardData.today_workout;
  const insight = dashboardData.insight;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Soft green backdrop: a gentle gradient plus two faint glows behind the header and mid-page (light mode) */}
      {!darkTheme && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <LinearGradient
            colors={['#D9F5DC', '#EEF6F0', '#EEF6F0']}
            locations={[0, 0.38, 1]}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.bgGlowTop} />
          <View style={styles.bgGlowMid} />
        </View>
      )}
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Header Section */}
        <View style={styles.header}>
          <View style={styles.headerTop}>
          <Text style={[styles.greetPlain, { color: colors.textSecondary }]}>{getGreeting()}</Text>
          <View style={styles.headerRight}>
            <TouchableOpacity accessibilityRole="button"
              style={[styles.bellButton, { backgroundColor: ios.fill }]}
              onPress={() => navigation.navigate('Notifications', { userId })}
              activeOpacity={0.6}
            >
              <Ionicons name="notifications-outline" size={20} color={colors.text} />
              {unreadCount > 0 && (
                <View style={styles.badgeContainer}>
                  <Text style={styles.badgeText}>{unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
            <View style={styles.headerAvatar}>
              {profilePicture ? (
                <Image
                  source={{ uri: profilePicture }}
                  style={styles.headerAvatarImage}
                />
              ) : (
                <Text style={styles.headerAvatarText}>
                  {((firstName?.[0] || '') + (lastName?.[0] || '')).toUpperCase() || 'U'}
                </Text>
              )}
            </View>
          </View>
          </View>

          {/* Big athletic name with a skewed highlight bar, like a gym poster */}
          <View style={styles.heroNameWrap}>
            <View style={styles.heroNameBar} />
            <Text style={[styles.heroName, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>
              {(firstName || 'Athlete').toUpperCase()}
            </Text>
          </View>

          <View style={styles.heroTagRow}>
            <View style={styles.heroSlashes}>
              <View style={styles.heroSlash} />
              <View style={styles.heroSlash} />
              <View style={styles.heroSlash} />
            </View>
            <Text style={[styles.heroTag, { color: colors.textSecondary }]}>READY TO CRUSH YOUR GOALS TODAY?</Text>
          </View>
        </View>

        {/* Stats Row */}
        <View style={styles.statsRow}>

          {/* AI Health Score Card */}
          <View style={[styles.statCard, styles.healthCard, { backgroundColor: colors.cardBg }]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: colors.textSecondary }]}>AI HEALTH SCORE</Text>
              <Ionicons name="sparkles" size={14} color={theme.colors.primary} />
            </View>
            <View style={styles.healthScoreContent}>
              <View style={styles.scoreCircle}>
                <Text style={[styles.scoreNumber, { color: colors.text }]}>{healthScore}</Text>
              </View>
              <View style={styles.scoreDetails}>
                <Text style={styles.scoreChange}>↗ +5 pts</Text>
                <Text style={[styles.scoreSubtext, { color: colors.textSecondary }]}>Out of 100</Text>
              </View>
            </View>

            {/* Fills the lower half of the card: where you stand, how far to a perfect score, and what to do next */}
            <View style={styles.scoreFooter}>
              <View style={styles.scoreTrack} accessibilityRole="progressbar" accessibilityLabel={`Health score ${healthScore} out of 100`}>
                <View style={[styles.scoreFill, { width: `${Math.max(4, Math.min(100, healthScore))}%` }]} />
              </View>
              <View style={styles.scoreFooterRow}>
                <View style={styles.scorePill}>
                  <Text style={styles.scorePillText}>{healthTier}</Text>
                </View>
                <Text style={[styles.scoreToGo, { color: colors.textSecondary }]}>
                  {healthScore >= 100 ? 'Perfect!' : `${100 - healthScore} to go`}
                </Text>
              </View>
              <Text style={[styles.scoreTip, { color: colors.textSecondary }]}>{healthTip}</Text>
            </View>
          </View>

          {/* Calories Card */}
          <View style={[styles.statCard, styles.caloriesCard, { backgroundColor: '#1E2C26' }]}>
            <Text style={[styles.cardTitle, { color: 'rgba(255, 255, 255, 0.7)' }]}>CALORIES</Text>
            <View style={styles.caloriesContent}>
              {/* The mascot's physique grows with today's burned calories: slim and tired -> fit -> flexing muscles */}
              <Animated.View style={{ transform: [{ translateX: cardMascotX }, { translateY: cardMascotHop }] }}>
                <AnimatedMascot
                  key={mascotMood + (cardMascotWalking ? 'w' : '')}
                  size={92}
                  mood={cardMascotWalking ? 'happy' : mascotMood}
                  fitness={fitness}
                  stride={cardMascotWalking ? cardMascotStride : undefined}
                  label={`Buffy, ${mascotTier}. ${burnedToday} of ${BURN_TARGET} calories burned today.`}
                  style={{ marginBottom: 2 }}
                />
              </Animated.View>
              <Text style={styles.mascotTier}>{mascotTier}</Text>
              <Text style={[styles.calorieValue, { color: '#FFFFFF' }]}>{caloriesConsumed.toLocaleString()}</Text>
              <Text style={[styles.calorieTarget, { color: 'rgba(255, 255, 255, 0.65)' }]}>/ {caloriesGoal.toLocaleString()}</Text>
            </View>
          </View>

        </View>

        {/* Today's Workout Hero */}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={todayWorkout ? `Today's workout: ${todayWorkout.name}, ${todayWorkout.duration} minutes. Open workouts.` : 'No workout scheduled. Open workouts.'}
          activeOpacity={0.9}
          style={styles.workoutCard}
          onPress={() => navigation.navigate('Workout', { userId })}
        >
          {/* Text on the left, animation on the right: nothing sits on top of the figure any more */}
          <View style={styles.workoutText}>
            <Text style={styles.workoutSubtitle}>TODAY'S WORKOUT</Text>
            {todayWorkout ? (
              <>
                <Text style={styles.workoutTitle} numberOfLines={2}>{todayWorkout.name}</Text>
                <View style={styles.workoutMetaRow}>
                  <View style={styles.durationBadge}>
                    <Ionicons name="time-outline" size={13} color="#fff" />
                    <Text style={styles.durationText}> {todayWorkout.duration} min</Text>
                  </View>
                </View>
                {/* Dark glossy pill with the arrow in a white circle */}
                <View style={styles.startPill}>
                  <Text style={styles.startPillText} numberOfLines={1}>Start Now</Text>
                  <View style={styles.startPillArrow}>
                    <Feather name="arrow-up-right" size={18} color="#FFFFFF" />
                  </View>
                </View>
              </>
            ) : (
              <Text style={styles.workoutTitle}>No workout scheduled</Text>
            )}
          </View>
          <View style={styles.workoutArt}>
            <View style={styles.workoutGlow} />
            <LottieView
              source={require('../../../../assets/animations/burpee_exercise.json')}
              autoPlay
              loop
              style={styles.workoutLottie}
            />
          </View>
        </TouchableOpacity>

        {/* Weight Trend: a smooth line chart card, like a phone health app */}
        {(() => {
          const days: { label: string; weight: number | null; isToday: boolean }[] = [];
          const today = new Date();
          for (let i = 6; i >= 0; i--) {
            const date = new Date(today);
            date.setDate(date.getDate() - i);
            const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
            const entry = weightHistory.find((w) => w.recorded_date === dateStr);
            days.push({
              label: ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][date.getDay()],
              weight: entry ? Number(entry.weight) : null,
              isToday: i === 0,
            });
          }
          const logged = days.filter((d) => d.weight !== null) as { weight: number }[];
          const delta = logged.length >= 2 ? logged[logged.length - 1].weight - logged[0].weight : null;
          const target = dashboardData.weight.target;
          const towardGoal = delta === null ? true : target ? (target < currentWeight ? delta <= 0 : delta >= 0) : true;
          return (
            <View style={[styles.weightCard, { backgroundColor: colors.cardBg }]}>
              <View style={styles.weightTop}>
                <View>
                  <Text style={[styles.weightTitle, { color: colors.textSecondary }]}>Weight</Text>
                  <Text style={[styles.weightValue, { color: colors.text }]}>
                    {currentWeight > 0 ? currentWeight.toFixed(1) : '--'}
                    <Text style={[styles.weightUnit, { color: colors.textSecondary }]}> kg</Text>
                  </Text>
                  {delta !== null && (
                    <View style={[styles.deltaChip, { backgroundColor: towardGoal ? theme.colors.primaryAlpha : ios.fill }]}>
                      <Ionicons name={delta <= 0 ? 'trending-down' : 'trending-up'} size={13} color={towardGoal ? theme.colors.primaryText : colors.textSecondary} />
                      <Text style={[styles.deltaText, { color: towardGoal ? theme.colors.primaryText : colors.textSecondary }]}>
                        {Math.abs(delta).toFixed(1)} kg this week
                      </Text>
                    </View>
                  )}
                </View>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Log your weight"
                  activeOpacity={0.85}
                  style={styles.logWeightBtn}
                  onPress={() => setShowWeightModal(true)}
                >
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, flexShrink: 1 }}>
                    <Ionicons name="add" size={18} color={theme.colors.onPrimary} />
                    <Text style={styles.logWeightText} numberOfLines={1}>Log</Text>
                  </View>
                  <ArrowBadge size={30} />
                </TouchableOpacity>
              </View>

              <WeightTrendChart points={days} target={target} labelColor={colors.textSecondary} gridColor={colors.border} />

              <View style={styles.weightFooter}>
                <Text style={[styles.weightFooterText, { color: colors.textSecondary }]}>
                  {logged.length === 0 ? 'Tap Log to add today’s weight' : `${logged.length} weigh-in${logged.length > 1 ? 's' : ''} in the last 7 days`}
                </Text>
                {target ? (
                  <Text style={[styles.weightFooterText, { color: theme.colors.primaryText, fontWeight: '700' }]}>Goal {target.toFixed(1)} kg</Text>
                ) : null}
              </View>
            </View>
          );
        })()}

{/* Personalized AI Challenges Section */}
        <View style={styles.challengesSection}>
          <View style={styles.challengesHeader}>
            <Text style={[styles.challengesSectionTitle, { color: colors.text }]}>Challenges for you</Text>
            <View style={styles.gemmaBadge}>
              <Ionicons name="sparkles" size={12} color={theme.colors.primary} />
              <Text style={styles.gemmaBadgeText}>Buffy</Text>
            </View>
          </View>

          {dashboardData.challenges && dashboardData.challenges.length > 0 ? (
            dashboardData.challenges.map((challenge) => (
              <TouchableOpacity accessibilityRole="button"
                key={challenge.key}
                activeOpacity={0.9}
                onPress={() => {
                  if (challenge.joined) {
                    navigation.navigate('ChallengeCommunity', {
                      challengeKey: challenge.key,
                      challengeTitle: challenge.title,
                      userId: userId,
                    });
                  } else {
                    Alert.alert(
                      'Join Challenge',
                      'Join this personalized challenge to chat and connect with other participants!',
                      [
                        { text: 'Cancel', style: 'cancel' },
                        { text: 'Join now', onPress: () => handleJoinChallenge(challenge.key, false) }
                      ]
                    );
                  }
                }}
                style={[styles.challengeCard, { backgroundColor: colors.cardBg }]}
              >
                <View style={styles.challengeCardHeader}>
                  <View style={styles.challengeMeta}>
                    <Text style={[styles.challengeDifficulty, {
                      color: challenge.difficulty === 'Advanced' ? '#EF4444' : challenge.difficulty === 'Intermediate' ? '#F59E0B' : '#17CC17',
                      backgroundColor: challenge.difficulty === 'Advanced' ? 'rgba(239, 68, 68, 0.1)' : challenge.difficulty === 'Intermediate' ? 'rgba(245, 158, 11, 0.1)' : 'rgba(23, 204, 23, 0.1)'
                    }]}>
                      {challenge.difficulty}
                    </Text>
                    <View style={styles.challengeDurationRow}>
                      <Ionicons name="time-outline" size={14} color={colors.textSecondary} />
                      <Text style={[styles.challengeDuration, { color: colors.textSecondary }]}>{challenge.duration}</Text>
                    </View>
                  </View>
                  <TouchableOpacity accessibilityRole="button"
                    style={[
                      styles.challengeJoinBtn,
                      challenge.joined && styles.challengeJoinedBtn,
                      joiningChallengeKey === challenge.key && { opacity: 0.7 }
                    ]}
                    onPress={() => handleJoinChallenge(challenge.key, challenge.joined)}
                    disabled={joiningChallengeKey !== null}
                    activeOpacity={0.8}
                  >
                    {joiningChallengeKey === challenge.key ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <View style={styles.challengeJoinInner}>
                        <Text style={[styles.challengeJoinBtnText, challenge.joined && styles.challengeJoinedBtnText]}>
                          {challenge.joined ? 'Joined' : 'Join'}
                        </Text>
                        <View style={[styles.challengeJoinCircle, challenge.joined && styles.challengeJoinedCircle]}>
                          <Feather name={challenge.joined ? 'check' : 'arrow-up-right'} size={14} color="#FFFFFF" />
                        </View>
                      </View>
                    )}
                  </TouchableOpacity>
                </View>

                <Text style={[styles.challengeTitle, { color: colors.text }]}>{challenge.title}</Text>
                <Text style={[styles.challengeDescription, { color: colors.textSecondary }]}>{challenge.description}</Text>

                {/* Participants row */}
                <View style={styles.challengeFooter}>
                  <View style={styles.participantAvatars}>
                    {challenge.participants.map((participant, index) => (
                      <View
                        key={index}
                        style={[
                          styles.participantAvatarCircle,
                          { backgroundColor: participant.profile_picture ? 'transparent' : participant.color, zIndex: 10 - index }
                        ]}
                      >
                        {participant.profile_picture ? (
                          <Image
                            source={{ uri: participant.profile_picture }}
                            style={styles.participantAvatarImage}
                          />
                        ) : (
                          <Text style={styles.participantAvatarText}>{participant.initials}</Text>
                        )}
                      </View>
                    ))}
                    {challenge.participants_count > challenge.participants.length && (
                      <Text style={[styles.othersText, { color: colors.textSecondary }]}>
                        +{challenge.participants_count - challenge.participants.length} others active
                      </Text>
                    )}
                  </View>
                  <View style={styles.participantCountRow}>
                    <Ionicons name="people" size={16} color={theme.colors.primary} />
                    <Text style={[styles.participantCountText, { color: colors.text }]}>{challenge.participants_count} joined</Text>
                  </View>
                </View>

                {challenge.joined && (
                  <View style={styles.communityRow}>
                    <View style={styles.communityRowLeft}>
                      <Ionicons name="chatbubbles-outline" size={14} color={theme.colors.primary} />
                      <Text style={[styles.communityRowText, { color: colors.textSecondary }]}>
                        Chat & connect with participants
                      </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={14} color={colors.textSecondary} />
                  </View>
                )}
              </TouchableOpacity>
            ))
          ) : (
            <View style={[styles.emptyStateContainer, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
              <Text style={{ color: colors.textSecondary }}>No active challenges at this time.</Text>
            </View>
          )}
        </View>

        {/* Weight Log Modal */}
        <Modal visible={showWeightModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowWeightModal(false)}>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <SafeAreaView style={[styles.weightModalContainer, { backgroundColor: colors.cardBg }]}>
              <View style={[styles.weightModalHeader, { borderBottomColor: colors.border }]}>
                <Text style={[styles.weightModalTitle, { color: colors.text }]}>Log Today's Weight</Text>
                <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setShowWeightModal(false)}>
                  <Ionicons name="close" size={26} color={colors.textSecondary} />
                </TouchableOpacity>
              </View>
              <View style={styles.weightModalBody}>
                <Text style={[styles.weightModalSub, { color: colors.textSecondary }]}>Enter your current weight to update your trend chart.</Text>
                <View style={[styles.weightInputRow, { backgroundColor: darkTheme ? '#0F172A' : '#F9FAFB' }]}>
                  <TextInput
                    style={[styles.weightInput, { color: colors.text }]}
                    value={weightInput}
                    onChangeText={setWeightInput}
                    keyboardType="decimal-pad"
                    placeholder="e.g. 72.5"
                    placeholderTextColor={colors.textSecondary}
                    autoFocus
                    maxLength={6}
                  />
                  <Text style={[styles.weightInputUnit, { color: colors.textSecondary }]}>kg</Text>
                </View>
                <TouchableOpacity accessibilityRole="button"
                  style={[styles.weightSaveBtn, loggingWeight && { opacity: 0.6 }]}
                  onPress={handleLogWeight}
                  disabled={loggingWeight}
                >
                  <Text style={styles.weightSaveBtnText} numberOfLines={1}>{loggingWeight ? 'Saving...' : 'Save Weight'}</Text>
                  <ArrowBadge size={42} loading={loggingWeight} />
                </TouchableOpacity>
              </View>
            </SafeAreaView>
          </KeyboardAvoidingView>
        </Modal>

        {/* AI pop-up Coach Modal */}
        <AICoachModal
          visible={showAIModal}
          notification={latestNotification}
          onDismiss={handleDismissAIModal}
        />


      </ScrollView>

      <MascotThoughtPrompt
        visible={showAIPromptModal}
        enterDelay={900}
        tag="AI ENGINE ACCURACY"
        title="Optimize AI Performance"
        message="Have you checked your weight recently? Keeping your log up to date helps me build more accurate workout plans for you."
        primaryLabel="Log Weight Now"
        secondaryLabel="Maybe Later"
        onPrimary={() => {
          setShowAIPromptModal(false);
          setShowWeightModal(true);
        }}
        onSecondary={handleDismissPrompt}
        cardBg={colors.cardBg}
        textColor={colors.text}
        mutedColor={colors.textSecondary}
        borderColor={colors.border}
      />
      {showSuccessAnimation && (
        <View style={styles.animationOverlay}>
          <View style={[styles.animationCard, { backgroundColor: colors.cardBg }]}>
            <LottieView
              source={require('../../../../assets/animations/success.json')}
              autoPlay
              loop={false}
              style={styles.successLottie}
            />
            <Text style={[styles.successText, { color: colors.text }]}>Challenge Joined!</Text>
            <Text style={[styles.successSubtext, { color: colors.textSecondary }]}>Let's crush this goal together.</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
    marginBottom: theme.spacing.xxl,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.md,
  },
  loadingText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: theme.spacing.md,
    paddingHorizontal: theme.spacing.xl,
  },
  errorText: {
    ...theme.typography.body,
    color: theme.colors.textSecondary,
    textAlign: 'center',
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: theme.spacing.lg,
    paddingTop: theme.spacing.xl,
    paddingBottom: 140, // clear the floating tab bar so the last card is never hidden behind it
  },
  header: {
    marginBottom: theme.spacing.xl,
    marginTop: theme.spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: theme.spacing.md,
  },
  greetPlain: {
    fontSize: 18,
    fontWeight: '600',
  },
  heroNameWrap: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 4,
  },
  heroNameBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 4,
    height: 12,
    backgroundColor: 'rgba(23, 204, 23, 0.4)',
    transform: [{ skewX: '-14deg' }],
  },
  heroName: {
    fontSize: 36,
    lineHeight: 40,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 1,
  },
  heroTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: theme.spacing.sm,
  },
  heroSlashes: {
    flexDirection: 'row',
    gap: 3,
  },
  heroSlash: {
    width: 5,
    height: 14,
    backgroundColor: theme.colors.primary,
    transform: [{ skewX: '-20deg' }],
  },
  heroTag: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerTextContainer: {
    flex: 1,
    marginRight: theme.spacing.md,
  },
  headerAvatar: {
    width: 42,
    height: 42,
    borderRadius: 26,
    backgroundColor: '#EBFDEB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2.5,
    borderColor: theme.colors.primary,
    overflow: 'hidden',
    ...theme.shadows.sm,
    shadowColor: theme.colors.primary, // Keep the custom branded green glow
  },
  headerAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 26,
  },
  headerAvatarText: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.primary,
  },
  greeting: {
    fontFamily: 'System',
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: 0.36,
    marginBottom: 4,
  },
  nameHighlight: {
    color: theme.colors.primaryText, // darker green: the bright brand green is too faint on a light background
  },
  subtitle: {
    fontFamily: 'System',
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '400',
    color: theme.colors.textSecondary,
  },
  statsRow: {
    flexDirection: 'row',
    gap: theme.spacing.md,
    marginBottom: theme.spacing.xl,
  },
  statCard: {
    backgroundColor: theme.colors.surface,
    borderRadius: 18,
    padding: theme.spacing.lg,
    flex: 1,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 1,
  },
  healthCard: {
    flex: 1.2, // slightly wider
  },
  caloriesCard: {
    flex: 0.8,
    overflow: 'hidden', // the mascot walks out past the card edge
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  cardTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
  },
  healthScoreContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.md,
    marginTop: theme.spacing.sm,
  },
  scoreCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 4,
    borderColor: theme.colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreNumber: {
    ...theme.typography.h3,
    fontWeight: '800',
    color: theme.colors.text,
  },
  scoreDetails: {
    justifyContent: 'center',
  },
  scoreChange: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primary,
    marginBottom: 2,
  },
  scoreSubtext: {
    fontSize: 10,
    color: theme.colors.textSecondary,
  },
  caloriesContent: {
    alignItems: 'center',
    marginTop: theme.spacing.md,
  },
  bgGlowTop: {
    position: 'absolute',
    top: -90,
    right: -80,
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
  },
  bgGlowMid: {
    position: 'absolute',
    top: 520,
    left: -120,
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(23, 204, 23, 0.08)',
  },
  weightCard: {
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.xl,
    ...theme.shadows.sm,
  },
  weightTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing.md,
  },
  weightTitle: { fontSize: 13, fontWeight: '600' },
  weightValue: { fontSize: 34, fontWeight: '800', letterSpacing: -0.5, marginTop: 2 },
  weightUnit: { fontSize: 15, fontWeight: '600' },
  deltaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
    marginTop: 6,
  },
  deltaText: { fontSize: 12, fontWeight: '700' },
  logWeightBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: theme.colors.primary,
    justifyContent: 'space-between',
    paddingLeft: 12,
    paddingRight: 4,
    height: 38,
    borderRadius: 999,
  },
  logWeightText: { fontSize: 14, fontWeight: '700', color: theme.colors.onPrimary },
  weightFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: theme.spacing.sm,
  },
  weightFooterText: { fontSize: 12 },
  scoreFooter: {
    marginTop: theme.spacing.lg,
  },
  scoreTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(23, 204, 23, 0.15)',
    overflow: 'hidden',
  },
  scoreFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: theme.colors.primary,
  },
  scoreFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: theme.spacing.sm,
  },
  scorePill: {
    backgroundColor: theme.colors.primaryAlpha,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  scorePillText: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.primaryText,
  },
  scoreToGo: {
    fontSize: 11,
    fontWeight: '600',
  },
  scoreTip: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: theme.spacing.sm,
  },
  mascotTier: {
    fontSize: 11,
    fontWeight: '700',
    color: theme.colors.primaryLight, // light green reads well on the dark card
    marginBottom: theme.spacing.xs,
  },
  fireIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 107, 53, 0.1)', // Light orange tint
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  calorieValue: {
    ...theme.typography.h3,
    fontWeight: '800',
  },
  calorieTarget: {
    fontSize: 12,
    color: theme.colors.textSecondary,
    marginTop: 2,
  },
  workoutCard: {
    minHeight: 168,
    backgroundColor: '#1E2C26', // Dark green slate
    borderRadius: theme.borderRadius.xl,
    marginBottom: theme.spacing.xl,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: theme.spacing.lg,
  },
  workoutText: {
    flex: 1,
    paddingVertical: theme.spacing.lg,
    paddingRight: theme.spacing.sm,
  },
  workoutArt: {
    width: 150,
    height: 168,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutGlow: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(23, 204, 23, 0.16)',
  },
  workoutLottie: {
    width: 150,
    height: 150,
  },
  workoutMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  startPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 12,
    paddingLeft: 16,
    paddingRight: 5,
    paddingVertical: 5,
    gap: 10,
    borderRadius: 999,
    backgroundColor: theme.colors.primary, // the mascot's green
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: theme.colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  startPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.onPrimary, // dark text: white on this green is hard to read
  },
  startPillArrow: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: theme.colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  workoutCardOverlay: {
    flex: 1,
    padding: theme.spacing.lg,
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.6)', // Premium semi-transparent overlay
  },
  workoutSubtitle: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
    letterSpacing: 1,
    marginBottom: theme.spacing.xs,
  },
  workoutTitle: {
    ...theme.typography.h2,
    color: '#fff',
    lineHeight: 32,
    marginBottom: theme.spacing.sm,
  },
  durationBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: 6,
    borderRadius: theme.borderRadius.full,
    flexDirection: 'row',
    alignItems: 'center',
  },
  durationText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#fff',
  },
  trendSection: {
    marginBottom: theme.spacing.xl,
  },
  trendHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  trendTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.textSecondary,
    letterSpacing: 0.5,
  },
  trendValue: {
    ...theme.typography.h3,
  },
  trendUnit: {
    fontSize: 12,
    color: theme.colors.textSecondary,
  },
  chartContainer: {
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    paddingBottom: theme.spacing.md,
  },
  chartBars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 120,
    marginBottom: theme.spacing.sm,
  },
  barWrapper: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: '100%',
  },
  barContainer: {
    width: '70%',
    height: '85%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barFill: {
    width: '100%',
    backgroundColor: theme.colors.border,
    borderRadius: 4,
    minHeight: 8,
  },
  barFillActive: {
    backgroundColor: theme.colors.primary,
  },
  barFillEmpty: {
    backgroundColor: 'rgba(229, 231, 235, 0.3)',
  },
  chartLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  chartLabel: {
    fontSize: 10,
    color: theme.colors.textSecondary,
    fontWeight: '600',
  },
  chartLabelActive: {
    color: theme.colors.primary,
    fontWeight: '800',
  },
  weightLogBtn: {
    alignItems: 'flex-end',
  },
  weightValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  logWeightHint: {
    fontSize: 9,
    fontWeight: '700',
    color: theme.colors.primary,
    letterSpacing: 0.8,
    marginTop: 2,
  },
  deltaUp: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  deltaDown: {
    fontSize: 12,
    fontWeight: '700',
    color: '#17CC17',
  },
  deltaFlat: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9CA3AF',
  },
  barWeightLabel: {
    fontSize: 8,
    color: theme.colors.textSecondary,
    fontWeight: '600',
    marginBottom: 2,
  },
  // Weight modal styles
  weightModalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  weightModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  weightModalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
  },
  weightModalBody: {
    padding: 24,
    gap: 20,
  },
  weightModalSub: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
  },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: theme.colors.primary,
    paddingHorizontal: 20,
    height: 70,
    gap: 8,
  },
  weightInput: {
    flex: 1,
    fontSize: 36,
    fontWeight: '800',
    color: '#1F2937',
  },
  weightInputUnit: {
    fontSize: 20,
    fontWeight: '600',
    color: '#6B7280',
  },
  weightSaveBtn: {
    backgroundColor: theme.colors.primary,
    height: 56,
    paddingLeft: 24,
    paddingRight: 8,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  weightSaveBtnText: {
    textAlign: 'left',
    flexShrink: 1,
    color: '#14141E',
    fontSize: 16,
    fontWeight: '700',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  bellButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  badgeContainer: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    width: 20,
    height: 20,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  insightBanner: {
    backgroundColor: 'rgba(0, 230, 0, 0.1)',
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing.xl,
  },
  insightIconContainer: {
    width: 40,
    height: 40,
    backgroundColor: theme.colors.primary,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing.md,
  },
  insightTextContent: {
    flex: 1,
  },
  insightTitle: {
    fontSize: 10,
    fontWeight: '700',
    color: '#00cc00',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  insightBody: {
    ...theme.typography.bodySmall,
    color: theme.colors.text,
    lineHeight: 20,
  },
  insightHighlight: {
    fontWeight: '700',
    color: theme.colors.text,
  },
  // AI Prompt Modal Styles
  promptOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  promptCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 28,
    borderWidth: 1.5,
    overflow: 'hidden',
    padding: 24,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.15,
    shadowRadius: 25,
    elevation: 10,
  },
  promptIconWrapper: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
    marginBottom: 16,
  },
  promptContent: {
    alignItems: 'center',
    marginBottom: 24,
    gap: 8,
  },
  promptTag: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  promptTitle: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  promptBodyText: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 4,
  },
  promptActions: {
    width: '100%',
    gap: 10,
  },
  promptPrimaryBtn: {
    height: 52,
    borderRadius: 16,
    backgroundColor: '#17CC17',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  promptPrimaryBtnText: {
    color: '#14141E',
    fontSize: 15,
    fontWeight: '700',
  },
  promptSecondaryBtn: {
    height: 48,
    borderRadius: 16,
    borderWidth: 1.5,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  promptSecondaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  // Challenges Styles
  challengesSection: {
    marginTop: theme.spacing.xl,
    marginBottom: theme.spacing.xl,
  },
  challengesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.md,
  },
  challengesSectionTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  gemmaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(23, 204, 23, 0.1)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  gemmaBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: theme.colors.primary,
  },
  challengeCard: {
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.lg,
    marginBottom: theme.spacing.md,
    ...theme.shadows.sm, // same soft lift as the weight card, no outline
  },
  challengeDurationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  challengeJoinInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  challengeJoinCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: theme.colors.onPrimary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeJoinedCircle: {
    backgroundColor: theme.colors.primary,
  },
  challengeCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing.sm,
  },
  challengeMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  challengeDifficulty: {
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    overflow: 'hidden',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  challengeDuration: {
    fontSize: 11,
    fontWeight: '600',
  },
  challengeJoinBtn: {
    backgroundColor: theme.colors.primary,
    paddingLeft: 16,
    paddingRight: 4,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeJoinedBtn: {
    backgroundColor: theme.colors.primaryAlpha,
    borderWidth: 0,
  },
  challengeJoinBtnText: {
    color: theme.colors.onPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  challengeJoinedBtnText: {
    color: theme.colors.primaryText,
  },
  challengeTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginTop: 4,
    marginBottom: 4,
  },
  challengeDescription: {
    fontSize: 14,
    lineHeight: 20,
    marginBottom: theme.spacing.md,
  },
  challengeFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(156, 163, 175, 0.1)',
    paddingTop: theme.spacing.sm,
  },
  participantAvatars: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  participantAvatarCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: -8,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  participantAvatarText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  participantAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
  othersText: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 14,
  },
  participantCountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  participantCountText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyStateContainer: {
    borderRadius: theme.borderRadius.xl,
    padding: theme.spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  animationOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  animationCard: {
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 10,
    width: '80%',
    maxWidth: 320,
  },
  successLottie: {
    width: 150,
    height: 150,
  },
  successText: {
    fontSize: 20,
    fontWeight: 'bold',
    marginTop: 16,
    textAlign: 'center',
  },
  successSubtext: {
    fontSize: 14,
    marginTop: 8,
    textAlign: 'center',
  },
  communityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(23, 204, 23, 0.05)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginTop: 12,
  },
  communityRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  communityRowText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
