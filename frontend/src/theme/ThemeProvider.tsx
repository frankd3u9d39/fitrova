import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ColorScheme,
  iosLight,
  iosDark,
  iosTypography,
  iosSpacing,
  iosRadius,
  iosMaterials,
  iosShadow,
} from './ios';

type ThemePreference = 'light' | 'dark' | 'system';

interface ThemeContextValue {
  colors: typeof iosLight;
  typography: typeof iosTypography;
  spacing: typeof iosSpacing;
  radius: typeof iosRadius;
  materials: typeof iosMaterials;
  shadow: ReturnType<typeof iosShadow>;
  scheme: ColorScheme;
  preference: ThemePreference;
  setPreference: (pref: ThemePreference) => void;
}

const STORAGE_KEY = 'fitrova_theme_preference';

const ThemeContext = createContext<ThemeContextValue | null>(null);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Defaults to light so nobody's app changes appearance unprompted; users opt in
  // to Dark/System from Settings. Flip this to 'system' once every screen is themed.
  const [preference, setPreferenceState] = useState<ThemePreference>('light');
  const [systemScheme, setSystemScheme] = useState<ColorScheme>(
    (Appearance.getColorScheme() as ColorScheme) || 'light'
  );

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved === 'light' || saved === 'dark' || saved === 'system') {
          setPreferenceState(saved);
          return;
        }
        // One-time carry-over of the old per-user Settings toggle, so anyone who
        // already switched to dark mode keeps it after this update.
        const session = await AsyncStorage.getItem('user_session');
        const id = session ? JSON.parse(session)?.id : null;
        if (id) {
          const prefsRaw = await AsyncStorage.getItem(`user_prefs_${id}`);
          const prefs = prefsRaw ? JSON.parse(prefsRaw) : null;
          if (typeof prefs?.darkTheme === 'boolean') {
            setPreferenceState(prefs.darkTheme ? 'dark' : 'light');
          }
        }
      } catch {
        // Fall back to the default
      }
    })();

    const sub = Appearance.addChangeListener(({ colorScheme }) => {
      setSystemScheme((colorScheme as ColorScheme) || 'light');
    });
    return () => sub.remove();
  }, []);

  // Keep native chrome (keyboard, system alerts, status bar) in step with the in-app choice
  useEffect(() => {
    try {
      Appearance.setColorScheme?.(preference === 'system' ? null : preference);
    } catch {
      // Not supported on this platform (e.g. web)
    }
  }, [preference]);

  const setPreference = (pref: ThemePreference) => {
    setPreferenceState(pref);
    AsyncStorage.setItem(STORAGE_KEY, pref).catch(() => {});
  };

  const scheme: ColorScheme = preference === 'system' ? systemScheme : preference;

  const value = useMemo<ThemeContextValue>(() => {
    const colors = scheme === 'dark' ? iosDark : iosLight;
    return {
      colors,
      typography: iosTypography,
      spacing: iosSpacing,
      radius: iosRadius,
      materials: iosMaterials,
      shadow: iosShadow(scheme),
      scheme,
      preference,
      setPreference,
    };
  }, [scheme, preference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme() must be used within a <ThemeProvider>');
  }
  return ctx;
}
