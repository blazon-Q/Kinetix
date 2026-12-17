import React, { useState } from 'react';
import { ArrowRight, MapPin, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';

interface LandingHomeProps {
  theme: ThemeMode;
  onThemeChange: (next: ThemeMode) => void;
  onLogin: () => void;
  onSignUp: () => void;
}

interface ResilientImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  aspectClass?: string;
  className?: string;
}

const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  fallbackTitle,
  aspectClass = 'aspect-[4/3]',
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${aspectClass} w-full rounded-xl bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center gap-2 p-6 text-center ${className}`}
      >
        <MapPin className="w-6 h-6 text-orange-600" />
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
          {fallbackTitle}
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${aspectClass} w-full object-cover ${className}`}
    />
  );
};

export const LandingHome: React.FC<LandingHomeProps> = ({
  theme,
  onThemeChange,
  onLogin,
  onSignUp,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 sticky top-0 z-40 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 font-display whitespace-nowrap shrink-0"
          >
            PaceGrid
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a
              href="#overview"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#modes"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Game Modes
            </a>
            <a
              href="#routing"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Maps &amp; AI
            </a>
            <a
              href="#how-it-works"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onLogin}
              className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Log In
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Split */}
        <section
          id="overview"
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-12 lg:pt-14 lg:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <span>Real-World Running &amp; Cycling</span>
                  <span aria-hidden="true">·</span>
                  <span>Live GPS &amp; Google Maps</span>
                </div>

                <h1
                  className="font-display font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08]"
                  style={{
                    fontSize: 'clamp(2.25rem, 4vw, 3.65rem)',
                    textWrap: 'balance',
                  }}
                >
                  Turn every street into a live multiplayer race.
                </h1>

                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  PaceGrid pairs live GPS route tracking with real-time multiplayer racing.
                  Run solo on mapped difficulty loops, match with athletes online around the world,
                  or open an invite-only Friends Room where AI picks one common finish line from
                  every friend’s front door.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onSignUp}
                    className="px-6 py-3 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign Up &amp; Enter App
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl transition-colors whitespace-nowrap shrink-0"
                  >
                    Log In
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>Google &amp; Email Sign-Up</span>
                  <span aria-hidden="true">·</span>
                  <span>Solo, Global Connect &amp; Private Rooms</span>
                  <span aria-hidden="true">·</span>
                  <span>Light &amp; Dark Map Themes</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900 min-h-[300px]">
              <ResilientImage
                src="/src/assets/images/hero_runners_city_1797519178363.jpg"
                alt="Runners and a road cyclist moving along a sunlit waterfront avenue at golden hour"
                fallbackTitle="Live City Run & Cycle Routes"
                aspectClass="aspect-[16/9] lg:h-full"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-5 sm:p-6">
                <p className="text-sm font-semibold text-white">
                  Run or cycle on real neighborhood roads, tracked live meter by meter.
                </p>
                <div className="flex items-center gap-2 text-xs text-slate-200 mt-1">
                  <span>Casual 2–5 km</span>
                  <span aria-hidden="true">·</span>
                  <span>Tempo 5–15 km</span>
                  <span aria-hidden="true">·</span>
                  <span>Endurance 10–30 km</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Quantitative Overview Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="p-5 space-y-1">
              <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
                03
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Playable Modes
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Solo, Connect, and Friends Room
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
                2–30 km
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Difficulty Allocation
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Scaled automatically for Run or Cycle
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
                Live GPS
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Google Maps Routing
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Road &amp; pedestrian paths with search
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-extrabold font-mono-tabular text-slate-900 dark:text-slate-100">
                12
              </div>
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Athletes Per Room
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Real-time WebSocket progress sync
              </div>
            </div>
          </div>
        </section>

        {/* Asymmetric Bento Showcase: Game Modes & Maps */}
        <section
          id="modes"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 py-14 lg:py-20 transition-colors"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
                Inside the Application
              </div>
              <h2
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                style={{ textWrap: 'balance' }}
              >
                Three ways to move, mapped to your exact pace and company.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                Whether you want quiet solo distance tracking, international competition, or a
                private race converging from your neighbors’ homes, every mode runs on real maps.
              </p>
            </div>

            {/* Row 1: Wide Map Convergence (7) + Global Connect Road Athlete (5) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <article className="lg:col-span-7 flex flex-col justify-between bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/showcase_map_routes_1797519177936.jpg"
                  alt="Overhead architectural city street map with distinct orange and blue running paths converging on a central park pin"
                  fallbackTitle="Multi-Home Route Convergence Map"
                  aspectClass="aspect-[16/10]"
                />
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Mode 03</span>
                    <span aria-hidden="true">·</span>
                    <span>Invite-Only Privacy</span>
                    <span aria-hidden="true">·</span>
                    <span>AI Common Finish Line</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    01. Friends Room — Start from your own homes, finish together
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Create a locked neighborhood room with a secret passkey so strangers cannot
                    join. Each friend pins their home start address, sets the scheduled start time,
                    and lets AI select one balanced park, plaza, or landmark finish line with
                    individual Google Maps routes drawn for every person.
                  </p>
                </div>
              </article>

              <article className="lg:col-span-5 flex flex-col justify-between bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/showcase_road_athlete_1797519178664.jpg"
                  alt="Distance runner pacing along a scenic coastal road at dawn"
                  fallbackTitle="Global Connect Dawn Race"
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-6 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Mode 02</span>
                    <span aria-hidden="true">·</span>
                    <span>Worldwide Matchmaking</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    02. Global Connect — Race live across time zones
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Enter open matchmaking lobbies by sport and difficulty tier. Athletes running
                    or cycling in different cities race together in real time on a normalized
                    percentage leaderboard.
                  </p>
                </div>
              </article>
            </div>

            {/* Row 2: Solo Tracking & Saved History (5) + Friends Finish Photo (7) */}
            <div id="routing" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <article className="lg:col-span-5 flex flex-col justify-between bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>Mode 01 &amp; History</span>
                    <span aria-hidden="true">·</span>
                    <span>Live GPS Telemetry</span>
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    03. Solo Route Tracking &amp; Personal Logbook
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    Pick Casual, Tempo, or Endurance and PaceGrid draws a matching Google Maps loop
                    from your current GPS position—or search any landmark as your finish pin. Live
                    telemetry tracks distance covered, elapsed time, pace or speed, and saves your
                    completed sessions to your personal History.
                  </p>
                </div>

                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Casual</div>
                      <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        2 km / 5 km
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Tempo</div>
                      <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        5 km / 15 km
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500 dark:text-slate-400">Endurance</div>
                      <div className="font-mono-tabular font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                        10 km / 30 km
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignUp}
                    className="w-full py-2.5 px-4 bg-slate-900 dark:bg-orange-600 hover:bg-slate-800 dark:hover:bg-orange-700 text-white text-sm font-semibold rounded-xl transition-colors"
                  >
                    Create Account to Start Tracking
                  </button>
                </div>
              </article>

              <div className="lg:col-span-7 relative rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 min-h-[300px]">
                <ResilientImage
                  src="/src/assets/images/showcase_friends_finish_1797519180411.jpg"
                  alt="Four friends in running gear celebrating together at a sunlit neighborhood park plaza finish line"
                  fallbackTitle="Meet Friends at the Common Finish Line"
                  aspectClass="aspect-[4/3] lg:h-full"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6">
                  <div className="text-sm font-semibold text-white">
                    Synchronized start times, shared neighborhood finish line
                  </div>
                  <p className="text-xs text-slate-200 mt-1 max-w-lg">
                    Everyone leaves their own street at the countdown and meets in person at the
                    AI-selected landmark.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20">
          <div className="space-y-8">
            <div className="max-w-xl space-y-2">
              <div className="text-xs font-medium text-orange-600 dark:text-orange-400">
                Getting Started
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                From front page to starting line in under a minute.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 rounded-2xl overflow-hidden">
              <div className="p-6 space-y-2">
                <div className="text-xs font-mono-tabular font-bold text-orange-600 dark:text-orange-400">
                  01
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Sign up with Google or Email
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Create your athlete profile in one click with Google or register with email and
                  password to enter the PaceGrid app immediately.
                </p>
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs font-mono-tabular font-bold text-orange-600 dark:text-orange-400">
                  02
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Pick Run or Cycle &amp; Difficulty
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Select Casual, Tempo, or Endurance to allocate your route distance automatically,
                  then choose Solo, Global Connect, or Friends Room.
                </p>
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs font-mono-tabular font-bold text-orange-600 dark:text-orange-400">
                  03
                </div>
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Track Live &amp; Save Every Split
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Watch your live breadcrumb path and opponents move on Google Maps, finish at the
                  target line, and store your run in History.
                </p>
              </div>
            </div>

            {/* Final Conversion Callout */}
            <div className="bg-slate-900 dark:bg-slate-900 border border-slate-800 rounded-2xl p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white"
                  style={{ textWrap: 'balance' }}
                >
                  Ready to enter PaceGrid?
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Sign up or log in to unlock live solo GPS tracking, global multiplayer lobbies,
                  private friend rooms, and Light or Dark map themes.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onSignUp}
                  className="px-6 py-3 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-xl inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                >
                  Sign Up Free
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLogin}
                  className="px-5 py-3 text-sm font-semibold text-white bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl transition-colors whitespace-nowrap"
                >
                  Log In
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="font-display font-bold text-slate-900 dark:text-slate-100">
              PaceGrid
            </span>
            <span aria-hidden="true">·</span>
            <span>Real-world multiplayer running &amp; cycling</span>
          </div>

          <div className="flex items-center gap-5">
            <a href="#overview" className="hover:text-slate-900 dark:hover:text-slate-100">
              Overview
            </a>
            <a href="#modes" className="hover:text-slate-900 dark:hover:text-slate-100">
              Modes
            </a>
            <a href="#how-it-works" className="hover:text-slate-900 dark:hover:text-slate-100">
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  Light Mode
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Dark Mode
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
