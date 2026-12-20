import { Button } from '@social-platform/ui';
import { usePrefs, THEMES } from '../../stores/prefs.js';
import { useT } from '../../lib/i18n.js';

// A compact control for colour theme and language. Shown on the signed-in home;
// reusable anywhere. Each option is a real button with an aria-pressed state so
// it is keyboard-usable and announced correctly by a screen reader.
export default function PrefsBar() {
  const t = useT();
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const lang = usePrefs((s) => s.lang);
  const setLang = usePrefs((s) => s.setLang);

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-ink opacity-70">{t('prefs.theme')}</span>
        <div className="flex gap-1" role="group" aria-label={t('prefs.theme')}>
          {THEMES.map((option) => (
            <Button
              key={option}
              size="sm"
              variant={theme === option ? 'primary' : 'outline'}
              aria-pressed={theme === option}
              onClick={() => setTheme(option)}
            >
              {t(`theme.${option}`)}
            </Button>
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span className="text-xs font-medium text-ink opacity-70">{t('prefs.language')}</span>
        <div className="flex gap-1" role="group" aria-label={t('prefs.language')}>
          <Button
            size="sm"
            variant={lang === 'en' ? 'primary' : 'outline'}
            aria-pressed={lang === 'en'}
            onClick={() => setLang('en')}
          >
            EN
          </Button>
          <Button
            size="sm"
            variant={lang === 'hi' ? 'primary' : 'outline'}
            aria-pressed={lang === 'hi'}
            onClick={() => setLang('hi')}
          >
            हिं
          </Button>
        </div>
      </div>
    </div>
  );
}
