import en from '@common/messages/en';
import ru from '@common/messages/ru';
import srLatn from '@common/messages/sr-Latn';
import srCyrl from '@common/messages/sr-Cyrl';
import be from '@common/messages/be';
import uk from '@common/messages/uk';
import kk from '@common/messages/kk';
import es from '@common/messages/es';
import zh from '@common/messages/zh';
import ar from '@common/messages/ar';
import ga from '@common/messages/ga';
import he from '@common/messages/he';
import fr from '@common/messages/fr';
import pt from '@common/messages/pt';
import it from '@common/messages/it';
import type { Catalog } from '../locale.js';

const british = { ...en, theme: 'Colour theme' };
const latinAmerican = { ...es, enterPassword: 'Ingresa tu contraseña' };
export const messages: Record<Catalog, typeof en> = {
  'en': en,
  'ru': ru,
  'sr-Latn': srLatn,
  'sr-Cyrl': srCyrl,
  'be': be,
  'uk': uk,
  'kk': kk,
  'es': es,
  'zh': zh,
  'ar': ar,
  'ga': ga,
  'he': he,
  'fr': fr,
  'pt': pt,
  'it': it,
  'en-US': en,
  'es-ES': es,
  'en-GB': british,
  'en-IE': british,
  'en-AU': british,
  'en-CA': british,
  'es-MX': { ...latinAmerican, verifyTitle: 'Confirma tu identidad' },
  'es-AR': { ...es, enterPassword: 'Ingresá tu contraseña', signin: 'Iniciar sesión', existing: '¿Ya tenés una cuenta?', badLogin: 'Revisá tu correo y contraseña e intentá de nuevo' },
  'es-419': latinAmerican,
  'ar-EG': { ...ar, email: 'البريد الإلكتروني', password: 'كلمة السر', enterPassword: 'أدخل كلمة السر', showPassword: 'إظهار كلمة السر', newPassword: 'أنشئ كلمة سر', current: 'كلمة السر الحالية', badLogin: 'تحقق من البريد الإلكتروني وكلمة السر وحاول مجددًا', wrongPassword: 'كلمة السر غير صحيحة. حاول مجددًا', checkCode: 'تحقق من كلمة السر أو الرمز وحاول مجددًا', badSetup: 'تحقق من كلمة السر وحالة المصادقة الثنائية', passkeyFailed: 'تعذّر استخدام مفتاح المرور. حاول مجددًا أو استخدم كلمة السر', requirements: 'استوفِ شروط كلمة السر الأربعة' },
  'ar-SA': { ...ar, next: 'التالي', code: 'رمز التحقق', biometric: 'سجّل الدخول ببصمة الإصبع أو الوجه أو رمز جوالك.' },
  'ar-AE': { ...ar, verifyTitle: 'تأكيد الهوية', biometric: 'سجّل الدخول ببصمة الإصبع أو الوجه أو رمز الهاتف المتحرك.' },
  'ar-MA': { ...ar, email: 'عنوان البريد الإلكتروني', next: 'مواصلة', signin: 'تسجيل الدخول' },
};
export type Messages = typeof en;
