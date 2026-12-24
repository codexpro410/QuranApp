import { Image } from 'expo-image';
import React, { memo, useMemo, useState } from 'react';
import { Image as RNImage, Pressable, StyleSheet, View } from 'react-native';
import { getPageStyle, type PageColorMode } from '@/constants/pageStyles';
import { getMushafImage, getNightImage } from '@/data/mushafAssets';

/** المساحة المتاحة للصفحة داخل الشاشة (بعد خصم المناطق الآمنة ولوحة المفاتيح). */
export type PageFrame = {
  width: number;
  height: number;
  /** إزاحة المساحة المتاحة داخل خانة الصفحة */
  top: number;
  left: number;
};

type Props = {
  page: number;
  /** خانة الصفحة في القائمة (بعرض/ارتفاع الشاشة الكامل حتى تعمل الصفحات بالتصفيح) */
  slotWidth: number;
  slotHeight: number;
  /** المساحة الحرة التي تُرسم داخلها الصفحة */
  frame: PageFrame;
  pageMode: PageColorMode;
  onPress: () => void;
};

type Size = { width: number; height: number };

/** صندوق التصميم الثابت الذي كانت تستخدمه النسخة القديمة (SDK 54). */
const DESIGN_WIDTH = 750;
const DESIGN_HEIGHT = 1437;

/**
 * true  = سلوك النسخة القديمة: صندوق 750×1437 ثابت، الارتفاع يملأ المساحة تماماً
 *         (scale = height / 1437)، والصورة تُمدّ إلى الصندوق بـ contentFit="fill".
 *         إن زاد العرض عن عرض الشاشة يُقصّ الزائد بالتساوي من الجانبين، ولا شريط أبداً.
 * false = احتواء بنسبة الصورة الحقيقية بلا تمديد ولا قصّ (يبقى شريط بفرق النسبة).
 * سطر واحد لتبديل السلوك.
 */
export const FILL_SCREEN = true;

/**
 * أبعاد الصورة الأصلية إن كان المترجم يعرفها (تُحقن مع require)،
 * وإلا نحصل عليها من حدث onLoad عند أول تحميل. تُستخدم في وضع الاحتواء فقط.
 */
function bundledSize(source: unknown): Size | null {
  try {
    const resolved = RNImage.resolveAssetSource(source as any);
    if (resolved?.width && resolved?.height && resolved.width > 0 && resolved.height > 0) {
      return { width: resolved.width, height: resolved.height };
    }
  } catch {
    // بعض المصادر (مثل { uri }) لا تُحلّ بهذه الطريقة، فنعتمد على onLoad
  }
  return null;
}

/**
 * سلوك النسخة القديمة: تكبير بالارتفاع فقط حتى يملأ المساحة بالكامل،
 * والعرض من نسبة صندوق التصميم. الزائد في العرض يُقصّ من الجانبين بالتساوي.
 */
function designBoxSize(frame: { width: number; height: number }): Size | null {
  if (frame.width <= 0 || frame.height <= 0) return null;
  // التكبير بالارتفاع كما كان، لكن لا يتجاوز عرض الشاشة أبداً:
  // في نسخة الـ APK (edge-to-edge) يكون ارتفاع النافذة أكبر منه في Expo Go،
  // فكان الصندوق يصير أعرض من الشاشة ويُقصّ الكلام من الجانبين.
  const scale = Math.min(frame.height / DESIGN_HEIGHT, frame.width / DESIGN_WIDTH);
  return {
    width: Math.max(1, Math.min(Math.ceil(frame.width), Math.ceil(DESIGN_WIDTH * scale))),
    height: Math.max(1, Math.ceil(DESIGN_HEIGHT * scale)),
  };
}

/** وضع الاحتواء: أصغر مقاس يحفظ نسبة الصورة الحقيقية، بلا قصّ وبلا تمديد. */
function containSize(natural: Size, frame: { width: number; height: number }): Size | null {
  if (frame.width <= 0 || frame.height <= 0) return null;
  const scale = Math.min(frame.width / natural.width, frame.height / natural.height);
  return {
    width: Math.max(1, Math.floor(natural.width * scale)),
    height: Math.max(1, Math.floor(natural.height * scale)),
  };
}

/**
 * طبقة لون النمط النهاري فوق الصورة — تُقرأ من constants/pageStyles.ts
 * (overlayColor + overlayOpacity لكل نمط صفحة).
 * إن لم تتوفر صور الوضع الليلي المُحوّلة، نعكس الصورة لحظياً (أبيض↔أسود) ثم نُزيل الألوان،
 * فتظهر الصفحة بنص أبيض على خلفية سوداء حتى قبل تشغيل سكربت التحويل.
 * (المنتج النهائي الأفضل جودة هو صور assets/mushaf_dark.)
 */
export function PageTint({ pageMode, nightMissing = false }: { pageMode: PageColorMode; nightMissing?: boolean }) {
  const style = getPageStyle(pageMode);
  if (style.useNightImages) {
    if (!nightMissing) return null;
    return (
      <>
        <View pointerEvents="none" style={[styles.overlay, styles.invert]} />
        <View pointerEvents="none" style={[styles.overlay, styles.desaturate]} />
      </>
    );
  }
  if (!style.overlayColor) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.overlay, { backgroundColor: style.overlayColor, opacity: style.overlayOpacity }]}
    />
  );
}

function MushafPage({ page, slotWidth, slotHeight, frame, pageMode, onPress }: Props) {
  const style = getPageStyle(pageMode);
  const night = style.useNightImages ? getNightImage(page) : undefined;
  const source = night ?? getMushafImage(page);

  // أبعاد تُقرأ من onLoad (احتياطي عندما لا يعرف المترجم أبعاد الصورة)
  const [loadedSize, setLoadedSize] = useState<Size | null>(null);

  const natural = useMemo(() => (source ? bundledSize(source) : null), [source]) ?? loadedSize;
  const size = FILL_SCREEN ? designBoxSize(frame) : (natural ? containSize(natural, frame) : null);

  if (!source) return null;

  return (
    <Pressable onPress={onPress} style={{ width: slotWidth, height: slotHeight }}>
      <View
        style={[
          styles.frame,
          { top: frame.top, left: frame.left, width: frame.width, height: frame.height },
        ]}
      >
        {size && (
          <View style={{ width: size.width, height: size.height, isolation: 'isolate' }}>
            <Image
              source={source}
              style={{ width: '100%', height: '100%' }}
              contentFit={FILL_SCREEN ? 'fill' : 'contain'}
              cachePolicy="memory-disk"
              transition={0}
              onLoad={event => {
                const s = event?.source;
                if (s?.width && s?.height) setLoadedSize({ width: s.width, height: s.height });
              }}
            />
            <PageTint pageMode={pageMode} nightMissing={style.useNightImages && !night} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

// لا تُعاد معالجة الصفحة إلا إذا تغيرت خصائصها فعلاً (مهم جداً لسلاسة التقليب)
export default memo(MushafPage);

const styles = StyleSheet.create({
  // overflow:'hidden' يقصّ الزائد في العرض بالتساوي لأن الصفحة موسّطة أفقياً ورأسياً
  frame: { position: 'absolute', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  // StyleSheet.absoluteFillObject اتشال في RN 0.88 (كان يرجع undefined فيفقد الغطاء موضعه ولا يظهر التلوين)
  overlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  invert: { backgroundColor: '#FFFFFF', mixBlendMode: 'difference' },
  desaturate: { backgroundColor: '#808080', mixBlendMode: 'saturation' },
});
