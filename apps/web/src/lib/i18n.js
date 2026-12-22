import { usePrefs } from '../stores/prefs.js';

// A tiny, dependency-free i18n layer. Strings live in flat dictionaries keyed by
// a dotted path; `useT()` returns a translator bound to the current language
// from the prefs store. Missing keys fall back to English, then to the key
// itself (so an untranslated string shows readable text, never a blank). New
// features add their keys here — the layer scales by growing these objects.
const DICT = {
  en: {
    'nav.browse': 'Browse people',
    'nav.matches': 'Your matches',
    'nav.messages': 'Messages',
    'nav.wallet': 'Open wallet',
    'nav.earnings': 'Earnings',
    'nav.profile': 'Edit profile',
    'nav.invite': 'Invite friends',
    'nav.premium': 'Premium',
    'nav.support': 'Help & support',
    'nav.admin': 'Admin console',
    'nav.signOut': 'Sign out',
    'home.greeting': 'Hi',
    'home.signedIn': 'You are signed in. The rest of the app is on its way.',
    'home.browseHint': 'Browse people now; chat and paid calls arrive in the next phases.',
    'prefs.theme': 'Theme',
    'prefs.language': 'Language',
    'theme.light': 'Light',
    'theme.dark': 'Dark',
    'theme.system': 'System',
    'landing.tagline': 'Discover. Talk. Connect — safely.',
    'landing.subtitle':
      'A privacy-first way for verified adults to meet, chat and make paid audio & video calls. Consent-based billing, transparent pricing, real people only.',
    'landing.getStarted': 'Get started',
    'landing.becomeHost': 'Become a host',
    'landing.signIn': 'Sign in',
  },
  hi: {
    'nav.browse': 'लोगों को देखें',
    'nav.matches': 'आपके मैच',
    'nav.messages': 'संदेश',
    'nav.wallet': 'वॉलेट खोलें',
    'nav.earnings': 'कमाई',
    'nav.profile': 'प्रोफ़ाइल बदलें',
    'nav.invite': 'दोस्तों को बुलाएं',
    'nav.premium': 'प्रीमियम',
    'nav.support': 'मदद और सहायता',
    'nav.admin': 'एडमिन कंसोल',
    'nav.signOut': 'साइन आउट',
    'home.greeting': 'नमस्ते',
    'home.signedIn': 'आप साइन इन हैं। बाकी ऐप जल्द आ रहा है।',
    'home.browseHint': 'अभी लोगों को देखें; चैट और पेड कॉल अगले चरणों में आएंगे।',
    'prefs.theme': 'थीम',
    'prefs.language': 'भाषा',
    'theme.light': 'लाइट',
    'theme.dark': 'डार्क',
    'theme.system': 'सिस्टम',
    'landing.tagline': 'खोजें। बात करें। जुड़ें — सुरक्षित तरीके से।',
    'landing.subtitle':
      'सत्यापित वयस्कों के लिए एक प्राइवेसी-फर्स्ट तरीका — मिलें, चैट करें और पेड ऑडियो व वीडियो कॉल करें। सहमति-आधारित बिलिंग, पारदर्शी कीमतें, सिर्फ़ असली लोग।',
    'landing.getStarted': 'शुरू करें',
    'landing.becomeHost': 'होस्ट बनें',
    'landing.signIn': 'साइन इन',
  },
};

export function translate(lang, key) {
  return DICT[lang]?.[key] ?? DICT.en[key] ?? key;
}

/** Hook: returns `t(key)` bound to the current language (re-renders on change). */
export function useT() {
  const lang = usePrefs((s) => s.lang);
  return (key) => translate(lang, key);
}
