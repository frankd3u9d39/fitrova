import { CustomAlert } from '../../../components/common/CustomAlert';
import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, Image, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../navigation/types';
import { theme } from '../../../theme';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getRoutineLibrary, generateWorkoutDetails } from '../../../services/api/workoutService';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { ArrowBadge } from '../../../components/buttons/Button';

export const RoutineLibraryScreen = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const [loading, setLoading] = useState(true);
  const [routines, setRoutines] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const userId = 1; // TODO: Get from context
  const [darkTheme, setDarkTheme] = useState(false);

  const colors = {
    background:    darkTheme ? '#0F172A' : theme.colors.background,
    cardBg:        darkTheme ? '#1E293B' : theme.colors.surface,
    text:          darkTheme ? '#F8FAFC' : theme.colors.text,
    textSecondary: darkTheme ? '#94A3B8' : theme.colors.textSecondary,
    border:        darkTheme ? '#334155' : theme.colors.border,
    inputBg:       darkTheme ? '#1E293B' : theme.colors.surface,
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

  useEffect(() => {
    loadLibrary();
  }, []);

  const loadLibrary = async () => {
    setLoading(true);
    const data = await getRoutineLibrary(userId);
    setRoutines(data);
    setLoading(false);
  };

  const handleRoutinePress = async (routine: any) => {
    if (routine.workout && routine.workout.exercises) {
      navigation.navigate('ActiveWorkout', { workout: routine.workout, userId });
    } else {
      try {
        setLoading(true);
        const fullWorkout = await generateWorkoutDetails(userId, routine.name || 'Custom Routine');
        if (fullWorkout) {
          navigation.navigate('ActiveWorkout', { workout: fullWorkout, userId });
        } else {
          CustomAlert.alert("Notice", "We couldn't load the details for this routine right now.");
        }
      } catch (err) {
        console.error('Generation error:', err);
        CustomAlert.alert("Error", "Workout generation failed.");
      } finally {
        setLoading(false);
      }
    }
  };

  const filteredRoutines = (routines || []).filter(r => 
    r.name && r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    r.category && r.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.header}>
        <TouchableOpacity accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => navigation.goBack()} style={styles.backButton}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.title, { color: colors.text }]}>Routine Library</Text>
        <TouchableOpacity accessibilityLabel="Refresh" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" style={styles.filterButton} onPress={loadLibrary}>
          <Ionicons name="refresh-outline" size={24} color={theme.colors.primary} />
        </TouchableOpacity>
      </View>

      <View style={[styles.searchContainer, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={20} color={colors.textSecondary} style={styles.searchIcon} />
        <TextInput 
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search your AI routines..."
          placeholderTextColor={colors.textSecondary}
          value={searchQuery}
          onChangeText={setSearchQuery}
        />
      </View>

      {loading ? (
        <View style={styles.loaderContainer}>
          <AnimatedMascot size={72} mood="thinking" label="Loading" />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading your library...</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>YOUR SAVED AI ROUTINES</Text>
            <Text style={[styles.countText, { color: colors.textSecondary }]}>{filteredRoutines.length} items</Text>
          </View>

          {filteredRoutines && filteredRoutines.length > 0 ? (
            <View style={styles.routinesGrid}>
              {filteredRoutines.map((routine, index) => (
                <TouchableOpacity accessibilityRole="button" 
                  key={index} 
                  style={[styles.routineCard, { backgroundColor: colors.cardBg }]}
                  onPress={() => handleRoutinePress(routine)}
                >
                  <Image source={{ uri: routine.image_url }} style={styles.routineImage} />
                  <View style={styles.routineOverlay}>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelText}>{routine.difficulty.toUpperCase()}</Text>
                    </View>
                    <View style={styles.routineInfo}>
                      <Text style={styles.routineTitle}>{routine.name}</Text>
                      <Text style={styles.routineSub}>{routine.duration} min • {routine.exercises_count} exercises</Text>
                    </View>
                  </View>
                </TouchableOpacity>
              ))}
            </View>
          ) : searchQuery.length > 0 ? (
            <View style={styles.emptyState}>
              <Ionicons name="sparkles-outline" size={60} color={theme.colors.primary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No matching routines</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>Would you like Buffy to create a "{searchQuery}" routine for you?</Text>
              <TouchableOpacity accessibilityRole="button" 
                style={styles.generateSearchBtn} 
                onPress={() => handleRoutinePress({ name: searchQuery })}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
                  <Ionicons name="flash" size={18} color="#14141E" />
                  <Text style={[styles.generateSearchBtnText, { textAlign: 'left' }]} numberOfLines={1}>GENERATE WITH AI</Text>
                </View>
                <ArrowBadge size={38} />
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyState}>
              <Ionicons name="library-outline" size={60} color={colors.border} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>Library is empty</Text>
              <Text style={[styles.emptySub, { color: colors.textSecondary }]}>Generate your first AI workout to see it here!</Text>
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 35,
  },
  backButton: {
    padding: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text,
  },
  filterButton: {
    padding: 8,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    marginHorizontal: 20,
    paddingHorizontal: 15,
    height: 50,
    borderRadius: 999,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: theme.colors.border,
  },
  searchIcon: {
    marginRight: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: theme.colors.text,
  },
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 15,
  },
  loadingText: {
    color: theme.colors.textSecondary,
    fontSize: 14,
  },
  content: {
    paddingHorizontal: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 15,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: theme.colors.textSecondary,
    letterSpacing: 1,
  },
  countText: {
    fontSize: 12,
    color: theme.colors.textSecondary,
  },
  routinesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 14,
  },
  routineCard: {
    width: '47%',
    height: 200,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  routineImage: {
    ...StyleSheet.absoluteFillObject,
    opacity: 0.8,
  },
  routineOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
    padding: 12,
    justifyContent: 'space-between',
  },
  levelBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  levelText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.5,
  },
  routineInfo: {
    gap: 2,
  },
  routineTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#fff',
  },
  routineSub: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
    fontWeight: '600',
  },
  emptyState: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text,
  },
  emptySub: {
    fontSize: 14,
    color: theme.colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 40,
    marginBottom: 20,
  },
  generateSearchBtn: {
    backgroundColor: theme.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 52,
    paddingLeft: 22,
    paddingRight: 7,
    borderRadius: 999,
    gap: 10,
    elevation: 4,
  },
  generateSearchBtnText: {
    color: '#14141E',
    fontWeight: '800',
    fontSize: 14,
    letterSpacing: 1,
  }
});
