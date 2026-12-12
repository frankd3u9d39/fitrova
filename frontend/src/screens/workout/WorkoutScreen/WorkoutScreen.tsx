import { SafeAreaView } from 'react-native-safe-area-context';
import { CustomAlert } from '../../../components/common/CustomAlert';
import { ArrowBadge } from '../../../components/buttons/Button';
import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  ImageBackground,
  Animated
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { getWorkoutRecommendations, completeWorkout, WorkoutRecommendation, generateWorkoutDetails } from '../../../services/api/workoutService';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList, MainTabParamList } from '../../../navigation/types';
import { notificationService, Notification } from '../../../services/api/notificationService';
import { AICoachModal } from '../../../components/common/AICoachModal';
import { EmptyState } from '../../../components/common/EmptyState';
import { theme } from '../../../theme';
import { useTheme } from '../../../theme/ThemeProvider';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LottieView from 'lottie-react-native';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { StrugglingLifter } from '../../../components/common/StrugglingLifter';

// Module-level cache to persist data across tab switches (unmounts/mounts)
let sessionWorkoutCache: WorkoutRecommendation | null = null;
let sessionCacheUserId: number | null = null;
let sessionCacheDate: string | null = null;

type WorkoutScreenNavigationProp = NativeStackNavigationProp<RootStackParamList>;
type WorkoutScreenRouteProp = RouteProp<MainTabParamList, 'Workout'>;

export const WorkoutScreen = () => {
  const navigation = useNavigation<WorkoutScreenNavigationProp>();
  const route = useRoute<WorkoutScreenRouteProp>();
  const [workoutData, setWorkoutData] = useState<WorkoutRecommendation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadingStep, setLoadingStep] = useState(0);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const progressAnim = useRef(new Animated.Value(0)).current;
  const pulseAnim = useRef(new Animated.Value(1)).current;
  
  const [userId, setUserId] = useState<number>(route.params?.userId || 1);

  // Notification states
  const [latestNotification, setLatestNotification] = useState<Notification | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);

  // App-wide theme (driven by the Settings toggle) — same keys this screen already uses
  const { colors: ios, scheme } = useTheme();
  const darkTheme = scheme === 'dark';
  const colors = {
    background: ios.groupedBackground,
    cardBg: ios.secondaryGroupedBackground,
    text: ios.label,
    textSecondary: ios.secondaryLabel,
    border: ios.separator,
    separator: ios.separator,
  };

  useFocusEffect(
    React.useCallback(() => {
      let isMounted = true;
      const getActiveSession = async () => {
        try {
          const savedSession = await AsyncStorage.getItem('user_session');
          if (savedSession) {
            const session = JSON.parse(savedSession);
            if (session.id && session.id !== userId) {
              if (isMounted) {
                setUserId(session.id);
                return;
              }
            }
          }

          if (!isMounted) return;
        } catch (e) {
          console.error('Failed to get active session in WorkoutScreen:', e);
        }
      };

      getActiveSession();

      return () => {
        isMounted = false;
      };
    }, [userId])
  );

  const loadingSteps = [
    { text: 'Analyzing your fitness profile...', icon: 'person-outline' },
    { text: 'Calculating optimal intensity...', icon: 'analytics-outline' },
    { text: 'Selecting exercises for you...', icon: 'barbell-outline' },
    { text: 'Finalizing your workout plan...', icon: 'checkmark-circle-outline' }
  ];

  const handleToolPress = (toolId: string) => {
    switch (toolId) {
      case '1':
        navigation.navigate('FormCheck' as any, { userId });
        break;
      case '3':
        navigation.navigate('Achievements' as any);
        break;
      case '5':
        navigation.navigate('YouTubeAnalysis' as any);
        break;
      default:
        // 'Plan My Session' forces a fresh generation
        loadWorkoutData(true);
        break;
    }
  };

  useEffect(() => {
    const initializeScreen = async () => {
      try {
        await loadWorkoutData(false, userId);
      } finally {
        fetchNotifications(userId);
      }
    };
    initializeScreen();
  }, [userId]);

  const fetchNotifications = async (verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      const data = await notificationService.getNotifications(activeUserId);
      const unreads = data.notifications.filter(n => !n.is_read);
      if (unreads.length > 0) {
        setLatestNotification(unreads[0]);
        setShowAIModal(true);
      }
    } catch (error) {
      console.error('Error fetching notifications in Workout:', error);
    }
  };

  const handleDismissAIModal = async () => {
    setShowAIModal(false);
    if (latestNotification) {
      await notificationService.markAsRead(userId, latestNotification.id);
      setLatestNotification(null);
    }
  };

  useEffect(() => {
    if (loading && isInitialLoad) {
      // Animate through loading steps only on initial load
      const stepDuration = 800;
      const stepInterval = setInterval(() => {
        setLoadingStep((prev) => {
          if (prev < loadingSteps.length - 1) {
            return prev + 1;
          }
          return prev;
        });
      }, stepDuration);

      // Animate progress bar
      Animated.timing(progressAnim, {
        toValue: 100,
        duration: stepDuration * loadingSteps.length,
        useNativeDriver: false,
      }).start();

      // Pulse animation
      Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 1.1,
            duration: 600,
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
          }),
        ])
      ).start();

      return () => {
        clearInterval(stepInterval);
      };
    } else if (!loading) {
      progressAnim.setValue(0);
      setLoadingStep(0);
    }
  }, [loading, isInitialLoad]);

  const WORKOUT_CACHE_KEY = (uid: number) => `workout_cache_${uid}_${new Date().toDateString()}`;

  const loadWorkoutData = async (forceRefresh: boolean = false, verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    const todayStr = new Date().toDateString();
    const cacheKey = WORKOUT_CACHE_KEY(activeUserId);

    try {
      // ── TIER 1: In-memory session cache (instant, no I/O) ─────────────
      if (!forceRefresh && sessionWorkoutCache && sessionCacheUserId === activeUserId && sessionCacheDate === todayStr) {
        console.log('⚡ Workout loaded from memory cache (no fetch needed)');
        setWorkoutData(sessionWorkoutCache);
        setError(null);
        setLoading(false);
        setIsInitialLoad(false);
        return;
      }

      // ── TIER 2: AsyncStorage daily cache (fast, survives app restart) ──
      if (!forceRefresh) {
        try {
          const stored = await AsyncStorage.getItem(cacheKey);
          if (stored) {
            const parsed = JSON.parse(stored);
            console.log('📦 Workout loaded from AsyncStorage daily cache');
            setWorkoutData(parsed);
            setError(null);
            setLoading(false);
            setIsInitialLoad(false);
            // Populate session cache too
            sessionWorkoutCache = parsed;
            sessionCacheUserId = activeUserId;
            sessionCacheDate = todayStr;
            return;
          }
        } catch (cacheErr) {
          console.warn('AsyncStorage cache read failed:', cacheErr);
        }
      }

      // ── TIER 3: Fetch from AI backend ─────────────────────────────────
      setLoading(true);
      console.log(`📡 Fetching AI workout (no cache found, Force: ${forceRefresh})`);
      const data = await getWorkoutRecommendations(activeUserId);
      setWorkoutData(data);
      setError(null);

      // Save to both caches
      sessionWorkoutCache = data;
      sessionCacheUserId = activeUserId;
      sessionCacheDate = todayStr;
      try {
        await AsyncStorage.setItem(cacheKey, JSON.stringify(data));
        // Clean up yesterday's key (best-effort)
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        await AsyncStorage.removeItem(`workout_cache_${activeUserId}_${yesterday.toDateString()}`);
      } catch (saveErr) {
        console.warn('AsyncStorage cache write failed:', saveErr);
      }

    } catch (err) {
      console.error('Workout data error:', err);
    } finally {
      setLoading(false);
      setIsInitialLoad(false);
    }
  };

  const handleStartWorkout = () => {
    if (!workoutData?.todays_workout) return;
    
    navigation.navigate('ActiveWorkout', {
      workout: workoutData.todays_workout,
      userId: userId
    });
  };

  if (loading) {
    const progressWidth = progressAnim.interpolate({
      inputRange: [0, 100],
      outputRange: ['0%', '100%'],
    });

    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
          <StrugglingLifter size={120} style={{ alignSelf: 'center' }} />
          
          <View style={styles.loadingStepsContainer}>
            {loadingSteps.map((step, index) => (
              <View key={index} style={styles.loadingStepRow}>
                <View style={[
                  styles.stepIconContainer,
                  index <= loadingStep && styles.stepIconActive,
                  darkTheme && index > loadingStep && { backgroundColor: '#334155' }
                ]}>
                  {index < loadingStep ? (
                    <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                  ) : index === loadingStep ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name={step.icon as any} size={16} color={colors.textSecondary} />
                  )}
                </View>
                <Text style={[
                  styles.loadingStepText,
                  { color: colors.textSecondary },
                  index === loadingStep && [styles.loadingStepTextActive, { color: colors.text }]
                ]}>
                  {step.text}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.progressBarWrapper}>
            <View style={[styles.progressBarBackground, darkTheme && { backgroundColor: '#334155' }]}>
              <Animated.View style={[styles.progressBarFill, { width: progressWidth }]} />
            </View>
            <Text style={styles.progressText}>
              {Math.min(Math.round((loadingStep + 1) / loadingSteps.length * 100), 100)}%
            </Text>
          </View>

          <Text style={[styles.motivationalText, { color: colors.textSecondary }]}>
            💪 Preparing your personalized workout...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !workoutData) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
          <Ionicons name="alert-circle" size={48} color="#EF4444" />
          <Text style={[styles.errorText, { color: colors.textSecondary }]}>{error || 'Unable to load workout data'}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={() => loadWorkoutData(true)}>
            <Text style={styles.retryButtonText} numberOfLines={1}>Retry</Text>
            <ArrowBadge size={34} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const aiTools = [
    { id: '1', title: 'Check Form with AI', icon: 'camera-outline' },
    { id: '5', title: 'Analyze Video', icon: 'logo-youtube' },
    { id: '3', title: 'View Past PRs', icon: 'trophy-outline' },
  ];

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    const today = new Date();
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (date.toDateString() === tomorrow.toDateString()) {
      return 'TOMORROW • 08:00 AM';
    }
    return date.toLocaleDateString('en-US', { 
      weekday: 'short', 
      month: 'short', 
      day: 'numeric' 
    }).toUpperCase();
  };


  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={[styles.scrollView, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header Status */}

        {workoutData.todays_workout ? (
          <ImageBackground 
            source={{ uri: 'https://images.unsplash.com/photo-1517836357463-d25dfeac3438?w=800&q=80' }} 
            style={styles.programCard}
            imageStyle={{ borderRadius: 24 }}
          >
            <View style={styles.programCardOverlay}>
              <View pointerEvents="none" style={styles.programMascot}>
                <AnimatedMascot size={120} mood="wave" decorative />
              </View>
              <View style={styles.programTopRow}>
                <View style={styles.programLabelChip}>
                  <Text style={styles.programLabel}>TODAY'S PROGRAM</Text>
                </View>
                <View style={styles.programIconCircle}>
                  <Ionicons name="barbell" size={24} color={theme.colors.primaryLight} />
                </View>
              </View>
              <Text style={styles.programTitle}>{workoutData.todays_workout.name}</Text>
              <View style={styles.programDetails}>
                <View style={styles.programDetailItem}>
                  <Ionicons name="fitness-outline" size={16} color={theme.colors.primaryLight} />
                  <Text style={styles.programDetailText}>
                    {workoutData.todays_workout.exercises_count} exercises
                  </Text>
                </View>
                <View style={styles.programDetailItem}>
                  <Ionicons name="time-outline" size={16} color={theme.colors.primaryLight} />
                  <Text style={styles.programDetailText}>
                    ~{workoutData.todays_workout.duration} mins
                  </Text>
                </View>
              </View>
              <TouchableOpacity accessibilityRole="button" style={styles.startButton} onPress={handleStartWorkout}>
                <Text style={styles.startButtonText}>Start Workout</Text>
                <ArrowBadge size={40} />
              </TouchableOpacity>
            </View>
          </ImageBackground>
        ) : (
          <View style={[styles.restDayCard, darkTheme && { backgroundColor: '#1E293B' }]}>
            <Ionicons name="bed-outline" size={60} color="#17CC17" />
            <Text style={[styles.restDayTitle, darkTheme && { color: '#F8FAFC' }]}>Rest Day</Text>
            <Text style={[styles.restDayText, { color: colors.textSecondary }]}>Recovery is just as important as training</Text>
          </View>
        )}

        {/* Weekly Goal */}
        <TouchableOpacity accessibilityRole="button" 
          style={[styles.weeklyGoalCard, darkTheme && { backgroundColor: '#1E293B' }]}
          onPress={() => navigation.navigate('Schedule' as any)}
        >
          <View style={styles.weeklyGoalHeader}>
            <View>
              <Text style={[styles.weeklyGoalLabel, { color: colors.textSecondary }]}>WEEKLY GOAL</Text>
              <Text style={[styles.weeklyGoalSub, { color: colors.textSecondary }]}>
                {Math.max(0, workoutData.weekly_progress.goal - workoutData.weekly_progress.completed) === 0
                  ? 'Goal smashed this week'
                  : `${workoutData.weekly_progress.goal - workoutData.weekly_progress.completed} more to hit your goal`}
              </Text>
            </View>
            <Text style={[styles.weeklyGoalProgress, { color: colors.text }]}>
              {workoutData.weekly_progress.completed}
              <Text style={styles.weeklyGoalTotal}>/{workoutData.weekly_progress.goal}</Text>
            </Text>
          </View>
          <View style={[styles.progressBarContainer, darkTheme && { backgroundColor: '#334155' }]}>
            <View 
              style={[
                styles.progressBar, 
                { width: `${(workoutData.weekly_progress.completed / workoutData.weekly_progress.goal) * 100}%` }
              ]} 
            />
          </View>
        </TouchableOpacity>

        {/* AI Tools */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Ionicons name="sparkles" size={20} color="#17CC17" />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>AI Tools</Text>
          </View>
          <View style={styles.toolsGrid}>
            {aiTools.map((tool) => (
              <TouchableOpacity accessibilityRole="button" 
                key={tool.id} 
                style={[styles.toolCard, darkTheme && { backgroundColor: '#1E293B' }]}
                onPress={() => handleToolPress(tool.id)}
              >
                <View style={[styles.toolIcon, darkTheme && { backgroundColor: '#064E3B' }]}>
                  <Ionicons name={tool.icon as any} size={22} color={theme.colors.primaryText} />
                </View>
                <Text style={[styles.toolTitle, { color: colors.text }]} numberOfLines={2}>{tool.title}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Upcoming Workouts */}
        <View style={styles.section}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Upcoming Workouts</Text>
          </View>
          <View style={styles.workoutsContainer}>
            {(workoutData.upcoming_workouts || []).length === 0 && (
              <EmptyState
                icon="barbell-outline"
                mood="sleepy"
                title="No upcoming workouts"
                message="Pick an AI tool above to build your first session."
                titleColor={colors.text}
                messageColor={colors.textSecondary}
              />
            )}
            {(workoutData.upcoming_workouts || []).map((workout, index) => (
              <TouchableOpacity accessibilityRole="button" 
                key={index} 
                style={[styles.workoutCard, darkTheme && { backgroundColor: '#1E293B' }]}
                onPress={async () => {
                  if (workout && (workout as any).exercises) {
                    navigation.navigate('ActiveWorkout' as any, { workout, userId });
                  } else {
                    // Start generation flow
                    try {
                      setLoading(true);
                      const fullWorkout = await generateWorkoutDetails(userId, (workout as any).name || 'Daily Focus');
                      if (fullWorkout) {
                        navigation.navigate('ActiveWorkout' as any, { workout: fullWorkout, userId });
                      } else {
                        CustomAlert.alert("Error", "Could not generate session. Please check your connection.");
                      }
                    } finally {
                      setLoading(false);
                    }
                  }
                }}
              >
                <View style={styles.workoutLeft}>
                  <View style={[styles.workoutIconContainer, darkTheme && { backgroundColor: '#064E3B' }]}>
                    {workout.scheduled_date && !isNaN(new Date(workout.scheduled_date).getTime()) ? (
                      <>
                        <Text style={styles.workoutDayNum}>{new Date(workout.scheduled_date).getDate()}</Text>
                        <Text style={styles.workoutDayMon}>
                          {new Date(workout.scheduled_date).toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
                        </Text>
                      </>
                    ) : (
                      <Ionicons name="calendar-outline" size={22} color={theme.colors.primaryText} />
                    )}
                  </View>
                  <View style={styles.workoutInfo}>
                    <Text style={[styles.workoutDate, { color: colors.textSecondary }]}>
                      {workout.scheduled_date ? formatDate(workout.scheduled_date) : 'TBD'}
                    </Text>
                    <Text style={[styles.workoutTitle, { color: colors.text }]}>{workout.name}</Text>
                    <Text style={[styles.workoutDetails, { color: colors.textSecondary }]}>
                      {workout.exercises_count} Exercises • {workout.duration}m
                    </Text>
                  </View>
                </View>
                <TouchableOpacity accessibilityRole="button" 
                  style={styles.workoutMenu}
                  onPress={(e) => {
                    e.stopPropagation();
                    Alert.alert(
                      workout.name,
                      "Workout Options",
                      [
                        { text: "View Details", onPress: () => console.log("Details") },
                        { text: "Remove", style: "destructive", onPress: () => console.log("Remove") },
                        { text: "Cancel", style: "cancel" }
                      ]
                    );
                  }}
                >
                  <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
                </TouchableOpacity>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* AI Pop-up Coach Modal */}
      <AICoachModal
        visible={showAIModal}
        notification={latestNotification}
        onDismiss={handleDismissAIModal}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F9FAFB',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
    gap: 32,
  },
  loadingIconContainer: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: '#F0FDF4',
    justifyContent: 'center',
    alignItems: 'center',
    ...theme.shadows.lg,
    shadowColor: '#17CC17', // Keep custom brand color glow
  },
  loadingStepsContainer: {
    width: '100%',
    gap: 16,
  },
  loadingStepRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepIconActive: {
    backgroundColor: '#17CC17',
  },
  loadingStepText: {
    fontSize: 14,
    color: '#9CA3AF',
    flex: 1,
  },
  loadingStepTextActive: {
    color: '#1F2937',
    fontWeight: '600',
  },
  progressBarWrapper: {
    width: '100%',
    gap: 8,
  },
  progressBarBackground: {
    height: 8,
    backgroundColor: '#F3F4F6',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: '#17CC17',
    borderRadius: 4,
  },
  progressText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryText,
    textAlign: 'center',
  },
  motivationalText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    fontWeight: '500',
  },
  loadingText: {
    fontSize: 14,
    color: '#6B7280',
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingHorizontal: 32,
  },
  errorText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#17CC17',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    height: 48,
    paddingLeft: 24,
    paddingRight: 7,
    borderRadius: 999,
    marginTop: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#14141E',
  },
  missedAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    padding: 12,
    borderRadius: 12,
    marginBottom: 16,
    gap: 8,
  },
  missedText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#92400E',
    flex: 1,
  },
  restDayCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 32,
    marginBottom: 16,
    alignItems: 'center',
    ...theme.shadows.md,
  },
  restDayTitle: {
    ...theme.typography.h2,
    color: '#1F2937',
    marginTop: 16,
    marginBottom: 8,
  },
  restDayText: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 50,
  },
  statusContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#17CC17',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#17CC17',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryText,
    letterSpacing: 0.5,
  },
  recoveryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 4,
    ...theme.shadows.sm,
  },
  recoveryText: {
    fontSize: 12,
    fontWeight: '600',
    color: theme.colors.primaryText,
  },
  programCard: {
    borderRadius: 24,
    marginBottom: 16,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  programCardOverlay: {
    backgroundColor: 'rgba(24, 38, 31, 0.92)',
    padding: 22,
    alignItems: 'flex-start',
  },
  programMascot: {
    position: 'absolute',
    right: -18,
    bottom: -14,
    transform: [{ rotate: '-18deg' }],
  },
  programTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 18,
  },
  programLabelChip: {
    backgroundColor: 'rgba(23, 204, 23, 0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  programIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  programLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.primaryLight,
    letterSpacing: 1,
  },
  programTitle: {
    fontSize: 21,
    fontWeight: '700',
    lineHeight: 27,
    color: '#FFFFFF',
    marginBottom: 14,
  },
  programDetails: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 22,
  },
  programDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  programDetailText: {
    fontSize: 14,
    color: '#D1D5DB',
    fontWeight: '500',
  },
  startButton: {
    flexDirection: 'row',
    backgroundColor: theme.colors.primary,
    paddingLeft: 24,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: 999,
    alignItems: 'center',
    gap: 14,
    alignSelf: 'flex-start',
  },
  startButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.onPrimary,
  },
  startButtonArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.onPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  achievementCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    ...theme.shadows.sm,
  },
  achievementLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  achievementIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F0FDF4',
    justifyContent: 'center',
    alignItems: 'center',
  },
  achievementLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  achievementTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
  },
  achievementValue: {
    color: theme.colors.primaryText,
    fontWeight: '700',
  },
  weeklyGoalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    marginBottom: 28,
    ...theme.shadows.sm,
  },
  weeklyGoalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  weeklyGoalSub: {
    fontSize: 13,
    fontWeight: '500',
    marginTop: 4,
  },
  weeklyGoalTotal: {
    fontSize: 14,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  weeklyGoalLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
  },
  weeklyGoalProgress: {
    fontSize: 22,
    fontWeight: '700',
    color: '#1F2937',
  },
  progressBarContainer: {
    height: 10,
    backgroundColor: '#E8F3EA',
    borderRadius: 5,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#17CC17',
    borderRadius: 5,
  },
  section: {
    marginBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
  },
  viewScheduleText: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.primaryText,
  },
  toolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  toolCard: {
    flexGrow: 1,
    flexBasis: '30%',
    minWidth: 96,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 18,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 10,
    ...theme.shadows.sm,
  },
  toolIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  toolTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1F2937',
    textAlign: 'center',
  },
  workoutsContainer: {
    gap: 12,
  },
  workoutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 16,
    ...theme.shadows.sm,
  },
  workoutDayNum: {
    fontSize: 16,
    fontWeight: '700',
    color: theme.colors.primaryText,
    lineHeight: 18,
  },
  workoutDayMon: {
    fontSize: 9,
    fontWeight: '800',
    color: theme.colors.primaryText,
    letterSpacing: 0.5,
  },
  workoutLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  workoutIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  workoutInfo: {
    flex: 1,
  },
  workoutDate: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  workoutTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
    marginBottom: 4,
  },
  workoutDetails: {
    fontSize: 13,
    color: '#6B7280',
  },
  workoutMenu: {
    padding: 8,
  },
  bottomSpacer: {
    height: 100,
  },
});
