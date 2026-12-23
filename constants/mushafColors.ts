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
 *  ثلاث بالِتات: light (فاتح) و dark (داكن) و night (الليلي للقراءة).
 *  الاختيار: نمط الصفحة night ← night، وإلا وضع التطبيق (داكن ← dark، فاتح ← light).
 * ══════════════════════════════════════════════════════════════════════════
 */
import type { PageColorMode } from './pageStyles';

export type MushafPaletteId = 'light' | 'dark' | 'night';

export interface MushafPalette {
  id: MushafPaletteId;
  /**
   * هل الواجهة داكنة؟ true ← أيقونات شريط الحالة/التنقل بيضاء، ويُرسم شريطا النظام (أعلى/أسفل)
   * بالأسود، وإلا فأيقونات داكنة بلا شريطين.
   */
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
  /** الفاتح — ألوان الكريمي الأصلية (ورقي) */
  light: {
    id: 'light',
    dark: false,
    chromeBg: '#F5E8C5',
    chromeBorder: '#87622E',
    chromeButtonBg: '#EBDBAF',
    textPrimary: '#5D502E',
    textSecondary: '#87622E',
    accent: '#B8341D',
    accentText: '#F5E8C5',
    toastBg: '#B8341D',
    toastText: '#F5E8C5',
  },

  /** الداكن — ألوان الهيدر والفوتر الداكنة */
  dark: {
    id: 'dark',
    dark: true,
    chromeBg: '#1A1A1A',
    chromeBorder: '#333333',
    chromeButtonBg: '#252525',
    textPrimary: '#F0F0F0',
    textSecondary: '#B8B8B8',
    accent: '#D4AF37',
    accentText: '#0D0D0D',
    toastBg: '#D4AF37',
    toastText: '#0D0D0D',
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

/** البالِت النشِط لمصحف: النمط الليلي له بالِته، وغيره يتبع وضع التطبيق (فاتح/داكن). */
export function getMushafPalette(pageMode: PageColorMode, themeMode: 'light' | 'dark'): MushafPalette {
  if (pageMode === 'night') return MUSHAF_PALETTES.night;
  return themeMode === 'dark' ? MUSHAF_PALETTES.dark : MUSHAF_PALETTES.light;
}
