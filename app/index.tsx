import { useRouter } from 'expo-router';
import { BookOpen, Bookmark, List, MoreVertical } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import BookmarkSheet from '@/components/BookmarkSheet';
import MushafMenu from '@/components/MushafMenu';
import MushafPage, { type PageFrame } from '@/components/MushafPage';
import SystemBars from '@/components/SystemBars';
import { BookmarkType, getBookmarkColor, getBookmarkLabel, useBookmarks } from '@/contexts/BookmarkContext';
import { getPagePaperColor } from '@/constants/pageStyles';
import { usePageColor } from '@/contexts/PageColorContext';
import { useTheme } from '@/contexts/ThemeContext';
import { getMushafPalette } from '@/constants/mushafColors';
import { useScreenAwake } from '@/hooks/useScreenAwake';
import {
  TOTAL_PAGES,
  getHizbByPage,
  getJuzByPage,
  getManzilByPage,
  getRubByPage,
  getSurahByPage,
} from '@/data/quranData';

// سرعة التمرير التلقائي: بكسل لكل إطار (عند 60 إطار/ث)
const SPEED_OPTIONS = [
  { label: 'بطيء جداً', value: 0.3 },
  { label: 'بطيء', value: 0.6 },
  { label: 'متوسط', value: 1.0 },
  { label: 'سريع', value: 1.8 },
  { label: 'سريع جداً', value: 3.0 },
];

// ترتيب أزرار الشريط السفلي (من اليمين لليسار على الشاشة): العلامات المرجعية ← الفهرس ← التفسير.
// لتغيير الترتيب عدّل هذه المصفوفة فقط. (تُعرض بـ row-reverse لأن التطبيق LTR والنص عربي)
const BOTTOM_ACTIONS = [
  { key: 'bookmarks', label: 'العلامات', Icon: Bookmark },
  { key: 'index', label: 'الفهرس', Icon: List },
  { key: 'tafsir', label: 'التفسير', Icon: BookOpen },
] as const;

const PAGES = Array.from({ length: TOTAL_PAGES }, (_, i) => i + 1);
const keyExtractor = (item: number) => String(item);
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 50 };

/** ارتفاع لوحة المفاتيح (iOS لا يغيّر أبعاد النافذة عند ظهورها، فنحتاج قياسها). */
function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);

  useEffect(() => {
    const onShow = (e: { endCoordinates?: { height?: number } }) =>
      setHeight(e?.endCoordinates?.height ?? 0);
    const onHide = () => setHeight(0);

    // أسماء الحدث مكتوبة حرفياً حتى تُطابق تعريفات react-native
    const showSub = Platform.OS === 'ios'
      ? Keyboard.addListener('keyboardWillShow', onShow)
      : Keyboard.addListener('keyboardDidShow', onShow);
    const hideSub = Platform.OS === 'ios'
      ? Keyboard.addListener('keyboardWillHide', onHide)
      : Keyboard.addListener('keyboardDidHide', onHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return height;
}

export default function QuranScreen() {
  const router = useRouter();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  // ألوان الهيدر/الفوتر/رقم الصفحة من البالِت الواحد في constants/mushafColors.ts،
  // وخلفية الشاشة تُحسب من تلوين صفحة المصحف نفسها (getPagePaperColor) فلا يظهر خط بين الصفحة والشريط المتبقي.
  const { pageMode, mushafWidth, mushafHeight } = usePageColor();
  const { mode: themeMode } = useTheme();
  const palette = useMemo(() => getMushafPalette(pageMode, themeMode), [pageMode, themeMode]);
  const pageBg = palette.pageBgOverride ?? getPagePaperColor(pageMode);
  const {
    currentPage, setCurrentPage, isLoaded, jumpRequest,
    addBookmark, removeBookmark, getBookmarkForPage,
  } = useBookmarks();

  const isLandscape = width > height;
  const listRef = useRef<FlatList<number>>(null);

  // ── نفس مقاس الصفحة تماماً (ملء الشاشة) لكن مُزاحة لأسفل بمقدار شريط الحالة ──
  // الحجم لم يتغير؛ الزائد من أسفل الصفحة يقع خلف شريط التنقل (هامش الصفحة السفلي فارغ أصلاً).
  const frameWidth = width;
  // المساحة الحرة فعلاً: بين شريط الحالة وشريط التنقل (الإزاحة العلوية كانت تُضاف فوق الارتفاع الكامل فيقع الجزء السفلي خلف الشريط)
  const frameHeight = Math.max(0, height - keyboardHeight - insets.top - (keyboardHeight > 0 ? 0 : insets.bottom));

  const portraitFrame: PageFrame = useMemo(
    () => ({ width: frameWidth, height: frameHeight, top: insets.top, left: 0 }),
    [frameWidth, frameHeight, insets.top],
  );

  // أفقي: 90% من العرض مع تمرير رأسي (النسبة من إعدادات «أبعاد صفحة المصحف»)
  const aspect = mushafHeight / mushafWidth;
  const landscapeW = width * 0.9;
  const landscapeH = landscapeW * aspect;
  const landscapeFrame: PageFrame = useMemo(
    () => ({ width, height: landscapeH, top: 0, left: 0 }),
    [width, landscapeH],
  );

  // ── واجهة المستخدم ──
  const [showUI, setShowUI] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showBookmarkSheet, setShowBookmarkSheet] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toggleUI = useCallback(() => setShowUI(v => !v), []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2000);
  }, []);

  // ── الانتقال إلى صفحة (من الفهرس/العلامات/الانتقال لصفحة) ──
  // كل طلب له nonce مختلف، فيعمل حتى لو اخترت نفس السورة مرتين.
  const handledNonce = useRef(jumpRequest?.nonce ?? 0);
  useEffect(() => {
    if (!jumpRequest || jumpRequest.nonce === handledNonce.current) return;
    handledNonce.current = jumpRequest.nonce;
    const index = jumpRequest.page - 1;
    const id = requestAnimationFrame(() => {
      listRef.current?.scrollToIndex({ index, animated: false });
    });
    return () => cancelAnimationFrame(id);
  }, [jumpRequest]);

  const onViewableItemsChanged = useRef(
    ({ viewableItems }: { viewableItems: { item: number }[] }) => {
      if (viewableItems.length > 0) setCurrentPage(viewableItems[0].item);
    }
  ).current;

  // ── بيانات الصفحة الحالية ──
  const surah = getSurahByPage(currentPage);
  const juz = getJuzByPage(currentPage);
  const hizb = getHizbByPage(currentPage);
  const rub = getRubByPage(currentPage);
  const manzil = getManzilByPage(currentPage);
  const rubInHizb = ((rub.rub - 1) % 4) + 1;
  const currentBookmark = getBookmarkForPage(currentPage);

  const handleBookmark = useCallback((type: BookmarkType) => {
    addBookmark(currentPage, type, surah?.name);
    setShowBookmarkSheet(false);
    showToast(`تم إضافة علامة ${getBookmarkLabel(type)}`);
  }, [currentPage, surah, addBookmark, showToast]);

  const handleRemoveBookmark = useCallback(() => {
    removeBookmark(currentPage);
    setShowBookmarkSheet(false);
    showToast('تم إزالة العلامة');
  }, [currentPage, removeBookmark, showToast]);

  // ── التمرير التلقائي (الوضع الأفقي) ──
  const [autoScroll, setAutoScroll] = useState(false);
  const [speedIndex, setSpeedIndex] = useState(2);
  const scrollYRef = useRef(0);

  // إبقاء الشاشة صاحية ٢:٣٠ دقيقة من آخر لمسة (أثناء التمرير التلقائي تبقى صاحية)
  useScreenAwake({ hold: autoScroll });

  useEffect(() => {
    if (!isLandscape) setAutoScroll(false);
  }, [isLandscape]);

  useEffect(() => {
    if (!autoScroll) return;
    const speed = SPEED_OPTIONS[speedIndex].value;
    const maxOffset = Math.max(0, TOTAL_PAGES * landscapeH - height);
    let frame = 0;
    let last = 0;
    const tick = (ts: number) => {
      // نحسب المسافة حسب الزمن الفعلي حتى تبقى السرعة ثابتة على الشاشات 90/120 هرتز
      const dt = last ? Math.min(ts - last, 50) : 16.7;
      last = ts;
      scrollYRef.current = Math.min(scrollYRef.current + speed * (dt / 16.7), maxOffset);
      listRef.current?.scrollToOffset({ offset: scrollYRef.current, animated: false });
      if (scrollYRef.current >= maxOffset) {
        setAutoScroll(false);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [autoScroll, speedIndex, landscapeH, height]);

  // ── عناصر القوائم ──
  const renderPortraitPage = useCallback(({ item }: { item: number }) => (
    <MushafPage
      page={item}
      slotWidth={width}
      slotHeight={height}
      frame={portraitFrame}
      pageMode={pageMode}
      onPress={toggleUI}
    />
  ), [width, height, portraitFrame, pageMode, toggleUI]);

  const renderLandscapePage = useCallback(({ item }: { item: number }) => (
    <MushafPage
      page={item}
      slotWidth={width}
      slotHeight={landscapeH}
      frame={landscapeFrame}
      pageMode={pageMode}
      onPress={toggleUI}
    />
  ), [width, landscapeH, landscapeFrame, pageMode, toggleUI]);

  const portraitLayout = useCallback((_: unknown, index: number) => ({
    length: width, offset: width * index, index,
  }), [width]);

  const landscapeLayout = useCallback((_: unknown, index: number) => ({
    length: landscapeH, offset: landscapeH * index, index,
  }), [landscapeH]);

  const initialIndex = Math.min(Math.max(currentPage - 1, 0), TOTAL_PAGES - 1);

  // انتظار تحميل آخر صفحة محفوظة حتى تفتح القائمة على الصفحة الصحيحة مباشرة
  if (!isLoaded) {
    return <View style={[styles.container, { backgroundColor: pageBg }]} />;
  }

  // ════════ الوضع الأفقي ════════
  if (isLandscape) {
    return (
      <View style={[styles.container, { backgroundColor: pageBg }]}>
        <SystemBars light={palette.dark} hidden />
        <FlatList
          ref={listRef}
          style={styles.list}
          data={PAGES}
          keyExtractor={keyExtractor}
          renderItem={renderLandscapePage}
          getItemLayout={landscapeLayout}
          initialScrollIndex={initialIndex}
          initialNumToRender={3}
          maxToRenderPerBatch={2}
          windowSize={5}
          removeClippedSubviews
          onViewableItemsChanged={onViewableItemsChanged}
          viewabilityConfig={VIEWABILITY_CONFIG}
          onScrollToIndexFailed={info => {
            listRef.current?.scrollToOffset({ offset: info.index * landscapeH, animated: false });
          }}
          onScroll={e => { scrollYRef.current = e.nativeEvent.contentOffset.y; }}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => setAutoScroll(false)}
          showsVerticalScrollIndicator={false}
        />

        {showUI && (
          <View style={[styles.landscapeControls, {
            backgroundColor: palette.chromeBg,
            borderTopColor: palette.chromeBorder,
            paddingBottom: insets.bottom + 8,
            paddingRight: insets.right + 12,
            paddingLeft: insets.left + 12,
          }]}>
            <View style={styles.speedRow}>
              <Text style={[styles.speedLabel, { color: palette.textSecondary }]}>سرعة التمرير:</Text>
              <View style={styles.speedChips}>
                {SPEED_OPTIONS.map((opt, idx) => (
                  <TouchableOpacity
                    key={opt.label}
                    style={[styles.speedChip, {
                      backgroundColor: speedIndex === idx ? palette.accent : palette.chromeButtonBg,
                      borderColor: speedIndex === idx ? palette.accent : palette.chromeBorder,
                    }]}
                    onPress={() => setSpeedIndex(idx)}
                  >
                    <Text style={[styles.speedChipText, { color: speedIndex === idx ? palette.accentText : palette.textPrimary }]}>
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <TouchableOpacity
              style={[styles.autoScrollBtn, { backgroundColor: autoScroll ? palette.toastBg : palette.accent }]}
              onPress={() => setAutoScroll(v => !v)}
            >
              <Text style={[styles.autoScrollBtnText, { color: palette.accentText }]}>
                {autoScroll ? '⏹  إيقاف التمرير التلقائي' : '▶  تشغيل التمرير التلقائي'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  }

  // ════════ الوضع العمودي ════════
  return (
    <View style={[styles.container, { backgroundColor: pageBg }]}>
      {/* الوضع الداكن: شريطا الحالة والتنقل أسودان بأيقونات بيضاء. الفاتح: أيقونات داكنة فوق الورق */}
      <SystemBars light={palette.dark} />
      {palette.dark && (
        <>
          <View pointerEvents="none" style={[styles.systemStrip, { top: 0, height: insets.top }]} />
          <View pointerEvents="none" style={[styles.systemStrip, { bottom: 0, height: insets.bottom }]} />
        </>
      )}
      {/* الصفحة تُرسم بأكبر مقاس ممكن بنسبة الصورة الحقيقية داخل المساحة الآمنة،
          والهيدر والفوتر عائمان فوقها بـ position:absolute فلا يأخذان أي مساحة تخطيط.
          أي شريط متبقٍّ هو فرق نسبة الصورة نفسه، ولونه = لون ورق الصفحة فلا يُرى. */}
      <FlatList
        ref={listRef}
        style={styles.list}
        data={PAGES}
        horizontal
        pagingEnabled
        inverted
        showsHorizontalScrollIndicator={false}
        keyExtractor={keyExtractor}
        renderItem={renderPortraitPage}
        getItemLayout={portraitLayout}
        initialScrollIndex={initialIndex}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY_CONFIG}
        initialNumToRender={3}
        maxToRenderPerBatch={2}
        windowSize={5}
        removeClippedSubviews
        onScrollToIndexFailed={info => {
          listRef.current?.scrollToOffset({ offset: info.index * width, animated: false });
        }}
      />

      <View
        pointerEvents={showUI ? 'auto' : 'none'}
        style={[styles.header, {
          opacity: showUI ? 1 : 0,
          paddingTop: insets.top + 8,
          backgroundColor: palette.chromeBg,
          borderBottomColor: palette.chromeBorder,
        }]}
      >
        <TouchableOpacity style={styles.headerButton} onPress={() => setShowMenu(true)}>
          <MoreVertical size={24} color={palette.textPrimary} />
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.push('/surah-index' as any)}>
          <View style={styles.headerCenter}>
            {/* رقم الصفحة + اسم السورة في صف واحد على خط قاعدة واحد، وفاصل واحد بينهما.
                (التخطيط LTR فالرقم يُوضع أولاً ليظهر على يسار اسم السورة) */}
            <View style={styles.titleRow}>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>{currentPage}</Text>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>•</Text>
              <Text style={[styles.headerTitle, { color: palette.textPrimary }]} numberOfLines={1}>
                {surah?.name || 'القرآن الكريم'}
              </Text>
            </View>
            <Text style={[styles.headerJuz, { color: palette.accent }]}>الجزء {juz}</Text>
            <Text style={[styles.headerSubtitle, { color: palette.textPrimary }]}>
              حزب {hizb.globalHizb} • الربع {rubInHizb} • المنزل {manzil}
            </Text>
          </View>
        </TouchableOpacity>

        {/* مكان فارغ بنفس عرض زر القائمة ليبقى العنوان في المنتصف تماماً */}
        <View style={styles.headerButton}>
          <View style={{ width: 24, height: 24 }} />
        </View>
      </View>

      <View
        pointerEvents={showUI ? 'auto' : 'none'}
        style={[styles.bottomBar, {
          opacity: showUI ? 1 : 0,
          paddingBottom: insets.bottom + 12,
          backgroundColor: palette.chromeBg,
          borderTopColor: palette.chromeBorder,
        }]}
      >
        {BOTTOM_ACTIONS.map(action => {
          const isBookmark = action.key === 'bookmarks';
          const bookmarkColor = currentBookmark ? getBookmarkColor(currentBookmark.type) : palette.accent;
          const Icon = action.Icon;
          return (
            <TouchableOpacity
              key={action.key}
              style={[styles.bottomButton, { backgroundColor: palette.chromeButtonBg }]}
              onPress={() => {
                if (action.key === 'bookmarks') setShowBookmarkSheet(true);
                else if (action.key === 'index') router.push('/surah-index' as any);
                else router.push({ pathname: '/tafsir' as any, params: { page: String(currentPage) } });
              }}
            >
              <Icon
                size={20}
                color={isBookmark ? bookmarkColor : palette.accent}
                fill={isBookmark && currentBookmark ? bookmarkColor : 'transparent'}
              />
              <Text style={[styles.bottomButtonText, { color: palette.textPrimary }]}>{action.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {toast && (
        <View style={[styles.notification, { backgroundColor: palette.toastBg }]}>
          <Text style={[styles.notificationText, { color: palette.toastText }]}>{toast}</Text>
        </View>
      )}

      <MushafMenu visible={showMenu} onClose={() => setShowMenu(false)} top={insets.top + 50} />

      <BookmarkSheet
        visible={showBookmarkSheet}
        onClose={() => setShowBookmarkSheet(false)}
        onSelect={handleBookmark}
        onRemove={handleRemoveBookmark}
        hasBookmark={!!currentBookmark}
        bottomInset={insets.bottom}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  list: { flex: 1 },
  systemStrip: { position: 'absolute', left: 0, right: 0, zIndex: 5, backgroundColor: '#000' },
  header: {
    position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 16, paddingBottom: 4, borderBottomWidth: 1,
  },
  headerButton: { padding: 8 },
  headerCenter: { alignItems: 'center' },
  // رقم الصفحة واسم السورة على خط قاعدة واحد
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  headerTitle: { fontSize: 20, lineHeight: 26, fontWeight: '700' },
  headerJuz: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  headerSubtitle: { fontSize: 14, marginTop: 2 },
  bottomBar: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row-reverse', justifyContent: 'center',
    gap: 10, paddingTop: 8, borderTopWidth: 1,
  },
  bottomButton: {
    flexDirection: 'row', alignItems: 'center',
    gap: 6, paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20,
  },
  bottomButtonText: { fontSize: 14, fontWeight: '600' },
  notification: {
    position: 'absolute', top: 120, left: 20, right: 20,
    padding: 16, borderRadius: 12, alignItems: 'center',
  },
  notificationText: { fontSize: 16, fontWeight: '600' },

  // الوضع الأفقي
  landscapeControls: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: 12, borderTopWidth: 1, gap: 10,
  },
  speedRow: {
    flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', flexWrap: 'wrap', gap: 6,
  },
  speedLabel: { fontSize: 13, fontWeight: '600' },
  speedChips: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  speedChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, borderWidth: 1 },
  speedChipText: { fontSize: 12, fontWeight: '600' },
  autoScrollBtn: { padding: 13, borderRadius: 16, alignItems: 'center' },
  autoScrollBtnText: { fontSize: 15, fontWeight: '700' },
});
