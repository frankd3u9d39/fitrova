import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Image,
  Alert,
  Linking
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { RootStackParamList } from '../../../navigation/types';
import { Input } from '../../../components/inputs/Input';
import { Button } from '../../../components/buttons/Button';
import { theme } from '../../../theme';
import { getProfileStats, updateProfile } from '../../../services/api/profileService';
import { CustomAlert } from '../../../components/common/CustomAlert';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { ArcBackdrop } from '../../../components/common/ArcBackdrop';
import { useTheme } from '../../../theme/ThemeProvider';

type EditProfileRouteProp = RouteProp<RootStackParamList, 'EditProfile'>;

export const EditProfileScreen = () => {
  const navigation = useNavigation();
  const { colors: ios } = useTheme();
  const route = useRoute<EditProfileRouteProp>();
  const userId = route.params?.userId || 1;

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [motto, setMotto] = useState('');
  const [profilePicture, setProfilePicture] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [darkTheme, setDarkTheme] = useState(false);

  useEffect(() => {
    loadCurrentProfile();
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(`user_prefs_${userId}`);
        if (saved) {
          const prefs = JSON.parse(saved);
          if (prefs.darkTheme !== undefined) setDarkTheme(prefs.darkTheme);
        }
      } catch (e) { }
    })();
  }, [userId]);

  const loadCurrentProfile = async () => {
    try {
      setLoading(true);
      const profileData = await getProfileStats(userId);
      setFirstName(profileData.user.first_name);
      setLastName(profileData.user.last_name);
      setEmail(profileData.user.email);
      setMotto(profileData.user.motto || '');
      setProfilePicture(profileData.user.profile_picture || null);
    } catch (err) {
      console.error('Error loading profile for edit:', err);
      CustomAlert.alert('Error', 'Unable to retrieve current profile details');
    } finally {
      setLoading(false);
    }
  };

  const pickImage = async () => {
    try {
      // Request permission
      const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permissionResult.granted) {
        Alert.alert(
          'Permission Required',
          'Please allow access to your photo library to set a profile picture.',
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open Settings', onPress: () => Linking.openSettings() }
          ]
        );
        return;
      }

      // Launch image picker
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });

      if (!result.canceled && result.assets[0]) {
        const asset = result.assets[0];
        if (asset.base64) {
          // Build a data URI from the base64 string
          const mimeType = asset.mimeType || 'image/jpeg';
          const dataUri = `data:${mimeType};base64,${asset.base64}`;
          setProfilePicture(dataUri);
        }
      }
    } catch (err) {
      console.error('Error picking image:', err);
      CustomAlert.alert('Error', 'Failed to pick an image. Please try again.');
    }
  };

  const handleSave = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim()) {
      CustomAlert.alert('Error', 'First name, last name, and email are required');
      return;
    }

    try {
      setSaving(true);
      await updateProfile({
        user_id: userId,
        first_name: firstName,
        last_name: lastName,
        email: email,
        motto: motto,
        profile_picture: profilePicture,
      });

      CustomAlert.alert('Success', 'Profile updated successfully!', [
        {
          text: 'OK',
          onPress: () => navigation.goBack()
        }
      ]);
    } catch (err: any) {
      console.error('Error saving profile:', err);
      CustomAlert.alert('Failed to Save', err.message || 'Server error occurred while saving profile');
    } finally {
      setSaving(false);
    }
  };

  // Dynamic theme colors matching SettingsScreen
  const colors = {
    background: darkTheme ? '#0F172A' : ios.groupedBackground,
    cardBg: darkTheme ? '#1E293B' : '#FFFFFF',
    text: darkTheme ? '#F8FAFC' : '#1F2937',
    textSecondary: darkTheme ? '#94A3B8' : '#6B7280',
    border: darkTheme ? '#334155' : '#F3F4F6',
    inputBg: darkTheme ? '#0F172A' : '#F9FAFB',
    inputBorder: darkTheme ? '#334155' : '#E5E7EB',
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.loadingContainer}>
          <AnimatedMascot size={72} mood="thinking" label="Loading" />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Fetching profile details...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const initials = ((firstName?.[0] || '') + (lastName?.[0] || '')).toUpperCase() || 'U';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Edit Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Hero: avatar, name and Buffy */}
          <View style={styles.hero}>
            <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Change profile photo"
              style={styles.avatarContainer}
              onPress={pickImage}
              activeOpacity={0.7}
            >
              <View style={styles.avatar}>
                {profilePicture ? (
                  <Image source={{ uri: profilePicture }} style={styles.avatarImage} />
                ) : (
                  <Text style={styles.avatarText}>{initials}</Text>
                )}
              </View>
              <View style={styles.cameraIconBox}>
                <Ionicons name="camera" size={14} color="#14141E" />
              </View>
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 16 }}>
              <Text style={styles.heroName} numberOfLines={1}>{`${firstName} ${lastName}`.trim() || 'Your name'}</Text>
              <Text style={styles.avatarSubtext}>Tap photo to change</Text>
            </View>
            <AnimatedMascot size={64} mood="wave" label="Buffy waving" />
          </View>
          {/* Form Card */}
          <View style={[styles.formCard, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
            <Input
              label="First Name"
              placeholder="First name"
              value={firstName}
              onChangeText={setFirstName}
              autoCapitalize="words"
              style={{ backgroundColor: colors.inputBg, borderColor: colors.inputBorder, height: 50, borderRadius: 16, borderWidth: 1 }}
              inputStyle={{ color: colors.text }}
              labelStyle={{ color: colors.textSecondary }}
              placeholderTextColor={colors.textSecondary}
            />

            <Input
              label="Last Name"
              placeholder="Last name"
              value={lastName}
              onChangeText={setLastName}
              autoCapitalize="words"
              style={{ backgroundColor: colors.inputBg, borderColor: colors.inputBorder, height: 50, borderRadius: 16, borderWidth: 1 }}
              inputStyle={{ color: colors.text }}
              labelStyle={{ color: colors.textSecondary }}
              placeholderTextColor={colors.textSecondary}
            />

            <Input
              label="Email Address"
              placeholder="email@example.com"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              style={{ backgroundColor: colors.inputBg, borderColor: colors.inputBorder, height: 50, borderRadius: 16, borderWidth: 1 }}
              inputStyle={{ color: colors.text }}
              labelStyle={{ color: colors.textSecondary }}
              placeholderTextColor={colors.textSecondary}
            />

            <Input
              label="Personal Motto"
              placeholder="e.g. Striving for 1% better every day"
              value={motto}
              onChangeText={setMotto}
              autoCapitalize="sentences"
              style={{ backgroundColor: colors.inputBg, borderColor: colors.inputBorder, height: 50, borderRadius: 16, borderWidth: 1 }}
              inputStyle={{ color: colors.text }}
              labelStyle={{ color: colors.textSecondary }}
              placeholderTextColor={colors.textSecondary}
            />
          </View>

          {/* Save Button */}
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Save changes" activeOpacity={0.85} onPress={handleSave} disabled={saving} style={[styles.saveButton, saving && { opacity: 0.7 }]}>
            {saving ? <ActivityIndicator color="#14141E" /> : <Text style={styles.saveText}>Save Changes</Text>}
            {!saving && (
              <View style={styles.saveCircle}>
                <Ionicons name="arrow-up" size={16} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
              </View>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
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
    fontWeight: '500',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1F2937',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    paddingVertical: 20,
    paddingLeft: 20,
    paddingRight: 14,
    marginTop: 6,
    marginBottom: 18,
    overflow: 'hidden',
  },
  heroName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  avatarContainer: {
    position: 'relative',
  },
  avatar: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: '#EBFDEB',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#17CC17',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: 42,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '800',
    color: theme.colors.primaryText,
  },
  cameraIconBox: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#17CC17',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: '#1E2C26',
  },
  avatarSubtext: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.65)',
  },
  formCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    borderWidth: 0,
    gap: 4,
    marginBottom: 22,
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#17CC17',
    borderRadius: 999,
    height: 58,
    paddingLeft: 26,
    paddingRight: 7,
  },
  saveText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14141E',
  },
  saveCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
});