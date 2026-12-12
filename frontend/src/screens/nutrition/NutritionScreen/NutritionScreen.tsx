import { SafeAreaView } from 'react-native-safe-area-context';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  ImageBackground,
  Modal
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { useRoute, RouteProp, useNavigation, useFocusEffect } from '@react-navigation/native';
import { MainTabParamList, RootStackParamList } from '../../../navigation/types';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { theme } from '../../../theme';
import { useTheme } from '../../../theme/ThemeProvider';
import { nutritionService, NutritionData, AIFoodRecommendation, Meal } from '../../../services/api/nutritionService';
import * as Animatable from 'react-native-animatable';
import { Notification } from '../../../services/api/notificationService';
import { AICoachModal } from '../../../components/common/AICoachModal';
import { SubscriptionUpgradeModal } from '../../../components/common/SubscriptionUpgradeModal';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LottieView from 'lottie-react-native';
import { EatingMascot } from '../../../components/common/EatingMascot';
import { RepeatFoodAlert } from '../../../components/common/RepeatFoodAlert';
import { AnimatedMascot, MascotMood } from '../../../components/common/AnimatedMascot';
import { Feather } from '@expo/vector-icons';
import { ArcBackdrop } from '../../../components/common/ArcBackdrop';
import { CustomAlert } from '../../../components/common/CustomAlert';



type NutritionRouteProp = RouteProp<MainTabParamList, 'Nutrition'>;

export const NutritionScreen = () => {
  const route = useRoute<NutritionRouteProp>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [userId, setUserId] = useState<number>(route.params?.userId || 1);
  
  const [loading, setLoading] = useState(true);
  const [nutritionData, setNutritionData] = useState<NutritionData | null>(null);
  const [aiRecommendations, setAiRecommendations] = useState<AIFoodRecommendation[]>([]);
  const [aiLoading, setAiLoading] = useState(true);
  const [selectedRec, setSelectedRec] = useState<AIFoodRecommendation | null>(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [loggingMeal, setLoggingMeal] = useState(false);
  const [selectedMealType, setSelectedMealType] = useState<'breakfast' | 'lunch' | 'dinner' | 'snack'>('snack');
  
  // Notification states
  const [latestNotification, setLatestNotification] = useState<Notification | null>(null);
  const [showAIModal, setShowAIModal] = useState(false);
  const [paywallVisible, setPaywallVisible] = useState(false);
  const [paywallData, setPaywallData] = useState<any>(null);
  const [isLocked, setIsLocked] = useState(false);
  const [firstName, setFirstName] = useState<string>('Athlete');
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [dismissedRepeat, setDismissedRepeat] = useState<string | null>(null);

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
    inputBg: ios.secondaryBackground,
    inputBorder: ios.opaqueSeparator,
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
          console.error('Failed to get active session in NutritionScreen:', e);
        }
      };

      getActiveSession();

      return () => {
        isMounted = false;
      };
    }, [userId])
  );

  const getDefaultMealType = (): 'breakfast' | 'lunch' | 'dinner' | 'snack' => {
    const hour = new Date().getHours();
    if (hour >= 5 && hour < 11) return 'breakfast';
    if (hour >= 11 && hour < 16) return 'lunch';
    if (hour >= 16 && hour < 21) return 'dinner';
    return 'snack';
  };

  const handleSelectRecommendation = (rec: AIFoodRecommendation) => {
    setSelectedRec(rec);
    setSelectedMealType(getDefaultMealType());
    setModalVisible(true);
  };

  const handleLogRecommendedMeal = async () => {
    if (!selectedRec) return;
    try {
      setLoggingMeal(true);
      const payload = {
        user_id: userId,
        meal_name: selectedRec.name,
        calories: selectedRec.calories,
        protein: selectedRec.protein,
        carbs: selectedRec.carbs,
        fats: selectedRec.fats,
        meal_type: selectedMealType,
      };
      await nutritionService.logMeal(payload);
      await fetchNutritionData();
      CustomAlert.alert('Success', 'Meal logged successfully');
      setModalVisible(false);
      setSelectedRec(null);
    } catch (error) {
      console.error('Log recommended meal error:', error);
      CustomAlert.alert('Error', 'Failed to log the recommended meal.');
    } finally {
      setLoggingMeal(false);
    }
  };

  const fetchNutritionData = async (verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      setLoading(true);
      const data = await nutritionService.getNutritionData(activeUserId);
      setNutritionData(data);
    } catch (error) {
      console.error('Fetch error:', error);
      CustomAlert.alert('Error', 'Failed to load nutrition data');
    } finally {
      setLoading(false);
    }
  };

  const handleDismissInsight = async () => {
    if (!nutritionData?.latest_insight) return;
    try {
      setNutritionData(prev => prev ? { ...prev, latest_insight: null } : null);
      await nutritionService.dismissInsight(userId);
    } catch (error) {
      console.error('Dismiss insight error:', error);
      fetchNutritionData();
    }
  };

  const fetchAIRecommendations = async (verifiedUserId?: number) => {
    const activeUserId = verifiedUserId || userId;
    try {
      setAiLoading(true);
      setIsLocked(false);
      const data = await nutritionService.getAIFoodRecommendations(activeUserId);
      setAiRecommendations(data);
    } catch (error: any) {
      if (error && (error.status === 'subscription_locked' || error.statusCode === 403)) {
        console.log('AI Recommendations locked (Expected):', error.message || 'Trial used.');
        setIsLocked(true);
        setPaywallData(error);
      } else {
        console.error('AI Fetch error:', error);
      }
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    const loadUserSession = async () => {
      try {
        const savedSession = await AsyncStorage.getItem('user_session');
        if (savedSession) {
          const session = JSON.parse(savedSession);
          if (session.firstName) {
            setFirstName(session.firstName);
          }
        }
      } catch (e) {
        console.error('Error loading session in NutritionScreen:', e);
      }
    };
    loadUserSession();
    fetchNutritionData(userId);
    fetchAIRecommendations(userId);
  }, [userId]);

  useEffect(() => {
    if (nutritionData?.latest_insight) {
      setLatestNotification({
        id: 0,
        insight_text: nutritionData.latest_insight.text,
        insight_type: nutritionData.latest_insight.type as any || 'tip',
        is_read: false,
        created_at: new Date().toISOString()
      });
      setShowAIModal(true);
    } else {
      setShowAIModal(false);
      setLatestNotification(null);
    }
  }, [nutritionData?.latest_insight]);

  const getMealIcon = (type: string) => {
    switch (type.toLowerCase()) {
      case 'breakfast': return 'sunny';
      case 'lunch': return 'partly-sunny';
      case 'dinner': return 'moon';
      case 'snack': return 'nutrition';
      default: return 'restaurant';
    }
  };

  const getMealColor = (type: string) => {
    switch (type.toLowerCase()) {
      case 'breakfast': return '#F59E0B'; // Orange
      case 'lunch': return '#17CC17'; // Green
      case 'dinner': return '#6366F1'; // Blue
      case 'snack': return '#EC4899'; // Pink
      default: return '#9CA3AF';
    }
  };

  const formatDate = () => {
    const options: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' };
    return `TODAY, ${new Date().toLocaleDateString('en-GB', options).toUpperCase()}`;
  };

  const caloriesGoal = nutritionData?.goals.calories || 2000;
  const totalConsumed = nutritionData?.totals.calories || 0;
  const totalBurned = nutritionData?.totals.burned || 0;
  
  // Net Calories = Consumed - Burned
  const netCalories = totalConsumed - totalBurned;
  
  // Remaining = Goal - Net (or more accurately: Goal + Burned - Consumed)
  const caloriesRemaining = (caloriesGoal + totalBurned) - totalConsumed;
  
  const isOverGoal = totalConsumed > (caloriesGoal + totalBurned);
  
  const proteinCurrent = nutritionData?.totals.protein || 0;
  const proteinGoal = nutritionData?.goals.protein || 160;
  
  const carbsCurrent = nutritionData?.totals.carbs || 0;
  const carbsGoal = nutritionData?.goals.carbs || 220;
  
  const fatsCurrent = nutritionData?.totals.fats || 0;
  const fatsGoal = nutritionData?.goals.fats || 65;

  const progress = (totalConsumed / (caloriesGoal + totalBurned)) * 100;

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }]}>
        <EatingMascot size={150} />
        <Text style={{ marginTop: 10, color: colors.textSecondary }}>Loading nutrition data...</Text>
      </SafeAreaView>
    );
  }

  const MacroBar = ({ label, current, goal, color }: { label: string, current: number, goal: number, color: string }) => {
    const percentage = Math.min((current / goal) * 100, 100);
    return (
      <View style={styles.macroItem}>
        <View style={styles.macroHeader}>
          <View style={[styles.macroDotSmall, { backgroundColor: color }]} />
          <Text style={styles.macroLabel}>{label}</Text>
        </View>
        <Text style={styles.macroValue}>
          {Math.round(current)}<Text style={styles.macroValueUnit}>g</Text>
        </Text>
        <Text style={styles.macroGoal}>of {Math.round(goal)}g</Text>
        <View style={styles.progressBarContainer}>
          <View style={[styles.progressBarFill, { width: `${percentage}%`, backgroundColor: color }]} />
        </View>
      </View>
    );
  };

  // Same food logged 2+ times today -> the mascot reacts
  const repeatedFood = (() => {
    const counts = new Map<string, { name: string; n: number }>();
    (nutritionData?.meals || []).forEach((m) => {
      const key = String(m.meal_name || '').trim().toLowerCase();
      if (!key) return;
      const cur = counts.get(key);
      counts.set(key, { name: cur ? cur.name : String(m.meal_name).trim(), n: (cur ? cur.n : 0) + 1 });
    });
    let best: { name: string; n: number } | null = null;
    counts.forEach((v) => { if (v.n >= 2 && (!best || v.n > best.n)) best = v; });
    return best as { name: string; n: number } | null;
  })();

  const dayMood: MascotMood = isOverGoal ? 'surprised' : totalConsumed === 0 ? 'sleepy' : progress >= 75 ? 'happy' : 'idle';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={[styles.scrollView, { backgroundColor: colors.background }]}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            Nutrition <Text style={styles.headerTitleGreen}>Log</Text>
          </Text>
        </View>

        <ImageBackground 
          source={{ uri: 'https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=800&q=80' }} 
          style={styles.caloriesCard}
          imageStyle={{ borderRadius: 24 }}
        >
          <View style={styles.caloriesCardOverlay}>
            <View style={styles.caloriesHeader}>
              <View>
                <Text style={[styles.statusLabel, { color: isOverGoal ? '#EF4444' : '#17CC17' }]}>
                  {isOverGoal ? 'OVER GOAL' : 'REMAINING'}
                </Text>
                <View style={styles.caloriesValueContainer}>
                  <Text style={[styles.caloriesValue, isOverGoal && { color: '#EF4444' }]}>
                    {Math.abs(caloriesRemaining)}
                  </Text>
                  <Text style={styles.caloriesUnit}>kcal</Text>
                </View>
              </View>
              {/* The mascot reacts to how the day is going: hungry, cruising, nearly there, or over the line */}
              <View style={styles.caloriesMascot}>
                <AnimatedMascot
                  key={dayMood}
                  size={84}
                  mood={dayMood}
                  label={isOverGoal ? 'Buffy looks surprised: over your calorie goal' : `Buffy, ${caloriesRemaining} calories remaining`}
                />
              </View>
            </View>

            <View style={styles.macrosContainer}>
              <MacroBar label="Protein" current={proteinCurrent} goal={proteinGoal} color="#3B82F6" />
              <MacroBar label="Carbs" current={carbsCurrent} goal={carbsGoal} color="#F59E0B" />
              <MacroBar label="Fats" current={fatsCurrent} goal={fatsGoal} color="#EF4444" />
            </View>
          </View>
        </ImageBackground>

        {/* AI Advisor Banner has been replaced with the AICoachModal pop-up */}

        {/* Search Bar */}
        {/* <View style={styles.searchContainer}>
          <Ionicons name="search" size={20} color="#9CA3AF" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search food or brand..."
            placeholderTextColor="#9CA3AF"
          />
        </View> */}

        {/* Scan Button */}
        <View style={styles.scanContainer}>
          <TouchableOpacity accessibilityRole="button" 
            style={[styles.scanButton, { backgroundColor: colors.cardBg, borderColor: darkTheme ? '#334155' : '#D5FBD5' }]} 
            activeOpacity={0.8}
            onPress={() => navigation.navigate('FoodScan', { userId })}
          >
            <View style={styles.scanButtonContent}>
              <View style={styles.scanIconWrapper}>
                <Ionicons name="scan-outline" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.scanButtonText, { color: colors.text }]}>Scan a meal</Text>
                <Text style={[styles.scanButtonSub, { color: colors.textSecondary }]}>Snap it and let AI count the calories</Text>
              </View>
              <View style={styles.scanArrow}>
                <Feather name="arrow-up-right" size={16} color="#FFFFFF" />
              </View>
            </View>
          </TouchableOpacity>
        </View>

        {repeatedFood && repeatedFood.name !== dismissedRepeat && (
          <RepeatFoodAlert
            foodName={repeatedFood.name}
            count={repeatedFood.n}
            cardBg={colors.cardBg}
            textColor={colors.text}
            mutedColor={colors.textSecondary}
            onDismiss={() => setDismissedRepeat(repeatedFood.name)}
          />
        )}

        {/* Logged Meals Section */}
        <View style={styles.loggedMealsHeader}>
          <Text style={styles.loggedMealsTitle}>LOGGED MEALS</Text>
          <Text style={styles.loggedMealsDate}>{formatDate()}</Text>
        </View>

        {/* Meals List */}
        {nutritionData?.meals.length === 0 ? (
          <View style={[styles.emptyState, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <AnimatedMascot key="empty" size={96} mood="sleepy" decorative style={{ marginBottom: 12 }} />
            <Text style={[styles.emptyText, { color: colors.text }]}>Your plate is empty</Text>
            <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Scan your first meal and I will wake up and start counting.</Text>
          </View>
        ) : (
          <>
            {nutritionData?.meals.slice(0, 3).map((meal) => (
              <TouchableOpacity accessibilityRole="button" 
                key={meal.id} 
                style={[styles.mealCard, { backgroundColor: '#1E2C26' }]}
                onPress={() => setSelectedMeal(meal)}
                activeOpacity={0.85}
              >
                {/* Layered green bands behind the content, clipped to the card's rounded corners */}
                <ArcBackdrop radius={24} variant="layers" cx={300} cy={50} />
                {/* Green button that sits in a notch cut into the card corner, like the tab bar's centre button */}
                <View style={[styles.mealNotch, { borderColor: colors.background }]}>
                  <Feather name="arrow-up-right" size={20} color="#14141E" />
                </View>
                <View style={styles.mealHeader}>
                  <View style={styles.mealHeaderLeft}>
                    <View style={[styles.mealIconContainer, { backgroundColor: getMealColor(meal.meal_type) + '26' }]}>
                      <Ionicons name={getMealIcon(meal.meal_type) as any} size={22} color={getMealColor(meal.meal_type)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.mealName, { color: '#FFFFFF' }]} numberOfLines={2}>
                        {meal.meal_name}
                      </Text>
                      <Text style={styles.mealTime}>
                        {(meal.meal_type ? String(meal.meal_type).toUpperCase() + '  ·  ' : '') + meal.meal_time}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.mealStatsRow}>
                  <View style={styles.mealKcalPill}>
                    <Ionicons name="flame" size={14} color={theme.colors.primaryLight} />
                    <Text style={styles.mealKcalValue}>{Math.round(Number(meal.calories))}</Text>
                    <Text style={styles.mealKcalUnit}>kcal</Text>
                  </View>
                </View>

                <View style={styles.macroSummary}>
                  {[
                    { l: 'Protein', v: meal.protein || 24, c: '#3B82F6' },
                    { l: 'Carbs', v: meal.carbs || 45, c: '#F59E0B' },
                    { l: 'Fats', v: meal.fats || 12, c: '#EF4444' },
                  ].map((m) => (
                    <View key={m.l} style={[styles.macroPill, { backgroundColor: 'rgba(255,255,255,0.07)' }]}>
                      <View style={[styles.macroDot, { backgroundColor: m.c }]} />
                      <View>
                        <Text style={[styles.macroPillValue, { color: '#FFFFFF' }]}>{Math.round(Number(m.v))}g</Text>
                        <Text style={[styles.macroPillLabel, { color: 'rgba(255,255,255,0.6)' }]}>{m.l}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </TouchableOpacity>
            ))}

            {(nutritionData?.meals.length || 0) > 3 && (
              <TouchableOpacity accessibilityRole="button" 
                style={[styles.viewMoreButton, darkTheme && { backgroundColor: '#064E3B', borderColor: '#0B5F0B' }]}
                onPress={() => navigation.navigate('NutritionHistory', { userId })}
              >
                <Text style={styles.viewMoreText}>
                  History ({(nutritionData?.meals.length || 0) - 3} more)
                </Text>
                <Ionicons name="chevron-forward" size={18} color="#17CC17" />
              </TouchableOpacity>
            )}
          </>
        )}

        {/* AI Recommendations Section */}
        <View style={styles.aiSectionHeader}>
          <Text style={styles.loggedMealsTitle}>RECOMMENDED FOR YOU ✨</Text>
        </View>

        {aiLoading ? (
          <View style={[styles.aiLoadingContainer, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <AnimatedMascot key="aithink" size={44} mood="thinking" decorative />
            <Text style={[styles.aiLoadingText, { color: colors.textSecondary }]}>Generating your custom menu...</Text>
          </View>
        ) : isLocked ? (
          <TouchableOpacity accessibilityRole="button" 
            style={[styles.aiLockedCard, { borderColor: darkTheme ? '#0B5F0B' : '#A8F5A8', backgroundColor: darkTheme ? '#064E3B' : '#EBFDEB' }]} 
            activeOpacity={0.9}
            onPress={() => setPaywallVisible(true)}
          >
            <View style={styles.aiLockedContent}>
              <View style={[styles.aiLockedIconCircle, { backgroundColor: darkTheme ? '#1E293B' : '#FFFFFF' }]}>
                <AnimatedMascot key="locked" size={36} mood="wink" decorative />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.aiLockedTitle, { color: colors.text }]}>Unlock AI Diet Recommendations</Text>
                <Text style={[styles.aiLockedDesc, { color: darkTheme ? '#A8F5A8' : '#0B5F0B' }]}>
                  Upgrade to Advanced Premium to get personalized calorie-counted recipe suggestions tailored for your daily goals.
                </Text>
              </View>
            </View>
            <TouchableOpacity accessibilityRole="button" 
              style={[styles.aiLockedBtn, { backgroundColor: '#17CC17' }]} 
              activeOpacity={0.8}
              onPress={() => setPaywallVisible(true)}
            >
              <Text style={styles.aiLockedBtnText}>Upgrade Now</Text>
              <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
            </TouchableOpacity>
          </TouchableOpacity>
        ) : aiRecommendations.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.aiScrollContainer}>
            {aiRecommendations.map((rec, index) => (
              <TouchableOpacity accessibilityRole="button" 
                key={index} 
                style={[styles.aiCard, { backgroundColor: colors.cardBg, borderColor: darkTheme ? '#0B5F0B' : '#D5FBD5' }]}
                activeOpacity={0.8}
                onPress={() => handleSelectRecommendation(rec)}
              >
                <View style={styles.aiCardHeader}>
                  <Text style={[styles.aiCardTitle, { color: colors.text }]} numberOfLines={2}>{rec.name}</Text>
                  <View style={[styles.aiCaloriesBadge, darkTheme && { backgroundColor: '#064E3B' }]}>
                    <Text style={styles.aiCaloriesText}>{rec.calories} kcal</Text>
                  </View>
                </View>
                <Text style={[styles.aiReasonText, { color: colors.textSecondary }]}>{rec.reason}</Text>
                
                <View style={[styles.aiMacrosRow, { backgroundColor: darkTheme ? '#334155' : '#F9FAFB' }]}>
                  <View style={styles.aiMacroItem}>
                    <Text style={[styles.aiMacroLabel, { color: '#3B82F6' }]}>Protein</Text>
                    <Text style={[styles.aiMacroValue, { color: colors.text }]}>{rec.protein}g</Text>
                  </View>
                  <View style={styles.aiMacroItem}>
                    <Text style={[styles.aiMacroLabel, { color: '#F59E0B' }]}>Carbs</Text>
                    <Text style={[styles.aiMacroValue, { color: colors.text }]}>{rec.carbs}g</Text>
                  </View>
                  <View style={styles.aiMacroItem}>
                    <Text style={[styles.aiMacroLabel, { color: '#EF4444' }]}>Fats</Text>
                    <Text style={[styles.aiMacroValue, { color: colors.text }]}>{rec.fats}g</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <View style={[styles.aiLoadingContainer, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Could not generate recommendations at this time.</Text>
          </View>
        )}

        {/* Add Button Spacing */}
        <View style={styles.bottomSpacer} />
      </ScrollView>

      {/* AI Recommendation Details Modal */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.cardBg }]}>
            <View style={styles.detailHandle} />
            {/* Modal Header */}
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleContainer}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>{selectedRec?.name}</Text>
                {selectedRec?.prep_time && (
                  <View style={styles.prepTimeBadge}>
                    <Ionicons name="time-outline" size={14} color={theme.colors.primaryText} />
                    <Text style={styles.prepTimeText}>{selectedRec.prep_time}</Text>
                  </View>
                )}
              </View>
              <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" 
                style={[styles.closeButton, { backgroundColor: darkTheme ? '#334155' : '#F3F4F6' }]} 
                onPress={() => setModalVisible(false)}
              >
                <Ionicons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView 
              style={styles.modalScrollView} 
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.modalScrollContent}
            >
              {/* Calories hero + macro tiles (same look as the logged-meal sheet) */}
              <View style={styles.detailHero}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailHeroLabel}>CALORIES</Text>
                  <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <Text style={styles.detailHeroValue}>{Math.round(Number(selectedRec?.calories || 0))}</Text>
                    <Text style={styles.detailHeroUnit}> kcal</Text>
                  </View>
                </View>
                <AnimatedMascot key="rec" size={70} mood="wink" decorative style={{ marginRight: -4 }} />
              </View>

              <View style={styles.detailMacroTiles}>
                {[
                  { l: 'Protein', v: selectedRec?.protein || 0, c: '#3B82F6' },
                  { l: 'Carbs', v: selectedRec?.carbs || 0, c: '#F59E0B' },
                  { l: 'Fats', v: selectedRec?.fats || 0, c: '#EF4444' },
                ].map((m) => (
                  <View key={m.l} style={[styles.detailMacroTile, { backgroundColor: m.c + '1A' }]}>
                    <Text style={[styles.detailMacroTileValue, { color: colors.text }]}>{Math.round(Number(m.v))}g</Text>
                    <Text style={[styles.detailMacroTileLabel, { color: m.c }]}>{m.l}</Text>
                  </View>
                ))}
              </View>
              {/* Description */}
              {selectedRec?.description && (
                <View style={styles.modalSection}>
                  <Text style={[styles.modalSectionTitle, { color: colors.text }]}>About this meal</Text>
                  <Text style={[styles.modalDescriptionText, { color: colors.textSecondary }]}>{selectedRec.description}</Text>
                </View>
              )}

              {/* Ingredients */}
              {selectedRec?.ingredients && selectedRec.ingredients.length > 0 && (
                <View style={styles.modalSection}>
                  <Text style={[styles.modalSectionTitle, { color: colors.text }]}>Ingredients</Text>
                  <View style={[styles.ingredientsCard, { backgroundColor: darkTheme ? '#0F172A' : '#F4F8F5' }]}>
                    {selectedRec.ingredients.map((ing, idx) => (
                      <View key={idx} style={styles.ingredientRow}>
                        <Ionicons name="checkmark-circle" size={18} color="#17CC17" />
                        <Text style={[styles.ingredientText, { color: colors.text }]}>{ing}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              {/* Benefits */}
              {selectedRec?.benefits && selectedRec.benefits.length > 0 && (
                <View style={styles.modalSection}>
                  <Text style={[styles.modalSectionTitle, { color: colors.text }]}>Key Benefits</Text>
                  {selectedRec.benefits.map((benefit, idx) => (
                    <View key={idx} style={styles.benefitRow}>
                      <Ionicons name="sparkles" size={16} color="#F59E0B" />
                      <Text style={[styles.benefitText, { color: colors.textSecondary }]}>{benefit}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Meal Type Selection Row */}
              <View style={styles.modalSection}>
                <Text style={[styles.modalSectionTitle, { color: colors.text }]}>Log it as</Text>
                <View style={styles.mealTypeSelector}>
                  {(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((type) => {
                    const isSelected = selectedMealType === type;
                    return (
                      <TouchableOpacity accessibilityRole="button"
                        key={type}
                        style={[
                          styles.mealTypePill,
                          {
                            backgroundColor: darkTheme ? '#334155' : '#F3F4F6',
                            borderColor: darkTheme ? '#475569' : '#E5E7EB'
                          },
                          isSelected && styles.mealTypePillSelected,
                        ]}
                        onPress={() => setSelectedMealType(type)}
                        activeOpacity={0.8}
                      >
                        <Ionicons 
                          name={getMealIcon(type) as any} 
                          size={14} 
                          color={isSelected ? '#FFFFFF' : colors.textSecondary} 
                          style={{ marginRight: 4 }}
                        />
                        <Text style={[
                          styles.mealTypePillText,
                          { color: colors.textSecondary },
                          isSelected && styles.mealTypePillTextSelected,
                        ]}>
                          {type.charAt(0).toUpperCase() + type.slice(1)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            {/* Modal Action CTA */}
            <View style={styles.modalFooter}>
              <TouchableOpacity accessibilityRole="button"
                style={styles.logButton}
                onPress={handleLogRecommendedMeal}
                disabled={loggingMeal}
                activeOpacity={0.85}
              >
                {loggingMeal ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <>
                    <Text style={styles.logButtonText}>Log meal for today</Text>
                    <View style={styles.logButtonArrow}>
                      <Feather name="plus" size={18} color="#FFFFFF" />
                    </View>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      {/* AI Pop-up Coach Modal */}
      <AICoachModal
        visible={showAIModal}
        notification={latestNotification}
        onDismiss={handleDismissInsight}
      />
      <SubscriptionUpgradeModal
        visible={paywallVisible}
        title={paywallData?.title || "✨ Unlock AI Diet Recommendations"}
        message={paywallData?.message || "Upgrade to Advanced Premium to unlock the AI Nutrition Coach, camera meal scanners, and biomechanics posture checking!"}
        pricingOptions={paywallData?.pricing_options}
        onClose={() => setPaywallVisible(false)}
        onUpgrade={() => {
          setPaywallVisible(false);
          navigation.navigate('SubscriptionSelection', { userId, firstName });
        }}
      />

      {/* Meal Detail Modal */}
      <Modal
        visible={selectedMeal !== null}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setSelectedMeal(null)}
      >
        <View style={styles.detailModalOverlay}>
          <View style={[styles.detailModalContent, { backgroundColor: colors.cardBg }]}>
            {selectedMeal && (
              <>
                {/* Modal Header */}
                <View style={styles.detailHandle} />
                <View style={styles.detailModalHeader}>
                  <View style={[styles.detailModalIconContainer, { backgroundColor: getMealColor(selectedMeal.meal_type) + '26' }]}>
                    <Ionicons name={getMealIcon(selectedMeal.meal_type) as any} size={22} color={getMealColor(selectedMeal.meal_type)} />
                  </View>
                  <Text style={styles.detailModalSubtitle}>{selectedMeal.meal_type.toUpperCase()}</Text>
                  <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setSelectedMeal(null)} style={[styles.detailCloseButton, { backgroundColor: darkTheme ? '#334155' : '#F3F4F6' }]}>
                    <Ionicons name="close" size={24} color={colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Scrollable Modal Body */}
                <ScrollView 
                  style={styles.detailModalScrollBody}
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={{ paddingBottom: 16 }}
                >
                  <View style={styles.detailModalBody}>
                    <Text style={[styles.detailModalMealName, { color: colors.text }]}>{selectedMeal.meal_name}</Text>
                    <Text style={[styles.detailModalMealTime, { color: colors.textSecondary }]}>Logged at {selectedMeal.meal_time}</Text>

                    <View style={styles.detailHero}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.detailHeroLabel}>TOTAL CALORIES</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                          <Text style={styles.detailHeroValue}>{Math.round(Number(selectedMeal.calories))}</Text>
                          <Text style={styles.detailHeroUnit}> kcal</Text>
                        </View>
                      </View>
                      <AnimatedMascot key="detail" size={70} mood="happy" decorative style={{ marginRight: -4 }} />
                    </View>

                    <View style={styles.detailMacroTiles}>
                      {[
                        { l: 'Protein', v: selectedMeal.protein || 0, c: '#3B82F6' },
                        { l: 'Carbs', v: selectedMeal.carbs || 0, c: '#F59E0B' },
                        { l: 'Fats', v: selectedMeal.fats || 0, c: '#EF4444' },
                      ].map((m) => (
                        <View key={m.l} style={[styles.detailMacroTile, { backgroundColor: m.c + '1A' }]}>
                          <Text style={[styles.detailMacroTileValue, { color: colors.text }]}>{Math.round(Number(m.v))}g</Text>
                          <Text style={[styles.detailMacroTileLabel, { color: m.c }]}>{m.l}</Text>
                        </View>
                      ))}
                    </View>
                    {/* Meal Items Section */}
                    {selectedMeal.items && selectedMeal.items.length > 0 && (
                      <View style={[styles.detailItemsSection, { backgroundColor: darkTheme ? '#0F172A' : '#F9FAFB', borderColor: colors.border }]}>
                        <Text style={[styles.detailSectionTitle, { color: colors.text }]}>What's in it</Text>
                        {selectedMeal.items.map((item, idx) => (
                          <View key={idx} style={[styles.detailItemRow, { borderBottomColor: colors.border }]}>
                            <View style={styles.detailItemRowLeft}>
                              <Ionicons name="ellipse" size={6} color="#17CC17" style={styles.detailBulletIcon} />
                              <View style={{ flex: 1, paddingLeft: 4 }}>
                                <Text style={[styles.detailItemName, { color: colors.text }]}>{item.name}</Text>
                                {item.amount && <Text style={[styles.detailItemAmount, { color: colors.textSecondary }]}>{item.amount}</Text>}
                              </View>
                            </View>
                            <Text style={[styles.detailItemCalories, { color: colors.textSecondary }]}>{item.calories} kcal</Text>
                          </View>
                        ))}
                      </View>
                    )}

                  </View>
                </ScrollView>

                {/* Primary Action Button */}
                <TouchableOpacity accessibilityRole="button" onPress={() => setSelectedMeal(null)} style={styles.detailModalActionButton}>
                  <Text style={styles.detailModalActionButtonText}>Back to Today</Text>
                  <View style={styles.detailActionArrow}>
                    <Feather name="arrow-up-right" size={16} color="#FFFFFF" />
                  </View>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </Modal>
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
    paddingHorizontal: 20,
    paddingTop: 50,
    paddingBottom: 160,
  },
  header: {
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#1F2937',
  },
  headerTitleGreen: {
    color: theme.colors.primaryText,
  },
  caloriesCard: {
    borderRadius: 24,
    marginBottom: 20,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  caloriesCardOverlay: {
    backgroundColor: 'rgba(24, 38, 31, 0.95)',
    padding: 22,
  },
  caloriesMascot: {
    width: 84,
    height: 84,
    marginTop: -6,
    marginRight: -4,
  },
  caloriesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 24,
  },
  caloriesValueContainer: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  caloriesValue: {
    fontSize: 40,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  caloriesUnit: {
    fontSize: 16,
    fontWeight: '600',
    color: '#9CA3AF',
    marginLeft: 4,
  },
  statusLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  macrosContainer: {
    flexDirection: 'row',
    gap: 10,
  },
  macroItem: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 18,
    padding: 12,
  },
  macroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  macroDotSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  macroLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
  },
  macroValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  macroValueUnit: {
    fontSize: 13,
    fontWeight: '700',
    color: 'rgba(255,255,255,0.7)',
  },
  macroGoal: {
    fontSize: 11,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 10,
  },
  progressBarContainer: {
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    marginLeft: 12,
    fontSize: 16,
    color: '#1F2937',
  },
  aiLockedCard: {
    padding: 16,
    borderRadius: 24,
    borderWidth: 1.5,
    marginBottom: 20,
    gap: 16,
  },
  aiLockedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  aiLockedIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#17CC17',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 2,
  },
  aiLockedTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1F2937',
  },
  aiLockedDesc: {
    fontSize: 11,
    color: '#0B5F0B',
    lineHeight: 16,
  },
  aiLockedBtn: {
    height: 40,
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
    width: '100%',
  },
  aiLockedBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  scanContainer: {
    marginBottom: 28,
  },
  scanButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    ...theme.shadows.sm,
  },
  scanButtonSub: {
    fontSize: 12,
    marginTop: 2,
  },
  scanArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: theme.colors.onPrimary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 16,
  },
  scanIconWrapper: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#17CC17',
    justifyContent: 'center',
    alignItems: 'center',
  },
  scanButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1F2937',
  },
  loggedMealsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
    paddingHorizontal: 4,
  },
  loggedMealsTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#6B7280',
    letterSpacing: 1.2,
  },
  loggedMealsDate: {
    fontSize: 13,
    fontWeight: '700',
    color: theme.colors.primaryText,
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    backgroundColor: '#F9FAFB',
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#F3F4F6',
    borderStyle: 'dashed',
  },
  emptyIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  emptyText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 8,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  mealCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    paddingBottom: 32, // the notch button hangs below the bottom edge
    marginBottom: 40,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.04,
    shadowRadius: 15,
    elevation: 3,
    borderWidth: 0,
  },
  mealHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  mealArcs: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: 24,
    overflow: 'hidden',
  },
  mealNotch: {
    position: 'absolute',
    bottom: -24,
    right: 18,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 6,
    backgroundColor: theme.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  mealStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  mealKcalPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(23, 204, 23, 0.22)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  mealKcalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: theme.colors.primaryLight,
  },
  mealKcalUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryLight,
  },
  macroDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  mealHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 14,
    paddingRight: 44,
  },
  mealIconContainer: {
    width: 52,
    height: 52,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mealName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 2,
  },
  mealTime: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    color: '#9CA3AF',
  },
  mealCaloriesContainer: {
    alignItems: 'flex-end',
  },
  mealCalories: {
    fontSize: 20,
    fontWeight: '900',
    color: '#111827',
  },
  mealCaloriesUnit: {
    fontSize: 12,
    fontWeight: '700',
    color: '#9CA3AF',
    marginTop: -2,
    textTransform: 'uppercase',
  },
  circularProgressContainer: {
    width: 72,
    height: 72,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circularProgress: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 6,
    justifyContent: 'center',
    alignItems: 'center',
  },
  macroSummary: {
    flexDirection: 'row',
    gap: 10,
  },
  macroPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F3F4F6',
    paddingVertical: 9,
    borderRadius: 14,
    gap: 8,
  },
  macroPillLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  macroPillValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#374151',
  },
  bottomSpacer: {
    height: 40,
  },
  viewMoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    backgroundColor: '#F0FDF4',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#DCFCE7',
    marginBottom: 16,
    gap: 8,
  },
  viewMoreText: {
    fontSize: 14,
    fontWeight: '700',
    color: theme.colors.primaryText,
  },
  aiSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
    marginBottom: 16,
    paddingHorizontal: 4,
  },
  aiLoadingContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 12,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  aiLoadingText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '600',
  },
  aiScrollContainer: {
    gap: 16,
    paddingRight: 20,
    paddingBottom: 8,
  },
  aiCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    width: 280,
    borderWidth: 1.5,
    borderColor: '#D5FBD5',
    shadowColor: '#17CC17',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
  aiCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 12,
  },
  aiCardTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '800',
    color: '#1F2937',
  },
  aiCaloriesBadge: {
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
  },
  aiCaloriesText: {
    fontSize: 12,
    fontWeight: '800',
    color: theme.colors.primaryText,
  },
  aiReasonText: {
    fontSize: 13,
    color: '#4B5563',
    lineHeight: 20,
    marginBottom: 16,
    fontStyle: 'italic',
  },
  aiMacrosRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F9FAFB',
    borderRadius: 16,
    padding: 12,
  },
  aiMacroItem: {
    alignItems: 'center',
  },
  aiMacroLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  aiMacroValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    maxHeight: '85%',
    paddingBottom: 34,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 22,
    paddingTop: 8,
    paddingBottom: 14,
  },
  modalTitleContainer: {
    flex: 1,
    marginRight: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
    marginBottom: 6,
  },
  prepTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    gap: 4,
  },
  prepTimeText: {
    fontSize: 12,
    fontWeight: '700',
    color: theme.colors.primaryText,
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalScrollView: {
    paddingHorizontal: 22,
  },
  modalScrollContent: {
    paddingTop: 6,
    paddingBottom: 24,
  },
  modalMacrosGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 24,
  },
  modalMacroCard: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  modalMacroLabel: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  modalMacroValue: {
    fontSize: 15,
    fontWeight: '800',
  },
  modalSection: {
    marginBottom: 24,
  },
  modalSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 10,
  },
  modalDescriptionText: {
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 21,
  },
  ingredientsCard: {
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  ingredientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  ingredientText: {
    fontSize: 14,
    color: '#1F2937',
    fontWeight: '500',
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  benefitText: {
    flex: 1,
    fontSize: 14,
    color: '#4B5563',
    lineHeight: 20,
  },
  mealTypeSelector: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  mealTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  mealTypePillSelected: {
    backgroundColor: '#17CC17',
    borderColor: '#17CC17',
  },
  mealTypePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4B5563',
  },
  mealTypePillTextSelected: {
    color: '#FFFFFF',
  },
  modalFooter: {
    paddingHorizontal: 22,
    paddingTop: 12,
  },
  logButton: {
    backgroundColor: '#17CC17',
    borderRadius: 999,
    paddingVertical: 8,
    paddingLeft: 24,
    paddingRight: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#14141E',
  },
  logButtonArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  insightBanner: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 3,
  },
  insightBannerWarning: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  insightBannerTip: {
    backgroundColor: '#EBFDEB',
    borderColor: '#A8F5A8',
  },
  insightBannerContent: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  insightIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  insightIconWrapperWarning: {
    backgroundColor: '#FEF3C7',
  },
  insightIconWrapperTip: {
    backgroundColor: '#D5FBD5',
  },
  insightTextWrapper: {
    flex: 1,
    paddingRight: 8,
  },
  insightTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  insightTitleWarning: {
    color: '#D97706',
  },
  insightTitleTip: {
    color: '#0FA80F',
  },
  insightText: {
    fontSize: 13,
    color: '#374151',
    lineHeight: 18,
    fontWeight: '500',
  },
  insightDismissButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(0,0,0,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    alignSelf: 'center',
  },
  detailModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  detailHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#D1D5DB',
    marginBottom: 14,
  },
  detailHero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E2C26',
    borderRadius: 24,
    paddingVertical: 14,
    paddingLeft: 20,
    paddingRight: 16,
    marginBottom: 12,
  },
  detailHeroLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.65)',
    marginBottom: 2,
  },
  detailHeroValue: {
    fontSize: 36,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  detailHeroUnit: {
    fontSize: 15,
    fontWeight: '700',
    color: theme.colors.primaryLight,
  },
  detailMacroTiles: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 22,
  },
  detailMacroTile: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 18,
  },
  detailMacroTileValue: {
    fontSize: 17,
    fontWeight: '800',
  },
  detailMacroTileLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  detailActionArrow: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailModalContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    width: '100%',
    maxHeight: '92%',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 8,
  },
  detailModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  detailModalIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  detailModalSubtitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#9CA3AF',
    letterSpacing: 1.5,
    flex: 1,
  },
  detailCloseButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailModalBody: {
    marginBottom: 24,
  },
  detailModalMealName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 4,
  },
  detailModalMealTime: {
    fontSize: 14,
    color: '#9CA3AF',
    fontWeight: '600',
    marginBottom: 16,
  },
  detailCaloriesBadge: {
    backgroundColor: '#EBFDEB',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#A8F5A8',
    marginBottom: 24,
  },
  detailCaloriesValue: {
    fontSize: 26,
    fontWeight: '900',
    color: theme.colors.primaryText,
  },
  detailCaloriesLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0B8A0B',
    marginTop: 4,
    textTransform: 'uppercase',
  },
  detailSectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 10,
    letterSpacing: 0.3,
  },
  detailMacroRow: {
    marginBottom: 16,
  },
  detailMacroInfo: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  detailMacroLabel: {
    fontSize: 14,
    fontWeight: '800',
  },
  detailMacroValue: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B5563',
  },
  detailProgressBarBg: {
    height: 8,
    width: '100%',
    backgroundColor: '#E5E7EB',
    borderRadius: 4,
    overflow: 'hidden',
  },
  detailProgressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  detailModalActionButton: {
    backgroundColor: '#17CC17',
    borderRadius: 999,
    paddingVertical: 8,
    paddingLeft: 20,
    paddingRight: 8,
    flexDirection: 'row',
    gap: 12,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailModalActionButtonText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#14141E',
  },
  detailModalScrollBody: {
    flexGrow: 0,
    marginBottom: 16,
  },
  detailItemsSection: {
    marginBottom: 24,
    backgroundColor: '#F9FAFB',
    borderRadius: 20,
    padding: 16,
    borderWidth: 0,
  },
  detailItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  detailItemRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  detailBulletIcon: {
    marginRight: 6,
  },
  detailItemName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
  },
  detailItemAmount: {
    fontSize: 12,
    fontWeight: '500',
    color: '#9CA3AF',
    marginTop: 2,
  },
  detailItemCalories: {
    fontSize: 14,
    fontWeight: '700',
    color: '#4B5563',
  },
});
