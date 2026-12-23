import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, type ScrollViewInstance } from 'react-native';
import { Clock } from 'lucide-react-native';
import { useTheme } from '@/contexts/ThemeContext';

export interface TimeValue { hour: number; minute: number }

export const formatTime = ({ hour, minute }: TimeValue) =>
  `${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'م' : 'ص'}`;

const ITEM = 44;
const VISIBLE = 5;
const HOURS = Array.from({ length: 12 }, (_, i) => i + 1);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const PERIODS = ['ص', 'م'];

function Wheel<T extends string | number>({ data, value, onChange, label }: {
  data: T[]; value: T; onChange: (v: T) => void; label: (v: T) => string;
}) {
  const { colors } = useTheme();
  const ref = useRef<ScrollViewInstance>(null);
  const index = Math.max(0, data.indexOf(value));

  useEffect(() => {
    const t = setTimeout(() => ref.current?.scrollTo({ y: index * ITEM, animated: false }), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const settle = useCallback((y: number) => {
    const i = Math.min(Math.max(Math.round(y / ITEM), 0), data.length - 1);
    ref.current?.scrollTo({ y: i * ITEM, animated: true });
    onChange(data[i]);
  }, [data, onChange]);

  return (
    <View style={styles.wheel}>
      <ScrollView
        ref={ref}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM}
        decelerationRate="fast"
        onMomentumScrollEnd={e => settle(e.nativeEvent.contentOffset.y)}
        onScrollEndDrag={e => {
          // إن لم تبدأ حركة زخم (سحب بطيء) نثبّت الاختيار هنا
          const v = e.nativeEvent.velocity?.y ?? 0;
          if (Math.abs(v) < 0.05) settle(e.nativeEvent.contentOffset.y);
        }}
        contentContainerStyle={{ paddingVertical: ITEM * Math.floor(VISIBLE / 2) }}
      >
        {data.map((item, i) => (
          <Pressable key={String(item)} style={styles.wheelItem} onPress={() => { ref.current?.scrollTo({ y: i * ITEM, animated: true }); onChange(item); }}>
            <Text style={[styles.wheelText, { color: item === value ? colors.gold : colors.textSecondary },
              item === value && styles.wheelTextActive]}>{label(item)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

export default function TimePickerField({ label, value, onChange, icon }: {
  label: string; value: TimeValue; onChange: (v: TimeValue) => void; icon?: React.ReactNode;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const [h12, setH12] = useState(value.hour % 12 || 12);
  const [min, setMin] = useState(value.minute);
  const [period, setPeriod] = useState(value.hour >= 12 ? 'م' : 'ص');

  const show = () => {
    setH12(value.hour % 12 || 12);
    setMin(value.minute);
    setPeriod(value.hour >= 12 ? 'م' : 'ص');
    setOpen(true);
  };

  const confirm = () => {
    const hour = (h12 % 12) + (period === 'م' ? 12 : 0);
    setOpen(false);
    if (hour !== value.hour || min !== value.minute) onChange({ hour, minute: min });
  };

  return (
    <>
      <TouchableOpacity style={styles.row} onPress={show} activeOpacity={0.7}>
        {icon ?? <Clock size={20} color={colors.gold} />}
        <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
        <View style={[styles.timeChip, { backgroundColor: colors.surfaceLight }]}>
          <Text style={[styles.timeText, { color: colors.gold }]}>{formatTime(value)}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)}>
          <Pressable style={[styles.sheet, { backgroundColor: colors.surface }]} onPress={() => {}}>
            <Text style={[styles.title, { color: colors.text }]}>{label}</Text>
            <View style={styles.wheels}>
              <View pointerEvents="none" style={[styles.selectionBar, { borderColor: colors.gold + '66', backgroundColor: colors.gold + '14' }]} />
              <Wheel data={HOURS} value={h12} onChange={setH12} label={v => String(v)} />
              <Text style={[styles.colon, { color: colors.text }]}>:</Text>
              <Wheel data={MINUTES} value={min} onChange={setMin} label={v => String(v).padStart(2, '0')} />
              <Wheel data={PERIODS} value={period} onChange={setPeriod} label={v => String(v)} />
            </View>
            <View style={styles.actions}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.surfaceLight }]} onPress={() => setOpen(false)}>
                <Text style={[styles.btnText, { color: colors.text }]}>إلغاء</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: colors.gold }]} onPress={confirm}>
                <Text style={[styles.btnText, { color: colors.background }]}>تم</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 6 },
  label: { flex: 1, fontSize: 15, fontWeight: '600' },
  timeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 },
  timeText: { fontSize: 15, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 24 },
  sheet: { borderRadius: 20, padding: 20 },
  title: { fontSize: 17, fontWeight: '700', textAlign: 'center', marginBottom: 12 },
  wheels: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: ITEM * VISIBLE },
  wheel: { width: 76, height: ITEM * VISIBLE },
  wheelItem: { height: ITEM, alignItems: 'center', justifyContent: 'center' },
  wheelText: { fontSize: 20 },
  wheelTextActive: { fontSize: 24, fontWeight: '700' },
  colon: { fontSize: 24, fontWeight: '700' },
  selectionBar: { position: 'absolute', left: 0, right: 0, top: ITEM * 2, height: ITEM, borderRadius: 10, borderWidth: 1 },
  actions: { flexDirection: 'row', gap: 10, marginTop: 16 },
  btn: { flex: 1, paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  btnText: { fontSize: 15, fontWeight: '700' },
});
