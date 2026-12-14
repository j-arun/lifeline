import { useCallback, useEffect, useState } from 'react';
import {
  type AppSettings,
  type DomainId,
  type ModelProfileId,
  type ProfileSummary,
} from './shared/lifeline';
import { EventTree3DView } from './components/EventTree3DView';
import { NatalAtlasView, type LoadedProfileBundle } from './components/NatalAtlasView';
import { OnboardingView } from './components/OnboardingView';
import { PipelineLedgerView } from './components/PipelineLedgerView';
import { PromptBlueprintStudio } from './components/PromptBlueprintStudio';
import { QaConsoleView } from './components/QaConsoleView';
import { ReadmeView } from './components/ReadmeView';
import { SettingsView } from './components/SettingsView';

type AppView = 'onboarding' | 'atlas' | 'pipeline' | 'tree' | 'prompts' | 'qa' | 'settings' | 'readme';

export default function App() {
  const [view, setView] = useState<AppView>('onboarding');
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [activeBundle, setActiveBundle] = useState<LoadedProfileBundle | null>(null);
  const [activeProfile, setActiveProfile] = useState<ModelProfileId>('gemini');
  const [promptWindow, setPromptWindow] = useState({
    mdLord: 'Venus',
    adLord: 'Saturn',
    pdLord: 'Mercury',
  });
  const [qaTarget, setQaTarget] = useState<{
    mdLord: string;
    adLord: string;
    domainId?: DomainId;
  }>({
    mdLord: 'Venus',
    adLord: 'Saturn',
  });
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  const refreshInitial = useCallback(async () => {
    try {
      const [sRes, pRes] = await Promise.all([fetch('/api/settings'), fetch('/api/profiles')]);
      const sData = (await sRes.json()) as AppSettings;
      const pData = (await pRes.json()) as { profiles: ProfileSummary[] };
      setSettings(sData);
      setProfiles(pData.profiles || []);
    } catch {
      setGlobalError('Could not connect to the Lifeline server.');
    }
  }, []);

  useEffect(() => {
    refreshInitial();
  }, [refreshInitial]);

  async function handleSelectProfile(personId: string, _profile?: ModelProfileId) {
    setLoadingProfile(true);
    setGlobalError(null);
    try {
      const res = await fetch(`/api/profiles/${encodeURIComponent(personId)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load profile.');
      setActiveBundle(data as LoadedProfileBundle);
      setActiveProfile('gemini');
      setView('atlas');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Profile load failed.');
    } finally {
      setLoadingProfile(false);
    }
  }

  function handleOnboarded(bundle: unknown, _profile?: ModelProfileId) {
    const loaded = bundle as LoadedProfileBundle;
    setActiveBundle(loaded);
    setActiveProfile('gemini');
    refreshInitial();
    setView('atlas');
  }

  function handleInspectPrompts(mdLord: string, adLord: string, pdLord: string) {
    setPromptWindow({ mdLord, adLord, pdLord });
    setView('prompts');
  }

  function handleOpenQa(mdLord: string, adLord: string, domainId?: DomainId) {
    setQaTarget({ mdLord, adLord, domainId });
    setView('qa');
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="border-b border-[#E5DFD3] bg-[#FBF9F5]">
        <div className="mx-auto max-w-[1280px] px-6 py-4 flex items-center justify-between gap-6">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setView(activeBundle ? 'atlas' : 'onboarding')}
            className="font-serif text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 text-left"
          >
            Lifeline
          </button>

          {/* Zone 2: Concise single-line navigation links */}
          <nav className="flex items-center gap-5 overflow-x-auto text-sm font-medium text-[#57534E]">
            {(
              [
                ['onboarding', 'Login / Onboard', false],
                ['atlas', 'Natal Atlas', !activeBundle],
                ['pipeline', 'Pipeline & Ledgers', !activeBundle],
                ['tree', 'Event Tree 3D', !activeBundle],
                ['prompts', 'Prompts', !activeBundle],
                ['qa', 'Q&A Console', !activeBundle],
                ['settings', 'Settings', false],
                ['readme', 'README', false],
              ] as Array<[AppView, string, boolean]>
            ).map(([id, label, disabled]) => (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => setView(id)}
                className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#1C1917] disabled:opacity-40 disabled:cursor-not-allowed ${
                  view === id ? 'text-[#9A3412] underline underline-offset-8' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setView(activeBundle ? 'onboarding' : 'settings')}
              className="rounded-md bg-[#1C1917] px-4 py-2 text-xs font-medium text-[#FBF9F5] hover:bg-[#1C1917]/85 transition-colors whitespace-nowrap shrink-0"
            >
              {activeBundle
                ? `Switch (${activeBundle.profile.personId})`
                : 'Endpoints'}
            </button>
          </div>
        </div>
      </header>

      {globalError && (
        <div className="mx-auto max-w-[1280px] w-full px-6 pt-4">
          <div className="rounded-md border border-[#9A3412]/30 bg-[#9A3412]/5 px-4 py-3 text-xs text-[#9A3412]">
            {globalError}
          </div>
        </div>
      )}

      {loadingProfile && (
        <div className="mx-auto max-w-[1280px] w-full px-6 pt-6 text-xs text-[#57534E]">
          Loading Natal Dictionary from server...
        </div>
      )}

      <main className="flex-1">
        {view === 'onboarding' && settings && (
          <OnboardingView
            profiles={profiles}
            settings={settings}
            activePersonId={activeBundle?.profile.personId || null}
            activeProfile={activeProfile}
            onOnboarded={handleOnboarded}
            onSelectProfile={handleSelectProfile}
            onOpenSettings={() => setView('settings')}
          />
        )}

        {view === 'atlas' && activeBundle && (
          <NatalAtlasView bundle={activeBundle} onInspectPrompts={handleInspectPrompts} />
        )}

        {view === 'pipeline' && activeBundle && (
          <PipelineLedgerView
            bundle={activeBundle}
            activeProfile={activeProfile}
            onOpenQa={handleOpenQa}
            onOpenTree={() => setView('tree')}
            onRefreshProfiles={refreshInitial}
          />
        )}

        {view === 'tree' && activeBundle && (
          <EventTree3DView
            bundle={activeBundle}
            onOpenPipeline={() => setView('pipeline')}
            onOpenQa={handleOpenQa}
          />
        )}

        {view === 'prompts' && activeBundle && (
          <PromptBlueprintStudio bundle={activeBundle} initialWindow={promptWindow} />
        )}

        {view === 'qa' && activeBundle && settings && (
          <QaConsoleView
            bundle={activeBundle}
            settings={settings}
            activeProfile={activeProfile}
            initialWindow={qaTarget}
            onOpenSettings={() => setView('settings')}
          />
        )}

        {view === 'settings' && settings && (
          <SettingsView settings={settings} onSaved={(next) => setSettings(next)} />
        )}

        {view === 'readme' && (
          <ReadmeView
            hasActiveProfile={Boolean(activeBundle)}
            activePersonId={activeBundle?.profile.personId || null}
            onNavigate={(target) => setView(target)}
          />
        )}
      </main>
    </div>
  );
}
