/**
 * ══════════════════════════════════════════════════════════════════════════
 *  الملف الوحيد لألوان واجهة المصحف (الكروم).
 *
 *  كل لون تستخدمه شاشة المصحف في الهيدر والفوتر وأزرارهما وحدودهما، ورقم
 *  الصفحة واسم السورة، والتنبيه القصير، وشريطي النظام: يُقرأ من هنا فقط.
 *  لا يُكتب أي لون داخل الشاشة أو داخل المكوّنات.
 *
 *  لون صفحة المصحف نفسها (التلوين فوق الصورة) لا يُضبط من هنا:
 *  مكانه constants/pageStyles.ts مع صور النهار/الليل، وخلفية الشاشة حول الصفحة
 *  تُحسب منه تلقائياً بـ getPagePaperColor فلا تحتاج أي قيمة هنا.
 *
 *  بالِتان وواحد نشِط: cream (النهاري) و night (الليلي)،
 *  والاختيار حسب نمط الصفحة: night ← night، وأي نمط نهاري ← cream.
 * ══════════════════════════════════════════════════════════════════════════
 */
import type { PageColorMode } from './pageStyles';

export type MushafPaletteId = 'cream' | 'night';

export interface MushafPalette {
  id: MushafPaletteId;
  /** هل الواجهة داكنة؟ (لأيقونات شريط الحالة وأزرار التنقل) */
  dark: boolean;
  /**
   * لون خلفية الشاشة عندما تكون الصفحة بلا تلوين (صور الوضع الليلي).
   * غير موجود = الخلفية تُؤخذ من لون الصفحة الملوّنة (getPagePaperColor).
   */
  pageBgOverride?: string;
  /** خلفية الهيدر والفوتر */
  chromeBg: string;
  /** حدود الهيدر والفوتر */
  chromeBorder: string;
  /** خلفية أزرار الفوتر وشرائح السرعة */
  chromeButtonBg: string;
  /** رقم الصفحة، اسم السورة، نصوص الفوتر */
  textPrimary: string;
  /** الجزء/الحزب، التسميات الثانوية */
  textSecondary: string;
  /** لون التمييز: الجزء، الأيقونات، زر التمرير التلقائي */
  accent: string;
  /** نص فوق لون التمييز */
  accentText: string;
  /** خلفية التنبيه القصير (toast) */
  toastBg: string;
  /** نص التنبيه القصير */
  toastText: string;
}

export const MUSHAF_PALETTES: Record<MushafPaletteId, MushafPalette> = {
  /** النهاري (الكريمي) — ألوان صاحب التطبيق */
  cream: {
    id: 'cream',
    dark: false,
    chromeBg: '#F5E8C5',
    chromeBorder: '#87622E',
    chromeButtonBg: '#F5E8C5',
    textPrimary: '#5D502E',
    textSecondary: '#87622E',
    accent: '#B8341D',
    accentText: '#F5E8C5',
    toastBg: '#B8341D',
    toastText: '#F5E8C5',
  },

  /**
   * الليلي — خلفية الصفحة والنص مقيسة من لقطته (#080808 / #D5D5D5).
   * بقية قيم الكروم مؤقتة على الشكل الداكن الحالي حتى تصل ألوانه بالضبط.
   */
  night: {
    id: 'night',
    dark: true,
    pageBgOverride: '#080808',
    chromeBg: '#1A1A1A',
    chromeBorder: '#333333',
    chromeButtonBg: '#252525',
    textPrimary: '#D5D5D5',
    textSecondary: '#828282',
    accent: '#D4AF37',
    accentText: '#000000',
    toastBg: '#D4AF37',
    toastText: '#000000',
  },
};

/** البالِت النشِط لمصحف حسب نمط الصفحة المختار. */
export function getMushafPalette(pageMode: PageColorMode): MushafPalette {
  return pageMode === 'night' ? MUSHAF_PALETTES.night : MUSHAF_PALETTES.cream;
}
