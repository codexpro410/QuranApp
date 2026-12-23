import { useRouter } from 'expo-router';
import { X } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/contexts/ThemeContext';

/**
 * هيدر مشترك للشاشات التي تُفتح من القائمة (الإعدادات، المزيد…):
 * زر إغلاق (X) على اليسار + العنوان في المنتصف. الزر يرجع لآخر شاشة.
 */
export default function ScreenHeader({ title, onClose }: { title: string; onClose?: () => void }) {
  const router = useRouter();
  const { colors } = useTheme();

  const close = onClose ?? (() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  });

  return (
    <View style={[styles.header, { borderBottomColor: colors.border }]}>
      <TouchableOpacity
        style={[styles.closeButton, { backgroundColor: colors.surface }]}
        onPress={close}
        accessibilityRole="button"
        accessibilityLabel="إغلاق"
      >
        <X size={22} color={colors.text} />
      </TouchableOpacity>
      <Text style={[styles.headerText, { color: colors.text }]}>{title}</Text>
      <View style={styles.placeholder} />
    </View>
  );
}

// نفس مقاسات هيدر الإعدادات السابق بالظبط
const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1,
  },
  closeButton: { padding: 8, borderRadius: 20 },
  headerText: { fontSize: 18, fontWeight: '700' },
  placeholder: { width: 40 },
});
