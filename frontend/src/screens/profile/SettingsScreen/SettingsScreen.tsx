import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Platform,
  Alert,
  Modal,
  Linking,
  Animated,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute, RouteProp, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RootStackParamList } from '../../../navigation/types';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { savePreferences } from '../../../services/api/settingsService';
import { CustomAlert } from '../../../components/common/CustomAlert';
import { localNotificationService } from '../../../services/notifications/localNotificationService';
import { useTheme } from '../../../theme/ThemeProvider';
import { AnimatedMascot } from '../../../components/common/AnimatedMascot';
import { ArcBackdrop } from '../../../components/common/ArcBackdrop';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const SUPPORT_EMAIL = 'ibehpromise30@gmail.com';
const BUG_AREAS = ['App crashed', 'Wrong numbers', 'Looks off', 'Something else'];

const FAQ_ITEMS = [
  { q: 'How does AI Form Check work?', a: 'The AI Form Check uses your camera to record a 5-second video of your movement. Our AI analyzes your joint alignment and posture, then gives you a form score and corrections.' },
  { q: 'Can I use Fitrova without equipment?', a: 'Yes! Fitrova generates bodyweight workout plans for users without equipment. Update your profile to set "No Equipment" and your plans will adapt accordingly.' },
  { q: 'How is my calorie goal calculated?', a: 'Your daily calorie goal is based on your age, gender, height, weight, and activity level using the Mifflin-St Jeor formula, adjusted for your fitness goal.' },
  { q: 'How do I unlock achievements?', a: 'Achievements unlock automatically when you complete workouts. For example, "First Step" unlocks after your first workout, and "7-Day Streak" requires 7 consecutive days of working out.' },
  { q: 'Is my data safe?', a: 'Yes. Your data is stored securely on our servers. We never share your personal information with third parties. You can request data deletion at any time by contacting support.' },
];

export const SettingsScreen = () => {
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp<RootStackParamList, 'Settings'>>();
  const userId = route.params?.userId || 1;

  // ── Preferences state ─────────────────────────────
  const [pushEnabled, setPushEnabled] = useState(true);
  const [units, setUnits] = useState<'metric' | 'imperial'>('metric');

  // App-wide theme — the single source of truth for light/dark across every screen
  const { colors: ios, scheme, setPreference } = useTheme();
  const darkTheme = scheme === 'dark';

  // ── Modal visibility ──────────────────────────────
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showUnitsModal, setShowUnitsModal] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showBugModal, setShowBugModal] = useState(false);
  const [bugArea, setBugArea] = useState(BUG_AREAS[0]);
  const [bugText, setBugText] = useState('');
  const [bugSent, setBugSent] = useState(false);

  const handleSendBug = async () => {
    if (bugText.trim().length < 5) {
      CustomAlert.alert('Tell me a bit more', 'Describe what went wrong so the team can fix it.');
      return;
    }
    const subject = 'Bug report: ' + bugArea;
    const body = bugText.trim() + '\n\n---\nPlatform: ' + Platform.OS + '\nUser: ' + userId;
    const mailto = 'mailto:' + SUPPORT_EMAIL + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    try {
      if (Platform.OS === 'web') {
        // A browser often has no mail app registered, so open a Gmail compose window instead.
        const gmail = 'https://mail.google.com/mail/?view=cm&to=' + SUPPORT_EMAIL + '&su=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
        (globalThis as any).open?.(gmail, '_blank');
      } else {
        await Linking.openURL(mailto);
      }
      setBugSent(true);
    } catch (e) {
      CustomAlert.alert('No mail app found', 'Please email ' + SUPPORT_EMAIL + ' and describe the bug.');
    }
  };

  const closeBugModal = () => {
    setShowBugModal(false);
    setBugSent(false);
    setBugText('');
    setBugArea(BUG_AREAS[0]);
  };

  // ── FAQ accordion ─────────────────────────────────
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  // Dynamic theme colors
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

  // Load saved preferences and sync notification state when screen is focused
  useFocusEffect(
    React.useCallback(() => {
      let isMounted = true;
      (async () => {
        try {
          const saved = await AsyncStorage.getItem(`user_prefs_${userId}`);
          let savedPushEnabled = true;
          let savedUnits: 'metric' | 'imperial' = 'metric';

          if (saved) {
            const prefs = JSON.parse(saved);
            if (prefs.pushEnabled !== undefined) savedPushEnabled = prefs.pushEnabled;
            if (prefs.units) savedUnits = prefs.units;
          }

          // Check actual OS permission status
          // The web build has no OS notification permission; there the saved preference decides.
          const hasOSPermission = Platform.OS === 'web' ? true : await localNotificationService.hasPermission();

          if (isMounted) {
            setPushEnabled(savedPushEnabled && hasOSPermission);
            setUnits(savedUnits);
          }
        } catch (e) { }
      })();

      return () => {
        isMounted = false;
      };
    }, [userId])
  );

  const persistPrefs = async (patch: object) => {
    try {
      const saved = await AsyncStorage.getItem(`user_prefs_${userId}`);
      const current = saved ? JSON.parse(saved) : {};
      await AsyncStorage.setItem(`user_prefs_${userId}`, JSON.stringify({ ...current, ...patch }));
    } catch (e) { }
  };

  const handleTogglePush = async (val: boolean) => {
    if (Platform.OS === 'web') {
      setPushEnabled(val);
      persistPrefs({ pushEnabled: val });
      try { await savePreferences(userId, { notification_enabled: val }); } catch (_) { }
      return;
    }
    if (val) {
      const granted = await localNotificationService.requestPermissions();
      if (!granted) {
        Alert.alert(
          'Notifications Disabled',
          'To receive workout reminders and check-in updates, please enable notifications in your device settings.',
          [
            { text: 'Cancel', style: 'cancel', onPress: () => setPushEnabled(false) },
            { text: 'Open Settings', onPress: () => {
              setPushEnabled(false);
              Linking.openSettings();
            }}
          ]
        );
        return;
      }
      await localNotificationService.resetReminders();
    } else {
      await localNotificationService.cancelAllNotifications();
    }
    setPushEnabled(val);
    persistPrefs({ pushEnabled: val });
    try { await savePreferences(userId, { notification_enabled: val }); } catch (_) { }
  };

  const handleToggleDark = (val: boolean) => {
    setPreference(val ? 'dark' : 'light');
  };

  const handleSelectUnits = async (val: 'metric' | 'imperial') => {
    setUnits(val);
    setShowUnitsModal(false);
    persistPrefs({ units: val });
    try { await savePreferences(userId, { unit_preference: val }); } catch (_) { }
  };

  const handleLogout = () => {
    // CustomAlert (not RN's Alert) so the confirmation also shows on web, where Alert.alert does nothing.
    CustomAlert.alert(
      'Log Out',
      'Are you sure you want to log out of your Fitrova account?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log Out',
          style: 'destructive',
          onPress: async () => {
            try { await AsyncStorage.removeItem('user_session'); } catch (e) { }
            navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
          },
        },
      ]
    );
  };

  // ── Render helpers ────────────────────────────────
  const renderSection = (title: string) => (
    <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{title}</Text>
  );

  const renderRow = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    onPress?: () => void,
    control?: React.ReactNode,
    isDestructive?: boolean
  ) => {
    // Rows that only hold a control (a Switch) must not be a disabled button: on web a disabled
    // <button> swallows the clicks meant for the Switch inside it.
    const Wrapper: any = onPress ? TouchableOpacity : View;
    const wrapperProps = onPress ? { accessibilityRole: 'button', onPress, activeOpacity: 0.7 } : {};
    return (
    <Wrapper
      {...wrapperProps}
      style={[styles.settingRow, { backgroundColor: colors.cardBg }]}
    >
      <View style={[
        styles.iconBox,
        isDestructive ? styles.iconBoxDestructive : (darkTheme && { backgroundColor: '#064E3B' })
      ]}>
        <Ionicons name={icon} size={20} color={isDestructive ? '#EF4444' : '#0B8A0B'} />
      </View>
      <Text style={[
        styles.settingTitle,
        { color: isDestructive ? '#EF4444' : colors.text }
      ]}>
        {title}
      </Text>
      <View style={styles.controlContainer}>
        {control !== undefined ? control : <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />}
      </View>
    </Wrapper>
    );
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.background }]}>
        <TouchableOpacity accessibilityLabel="Go back" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" style={styles.backButton} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Buffy introduces the page; she dozes off when notifications are switched off */}
        <View style={styles.hero}>
          <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={styles.heroTitle}>Hi, I am Buffy</Text>
            <Text style={styles.heroText}>
              {pushEnabled ? 'Set things up your way and I will keep you on track.' : 'Notifications are off, so I will stay quiet. Turn them on whenever.'}
            </Text>
          </View>
          <AnimatedMascot
            key={pushEnabled ? 'on' : 'off'}
            size={84}
            mood={pushEnabled ? 'wave' : 'sleepy'}
            label={pushEnabled ? 'Buffy waving' : 'Buffy asleep'}
          />
        </View>

        {/* ACCOUNT */}
        {renderSection('ACCOUNT')}
        <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
          {renderRow('person-outline', 'Edit Profile', () => navigation.navigate('EditProfile', { userId }))}
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          {renderRow('shield-checkmark-outline', 'Unit Preferences', () => setShowUnitsModal(true), (
            <View style={styles.valuePill}>
              <Text style={styles.valuePillText}>{units === 'metric' ? 'kg / cm' : 'lbs / ft'}</Text>
              <Ionicons name="chevron-forward" size={14} color="#0B8A0B" />
            </View>
          ))}
        </View>

        {/* PREFERENCES */}
        {renderSection('PREFERENCES')}
        <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
          {renderRow(
            'notifications-outline',
            'Push Notifications',
            undefined,
            <Switch
              value={pushEnabled}
              onValueChange={handleTogglePush}
              trackColor={{ false: darkTheme ? '#334155' : '#E2E8F0', true: '#3DE83D' }}
              thumbColor={Platform.OS === 'ios' ? '#FFFFFF' : pushEnabled ? '#17CC17' : '#F8FAFC'}
            />
          )}
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          {renderRow(
            'moon-outline',
            'Dark Mode',
            undefined,
            <Switch
              value={darkTheme}
              onValueChange={handleToggleDark}
              trackColor={{ false: darkTheme ? '#334155' : '#E2E8F0', true: '#3DE83D' }}
              thumbColor={Platform.OS === 'ios' ? '#FFFFFF' : darkTheme ? '#17CC17' : '#F8FAFC'}
            />
          )}
        </View>

        {/* SUPPORT */}
        {renderSection('SUPPORT')}
        <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
          {renderRow('help-buoy-outline', 'Help Center', () => setShowHelpModal(true))}
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          {renderRow('bug-outline', 'Report a Bug', () => setShowBugModal(true))}
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          {renderRow('document-text-outline', 'Terms of Service', () => setShowTermsModal(true))}
          <View style={[styles.separator, { backgroundColor: colors.separator }]} />
          {renderRow('information-circle-outline', 'Privacy Policy', () => setShowPrivacyModal(true))}
        </View>

        {/* LOGOUT */}
        <View style={[styles.card, styles.logoutCard, { backgroundColor: darkTheme ? '#3B1D1D' : '#FEF2F2' }]}>
          {renderRow('log-out-outline', 'Log Out', handleLogout, <View />, true)}
        </View>
        <Text style={[styles.versionText, { color: colors.textSecondary }]}>Fitrova v1.2.0 · Build 42</Text>
        <View style={{ height: 40 }} />
      </ScrollView>



      {/* ── Units Modal ──────────────────────────────── */}
      <Modal visible={showUnitsModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowUnitsModal(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Unit Preferences</Text>
            <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setShowUnitsModal(false)}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <View style={[styles.modalContent, { backgroundColor: 'transparent', paddingTop: 4 }]}>
            <View style={styles.unitsHero}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <Text style={styles.unitsHeroText}>Pick what feels natural. I will show your weight and height this way everywhere.</Text>
              <AnimatedMascot key={units} size={64} mood={units === 'metric' ? 'happy' : 'wave'} label="Buffy" />
            </View>
            {[
              { val: 'metric' as const, label: 'Metric', detail: 'Kilograms (kg) · Centimetres (cm)', icon: 'speedometer-outline' as const },
              { val: 'imperial' as const, label: 'Imperial', detail: 'Pounds (lbs) · Feet & Inches (ft)', icon: 'resize-outline' as const },
            ].map(opt => {
              const active = units === opt.val;
              return (
                <TouchableOpacity accessibilityRole="button"
                  key={opt.val}
                  activeOpacity={0.85}
                  style={[styles.optionRow, { backgroundColor: active ? '#1E2C26' : colors.cardBg }]}
                  onPress={() => handleSelectUnits(opt.val)}
                >
                  <View style={[styles.optionIcon, active && { backgroundColor: 'rgba(23, 204, 23, 0.22)' }]}>
                    <Ionicons name={opt.icon} size={22} color={active ? '#17CC17' : '#0B8A0B'} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.optionLabel, { color: active ? '#FFFFFF' : colors.text }]}>{opt.label}</Text>
                    <Text style={[styles.optionDetail, { color: active ? 'rgba(255,255,255,0.7)' : colors.textSecondary }]}>{opt.detail}</Text>
                  </View>
                  {active ? (
                    <Ionicons name="checkmark-circle" size={24} color="#17CC17" />
                  ) : (
                    <View style={styles.optionRadio} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </SafeAreaView>
      </Modal>


      {/* ── Report a Bug Modal ───────────────────────── */}
      <Modal visible={showBugModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={closeBugModal}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Report a Bug</Text>
            <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={closeBugModal}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={[styles.modalContent, { paddingTop: 4 }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.unitsHero}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <Text style={styles.unitsHeroText}>
                {bugSent ? 'Thank you! Your report is ready to send from your mail app. I will tell the team.' : 'Something broke? Tell me what happened and I will pass it to the team.'}
              </Text>
              <AnimatedMascot key={bugSent ? 'sent' : 'ask'} size={64} mood={bugSent ? 'happy' : 'thinking'} label="Buffy" />
            </View>

            <Text style={styles.bugLabel}>WHAT WENT WRONG?</Text>
            <View style={styles.bugChips}>
              {BUG_AREAS.map(area => (
                <TouchableOpacity accessibilityRole="button" key={area} activeOpacity={0.8}
                  style={[styles.bugChip, { backgroundColor: colors.cardBg }, bugArea === area && styles.bugChipActive]}
                  onPress={() => setBugArea(area)}
                >
                  <Text style={[styles.bugChipText, { color: colors.textSecondary }, bugArea === area && { color: '#FFFFFF' }]}>{area}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.bugLabel}>TELL ME MORE</Text>
            <TextInput
              style={[styles.bugInput, { backgroundColor: colors.cardBg, color: colors.text }]}
              placeholder="What were you doing, and what did you expect to happen?"
              placeholderTextColor={colors.textSecondary}
              value={bugText}
              onChangeText={setBugText}
              multiline
              textAlignVertical="top"
            />

            <TouchableOpacity accessibilityRole="button" activeOpacity={0.85} style={styles.bugSend} onPress={handleSendBug}>
              <Text style={styles.bugSendText}>{bugSent ? 'Send again' : 'Send Report'}</Text>
              <View style={styles.bugSendCircle}>
                <Ionicons name="arrow-up" size={16} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
              </View>
            </TouchableOpacity>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Help Center / FAQ Modal ──────────────────── */}
      <Modal visible={showHelpModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowHelpModal(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Help Center</Text>
            <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setShowHelpModal(false)}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={[styles.modalContent, { paddingTop: 4 }]} style={{ backgroundColor: colors.background }} showsVerticalScrollIndicator={false}>
            <View style={styles.unitsHero}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <Text style={styles.unitsHeroText}>Got questions? Tap one below and I will explain. If I miss it, the team is a message away.</Text>
              <AnimatedMascot size={64} mood="thinking" label="Buffy" />
            </View>

            {FAQ_ITEMS.map((item, i) => (
              <TouchableOpacity accessibilityRole="button"
                key={i}
                style={[styles.faqItem, { backgroundColor: colors.cardBg }]}
                onPress={() => setOpenFaq(openFaq === i ? null : i)}
                activeOpacity={0.8}
              >
                <View style={styles.faqQuestion}>
                  <View style={[styles.faqNumber, openFaq === i && styles.faqNumberOpen]}>
                    <Text style={[styles.faqNumberText, openFaq === i && { color: '#14141E' }]}>{i + 1}</Text>
                  </View>
                  <Text style={[styles.faqQuestionText, { color: colors.text }]}>{item.q}</Text>
                  <Ionicons
                    name={openFaq === i ? 'chevron-up' : 'chevron-down'}
                    size={18}
                    color={openFaq === i ? '#17CC17' : colors.textSecondary}
                  />
                </View>
                {openFaq === i && (
                  <Text style={[styles.faqAnswer, { color: colors.textSecondary }]}>{item.a}</Text>
                )}
              </TouchableOpacity>
            ))}

            <View style={styles.contactBox}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <View style={{ flex: 1 }}>
                <Text style={styles.contactTitle}>Still need help?</Text>
                <Text style={styles.contactSub}>Our team is here to help you.</Text>
              </View>
              <TouchableOpacity accessibilityRole="button"
                style={styles.contactBtn}
                activeOpacity={0.85}
                onPress={() => Linking.openURL('mailto:ibehpromise30@gmail.com')}
              >
                <Text style={styles.contactBtnText}>Email Us</Text>
                <View style={styles.contactBtnCircle}>
                  <Ionicons name="arrow-up" size={14} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
                </View>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Terms of Service Modal ──────────────────── */}
      <Modal visible={showTermsModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowTermsModal(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Terms of Service</Text>
            <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setShowTermsModal(false)}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.termsModalContent} style={{ backgroundColor: colors.background }} showsVerticalScrollIndicator={false}>
            <View style={styles.unitsHero}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <Text style={styles.unitsHeroText}>The small print, made short to scroll. The part about medical advice (section 3) matters most.</Text>
              <AnimatedMascot size={64} mood="happy" label="Buffy" />
            </View>
            <View style={styles.legalCard}>
            <Text style={[styles.termsDate, { color: colors.textSecondary }]}>Last updated: June 12, 2026</Text>
            <Text style={[styles.termsBody, { color: colors.text }]}>
              Welcome to Fitrova! Please read these Terms of Service ("Terms") carefully before using the Fitrova mobile application and related services operated by us.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>1. Acceptance of Terms</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              By creating an account, logging in, or using the Fitrova app, you agree to be bound by these Terms. If you do not agree to all of the terms, you must not use or access the services.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>2. Eligibility and Accounts</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              You must be at least 13 years old to use Fitrova. You are responsible for safeguarding the credentials you use to access the service and for any activities or actions under your account.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>3. AI Coaching & Medical Disclaimer</Text>
            <Text style={[styles.termsBody, { color: darkTheme ? '#F59E0B' : '#D97706', fontWeight: '600' }]}>
              ⚠️ Fitrova provides AI-powered workout recommendations, fitness suggestions, and computer-vision based form analysis. All suggestions, plans, and form ratings are for informational, motivational, and educational purposes only.
            </Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              Fitrova is not a medical organization or physical therapy clinic. The content and features provided do not constitute medical advice, diagnosis, or treatment. Always consult a qualified physician or professional healthcare provider before starting any physical fitness or diet regimen. You assume all risk and liability for any injuries or damages resulting from physical activities guided by our AI models.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>4. Subscription and Billing</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              Some features of Fitrova require paid subscriptions. Subscription fees are billed in advance on a recurring, periodic basis. You can cancel your subscription at any time through your account settings or application store preferences.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>5. User Content and Behavior</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              You agree not to upload files containing viruses, malicious code, or materials that violate intellectual property rights. We reserve the right to suspend or terminate accounts that breach these standards or misuse our AI endpoints.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>6. Limitation of Liability</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              To the maximum extent permitted by law, Fitrova and its developers shall not be liable for any indirect, incidental, special, consequential, or punitive damages, including loss of profits, data, or personal injury resulting from your use of the app.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>7. Contact Us</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              If you have any questions regarding these Terms, please contact our support team at ibehpromise30@gmail.com.
            </Text>
            </View>

            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* ── Privacy Policy Modal ────────────────────── */}
      <Modal visible={showPrivacyModal} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setShowPrivacyModal(false)}>
        <SafeAreaView style={[styles.modalContainer, { backgroundColor: colors.background }]}>
          <View style={[styles.modalHeader, { borderBottomColor: 'transparent' }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Privacy Policy</Text>
            <TouchableOpacity accessibilityLabel="Close" hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} accessibilityRole="button" onPress={() => setShowPrivacyModal(false)}>
              <Ionicons name="close" size={26} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={styles.termsModalContent} style={{ backgroundColor: colors.background }} showsVerticalScrollIndicator={false}>
            <View style={styles.unitsHero}>
              <ArcBackdrop radius={28} variant="layers" cx={300} cy={60} />
              <Text style={styles.unitsHeroText}>Your data is yours. Here is exactly what I collect, why, and how it is protected.</Text>
              <AnimatedMascot size={64} mood="happy" label="Buffy" />
            </View>
            <View style={styles.legalCard}>
            <Text style={[styles.termsDate, { color: colors.textSecondary }]}>Last updated: June 12, 2026</Text>
            <Text style={[styles.termsBody, { color: colors.text }]}>
              At Fitrova, we value your trust. This Privacy Policy describes how we collect, use, and protect your personal information when you use our mobile application and backend services.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>1. Information We Collect</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              We collect information to deliver personalized AI-powered fitness services. This includes:
            </Text>
            <Text style={[styles.termsBullet, { color: colors.textSecondary }]}>• Account credentials (email, username, and secure password hashes).</Text>
            <Text style={[styles.termsBullet, { color: colors.textSecondary }]}>• Physical profile stats (age, gender, height, weight, fitness goals, and equipment preferences).</Text>
            <Text style={[styles.termsBullet, { color: colors.textSecondary }]}>• Workout activity (exercise logs, achievements, streaks, and generated plans).</Text>
            <Text style={[styles.termsBullet, { color: colors.textSecondary }]}>• Camera recordings (short video clips you upload for AI joint and posture form check analysis).</Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>2. Video and Form Analysis Processing</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              When you use the AI Form Check feature, the application uploads a video to our secure AI Form Analyzer endpoint. Joint coordinates and posture alignment are evaluated programmatically. These video files are only processed to return form coach analysis and are not retained persistently on our servers or shared with any advertising networks.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>3. How We Use Information</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              We use your data to generate customized daily workout recommendations, track fitness achievements, send push notifications, and monitor fallback AI capabilities (such as Gemma 2 and local coach logic) to optimize system performance.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>4. Data Security & Storage</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              We use industry-standard encryption, SSL protocols, and secure cloud databases (including Render containers and Aiven DB) to safeguard your data. While we implement rigorous controls, no transmission method over the Internet is 100% secure.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>5. Third-Party Services</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              We may utilize secure third-party AI models (such as Google Gemini and Hugging Face Inference API space services) to generate structured fitness plans. These third parties receive anonymized profile parameters and do not have access to your personal contact details.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>6. Account Deletion and Rights</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              You can access, modify, or update your profile statistics directly from the App settings. To request full deletion of your account and personal history, contact us at privacy@fitrova.app.
            </Text>

            <Text style={[styles.termsHeading, { color: colors.text }]}>7. Contact Us</Text>
            <Text style={[styles.termsBody, { color: colors.textSecondary }]}>
              If you have any questions or feedback about our privacy practices, please contact us at ibehpromise30@gmail.com.
            </Text>
            </View>

            <View style={{ height: 40 }} />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F3F4F6',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: '#F3F4F6',
  },
  backButton: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1F2937',
    letterSpacing: 0.5,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 40,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    paddingVertical: 16,
    paddingLeft: 20,
    paddingRight: 14,
    marginBottom: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 2,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 4,
  },
  heroText: {
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.72)',
  },
  valuePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 5,
  },
  valuePillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0B7A0B',
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#6B7280',
    letterSpacing: 1.2,
    marginBottom: 10,
    marginTop: 26,
    marginLeft: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    borderWidth: 0,
  },
  settingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  iconBoxDestructive: {
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
  },
  settingTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: '#1F2937',
  },
  settingTitleDestructive: {
    color: '#EF4444',
  },
  controlContainer: {
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E7EB',
    marginLeft: 70,
    marginRight: 16,
  },
  valueText: {
    fontSize: 14,
    color: '#6B7280',
    fontWeight: '500',
  },
  logoutCard: {
    marginTop: 32,
    marginBottom: 16,
  },
  versionText: {
    textAlign: 'center',
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '600',
    letterSpacing: 0.5,
  },

  // ── Modals ────────────────────────────────────────
  modalContainer: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1F2937',
  },
  modalContent: {
    padding: 24,
    gap: 16,
  },
  modalSubtext: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
    marginBottom: 8,
  },

  // Password inputs
  inputLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
    marginTop: 4,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 16,
    height: 52,
    marginBottom: 12,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    color: '#1F2937',
  },
  eyeBtn: {
    padding: 4,
  },
  saveBtn: {
    backgroundColor: '#17CC17',
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 8,
  },
  saveBtnText: {
    color: '#14141E',
    fontSize: 15,
    fontWeight: '700',
  },

  // Options (units/language)
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 24,
    gap: 14,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  optionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionRadio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#D1D5DB',
  },
  unitsHero: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    paddingVertical: 14,
    paddingLeft: 20,
    paddingRight: 12,
    overflow: 'hidden',
  },
  unitsHeroText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.85)',
    paddingRight: 8,
  },
  optionRowActive: {
    borderColor: '#17CC17',
    backgroundColor: '#F0FDF4',
  },
  optionFlag: {
    fontSize: 24,
  },
  optionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1F2937',
  },
  optionLabelActive: {
    color: '#097A09',
  },
  optionDetail: {
    fontSize: 12,
    color: '#9CA3AF',
    marginTop: 2,
  },

  // Report a bug
  bugLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.2,
    color: '#6B7280',
    marginLeft: 8,
    marginTop: 6,
  },
  bugChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bugChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
  },
  bugChipActive: {
    backgroundColor: '#1E2C26',
  },
  bugChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  bugInput: {
    minHeight: 140,
    borderRadius: 24,
    padding: 18,
    fontSize: 15,
    lineHeight: 21,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
    ...({ outlineStyle: 'none', outlineWidth: 0 } as object),
  },
  bugSend: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#17CC17',
    borderRadius: 999,
    height: 58,
    paddingLeft: 26,
    paddingRight: 7,
    marginTop: 8,
  },
  bugSendText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#14141E',
  },
  bugSendCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // FAQ
  faqItem: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  faqQuestion: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  faqNumber: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(23, 204, 23, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  faqNumberOpen: {
    backgroundColor: '#17CC17',
  },
  faqNumberText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0B7A0B',
  },
  faqQuestionText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: '#1F2937',
  },
  faqAnswer: {
    fontSize: 14,
    color: '#6B7280',
    lineHeight: 20,
    paddingLeft: 42,
  },

  // Contact box
  contactBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#1E2C26',
    borderRadius: 28,
    padding: 16,
    paddingLeft: 20,
    marginTop: 8,
    overflow: 'hidden',
  },
  contactTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  contactSub: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  contactBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#17CC17',
    paddingLeft: 14,
    paddingRight: 4,
    height: 38,
    borderRadius: 999,
  },
  contactBtnCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#14141E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactBtnText: {
    color: '#14141E',
    fontSize: 13,
    fontWeight: '700',
  },
  // Terms & Privacy Modals
  termsModalContent: {
    paddingHorizontal: 24,
    paddingTop: 4,
    paddingBottom: 24,
    gap: 16,
  },
  legalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  termsDate: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 16,
  },
  termsHeading: {
    fontSize: 15,
    fontWeight: '800',
    marginTop: 18,
    marginBottom: 8,
  },
  termsBody: {
    fontSize: 13,
    lineHeight: 21,
    marginBottom: 12,
  },
  termsBullet: {
    fontSize: 14,
    lineHeight: 22,
    marginLeft: 16,
    marginBottom: 6,
  },
});
