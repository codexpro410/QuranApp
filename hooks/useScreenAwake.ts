import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

/** مدة بقاء الشاشة صاحية بعد آخر لمسة: دقيقتان ونصف (غيّرها من هنا فقط). */
export const AWAKE_MS = 150000;

const TAG = 'reader-screen-awake';

// نداء بسيط من أي مكان في التطبيق (مثلاً من طبقة اللمس في _layout) لتصفير العدّاد
const listeners = new Set<() => void>();
export function notifyUserActivity() {
  listeners.forEach(fn => fn());
}

/**
 * يُبقي الشاشة صاحية لمدة AWAKE_MS من آخر لمسة ثم يفصل الـ keep-awake
 * ليعمل النظام الـ dim الطبيعي (بدلاً من useKeepAwake() المفتوح دائماً).
 *
 * - يُستخدم في شاشة القراءة فقط.
 * - `hold`: أثناء التمرير التلقائي لا توجد لمسات، فنبقي الشاشة صاحية طوال التشغيل.
 * - عند خروج التطبيق للخلفية يُفصل، وعند العودة يبدأ العدّاد من جديد.
 */
export function useScreenAwake({ hold = false }: { hold?: boolean } = {}) {
  const holdRef = useRef(hold);
  const pokeRef = useRef<() => void>(() => {});

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    let active = false;

    const enable = () => {
      if (active) return;
      active = true;
      activateKeepAwakeAsync(TAG).catch(() => {});
    };
    const disable = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      if (!active) return;
      active = false;
      deactivateKeepAwake(TAG).catch(() => {});
    };
    const poke = () => {
      enable();
      if (timer) clearTimeout(timer);
      timer = holdRef.current ? null : setTimeout(disable, AWAKE_MS);
    };

    pokeRef.current = poke;
    poke();
    listeners.add(poke);

    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') poke();
      else disable();
    });

    return () => {
      listeners.delete(poke);
      sub.remove();
      pokeRef.current = () => {};
      disable();
    };
  }, []);

  // تغيّر hold: عند التشغيل نلغي المؤقت، وعند الإيقاف نبدأ العدّاد من جديد
  useEffect(() => {
    holdRef.current = hold;
    pokeRef.current();
  }, [hold]);

  return { poke: notifyUserActivity };
}
