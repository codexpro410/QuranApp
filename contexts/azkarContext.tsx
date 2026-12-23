import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert } from 'react-native';
import createContextHook from '@nkzw/create-context-hook';
import {
  cancelScheduledByPrefix,
  ensureNotificationPermission,
  getNotificationPermissionState,
  getNotifications,
  scheduleNotificationAt,
  type NotificationPermissionState,
} from '@/utils/notifications';
import { getAzkarMasaaTime, NOTIFICATION_SCHEDULE_DAYS, usePrayer } from '@/contexts/PrayerContext';

const AZKAR_PROGRESS_KEY = '@azkar_progress';
const AZKAR_NOTIFICATIONS_KEY = '@azkar_notifications';
const AZKAR_NOTIF_PREFIX = 'azkar_';

interface AzkarProgress {
  [categoryId: string]: {
    [zikrId: number]: number;
    completedAt?: string;
  };
}

interface NotificationSettings {
  sabahEnabled: boolean;
  sabahTime: { hour: number; minute: number };
  masaaEnabled: boolean;
  /**
   * وقت يدوي قديم لأذكار المساء. لم يعد يُستخدم في الجدولة:
   * التذكير يُحسب الآن من وقت العصر + ١٥ دقيقة (انظر PrayerContext).
   * نُبقيه في التخزين حتى لا تفقد الإعدادات المحفوظة بنيتها.
   */
  masaaTime: { hour: number; minute: number };
}

const defaultNotificationSettings: NotificationSettings = {
  sabahEnabled: true,
  sabahTime: { hour: 5, minute: 30 },
  masaaEnabled: true,
  masaaTime: { hour: 17, minute: 0 },
};

function dayKey(d: Date) {
  return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
}

export const [AzkarProvider, useAzkar] = createContextHook(() => {
  // أوقات الصلوات تأتي من PrayerContext (نفس الحساب المستخدم في شاشة المواقيت)
  const { prayers, getTimesForDate } = usePrayer();
  const getTimesForDateRef = useRef(getTimesForDate);
  getTimesForDateRef.current = getTimesForDate;

  const [progress, setProgress] = useState<AzkarProgress>({});
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>(defaultNotificationSettings);
  const [isLoading, setIsLoading] = useState(true);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermissionState>('undetermined');
  // آخر قيم الإعدادات (لتفادي قراءة قيمة قديمة عند تغييرين متتاليين) وسلسلة تجدول واحدة في كل مرة
  const settingsRef = useRef<NotificationSettings>(defaultNotificationSettings);
  const scheduleChain = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [progressData, notifData] = await Promise.all([
        AsyncStorage.getItem(AZKAR_PROGRESS_KEY),
        AsyncStorage.getItem(AZKAR_NOTIFICATIONS_KEY),
      ]);

      if (progressData) {
        const parsed = JSON.parse(progressData);
        const today = new Date().toDateString();
        
        const resetProgress: AzkarProgress = {};
        Object.keys(parsed).forEach(categoryId => {
          if (parsed[categoryId].completedAt === today) {
            resetProgress[categoryId] = parsed[categoryId];
          } else {
            resetProgress[categoryId] = { completedAt: '' };
          }
        });
        setProgress(resetProgress);
      }

      if (notifData) {
        const saved = { ...defaultNotificationSettings, ...JSON.parse(notifData) };
        settingsRef.current = saved;
        setNotificationSettings(saved);
      }
    } catch (error) {
      console.log('Error loading azkar data:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const saveProgress = async (newProgress: AzkarProgress) => {
    try {
      await AsyncStorage.setItem(AZKAR_PROGRESS_KEY, JSON.stringify(newProgress));
    } catch (error) {
      console.log('Error saving azkar progress:', error);
    }
  };

  const incrementZikrCount = useCallback((categoryId: string, zikrId: number, maxCount: number) => {
    setProgress(prev => {
      const categoryProgress = prev[categoryId] || {};
      const currentCount = categoryProgress[zikrId] || 0;
      const newCount = currentCount >= maxCount ? maxCount : currentCount + 1;
      
      const newProgress = {
        ...prev,
        [categoryId]: {
          ...categoryProgress,
          [zikrId]: newCount,
          completedAt: new Date().toDateString(),
        },
      };
      
      saveProgress(newProgress);
      return newProgress;
    });
  }, []);

  const getZikrCount = useCallback((categoryId: string, zikrId: number): number => {
    return progress[categoryId]?.[zikrId] || 0;
  }, [progress]);

  const isZikrCompleted = useCallback((categoryId: string, zikrId: number, maxCount: number): boolean => {
    const count = getZikrCount(categoryId, zikrId);
    return count >= maxCount;
  }, [getZikrCount]);

  const getCategoryProgress = useCallback((categoryId: string, azkar: { id: number; count: number }[]): { completed: number; total: number } => {
    const categoryProgress = progress[categoryId] || {};
    let completed = 0;
    
    azkar.forEach(zikr => {
      if ((categoryProgress[zikr.id] || 0) >= zikr.count) {
        completed++;
      }
    });
    
    return { completed, total: azkar.length };
  }, [progress]);

  const resetCategoryProgress = useCallback((categoryId: string) => {
    setProgress(prev => {
      const newProgress = {
        ...prev,
        [categoryId]: { completedAt: '' },
      };
      saveProgress(newProgress);
      return newProgress;
    });
  }, []);

  const resetSingleZikr = useCallback((categoryId: string, zikrId: number) => {
    setProgress(prev => {
      const categoryProgress = prev[categoryId] || {};
      const newProgress = {
        ...prev,
        [categoryId]: {
          ...categoryProgress,
          [zikrId]: 0,
        },
      };
      saveProgress(newProgress);
      return newProgress;
    });
  }, []);

  const scheduleSabahNotification = async (hour: number, minute: number) => {
    const Notifications = await getNotifications();
    if (!Notifications) return;

    const identifier = 'azkar_sabah';
    try {
      await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        content: {
          title: '🌅 أذكار الصباح',
          body: 'حان وقت أذكار الصباح، اذكر الله',
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour,
          minute,
        },
        identifier,
      });
    } catch (error) {
      console.log('Error scheduling notification:', error);
    }
  };

  /**
   * أذكار المساء: ١٥ دقيقة بعد أذان العصر، محسوبة من أوقات الصلاة في PrayerContext
   * (لا يوجد وقت ثابت). نجدول لكل يوم على حدة لعدة أيام قادمة، لأن وقت العصر يتغيّر
   * يومياً — والإشعارات المجدولة تصل والتطبيق مغلق.
   */
  const scheduleMasaaAfterAsr = async () => {
    const now = Date.now();
    for (let d = 0; d < NOTIFICATION_SCHEDULE_DAYS; d++) {
      const day = new Date();
      day.setDate(day.getDate() + d);
      const asr = getTimesForDateRef.current(day).find(p => p.name === 'asr');
      if (!asr) continue;

      const at = getAzkarMasaaTime(asr.time);
      if (at.getTime() <= now) continue;

      await scheduleNotificationAt(`azkar_masaa_after_asr_${dayKey(day)}`, at, {
        title: '🌆 أذكار المساء',
        body: 'حان وقت أذكار المساء، اذكر الله',
      });
    }
  };

  const applyNotificationSchedule = async (settings: NotificationSettings) => {
    const Notifications = await getNotifications();
    if (!Notifications) return;

    // نلغي كل تذكيرات الأذكار القديمة أولاً حتى لا يبقى إشعاران لنفس الذكر بعد تغيير الوقت
    // (يشمل ذلك إشعار المساء القديم الذي كان بوقت ثابت)
    await cancelScheduledByPrefix(AZKAR_NOTIF_PREFIX);

    if (settings.sabahEnabled) {
      await scheduleSabahNotification(settings.sabahTime.hour, settings.sabahTime.minute);
    }

    if (settings.masaaEnabled) {
      await scheduleMasaaAfterAsr();
    }
  };

  const updateNotificationSettings = useCallback(async (settings: Partial<NotificationSettings>) => {
    const newSettings = { ...settingsRef.current, ...settings };
    settingsRef.current = newSettings;
    setNotificationSettings(newSettings);

    try {
      await AsyncStorage.setItem(AZKAR_NOTIFICATIONS_KEY, JSON.stringify(newSettings));
    } catch (error) {
      console.log('Error saving notification settings:', error);
    }

    // الجدولة على التوالي (واحدة بعد الأخرى) وبآخر قيم محفوظة
    scheduleChain.current = scheduleChain.current.then(async () => {
      try {
        if (!(await getNotifications())) {
          setNotificationPermission('unsupported');
          return;
        }
        const granted = await ensureNotificationPermission();
        setNotificationPermission(granted ? 'granted' : 'denied');
        if (granted) {
          await applyNotificationSchedule(settingsRef.current);
        } else {
          Alert.alert('الإشعارات غير مسموحة', 'تم حفظ الموعد، لكن لن يصلك التذكير إلا بعد السماح بالإشعارات من إعدادات الجهاز.');
        }
      } catch (error) {
        console.log('Error updating notification settings:', error);
      }
    });
    await scheduleChain.current;
  }, []);

  /** تحديث حالة الإذن (بدون طلبه) — تُستدعى عند فتح الإعدادات */
  const refreshNotificationPermission = useCallback(async () => {
    setNotificationPermission(await getNotificationPermissionState());
  }, []);

  // مفتاح يتغيّر فقط عندما تتغيّر أوقات الصلوات فعلياً (تغيّر اليوم أو الموقع أو الطريقة).
  const prayerTimesKey = useMemo(
    () => prayers.map(p => `${p.name}:${p.time.getTime()}`).join('|'),
    [prayers],
  );

  // إعادة الجدولة كلما تغيّرت أوقات الصلاة، حتى لا يبقى موعد أذكار المساء على وقت عصر قديم.
  // كل عملية جدولة تُلغي ما قبلها (cancelScheduledByPrefix) ثم تعيد الحساب.
  useEffect(() => {
    if (isLoading || !prayerTimesKey) return;
    scheduleChain.current = scheduleChain.current
      .then(() => applyNotificationSchedule(settingsRef.current))
      .catch(error => console.log('Error rescheduling azkar notifications:', error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading, prayerTimesKey]);

  // يجب أن تُستدعى بعد اكتمال تحميل الإعدادات المحفوظة، وإلا تُجدول المواعيد الافتراضية
  // فوق المواعيد التي اختارها المستخدم.
  const initializeNotifications = useCallback(async () => {
    if (isLoading) return;
    if (!(await getNotifications())) { setNotificationPermission('unsupported'); return; }
    if (await ensureNotificationPermission()) {
      setNotificationPermission('granted');
      await applyNotificationSchedule(notificationSettings);
    } else {
      setNotificationPermission('denied');
    }
  }, [isLoading, notificationSettings]);

  // وقت تذكير أذكار المساء اليوم (للعرض في الشاشات) — من نفس حساب الجدولة
  const masaaTimeToday = useMemo(() => {
    const asr = prayers.find(p => p.name === 'asr');
    return asr ? getAzkarMasaaTime(asr.time) : null;
  }, [prayers]);

  return {
    progress,
    isLoading,
    masaaTimeToday,
    incrementZikrCount,
    getZikrCount,
    isZikrCompleted,
    getCategoryProgress,
    resetCategoryProgress,
    resetSingleZikr,
    notificationSettings,
    updateNotificationSettings,
    initializeNotifications,
    notificationPermission,
    refreshNotificationPermission,
  };
});
