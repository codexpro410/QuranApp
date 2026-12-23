import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { Check, Copy } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import ScreenHeader from '@/components/ScreenHeader';
import SystemBars from '@/components/SystemBars';
import { useTheme } from '@/contexts/ThemeContext';
import { DUA_SECTIONS, type Dua, type DuaSection } from '@/data/duas';

// خط عربي واضح يدعم التشكيل الكامل: Noto Naskh على أندرويد (serif) وGeeza Pro على iOS
const ARABIC_FONT = Platform.select({ android: 'serif', ios: 'Geeza Pro', default: undefined });

type Row =
  | { type: 'group'; key: string; title: string }
  | { type: 'dua'; key: string; dua: Dua };

function buildRows(section: DuaSection): Row[] {
  const rows: Row[] = [];
  for (const group of section.groups) {
    if (group.title) rows.push({ type: 'group', key: `g-${group.id}`, title: group.title });
    for (const dua of group.items) rows.push({ type: 'dua', key: dua.id, dua });
  }
  return rows;
}

const DuaCard = memo(function DuaCard({
  dua, copied, onCopy, colors,
}: {
  dua: Dua; copied: boolean; onCopy: (dua: Dua) => void; colors: any;
}) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <Text style={[styles.duaText, { color: colors.text, fontFamily: ARABIC_FONT }]}>
        {dua.quran ? `﴿ ${dua.text} ﴾` : dua.text}
      </Text>

      {dua.note ? (
        <Text style={[styles.note, { color: colors.textSecondary }]}>{dua.note}</Text>
      ) : null}

      <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
        <Text style={[styles.source, { color: colors.gold }]}>{dua.source}</Text>
        <TouchableOpacity
          style={[styles.copyBtn, { backgroundColor: colors.surfaceLight }]}
          onPress={() => onCopy(dua)}
          activeOpacity={0.7}
          accessibilityLabel="انسخ"
        >
          {copied ? <Check size={16} color={colors.success} /> : <Copy size={16} color={colors.gold} />}
          <Text style={[styles.copyText, { color: copied ? colors.success : colors.text }]}>
            {copied ? 'تم النسخ' : 'انسخ'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
});

export default function DoaaScreen() {
  const insets = useSafeAreaInsets();
  const { mode, colors } = useTheme();
  const [sectionId, setSectionId] = useState<DuaSection['id']>('jawami');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listRef = useRef<FlatList<Row>>(null);

  useEffect(() => () => { if (copyTimer.current) clearTimeout(copyTimer.current); }, []);

  const section = DUA_SECTIONS.find(s => s.id === sectionId) ?? DUA_SECTIONS[0];
  const rows = useMemo(() => buildRows(section), [section]);

  const handleCopy = useCallback(async (dua: Dua) => {
    const body = dua.quran ? `﴿ ${dua.text} ﴾` : dua.text;
    try {
      await Clipboard.setStringAsync(`${body}\n\n— ${dua.source}`);
      Haptics.selectionAsync().catch(() => {});
      setCopiedId(dua.id);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedId(null), 1500);
    } catch (e) {
      console.log('copy failed', e);
    }
  }, []);

  const renderItem = useCallback(({ item }: { item: Row }) => {
    if (item.type === 'group') {
      return <Text style={[styles.groupTitle, { color: colors.gold }]}>{item.title}</Text>;
    }
    return <DuaCard dua={item.dua} copied={copiedId === item.dua.id} onCopy={handleCopy} colors={colors} />;
  }, [colors, copiedId, handleCopy]);

  return (
    <View style={[styles.container, { paddingTop: insets.top, backgroundColor: colors.background }]}>
      <SystemBars light={mode === 'dark'} />
      <ScreenHeader title="الدعاء" />

      {/* التبويبات: جوامع الكلم · الأدعية الجامعة · أدعية مأثورة */}
      <View style={styles.tabs}>
        {DUA_SECTIONS.map(s => {
          const active = s.id === sectionId;
          return (
            <TouchableOpacity
              key={s.id}
              style={[styles.tab, {
                backgroundColor: active ? colors.gold : colors.surface,
                borderColor: active ? colors.gold : colors.border,
              }]}
              onPress={() => {
                setSectionId(s.id);
                listRef.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              activeOpacity={0.8}
            >
              <Text style={[styles.tabText, { color: active ? '#fff' : colors.text }]} numberOfLines={1}>
                {s.title}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{section.subtitle}</Text>

      <FlatList
        ref={listRef}
        data={rows}
        keyExtractor={r => r.key}
        renderItem={renderItem}
        extraData={copiedId}
        contentContainerStyle={[styles.list, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
        initialNumToRender={6}
        windowSize={7}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabs: { flexDirection: 'row-reverse', gap: 8, paddingHorizontal: 16, paddingTop: 12 },
  tab: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700' },
  subtitle: { fontSize: 12, textAlign: 'center', marginTop: 8 },
  list: { padding: 16, gap: 12 },
  groupTitle: { fontSize: 17, fontWeight: '700', textAlign: 'right', writingDirection: 'rtl', marginTop: 10 },
  card: { borderRadius: 16, borderWidth: 1, padding: 16 },
  duaText: { fontSize: 22, lineHeight: 42, textAlign: 'right', writingDirection: 'rtl' },
  note: { fontSize: 13, lineHeight: 22, textAlign: 'right', writingDirection: 'rtl', marginTop: 10 },
  cardFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 14, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, gap: 10,
  },
  source: { flex: 1, fontSize: 12, lineHeight: 20, textAlign: 'right', writingDirection: 'rtl' },
  copyBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  copyText: { fontSize: 13, fontWeight: '600' },
});
