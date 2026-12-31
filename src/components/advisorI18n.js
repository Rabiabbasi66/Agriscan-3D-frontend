// Language support for the Disease Advisor chat.
//
// The advisor answers in the language chosen here ("en" | "ur"); the user's
// question may be typed in either language or Roman Urdu — the backend is
// told which language to answer in. The choice is remembered per browser in
// localStorage (guarded: storage can throw in private modes).

export const ADVISOR_LANG_KEY = 'agriscan.advisor.lang'
export const ADVISOR_LANGS = ['en', 'ur']

export function normalizeLang(value) {
  return value === 'ur' ? 'ur' : 'en'
}

export function loadAdvisorLang() {
  try {
    return normalizeLang(window.localStorage.getItem(ADVISOR_LANG_KEY))
  } catch {
    return 'en'
  }
}

export function saveAdvisorLang(lang) {
  try {
    window.localStorage.setItem(ADVISOR_LANG_KEY, normalizeLang(lang))
  } catch {
    // Storage unavailable: the choice just won't persist.
  }
}

export function advisorDir(lang) {
  return normalizeLang(lang) === 'ur' ? 'rtl' : 'ltr'
}

// Urdu-capable font stack for the chat when Urdu is selected. Noto Naskh
// Arabic is self-hosted via @fontsource (see main.jsx); the rest are fallbacks
// that ship with common systems.
export const URDU_FONT_STACK =
  "'Noto Naskh Arabic', 'Jameel Noori Nastaleeq', 'Urdu Typesetting', 'Segoe UI', serif"

export function advisorFontFamily(lang) {
  return normalizeLang(lang) === 'ur' ? URDU_FONT_STACK : "'DM Sans', sans-serif"
}

const STRINGS = {
  en: {
    eyebrow: 'Ask the advisor',
    title: 'Disease Advisor',
    lead:
      'Ask about a crop disease, symptoms or prevention. Answers come from a small ' +
      'knowledge base of public extension pages, and every answer lists its sources. ' +
      'The advisor does not see your photo and does not give pesticide doses.',
    restoring: 'Restoring session…',
    signedOutTitle: 'Sign in to ask the Disease Advisor.',
    signedOutBody:
      'The advisor is linked to your account and to your saved scans. Use the sign-in ' +
      'form in Prediction History above.',
    goToSignIn: 'GO TO SIGN IN',
    advisorLabel: 'Disease Advisor',
    advisorLabelScan: 'your scan',
    chatLabel: 'Advisor Chat',
    signedIn: 'SIGNED IN',
    hello:
      'Hello. Ask me about a crop disease, a leaf symptom, or how to use an ' +
      'AgriScan result. For example:',
    examples: [
      'What does the confidence score mean?',
      'How do I prevent early blight on tomato?',
      'How do I read a brown spot on a potato leaf?',
    ],
    placeholder: 'Ask about a crop, symptom or prevention step…',
    askButton: 'ASK ADVISOR',
    askingButton: 'ASKING…',
    enterHint: 'Enter sends · Shift + Enter adds a new line',
    attachedLabel: 'Asking about this scan',
    attachedFallback: 'Saved scan',
    removeAttached: 'Remove attached scan',
    sourcesLabel: 'Sources',
    typingText: 'Reading the knowledge base…',
    errorSessionExpired: 'Sign in again',
    errorRateLimit: 'Too many messages',
    errorBusy: 'Advisor is busy',
    errorGeneric: 'Request failed',
    sessionExpiredMsg: 'Your session has expired. Please sign in again to use the Disease Advisor.',
    networkError: 'Could not reach the Disease Advisor. Check your connection and try again.',
    retry: 'RETRY',
    signIn: 'SIGN IN',
    howTitle: 'How it works',
    howPoints: [
      'Answers are built only from the knowledge base of public extension pages.',
      'Each answer shows its sources, so you can read the original page.',
      'A scan result is a first opinion, not a diagnosis. Low confidence means take a clearer photo.',
      'The advisor never gives pesticide doses or mixing rates. Follow the product label and ask a local agriculture officer.',
      'Press "Ask about this result" on a scan report to attach that saved scan.',
    ],
    privacyNote:
      'Your message text is not stored by the advisor. Only the last few turns are sent ' +
      'with a new question so follow-up questions work.',
    disclaimer:
      'Answers come from a curated knowledge base. The result is from an image ' +
      'classifier trained on PlantVillage; real field photos may be less accurate.',
    questionLabel: 'Your question for the Disease Advisor',
    langLabel: 'Answer language',
  },
  ur: {
    eyebrow: 'ایڈوائزر سے پوچھیں',
    title: 'ڈیزز ایڈوائزر',
    lead:
      'کسی فصل کی بیماری، پتے کی علامات یا روک تھام کے بارے میں پوچھیں۔ جوابات ایک چھوٹی سی ' +
      'معلوماتی کتاب (knowledge base) سے بنتے ہیں جو عوامی زرعی ذرائع پر مبنی ہے، اور ہر جواب کے ' +
      'ساتھ اس کے ذرائع (sources) بھی دکھائے جاتے ہیں۔ ایڈوائزر آپ کی تصویر نہیں دیکھتا اور ' +
      'پیسٹیسائیڈ کی خوراک نہیں بتاتا۔',
    restoring: 'سیشن بحال ہو رہا ہے…',
    signedOutTitle: 'ڈیزز ایڈوائزر استعمال کرنے کے لیے سائن ان کریں۔',
    signedOutBody:
      'ایڈوائزر آپ کے اکاؤنٹ اور محفوظ سکینوں سے جڑا ہے۔ اوپر Prediction History والے حصے میں ' +
      'سائن اِن فارم استعمال کریں۔',
    goToSignIn: 'سائن اِن کی طرف جائیں',
    advisorLabel: 'ڈیزز ایڈوائزر',
    advisorLabelScan: 'آپ کا سکین',
    chatLabel: 'ایڈوائزر چیٹ',
    signedIn: 'سائن ان ہیں',
    hello:
      'السلام علیکم۔ آپ کسی فصل کی بیماری، پتے کی علامت یا AgriScan کے نتیجے کے بارے میں ' +
      'پوچھ سکتے ہیں۔ مثلاً:',
    examples: [
      'confidence score کا کیا مطلب ہے؟',
      'ٹماٹر میں early blight کیسے روکیں؟',
      'آلو کے پتے پر بھورے دھبوں کا کیا مطلب ہے؟',
    ],
    placeholder: 'کسی فصل، علامت یا روک تھام کے بارے میں پوچھیں…',
    askButton: 'پوچھیں',
    askingButton: 'پوچھا جا رہا ہے…',
    enterHint: 'Enter بھیجتا ہے · نیا پیراگراف Shift + Enter',
    attachedLabel: 'اس سکین کے بارے میں پوچھ رہے ہیں',
    attachedFallback: 'محفوظ سکین',
    removeAttached: 'منسلک سکین ہٹائیں',
    sourcesLabel: 'ذرائع',
    typingText: 'معلوماتی کتاب تلاش کی جا رہی ہے…',
    errorSessionExpired: 'دوبارہ سائن ان کریں',
    errorRateLimit: 'بہت زیادہ پیغامات',
    errorBusy: 'ایڈوائزر مصروف ہے',
    errorGeneric: 'درخواست ناکام',
    sessionExpiredMsg: 'آپ کا سیشن ختم ہو گیا ہے۔ ڈیزز ایڈوائزر استعمال کرنے کے لیے دوبارہ سائن ان کریں۔',
    networkError: 'ڈیزز ایڈوائزر تک رسائی نہیں ہو سکی۔ اپنا کنکشن چیک کریں اور دوبارہ کوشش کریں۔',
    retry: 'دوبارہ کوشش کریں',
    signIn: 'سائن اِن کریں',
    howTitle: 'یہ کیسے کام کرتا ہے',
    howPoints: [
      'جوابات صرف عوامی زرعی ذرائع پر مبنی معلوماتی کتاب سے بنتے ہیں۔',
      'ہر جواب اپنے ذرائع دکھاتا ہے تاکہ آپ اصل صفحہ پڑھ سکیں۔',
      'سکین کا نتیجہ پہلی رائے ہے، مکمل تشخیص نہیں۔ کم confidence کا مطلب ہے صاف تصویر لیں۔',
      'ایڈوائزر کبھی بھی پیسٹیسائیڈ کی خوراک یا تناسب نہیں بتاتا۔ پروڈکٹ کے لیبل کی پیروی کریں اور اپنے علاقے کے زرعی افسر سے مشورہ کریں۔',
      'کسی سکین رپورٹ پر "Ask about this result" (اس نتیجے کے بارے میں پوچھیں) دبائیں تاکہ وہ محفوظ سکین چیٹ سے جڑ جائے۔',
    ],
    privacyNote:
      'آپ کے پیغام کا متن ایڈوائزر کے پاس محفوظ نہیں ہوتا۔ نئے سوال کے ساتھ صرف حالیہ ' +
      'گفتگو کا ایک حصہ بھیجا جاتا ہے تاکہ بعد کے سوالات بھی کام کریں۔',
    disclaimer:
      'جوابات ایک مرتب کردہ معلوماتی ذخیرے سے آتے ہیں۔ یہ نتیجہ PlantVillage تصاویر پر ' +
      'تربیت پانے والے ایک تصویری نظام (image classifier) کی طرف سے آیا ہے؛ اصلی کھیت کی ' +
      'تصاویر میں درستگی کم ہو سکتی ہے۔',
    questionLabel: 'ڈیزز ایڈوائزر کے لیے آپ کا سوال',
    langLabel: 'جواب کی زبان',
  },
}

export function advisorT(lang, key) {
  const table = STRINGS[normalizeLang(lang)] || STRINGS.en
  return table[key] ?? STRINGS.en[key]
}
