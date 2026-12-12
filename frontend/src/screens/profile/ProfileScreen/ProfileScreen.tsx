import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
  RefreshControl
} from 'react-native';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RootStackParamList, MainTabParamList } from '../../../navigation/types';
import { StatCard, AchievementCard, ActivityCard } from '../../../components/cards';
import { getProfileStats, ProfileStats } from '../../../services/api/profileService';
import { getAchievements, Achievement } from '../../../services/api/achievementService';
import { useTheme } from '../../../theme/ThemeProvider';
import { theme } from '../../../theme';
import { ArrowBadge } from '../../../components/buttons/Button';
import { AnimatedMascot, MascotMood } from '../../../components/common/AnimatedMascot';
import { ArcBackdrop } from '../../../components/common/ArcBackdrop';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;
type ProfileRouteProp = RouteProp<MainTabParamList, 'Profile'>;

export const ProfileScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<ProfileRouteProp>();
  const [userId, setUserId] = useState<number>(route.params?.userId || 1);
  
  const [profileData, setProfileData] = useState<ProfileStats | null>(null);
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
          console.error('Failed to get active session in ProfileScreen:', e);
        }
      };

      getActiveSession();

      return () => {
        isMounted = false;
      };
    }, [userId])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadProfileData(true);
    setRefreshing(false);
  };

  const getPlanLabel = (tier: string) => {
    switch (tier?.toLowerCase()) {
      case 'advanced_premium':
        return 'Advanced Premium';
      case 'premium':
        return 'Premium AI';
      default:
        return 'Free Plan';
    }
  };

  // Badge colours tuned for the dark hero card
  const getPlanStyle = (tier: string) => {
    switch (tier?.toLowerCase()) {
      case 'advanced_premium':
        return {
          backgroundColor: 'rgba(23, 204, 23, 0.2)',
          color: '#5BF05B',
          borderColor: 'rgba(91, 240, 91, 0.45)'
        };
      case 'premium':
        return {
          backgroundColor: 'rgba(96, 165, 250, 0.2)',
          color: '#93C5FD',
          borderColor: 'rgba(147, 197, 253, 0.45)'
        };
      default:
        return {
          backgroundColor: 'rgba(255, 255, 255, 0.1)',
          color: 'rgba(255, 255, 255, 0.75)',
          borderColor: 'rgba(255, 255, 255, 0.25)'
        };
    }
  };

  useFocusEffect(
    React.useCallback(() => {
      loadProfileData(!!profileData, userId);
    }, [userId])
  );

  const loadProfileData = async (silent = false, verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      if (!silent) setLoading(true);
      const [stats, achievementsData] = await Promise.all([
        getProfileStats(activeUserId),
        getAchievements(activeUserId)
      ]);
      setProfileData(stats);
      setAchievements(achievementsData.filter(a => a.unlocked).slice(0, 3));
      setError(null);
    } catch (err) {
      console.error('Profile data error:', err);
      setError('Unable to load profile data');
    } finally {
      if (!silent) setLoading(false);
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.loadingContainer, { backgroundColor: colors.background }]}>
          <AnimatedMascot size={72} mood="thinking" label="Loading" />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading profile...</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (error || !profileData) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
          <Ionicons name="alert-circle" size={48} color="#EF4444" />
          <Text style={[styles.errorText, { color: colors.text }]}>{error || 'Unable to load profile'}</Text>
          <TouchableOpacity accessibilityRole="button" style={styles.retryButton} onPress={() => loadProfileData()}>
            <Text style={styles.retryButtonText} numberOfLines={1}>Retry</Text>
            <ArrowBadge size={30} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  const heroFitness = Math.min(1, profileData.stats.total_workouts / 40);
  const heroMood: MascotMood = heroFitness > 0.6 ? 'flex' : profileData.stats.streak > 0 ? 'happy' : 'idle';

  const stats = [
    { label: 'WORKOUTS', value: profileData.stats.total_workouts.toString() },
    { label: 'AVG\nDURATION', value: profileData.stats.avg_duration.toString(), unit: 'm' },
    { label: 'STREAK', value: profileData.stats.streak.toString(), icon: 'flame' },
  ];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={[styles.scrollView, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#17CC17']}
            tintColor="#17CC17"
          />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ width: 40 }} />
          <Text style={[styles.headerTitle, { color: colors.text }]}>Profile</Text>
          <TouchableOpacity accessibilityLabel="Settings" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" 
            style={styles.settingsButton}
            onPress={() => navigation.navigate('Settings', { userId })}
          >
            <Ionicons name="settings-outline" size={24} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Profile hero: dark card with the mascot, whose build reflects how many workouts the user has done */}
        <View style={styles.hero}>
          <ArcBackdrop radius={28} variant="layers" cx={290} cy={70} />
          <View style={styles.heroTop}>
            <View style={styles.avatarContainer}>
              <View style={styles.avatar}>
                {profileData.user.profile_picture ? (
                  <Image
                    source={{ uri: profileData.user.profile_picture }}
                    style={styles.avatarImage}
                  />
                ) : (
                  <Text style={styles.avatarText}>
                    {((profileData.user.first_name?.[0] || '') + (profileData.user.last_name?.[0] || '')).toUpperCase() || 'U'}
                  </Text>
                )}
              </View>
              <TouchableOpacity accessibilityLabel="Edit" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button"
                style={styles.editBadge}
                onPress={() => navigation.navigate('EditProfile', { userId })}
              >
                <Ionicons name="pencil" size={14} color="#14141E" />
              </TouchableOpacity>
            </View>
            <AnimatedMascot
              key={heroMood}
              size={92}
              mood={heroMood}
              fitness={heroFitness}
              label={`Buffy. ${profileData.stats.total_workouts} workouts completed.`}
              style={{ marginRight: -4 }}
            />
          </View>

          <Text style={styles.userName}>{profileData.user.first_name} {profileData.user.last_name}</Text>

          <View style={[
            styles.planBadge,
            {
              backgroundColor: getPlanStyle(profileData.user.subscription_tier).backgroundColor,
              borderColor: getPlanStyle(profileData.user.subscription_tier).borderColor
            }
          ]}>
            <Ionicons
              name={profileData.user.subscription_tier?.toLowerCase().includes('premium') ? 'star' : 'star-outline'}
              size={12}
              color={getPlanStyle(profileData.user.subscription_tier).color}
              style={{ marginRight: 4 }}
            />
            <Text style={[
              styles.planText,
              { color: getPlanStyle(profileData.user.subscription_tier).color }
            ]}>
              {getPlanLabel(profileData.user.subscription_tier)}
            </Text>
          </View>

          <Text style={styles.userMotto}>{profileData.user.motto}</Text>
        </View>
        {/* Stats */}
        <View style={styles.statsContainer}>
          {stats.map((stat, index) => (
            <StatCard
              key={index}
              label={stat.label}
              value={stat.value}
              unit={stat.unit}
              icon={stat.icon}
              highlighted={index === 1}
              dark={darkTheme}
            />
          ))}
        </View>

        {/* Achievements */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Achievements</Text>
            <TouchableOpacity accessibilityRole="button" activeOpacity={0.8} style={styles.viewAllPill} onPress={() => navigation.navigate('Achievements')}>
              <Text style={styles.viewAllText}>View all</Text>
              <View style={styles.viewAllArrow}>
                <Feather name="arrow-up-right" size={14} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
          </View>
          <View style={styles.achievementsContainer}>
            {achievements.length > 0 ? (
              achievements.map((achievement) => (
                <AchievementCard
                  key={achievement.id}
                  title={achievement.title}
                  icon={achievement.icon}
                  color={achievement.color}
                  style={styles.achievementCard}
                  dark={darkTheme}
                />
              ))
            ) : (
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>Complete workouts to unlock achievements!</Text>
            )}
          </View>
        </View>

        {/* Personal Records */}
        {profileData.personal_records.length > 0 && (
          <View style={[styles.recordsCard, darkTheme && { backgroundColor: '#1E293B' }]}>
            <View style={styles.recordsHeader}>
              <Text style={[styles.recordsTitle, darkTheme && { color: '#F8FAFC' }]}>Personal Records</Text>
              <Ionicons name="trophy" size={28} color="#5BF05B" />
            </View>
            <View style={styles.recordsGrid}>
              {profileData.personal_records.map((record, index) => (
                <View key={index} style={[styles.recordItem, darkTheme && { backgroundColor: '#334155' }]}>
                  <Text style={[styles.recordLabel, darkTheme && { color: '#3DE83D' }]}>{record.exercise_name.toUpperCase()}</Text>
                  <Text
                    style={[styles.recordValue, darkTheme && { color: '#F8FAFC' }]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                  >
                    {Number(record.max_weight)}<Text style={[styles.recordUnit, darkTheme && { color: '#94A3B8' }]}> kg</Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Activity */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Recent Activity</Text>
          <View style={styles.activitiesContainer}>
            {profileData.recent_activities.length > 0 ? (
              profileData.recent_activities.map((activity, index) => (
                <ActivityCard
                  key={index}
                  title={activity.title}
                  subtitle={activity.time}
                  icon={activity.icon}
                  iconColor={activity.color}
                  onPress={() => {}}
                  dark={darkTheme}
                />
              ))
            ) : (
              <Text style={[styles.emptyText, { color: colors.textSecondary }]}>No recent activities yet. Start your first workout!</Text>
            )}
          </View>
        </View>

        <View style={styles.bottomSpacer} />
      </ScrollView>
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
    gap: 16,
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
    gap: 12,
    height: 44,
    paddingLeft: 22,
    paddingRight: 7,
    borderRadius: 999,
    marginTop: 8,
  },
  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#14141E',
  },
  emptyText: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
    paddingVertical: 20,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: 50,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 20,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1F2937',
  },
  settingsButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  hero: {
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    marginHorizontal: 20,
    marginBottom: 20,
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 22,
    alignItems: 'flex-start',
    ...theme.shadows.sm,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    marginBottom: 14,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#D5FBD5',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#17CC17',
    overflow: 'hidden',
  },
  avatarText: {
    fontSize: 36,
    fontWeight: '800',
    color: '#17CC17',
    letterSpacing: 0.5,
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 46,
  },
  editBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#17CC17',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#1E2C26',
  },
  userName: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  userMotto: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.65)',
  },
  statsContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 32,
    gap: 12,
  },
  section: {
    paddingHorizontal: 20,
    marginBottom: 24,
  },
  sectionHeader: {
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
  viewAllPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    borderRadius: 999,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 4,
  },
  viewAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0B7A0B',
  },
  viewAllArrow: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  achievementsContainer: {
    flexDirection: 'row',
    gap: 12,
  },
  achievementCard: {
    flex: 1,
  },
  recordsCard: {
    backgroundColor: '#1E2C26',
    borderRadius: 24,
    padding: 24,
    marginHorizontal: 20,
    marginBottom: 24,
  },
  recordsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  recordsTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  recordsGrid: {
    flexDirection: 'row',
    gap: 16,
  },
  recordItem: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderRadius: 16,
    padding: 16,
  },
  recordLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: '#17CC17',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  recordValue: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#FFFFFF',
  },
  recordUnit: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
  },
  activitiesContainer: {
    gap: 12,
  },
  bottomSpacer: {
    height: 100,
  },
  planBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    marginTop: 2,
    marginBottom: 10,
  },
  planText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});
