import { useFocusEffect } from 'expo-router';
import { NavigationBar } from 'expo-navigation-bar';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import { Platform } from 'react-native';

/**
 * يضبط لون أيقونات شريط الحالة (الأعلى) وأزرار شريط التنقل (الأسفل) معاً.
 *
 * light=true  ← أيقونات فاتحة (للخلفيات الداكنة)
 * light=false ← أيقونات سوداء (للخلفيات الفاتحة)
 *
 * تعديل لـ SDK 58: الدوال الأمرية القديمة اتشالت من expo-navigation-bar
 * (setButtonStyleAsync, setBackgroundColorAsync, setBehaviorAsync ...) بعد ما
 * edge-to-edge بقى إجباري. البديل هو كومبوننت <NavigationBar style=... />،
 * وبيتدمج بترتيب التركيب، فبنركبه بس والشاشة في المقدمة عشان يكسب.
 */
export default function SystemBars({ light, hidden = false }: { light: boolean; hidden?: boolean }) {
  const [focused, setFocused] = useState(false);

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  return (
    <>
      <StatusBar style={light ? 'light' : 'dark'} hidden={hidden} />
      {Platform.OS === 'android' && focused ? (
        <NavigationBar style={light ? 'light' : 'dark'} />
      ) : null}
    </>
  );
}
