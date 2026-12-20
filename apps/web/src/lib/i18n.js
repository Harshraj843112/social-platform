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
  },
  hi: {
    'nav.browse': 'लोगों को देखें',
    'nav.matches': 'आपके मैच',
    'nav.messages': 'संदेश',
    'nav.wallet': 'वॉलेट खोलें',
    'nav.earnings': 'कमाई',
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
