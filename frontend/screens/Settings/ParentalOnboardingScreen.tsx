import React, { useEffect, useState } from 'react';
import { ClothBackdrop } from '@/components/book/AreaHeader';
import { useNavigate } from 'react-router-dom';
import { Check } from 'lucide-react';
import { toast } from 'sonner';
import { TaleaActionButton, TaleaLoadingState, taleaDisplayFont, taleaInputClass } from '@/components/talea/TaleaPastelPrimitives';
import { cn } from '@/lib/utils';
import { useBackend } from '../../hooks/useBackend';
import { useOptionalUserAccess } from '../../contexts/UserAccessContext';

type KeywordPreset = {
  id: string;
  label: string;
  keywords: string[];
};

type ParentalControlsSnapshot = {
  onboardingCompleted: boolean;
};

export default function ParentalOnboardingScreen() {
  const navigate = useNavigate();
  const backend = useBackend();
  const { refresh } = useOptionalUserAccess();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [apiAvailable, setApiAvailable] = useState(true);
  const [themePresets, setThemePresets] = useState<KeywordPreset[]>([]);
  const [goalPresets, setGoalPresets] = useState<KeywordPreset[]>([]);
  const [selectedThemes, setSelectedThemes] = useState<string[]>([]);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [dailyStoryLimit, setDailyStoryLimit] = useState<number>(4);
  const [dailyDokuLimit, setDailyDokuLimit] = useState<number>(3);
  const [enableLimits, setEnableLimits] = useState(true);

  const deferOnboarding = async () => {
    window.localStorage.setItem(
      'talea.parentalOnboardingDeferredUntil',
      String(Date.now() + 24 * 60 * 60 * 1000)
    );
    await refresh();
    navigate('/', { replace: true });
  };

  useEffect(() => {
    const load = async () => {
      try {
        const response = await backend.user.getParentalControls();
        const controls = (response as any).controls as ParentalControlsSnapshot;
        if (controls.onboardingCompleted) {
          navigate('/', { replace: true });
          return;
        }
        setThemePresets((response as any).presets?.blockedThemePresets ?? []);
        setGoalPresets((response as any).presets?.goalPresets ?? []);
      } catch (error) {
        console.error('Failed to load parental onboarding data:', error);
        const message = error instanceof Error ? error.message.toLowerCase() : '';
        const routeMissing = message.includes('no route for method') || message.includes('404');
        if (routeMissing) {
          setApiAvailable(false);
          toast.error('Die Einrichtung ist gerade nicht erreichbar.');
        } else {
          toast.error('Die Einrichtung konnte nicht geladen werden.');
        }
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [backend, navigate]);

  const togglePresetKeywords = (
    preset: KeywordPreset,
    values: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    const set = new Set(values);
    const allSelected = preset.keywords.every((keyword) => set.has(keyword.toLowerCase()));
    if (allSelected) {
      preset.keywords.forEach((keyword) => set.delete(keyword.toLowerCase()));
    } else {
      preset.keywords.forEach((keyword) => set.add(keyword.toLowerCase()));
    }
    setter(Array.from(set));
  };

  const completeOnboarding = async () => {
    if (!/^\d{4,8}$/.test(pin)) {
      toast.error('PIN muss 4 bis 8 Ziffern haben.');
      return;
    }
    if (pin !== confirmPin) {
      toast.error('PIN und Bestätigung stimmen nicht überein.');
      return;
    }

    try {
      setSaving(true);
      await backend.user.saveParentalControls({
        newPin: pin,
        enabled: true,
        onboardingCompleted: true,
        blockedThemes: selectedThemes,
        learningGoals: selectedGoals,
        dailyStoryLimit: enableLimits ? dailyStoryLimit : null,
        dailyDokuLimit: enableLimits ? dailyDokuLimit : null,
      } as any);
      window.localStorage.removeItem('talea.parentalOnboardingDeferredUntil');
      await refresh();
      toast.success('Gespeichert. Viel Spaß mit Talea!');
      navigate('/', { replace: true });
    } catch (error) {
      console.error('Failed to complete parental onboarding:', error);
      const message = error instanceof Error ? error.message.toLowerCase() : '';
      if (message.includes('no route for method') || message.includes('404')) {
        setApiAvailable(false);
        toast.error('Das hat gerade nicht geklappt. Bitte später noch einmal versuchen.');
      } else {
        toast.error(error instanceof Error ? error.message : 'Onboarding fehlgeschlagen.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <TaleaLoadingState title="Einen Moment" subtitle="Die Einrichtung für Eltern wird geöffnet." />;

  return (
    <div className="min-h-screen pb-16 text-[var(--talea-text-primary)]" style={{ background: 'var(--talea-page)' }}>
      <header className="ah" data-cloth="brick">
        <ClothBackdrop />
        <div className="mx-auto w-full max-w-3xl px-5 pb-9 pt-10 text-[var(--on-cloth)] sm:pt-14">
          <h1 className="ah-title">Für Eltern</h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed">
            Legt fest, worum es in Geschichten nicht gehen soll und was euer Kind lernen darf. Das dauert zwei Minuten und lässt sich jederzeit ändern.
          </p>
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl px-5">
        {!apiAvailable ? (
          <p role="alert" className="mt-7 rounded-xl bg-[var(--talea-surface-inset)] px-4 py-3 text-[15.5px] leading-relaxed">
            Die Einrichtung ist gerade nicht erreichbar. Ihr könnt Talea trotzdem nutzen und sie später nachholen.
          </p>
        ) : null}

        <OnboardingSection title="Eltern-PIN" text="Mit der PIN kommt nur ihr in diese Einstellungen. 4 bis 8 Ziffern.">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={fieldLabelClass}>
              PIN
              <input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={(event) => setPin(event.target.value)} className={cn(taleaInputClass, 'mt-1.5')} />
            </label>
            <label className={fieldLabelClass}>
              PIN wiederholen
              <input type="password" inputMode="numeric" autoComplete="new-password" value={confirmPin} onChange={(event) => setConfirmPin(event.target.value)} className={cn(taleaInputClass, 'mt-1.5')} />
            </label>
          </div>
        </OnboardingSection>

        <OnboardingSection title="Das soll nicht vorkommen" text="Tippt an, was in Geschichten und Dokus tabu ist.">
          <PresetChips presets={themePresets} values={selectedThemes} onToggle={(preset) => togglePresetKeywords(preset, selectedThemes, setSelectedThemes)} />
        </OnboardingSection>

        <OnboardingSection title="Das darf gern vorkommen" text="Diese Lernziele fließen in neue Geschichten ein.">
          <PresetChips presets={goalPresets} values={selectedGoals} onToggle={(preset) => togglePresetKeywords(preset, selectedGoals, setSelectedGoals)} />
        </OnboardingSection>

        <OnboardingSection title="Wie viel pro Tag?" text="So bleibt genug für den Rest des Monats.">
          <button type="button" role="switch" aria-checked={enableLimits} onClick={() => setEnableLimits((prev) => !prev)} className="flex min-h-12 w-full items-center justify-between gap-4 rounded-xl text-left text-[16px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--primary)]">
            Tageslimit einschalten
            <span aria-hidden className={cn('relative h-8 w-14 shrink-0 rounded-full transition-colors', enableLimits ? 'bg-[var(--primary)]' : 'bg-[var(--talea-border-accent)]')}>
              <span className={cn('absolute left-1 top-1 h-6 w-6 rounded-full bg-[#fffaf0] shadow transition-transform motion-reduce:transition-none', enableLimits && 'translate-x-6')} />
            </span>
          </button>
          <div className={cn('mt-4 grid grid-cols-2 gap-4 transition-opacity', !enableLimits && 'opacity-45')}>
            <label className={fieldLabelClass}>
              Geschichten am Tag
              <input type="number" min={0} max={30} disabled={!enableLimits} value={dailyStoryLimit} onChange={(event) => setDailyStoryLimit(Number(event.target.value))} className={cn(taleaInputClass, 'mt-1.5')} />
            </label>
            <label className={fieldLabelClass}>
              Dokus am Tag
              <input type="number" min={0} max={30} disabled={!enableLimits} value={dailyDokuLimit} onChange={(event) => setDailyDokuLimit(Number(event.target.value))} className={cn(taleaInputClass, 'mt-1.5')} />
            </label>
          </div>
        </OnboardingSection>

        <div className="mt-10 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <TaleaActionButton variant="secondary" onClick={() => void deferOnboarding()} className="min-h-13 px-6 text-[16px]">Später</TaleaActionButton>
          <TaleaActionButton onClick={completeOnboarding} disabled={saving || !apiAvailable} className="min-h-13 px-7 text-[16.5px]">{saving ? 'Wird gespeichert …' : 'Fertig'}</TaleaActionButton>
        </div>
      </main>
    </div>
  );
}

const fieldLabelClass = 'block text-[15px] font-semibold';

const OnboardingSection: React.FC<{ title: string; text: string; children: React.ReactNode }> = ({ title, text, children }) => (
  <section className="border-b border-[var(--talea-border-soft)] py-9">
    <h2 className="text-[1.6rem] leading-tight tracking-[-0.018em]" style={{ fontFamily: taleaDisplayFont }}>{title}</h2>
    <p className="mb-5 mt-1.5 text-[15.5px] text-[var(--talea-text-secondary)]">{text}</p>
    {children}
  </section>
);

const PresetChips: React.FC<{ presets: KeywordPreset[]; values: string[]; onToggle: (preset: KeywordPreset) => void }> = ({ presets, values, onToggle }) =>
  presets.length === 0 ? (
    <p className="text-[15px] text-[var(--talea-text-secondary)]">Die Vorschläge sind gerade nicht erreichbar. Ihr findet sie später in den Einstellungen.</p>
  ) : (
    <div className="flex flex-wrap gap-2.5">
      {presets.map((preset) => {
        const active = preset.keywords.every((keyword) => values.includes(keyword.toLowerCase()));
        return (
          <button
            key={preset.id}
            type="button"
            aria-pressed={active}
            onClick={() => onToggle(preset)}
            className={cn(
              'inline-flex min-h-11 items-center gap-2 rounded-xl px-4 text-[15px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--primary)]',
              active ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--talea-surface-inset)] hover:brightness-[0.97]'
            )}
          >
            {active ? <Check className="h-4 w-4" strokeWidth={3} aria-hidden /> : null}
            {preset.label}
          </button>
        );
      })}
    </div>
  );
