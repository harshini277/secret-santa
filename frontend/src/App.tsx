import React, { useEffect, useMemo, useState } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from 'react-router-dom';

import { EventsModule } from './features/events';
import { GiftRevealPage, MatchingDashboard } from './features/matching';
import { WishlistDashboard, WithdrawConfirmation, type EventStatus } from './features/wishlist';
import { createSharedApiClients } from './lib/apiClient';
import {
  buildCognitoLoginUrl,
  clearAuthSession,
  exchangeCognitoAuthCode,
  getStoredSession,
  getStoredToken,
  storeAuthToken,
  type AuthSession,
} from './lib/auth';
import { getAppConfig, type AppRuntimeConfig } from './lib/config';
import type { UserProfile } from './types/shared';

const EventWorkspaceTabs: React.FC<{ eventId: string }> = ({ eventId }) => {
  const location = useLocation();
  const base = `/events/${encodeURIComponent(eventId)}`;
  const tabs = [
    { label: 'Event Overview', to: base },
    { label: 'Matching', to: `${base}/matching` },
    { label: 'Gift Reveal', to: `${base}/reveal` },
    { label: 'Wishlist', to: `${base}/wishlist` },
    { label: 'Withdraw', to: `${base}/withdraw` },
  ];

  return (
    <nav
      aria-label="Event sections"
      className="mb-6 flex flex-wrap gap-2 rounded-2xl border border-[#D4A853]/25 bg-[#0B281E]/90 p-2"
    >
      {tabs.map((tab) => {
        const active = location.pathname === tab.to;
        return (
          <Link
            key={tab.to}
            to={tab.to}
            className={`rounded-xl px-4 py-2 text-sm font-medium transition ${
              active
                ? 'bg-[#D4A853] text-[#081F17] shadow-sm'
                : 'text-[#F4EDE0]/85 hover:bg-[#12382B] hover:text-[#FBF7EE]'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
};

const MatchingRoute: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
}> = ({ apiBundle }) => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const navigate = useNavigate();

  return (
    <div>
      <EventWorkspaceTabs eventId={eventId} />
      <MatchingDashboard
        eventId={eventId}
        api={apiBundle.matchingApi}
        onOpenReveal={() => navigate(`/events/${encodeURIComponent(eventId)}/reveal`)}
      />
    </div>
  );
};

const GiftRevealRoute: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
}> = ({ apiBundle }) => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const navigate = useNavigate();

  return (
    <div>
      <EventWorkspaceTabs eventId={eventId} />
      <GiftRevealPage
        eventId={eventId}
        api={apiBundle.matchingApi}
        onBackToDashboard={() => navigate(`/events/${encodeURIComponent(eventId)}/matching`)}
      />
    </div>
  );
};

const WishlistRoute: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
}> = ({ apiBundle }) => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const navigate = useNavigate();

  return (
    <div>
      <EventWorkspaceTabs eventId={eventId} />
      <WishlistDashboard
        eventId={eventId}
        apiClient={apiBundle.wishlistApi}
        onNavigateToWithdraw={() => navigate(`/events/${encodeURIComponent(eventId)}/withdraw`)}
      />
    </div>
  );
};

const WithdrawRoute: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
}> = ({ apiBundle }) => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const [eventStatus, setEventStatus] = useState<EventStatus>('OPEN');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiBundle.wishlistApi
      .getWishlistDashboard(eventId)
      .then((res) => {
        if (!cancelled) {
          setEventStatus(res.drawStatus);
        }
      })
      .catch(() => {
        // Backend enforces authoritative withdrawal rules if status lookup fails.
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apiBundle.wishlistApi, eventId]);

  return (
    <div>
      <EventWorkspaceTabs eventId={eventId} />
      {loading ? (
        <div className="rounded-3xl border border-[#D4A853]/25 bg-[#0B281E] p-8 text-sm text-[#F4EDE0]/80">
          Loading event status...
        </div>
      ) : (
        <WithdrawConfirmation
          eventId={eventId}
          eventStatus={eventStatus}
          apiClient={apiBundle.wishlistApi}
          onCancel={() => navigate(`/events/${encodeURIComponent(eventId)}/wishlist`)}
          onWithdrawn={() => navigate('/events')}
        />
      )}
    </div>
  );
};

const ProfileRoute: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
}> = ({ apiBundle }) => {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiBundle.profileApi
      .getProfile()
      .then((res) => {
        if (!cancelled) {
          setProfile(res);
          setName(res.name);
          setCity(res.city);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load profile.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [apiBundle.profileApi]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await apiBundle.profileApi.updateProfile({ name, city });
      setProfile(updated);
      setName(updated.name);
      setCity(updated.city);
      setSavedMsg('Profile saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-[#D4A853]/25 bg-[#0B281E] p-8 text-sm text-[#F4EDE0]/80">
        Loading profile...
      </div>
    );
  }

  return (
    <section className="mx-auto max-w-lg rounded-3xl border border-[#D4A853]/30 bg-gradient-to-br from-[#0B281E] via-[#12382B] to-[#081F17] p-8 shadow-2xl">
      <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[#D4A853]">
        Account Profile
      </span>
      <h2 className="mt-1 font-serif text-2xl font-bold text-[#FBF7EE]">Your Holiday Profile</h2>

      {error && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#B83A3A]/60 bg-[#9E2A2B]/30 px-4 py-3 text-sm text-[#FDE8E8]"
        >
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="mt-4 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-4 py-3 text-sm text-emerald-200">
          {savedMsg}
        </div>
      )}

      <form onSubmit={(e) => void handleSave(e)} className="mt-6 space-y-4">
        <div>
          <label className="block text-xs font-medium text-[#F4EDE0]/75">Email</label>
          <p className="mt-1 rounded-xl border border-[#D4A853]/20 bg-[#081F17]/60 px-3 py-2 text-sm text-[#F4EDE0]/85">
            {profile?.email || 'Verified via Cognito'}
          </p>
        </div>
        <div>
          <label htmlFor="profile-name" className="block text-xs font-medium text-[#F4EDE0]/85">
            Display Name
          </label>
          <input
            id="profile-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            minLength={2}
            maxLength={80}
            className="mt-1 w-full rounded-xl border border-[#D4A853]/30 bg-[#081F17]/80 px-3 py-2 text-sm text-[#FBF7EE] focus:border-[#D4A853] focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="profile-city" className="block text-xs font-medium text-[#F4EDE0]/85">
            City
          </label>
          <input
            id="profile-city"
            type="text"
            value={city}
            onChange={(e) => setCity(e.target.value)}
            maxLength={80}
            className="mt-1 w-full rounded-xl border border-[#D4A853]/30 bg-[#081F17]/80 px-3 py-2 text-sm text-[#FBF7EE] focus:border-[#D4A853] focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-gradient-to-r from-[#D4A853] to-[#C0913D] px-5 py-2.5 text-sm font-semibold text-[#081F17] shadow-lg transition hover:brightness-105 disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </section>
  );
};

const EventDetailsShell: React.FC<{
  apiBundle: ReturnType<typeof createSharedApiClients>;
  session: AuthSession;
}> = ({ apiBundle, session }) => {
  const { eventId = '' } = useParams<{ eventId: string }>();
  return (
    <div>
      <EventWorkspaceTabs eventId={eventId} />
      <EventsModule
        apiClient={apiBundle.commonApiClient}
        currentUser={session.user}
        initialView={{ kind: 'details', eventId }}
      />
    </div>
  );
};

const AuthCallbackRoute: React.FC<{
  config: AppRuntimeConfig;
  onAuthenticated: (session: AuthSession) => void;
}> = ({ config, onAuthenticated }) => {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    if (!code) {
      setError('Authorization code missing from Cognito callback.');
      return;
    }
    exchangeCognitoAuthCode(code, config)
      .then((session) => {
        onAuthenticated(session);
        navigate('/events', { replace: true });
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Cognito sign-in failed.');
      });
  }, [config, navigate, onAuthenticated]);

  return (
    <div className="mx-auto max-w-md rounded-3xl border border-[#D4A853]/30 bg-[#0B281E] p-8 text-center shadow-2xl">
      <h2 className="font-serif text-2xl font-semibold text-[#FBF7EE]">
        {error ? 'Sign-In Issue' : 'Completing Cognito Sign-In...'}
      </h2>
      {error && (
        <div className="mt-4 space-y-4">
          <p className="text-sm text-[#FDE8E8]">{error}</p>
          <Link
            to="/"
            className="inline-flex rounded-xl bg-[#D4A853] px-4 py-2 text-sm font-semibold text-[#081F17]"
          >
            Return Home
          </Link>
        </div>
      )}
    </div>
  );
};

const SignInGate: React.FC<{
  config: AppRuntimeConfig;
  onAuthenticated: (session: AuthSession) => void;
}> = ({ config, onAuthenticated }) => {
  const [tokenInput, setTokenInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const hasCognitoHostedUi = Boolean(config.cognitoDomain && config.cognitoClientId);

  const handleHostedSignIn = async () => {
    try {
      setAuthError(null);
      const url = await buildCognitoLoginUrl(config);
      window.location.assign(url);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to start Cognito sign-in.');
    }
  };

  const handleTokenSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const session = storeAuthToken(tokenInput);
    if (!session) {
      setAuthError('Invalid or expired Cognito JWT. Please check the token and try again.');
      return;
    }
    setAuthError(null);
    onAuthenticated(session);
  };

  return (
    <div className="mx-auto max-w-lg rounded-3xl border border-[#D4A853]/30 bg-gradient-to-br from-[#0B281E] via-[#12382B] to-[#081F17] p-8 shadow-2xl">
      <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[#D4A853]">
        Secret Santa Sorted
      </span>
      <h1 className="mt-2 font-serif text-3xl font-bold text-[#FBF7EE]">
        Sign in to join your holiday exchange
      </h1>
      <p className="mt-2 text-sm text-[#F4EDE0]/80">
        Protected APIs require a verified Amazon Cognito JWT token.
      </p>

      {authError && (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-[#B83A3A]/60 bg-[#9E2A2B]/30 px-4 py-3 text-sm text-[#FDE8E8]"
        >
          {authError}
        </div>
      )}

      {hasCognitoHostedUi && (
        <button
          type="button"
          onClick={() => void handleHostedSignIn()}
          className="mt-6 w-full rounded-xl bg-gradient-to-r from-[#D4A853] to-[#C0913D] px-5 py-3 text-sm font-bold text-[#081F17] shadow-lg transition hover:brightness-105"
        >
          Sign In with Amazon Cognito
        </button>
      )}

      <form onSubmit={handleTokenSubmit} className="mt-6 space-y-3 border-t border-[#D4A853]/20 pt-5">
        <label htmlFor="jwt-token-input" className="block text-xs font-medium text-[#F4EDE0]/80">
          {hasCognitoHostedUi
            ? 'Or paste a Cognito JWT ID token for local testing'
            : 'Paste a Cognito JWT ID token to authenticate locally'}
        </label>
        <textarea
          id="jwt-token-input"
          rows={3}
          value={tokenInput}
          onChange={(e) => setTokenInput(e.target.value)}
          placeholder="eyJhbGciOiJSUzI1NiIs..."
          className="w-full rounded-xl border border-[#D4A853]/30 bg-[#081F17]/80 px-3 py-2 text-xs text-[#FBF7EE] placeholder:text-[#F4EDE0]/35 focus:border-[#D4A853] focus:outline-none"
        />
        <button
          type="submit"
          className="rounded-xl border border-[#D4A853]/50 bg-[#12382B] px-4 py-2 text-sm font-semibold text-[#F4D58D] transition hover:bg-[#194A39]"
        >
          Continue with JWT
        </button>
      </form>
    </div>
  );
};

export interface AppShellProps {
  config?: AppRuntimeConfig;
  initialSession?: AuthSession | null;
}

export const AppShell: React.FC<AppShellProps> = ({ config: providedConfig, initialSession }) => {
  const config = useMemo(() => providedConfig ?? getAppConfig(), [providedConfig]);
  const [session, setSession] = useState<AuthSession | null>(
    () => initialSession ?? getStoredSession(),
  );

  const apiBundle = useMemo(
    () => createSharedApiClients(config, () => session?.token ?? getStoredToken()),
    [config, session],
  );

  const handleSignOut = () => {
    clearAuthSession();
    setSession(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#0B281E] via-[#0E3125] to-[#081F17] text-[#FBF7EE]">
      <header className="border-b border-[#D4A853]/25 bg-[#081F17]/80 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link to="/events" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#9E2A2B] font-serif text-lg font-bold text-[#F4D58D] ring-1 ring-[#D4A853]/50">
              S
            </span>
            <div>
              <span className="block font-serif text-lg font-bold tracking-tight text-[#FBF7EE]">
                Secret Santa Sorted
              </span>
              <span className="block text-[11px] uppercase tracking-[0.18em] text-[#D4A853]">
                Holiday Exchange Platform
              </span>
            </div>
          </Link>

          {session && (
            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/events"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#F4EDE0]/90 transition hover:bg-[#12382B]"
              >
                My Events
              </Link>
              <Link
                to="/events/join"
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-[#F4EDE0]/90 transition hover:bg-[#12382B]"
              >
                Join Event
              </Link>
              <Link
                to="/profile"
                className="rounded-full border border-[#D4A853]/30 bg-[#12382B] px-3 py-1 text-xs text-[#F4D58D] transition hover:bg-[#194A39]"
              >
                {session.user.displayName || session.user.email || session.user.userId}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded-lg border border-[#F4EDE0]/20 px-3 py-1.5 text-xs font-medium text-[#F4EDE0] transition hover:bg-white/10"
              >
                Sign Out
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <Routes>
          <Route
            path="/auth/callback"
            element={<AuthCallbackRoute config={config} onAuthenticated={setSession} />}
          />
          {!session ? (
            <Route
              path="*"
              element={<SignInGate config={config} onAuthenticated={setSession} />}
            />
          ) : (
            <>
              <Route path="/" element={<Navigate to="/events" replace />} />
              <Route path="/profile" element={<ProfileRoute apiBundle={apiBundle} />} />
              <Route
                path="/events"
                element={
                  <EventsModule
                    apiClient={apiBundle.commonApiClient}
                    currentUser={session.user}
                  />
                }
              />
              <Route
                path="/events/join"
                element={
                  <EventsModule
                    apiClient={apiBundle.commonApiClient}
                    currentUser={session.user}
                    initialView={{ kind: 'join' }}
                  />
                }
              />
              <Route
                path="/events/:eventId"
                element={<EventDetailsShell apiBundle={apiBundle} session={session} />}
              />
              <Route
                path="/events/:eventId/matching"
                element={<MatchingRoute apiBundle={apiBundle} />}
              />
              <Route
                path="/events/:eventId/reveal"
                element={<GiftRevealRoute apiBundle={apiBundle} />}
              />
              <Route
                path="/events/:eventId/wishlist"
                element={<WishlistRoute apiBundle={apiBundle} />}
              />
              <Route
                path="/events/:eventId/withdraw"
                element={<WithdrawRoute apiBundle={apiBundle} />}
              />
              <Route path="*" element={<Navigate to="/events" replace />} />
            </>
          )}
        </Routes>
      </main>
    </div>
  );
};

export function App() {
  return (
    <BrowserRouter>
      <AppShell />
    </BrowserRouter>
  );
}

export default App;
