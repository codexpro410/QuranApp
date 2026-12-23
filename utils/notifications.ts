import Constants from 'expo-constants';
import { Platform } from 'react-native';

type NotificationsModule = typeof import('expo-notifications');

// expo-notifications لا يعمل داخل Expo Go على أندرويد (SDK 53+) ولا على الويب،
// لذلك نحمّله عند الحاجة فقط ونتجاوزه بهدوء في هذه الحالات.
const supported =
  Platform.OS !== 'web' && !(Constants.appOwnership === 'expo' && Platform.OS === 'android');

let modulePromise: Promise<NotificationsModule | null> | null = null;

export function getNotifications(): Promise<NotificationsModule | null> {
  if (!supported) return Promise.resolve(null);
  if (!modulePromise) {
    modulePromise = import('expo-notifications')
      .then(async (N) => {
        N.setNotificationHandler({
          handleNotification: async () => ({
            shouldPlaySound: true,
            shouldSetBadge: false,
            shouldShowBanner: true,
            shouldShowList: true,
          }),
        });
        if (Platform.OS === 'android') {
          await N.setNotificationChannelAsync('default', {
            name: 'التنبيهات',
            importance: N.AndroidImportance.MAX,
          }).catch(() => {});
        }
        return N;
      })
      .catch((e) => {
        console.log('Notifications not available:', e);
        return null;
      });
  }
  return modulePromise;
}

export async function ensureNotificationPermission(): Promise<boolean> {
  const N = await getNotifications();
  if (!N) return false;
  try {
    const existing = await N.getPermissionsAsync();
    if (existing.status === 'granted') return true;
    const req = await N.requestPermissionsAsync();
    return req.status === 'granted';
  } catch (e) {
    console.log('Notification permission error:', e);
    return false;
  }
}

/** يلغي فقط الإشعارات التي يبدأ معرّفها بالبادئة المعطاة (دون المساس ببقية إشعارات التطبيق). */
export async function cancelScheduledByPrefix(prefix: string): Promise<void> {
  const N = await getNotifications();
  if (!N) return;
  try {
    const all = await N.getAllScheduledNotificationsAsync();
    await Promise.all(
      all
        .filter((n) => n.identifier.startsWith(prefix))
        .map((n) => N.cancelScheduledNotificationAsync(n.identifier).catch(() => {}))
    );
  } catch (e) {
    console.log('cancelScheduledByPrefix error:', e);
  }
}

export type ScheduledNotificationContent = {
  title: string;
  body: string;
  sound?: boolean;
};

/**
 * يجدول إشعاراً واحداً في تاريخ محدد.
 * الجدولة على مستوى النظام، فيصل الإشعار حتى لو كان التطبيق مغلقاً.
 * يستبدل أي إشعار سابق بنفس المعرّف، ويعيد false إذا تعذّرت الجدولة
 * (المكتبة غير متاحة، أو التاريخ في الماضي).
 */
export async function scheduleNotificationAt(
  identifier: string,
  date: Date,
  content: ScheduledNotificationContent,
): Promise<boolean> {
  const N = await getNotifications();
  if (!N) return false;
  if (date.getTime() <= Date.now()) return false;
  try {
    await N.scheduleNotificationAsync({
      identifier,
      content: { sound: true, ...content },
      trigger: { type: N.SchedulableTriggerInputTypes.DATE, date },
    });
    return true;
  } catch (e) {
    console.log('scheduleNotificationAt error:', e);
    return false;
  }
}

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined' | 'unsupported';

/** حالة إذن الإشعارات دون إظهار نافذة طلب الإذن. */
export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  const N = await getNotifications();
  if (!N) return 'unsupported';
  try {
    const p = await N.getPermissionsAsync();
    if (p.status === 'granted') return 'granted';
    return p.status === 'undetermined' ? 'undetermined' : 'denied';
  } catch {
    return 'denied';
  }
}
