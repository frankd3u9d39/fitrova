import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Share
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { AchievementCard } from '../../../components/cards';
import { getAchievements, Achievement, Category } from '../../../services/api/achievementService';
import { MainTabParamList } from '../../../navigation/types';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { ArcBackdrop } from '../../../components/common/ArcBackdrop';
import { useTheme } from '../../../theme/ThemeProvider';
import { ArrowBadge } from '../../../components/buttons/Button';

type AchievementsRouteProp = RouteProp<MainTabParamList, 'Profile'>;

export const AchievementsScreen = () => {
  const navigation = useNavigation();
  const { colors: ios } = useTheme();
  const route = useRoute<AchievementsRouteProp>();
  const [selectedCategory, setSelectedCategory] = useState<Category>('Training');
  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const userId = (route.params as any)?.userId || 1;
  const [darkTheme, setDarkTheme] = useState(false);

  const colors = {
    background:  darkTheme ? '#0F172A' : ios.groupedBackground,
    cardBg:      darkTheme ? '#1E293B' : '#FFFFFF',
    text:        darkTheme ? '#F8FAFC' : '#1F2937',
    textSecondary: darkTheme ? '#94A3B8' : '#6B7280',
    tabBg:       darkTheme ? '#1E293B' : '#FFFFFF',
    tabActiveBg: darkTheme ? '#17CC17' : '#1E2C26',
    barTrack:    darkTheme ? '#334155' : '#E5E7EB',
  };

  useFocusEffect(
    React.useCallback(() => {
      (async () => {
        try {
          const saved = await AsyncStorage.getItem(`user_prefs_${userId}`);
          if (saved) {
            const prefs = JSON.parse(saved);
            if (prefs.darkTheme !== undefined) setDarkTheme(prefs.darkTheme);
          }
        } catch (e) {}
      })();
    }, [userId])
  );

  const loadAchievements = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setLoading(true);
      setError(null);
      const data = await getAchievements(userId);
      setAchievements(data);
    } catch (err) {
      setError('Failed to load achievements');
      console.error(err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    loadAchievements();
  }, [loadAchievements]);

  const onRefresh = () => {
    setRefreshing(true);
    loadAchievements(false);
  };

  const handleShare = async () => {
    try {
      const message = `I just unlocked ${totalBadges} badges on Fitrova! 🏆\nMy top achievement: ${filteredAchievements[0]?.title || 'Staying Consistent'}\n\nJoin me on my fitness journey! #Fitrova #FitnessGoals`;
      await Share.share({
        message,
        title: 'My Fitrova Progress',
      });
    } catch (error) {
      console.error('Error sharing:', error);
    }
  };

  const filteredAchievements = achievements.filter(
    (achievement) => achievement.category === selectedCategory
  );

  const totalBadges = achievements.filter((a) => a.unlocked).length;
  const totalAchievements = achievements.length;

  const categories: Category[] = ['Training', 'Nutrition', 'Milestones'];

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#17CC17" />
        }
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button"
            style={styles.backButton}
            onPress={() => navigation.goBack()}
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Achievements</Text>
          <View style={styles.placeholder} />
        </View>

        {/* Progress Card */}
        <View style={styles.progressCard}>
          <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
          <View style={styles.progressTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.progressLabel}>ELITE PERFORMER</Text>
              <Text style={styles.progressTitle}>
                You've earned <Text style={styles.progressHighlight}>{totalBadges}</Text> badges
              </Text>
            </View>
            <AnimatedMascot key={totalBadges > 0 ? 'happy' : 'thinking'} size={72} mood={totalBadges > 0 ? 'happy' : 'thinking'} label="Buffy celebrating" />
          </View>
          <View style={styles.progressInfo}>
            <Text style={styles.progressNext}>NEXT: MASTER TIER</Text>
            <Text style={styles.progressCount}>{totalBadges}/{totalAchievements}</Text>
          </View>
          <View style={styles.progressBarContainer}>
            <View
              style={[
                styles.progressBar,
                { width: `${totalAchievements ? (totalBadges / totalAchievements) * 100 : 0}%` },
              ]}
            />
          </View>
        </View>

        {/* Category Tabs */}
        <View style={styles.categoriesContainer}>
          {categories.map((category) => (
            <TouchableOpacity accessibilityRole="button"
              key={category}
              style={[
                styles.categoryTab,
                { backgroundColor: colors.tabBg },
                selectedCategory === category && { backgroundColor: colors.tabActiveBg },
              ]}
              onPress={() => setSelectedCategory(category)}
            >
              <Text
                style={[
                  styles.categoryText,
                  { color: colors.textSecondary },
                  selectedCategory === category && styles.categoryTextActive,
                ]}
              >
                {category}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Category Title */}
        <Text style={[styles.categoryTitle, { color: colors.text }]}>{selectedCategory}</Text>

        {/* Achievements Grid */}
        <View style={styles.achievementsGrid}>
          {loading ? (
            <View style={styles.centerContainer}>
              <AnimatedMascot size={72} mood="thinking" label="Loading" />
            </View>
          ) : error ? (
            <View style={styles.centerContainer}>
              <Text style={styles.errorText}>{error}</Text>
              <TouchableOpacity accessibilityRole="button" onPress={() => loadAchievements()} style={styles.retryButton}>
                <Text style={styles.retryText} numberOfLines={1}>Retry</Text>
                <ArrowBadge size={30} />
              </TouchableOpacity>
            </View>
          ) : filteredAchievements.length === 0 ? (
            <View style={styles.centerContainer}>
              <Text style={styles.noDataText}>No achievements found in this category.</Text>
            </View>
          ) : (
            filteredAchievements.map((achievement) => (
              <AchievementCard
                key={achievement.id}
                title={achievement.title}
                description={achievement.description}
                icon={achievement.unlocked ? achievement.icon : 'lock-closed'}
                color={achievement.unlocked ? achievement.color : '#E5E7EB'}
                unlocked={achievement.unlocked}
                size="small"
                style={styles.achievementCard}
              />
            ))
          )}
        </View>

        {/* Share Button */}
        <TouchableOpacity accessibilityRole="button" style={styles.shareButton} onPress={handleShare}>
          <Text style={styles.shareButtonText}>Share Your Progress</Text>
          <View style={styles.shareCircle}>
            <Ionicons name="arrow-up" size={16} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
          </View>
        </TouchableOpacity>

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
    marginBottom: 24,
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
  placeholder: {
    width: 40,
  },
  progressCard: {
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    padding: 20,
    marginHorizontal: 20,
    marginBottom: 20,
    overflow: 'hidden',
  },
  progressTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 1,
    marginBottom: 6,
  },
  progressTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#FFFFFF',
    lineHeight: 27,
  },
  progressHighlight: {
    color: '#17CC17',
  },
  progressInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  progressNext: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.65)',
    letterSpacing: 0.5,
  },
  progressCount: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  progressBarContainer: {
    height: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBar: {
    height: '100%',
    backgroundColor: '#17CC17',
    borderRadius: 4,
  },
  categoriesContainer: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    marginBottom: 24,
    gap: 12,
  },
  categoryTab: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  categoryTabActive: {
    backgroundColor: '#1F2937',
  },
  categoryText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#6B7280',
  },
  categoryTextActive: {
    color: '#FFFFFF',
  },
  categoryTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1F2937',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  achievementsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 24,
  },
  achievementCard: {
    width: '31%',
    aspectRatio: 1,
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17CC17',
    borderRadius: 999,
    height: 58,
    paddingLeft: 26,
    paddingRight: 7,
    marginHorizontal: 20,
    justifyContent: 'space-between',
    marginTop: 40,
  },
  shareButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14141E',
  },
  shareCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomSpacer: {
    height: 100,
  },
  centerContainer: {
    width: '100%',
    padding: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorText: {
    color: '#EF4444',
    marginBottom: 12,
    fontWeight: '600',
  },
  retryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    height: 44,
    paddingLeft: 20,
    paddingRight: 7,
    backgroundColor: '#1F2937',
    borderRadius: 999,
  },
  retryText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  noDataText: {
    color: '#6B7280',
    textAlign: 'center',
  },
});
