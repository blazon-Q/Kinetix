import React, { useState } from 'react';
import { ArrowRight, MapPin, Moon, Sun } from 'lucide-react';
import type { ThemeMode } from '../types';
import { BadgeGlyph, KinetixMark } from './BadgeGlyph';
import { computeTrainerProgress } from '../utils/gameProgress';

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
        className={`${aspectClass} w-full bg-[#e9e7e0] dark:bg-[#252a2f] border-b-2 border-[#232629] dark:border-[#4b535c] flex flex-col items-center justify-center gap-2 p-6 text-center ${className}`}
      >
        <MapPin className="w-6 h-6 text-[#4f6f61] dark:text-[#8eb3a2]" />
        <span className="text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4]">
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
      className={`${aspectClass} w-full object-cover pixel-art ${className}`}
    />
  );
};

const PREVIEW_BADGES = computeTrainerProgress([]).badges.map((b) => ({
  ...b,
  unlocked: true,
}));

export const LandingHome: React.FC<LandingHomeProps> = ({
  theme,
  onThemeChange,
  onLogin,
  onSignUp,
}) => {
  return (
    <div className="min-h-screen flex flex-col bg-[#f3f2ed] dark:bg-[#14171a] text-[#232629] dark:text-[#ecebe4] transition-colors">
      {/* 3-Zone Top Bar */}
      <header className="bg-[#faf9f5]/95 dark:bg-[#1c2024]/95 backdrop-blur-sm border-b-2 border-[#232629] dark:border-[#4b535c] sticky top-0 z-40 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-[#232629] dark:text-[#ecebe4] font-display whitespace-nowrap shrink-0"
          >
            <KinetixMark size={26} />
            KINETIX
          </a>

          <nav className="hidden md:flex items-center gap-7 text-xs font-display text-[#555c63] dark:text-[#a2a9b0]">
            <a href="#overview" className="hover:text-[#232629] dark:hover:text-[#ecebe4] transition-colors whitespace-nowrap shrink-0">
              Overview
            </a>
            <a href="#modes" className="hover:text-[#232629] dark:hover:text-[#ecebe4] transition-colors whitespace-nowrap shrink-0">
              Modes
            </a>
            <a href="#badges" className="hover:text-[#232629] dark:hover:text-[#ecebe4] transition-colors whitespace-nowrap shrink-0">
              Badges
            </a>
            <a href="#how-it-works" className="hover:text-[#232629] dark:hover:text-[#ecebe4] transition-colors whitespace-nowrap shrink-0">
              Guide
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={onLogin}
              className="kx-btn px-4 py-2 text-xs font-display font-bold text-[#faf9f5] bg-[#232629] hover:bg-[#383d42] dark:bg-[#4f6f61] dark:hover:bg-[#5e8272] border-[#232629] dark:border-[#7ea392] whitespace-nowrap shrink-0"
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
          className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-12 lg:pt-12 lg:pb-16"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div className="flex items-center gap-2 text-xs font-display text-[#4f6f61] dark:text-[#8eb3a2]">
                  <span>▸ Pixel Adventure</span>
                  <span aria-hidden="true">·</span>
                  <span>Real Maps &amp; XP</span>
                </div>

                <h1
                  className="font-display font-bold text-[#232629] dark:text-[#ecebe4] leading-[1.12]"
                  style={{
                    fontSize: 'clamp(1.85rem, 3.3vw, 2.85rem)',
                    textWrap: 'balance',
                  }}
                >
                  Explore your city. Level up every mile.
                </h1>

                <p className="text-base text-[#4e555b] dark:text-[#b2b9c0] leading-relaxed max-w-xl">
                  Kinetix turns your neighborhood streets into a calm pixel-style route map. Clear
                  Solo Routes to earn XP and badges, match online players worldwide in Link Arena,
                  or open a private Squad Room where AI chooses one shared finish beacon.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={onSignUp}
                    className="kx-btn px-6 py-3 text-xs font-display font-bold text-[#faf9f5] bg-[#4f6f61] hover:bg-[#3f5a4e] border-[#232629] dark:border-[#8eb3a2] inline-flex items-center gap-2 whitespace-nowrap shrink-0"
                  >
                    ▸ Start Journey
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={onLogin}
                    className="kx-btn px-5 py-3 text-xs font-display font-bold text-[#232629] dark:text-[#ecebe4] bg-[#faf9f5] dark:bg-[#1c2024] hover:bg-[#e9e7e0] dark:hover:bg-[#252a2f] border-[#232629] dark:border-[#4b535c] whitespace-nowrap shrink-0"
                  >
                    Log In
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#5c636a] dark:text-[#98a0a8]">
                  <span>Google &amp; Email Sign-Up</span>
                  <span aria-hidden="true">·</span>
                  <span>8 Pixel Badges</span>
                  <span aria-hidden="true">·</span>
                  <span>Light &amp; Dark Modes</span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 relative overflow-hidden kx-card border-[#232629] dark:border-[#4b535c] bg-[#e9e7e0] dark:bg-[#1c2024] min-h-[310px]">
              <ResilientImage
                src="/src/assets/images/kinetix_px_hero_1797690784351.jpg"
                alt="Pixel art lakeside park running path with a runner and cyclist passing a stone bridge"
                fallbackTitle="Kinetix Lakeside Pixel Route"
                aspectClass="aspect-[16/9] lg:h-full"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-[#1c2024]/88 border-t-2 border-[#232629] px-5 py-3.5">
                <p className="text-xs font-display text-[#faf9f5]">
                  Real streets mapped as your route world — on foot or bike.
                </p>
                <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-[#c8cdd2] mt-1">
                  <span>Casual 2–5 km</span>
                  <span aria-hidden="true">·</span>
                  <span>Tempo 5–15 km</span>
                  <span aria-hidden="true">·</span>
                  <span>Endurance 10–30 km</span>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Stat Strip */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#232629]/20 dark:divide-[#4b535c] kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] overflow-hidden">
            <div className="p-5 space-y-1">
              <div className="text-2xl font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                03
              </div>
              <div className="text-xs font-bold text-[#232629] dark:text-[#ecebe4]">
                Game Modes
              </div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">
                Solo Route, Link Arena, Squad Room
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                08
              </div>
              <div className="text-xs font-bold text-[#232629] dark:text-[#ecebe4]">
                Pixel Badges
              </div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">
                Fill your case by logging miles
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                2–30
              </div>
              <div className="text-xs font-bold text-[#232629] dark:text-[#ecebe4]">
                Kilometer Tiers
              </div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">
                Scaled for runners and cyclists
              </div>
            </div>
            <div className="p-5 space-y-1">
              <div className="text-2xl font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                12
              </div>
              <div className="text-xs font-bold text-[#232629] dark:text-[#ecebe4]">
                Players / Room
              </div>
              <div className="text-xs text-[#5c636a] dark:text-[#98a0a8]">
                Real-time progress sync
              </div>
            </div>
          </div>
        </section>

        {/* Pixel Art Modes Showcase */}
        <section
          id="modes"
          className="border-t-2 border-[#232629]/15 dark:border-[#2e353b] bg-[#ebeae2]/65 dark:bg-[#181c20] py-14 lg:py-20 transition-colors"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-display text-[#4f6f61] dark:text-[#8eb3a2]">
                ▸ Choose Your Path
              </div>
              <h2
                className="font-display text-xl sm:text-2xl font-bold text-[#232629] dark:text-[#ecebe4]"
                style={{ textWrap: 'balance' }}
              >
                Three ways to play across your real neighborhood map.
              </h2>
              <p className="text-sm sm:text-base text-[#4e555b] dark:text-[#a2a9b0] leading-relaxed">
                Train alone for XP, enter live global races in Link Arena, or start a private
                passkey-locked Squad Room where friends meet at one AI finish flag.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <article className="lg:col-span-7 flex flex-col justify-between kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/kinetix_px_map_1797690784807.jpg"
                  alt="Top-down pixel art town map with dashed routes converging on a central plaza flag"
                  fallbackTitle="Squad Room Convergence Map"
                  aspectClass="aspect-[4/3] sm:aspect-[16/10]"
                />
                <div className="p-6 space-y-2.5 border-t-2 border-[#232629] dark:border-[#4b535c]">
                  <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#5c636a] dark:text-[#98a0a8]">
                    <span>Squad Room</span>
                    <span aria-hidden="true">·</span>
                    <span>Passkey Locked</span>
                    <span aria-hidden="true">·</span>
                    <span>AI Finish Beacon</span>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#232629] dark:text-[#ecebe4]">
                    01. Squad Room — Converge from home
                  </h3>
                  <p className="text-sm text-[#4e555b] dark:text-[#b2b9c0] leading-relaxed">
                    Create a private room locked with a secret passkey so strangers cannot enter.
                    Every friend sets their home start point and AI selects one fair central park or
                    plaza finish flag with routes plotted for everyone.
                  </p>
                </div>
              </article>

              <article className="lg:col-span-5 flex flex-col justify-between kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] overflow-hidden">
                <ResilientImage
                  src="/src/assets/images/kinetix_px_solo_clean_1797690803104.jpg"
                  alt="Pixel art runner crossing a stone arch bridge over a misty forest stream"
                  fallbackTitle="Solo Route Trail"
                  aspectClass="aspect-[4/3]"
                />
                <div className="p-6 space-y-2.5 border-t-2 border-[#232629] dark:border-[#4b535c]">
                  <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#5c636a] dark:text-[#98a0a8]">
                    <span>Solo Route</span>
                    <span aria-hidden="true">·</span>
                    <span>XP &amp; Pace Meter</span>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#232629] dark:text-[#ecebe4]">
                    02. Solo Route — Own pace
                  </h3>
                  <p className="text-sm text-[#4e555b] dark:text-[#b2b9c0] leading-relaxed">
                    Choose Casual, Tempo, or Endurance and Kinetix maps a real-world target from
                    your GPS pin. Finish the route to earn XP and build your rank.
                  </p>
                </div>
              </article>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <article className="lg:col-span-5 flex flex-col justify-between kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-6 space-y-6">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-mono-tabular text-[#5c636a] dark:text-[#98a0a8]">
                    <span>Link Arena</span>
                    <span aria-hidden="true">·</span>
                    <span>Online Matchmaking</span>
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-[#232629] dark:text-[#ecebe4]">
                    03. Link Arena — Race online
                  </h3>
                  <p className="text-sm text-[#4e555b] dark:text-[#b2b9c0] leading-relaxed">
                    Match with runners and cyclists online across different cities by sport and
                    tier. Watch live progress bars head-to-head and earn bonus XP for placing #1.
                  </p>
                </div>

                <div className="pt-4 border-t-2 border-[#232629]/15 dark:border-[#4b535c] space-y-4">
                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-[#5c636a] dark:text-[#98a0a8] font-medium">Casual</div>
                      <div className="font-mono-tabular font-bold text-[#232629] dark:text-[#ecebe4] mt-0.5">
                        2 / 5 km
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5c636a] dark:text-[#98a0a8] font-medium">Tempo</div>
                      <div className="font-mono-tabular font-bold text-[#232629] dark:text-[#ecebe4] mt-0.5">
                        5 / 15 km
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5c636a] dark:text-[#98a0a8] font-medium">Endurance</div>
                      <div className="font-mono-tabular font-bold text-[#232629] dark:text-[#ecebe4] mt-0.5">
                        10 / 30 km
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignUp}
                    className="kx-btn w-full py-2.5 px-4 bg-[#232629] hover:bg-[#383d42] dark:bg-[#4f6f61] dark:hover:bg-[#5e8272] border-[#232629] dark:border-[#8eb3a2] text-[#faf9f5] text-xs font-display font-bold"
                  >
                    Create Account
                  </button>
                </div>
              </article>

              <div className="lg:col-span-7 relative overflow-hidden kx-card border-[#232629] dark:border-[#4b535c] min-h-[300px]">
                <ResilientImage
                  src="/src/assets/images/kinetix_px_squad_1797690784659.jpg"
                  alt="Three pixel art athletes meeting beside a stone park pavilion and flag marker"
                  fallbackTitle="Meet Friends at the Finish Flag"
                  aspectClass="aspect-[4/3] lg:h-full"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-[#1c2024]/88 border-t-2 border-[#232629] px-5 py-4">
                  <div className="text-xs font-display text-[#faf9f5]">
                    Start at the countdown, meet at the flag
                  </div>
                  <p className="text-xs text-[#c8cdd2] mt-1 max-w-lg">
                    Everyone departs their own front door and converges on one shared neighborhood
                    landmark.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pixel Badge Case Preview */}
        <section id="badges" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 lg:pt-20">
          <div className="kx-card bg-[#faf9f5] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-6 sm:p-8 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5 max-w-xl">
                <div className="text-xs font-display text-[#4f6f61] dark:text-[#8eb3a2]">
                  ▸ Badge Case
                </div>
                <h2 className="font-display text-xl sm:text-2xl font-bold text-[#232629] dark:text-[#ecebe4]">
                  Collect all 8 pixel route badges.
                </h2>
              </div>
              <span className="text-xs font-mono-tabular font-bold text-[#5c636a] dark:text-[#98a0a8]">
                Lv. 1 → 99 · Real GPS Distance XP
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
              {PREVIEW_BADGES.map((badge) => (
                <div
                  key={badge.id}
                  className="border-2 border-[#232629]/25 dark:border-[#4b535c] bg-[#f3f2ed] dark:bg-[#252a2f] p-3 flex flex-col items-center text-center gap-2 rounded-[2px]"
                >
                  <BadgeGlyph badge={badge} size={38} />
                  <div className="text-[11px] font-display font-bold text-[#232629] dark:text-[#ecebe4]">
                    {badge.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How to Play */}
        <section id="how-it-works" className="max-w-7xl mx-auto px-4 sm:px-6 py-14 lg:py-20">
          <div className="space-y-8">
            <div className="max-w-xl space-y-2">
              <div className="text-xs font-display text-[#4f6f61] dark:text-[#8eb3a2]">
                ▸ Quick Start
              </div>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-[#232629] dark:text-[#ecebe4]">
                From title screen to starting line.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#232629]/20 dark:divide-[#4b535c] kx-card border-[#232629] dark:border-[#4b535c] bg-[#faf9f5] dark:bg-[#1c2024] overflow-hidden">
              <div className="p-6 space-y-2">
                <div className="text-xs font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                  01
                </div>
                <h3 className="font-display text-sm font-bold text-[#232629] dark:text-[#ecebe4]">
                  Build your profile
                </h3>
                <p className="text-sm text-[#4e555b] dark:text-[#a2a9b0] leading-relaxed">
                  Sign in with Google or Email &amp; Password to unlock the live map, XP bar, and
                  8-slot badge case.
                </p>
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                  02
                </div>
                <h3 className="font-display text-sm font-bold text-[#232629] dark:text-[#ecebe4]">
                  Pick mode &amp; tier
                </h3>
                <p className="text-sm text-[#4e555b] dark:text-[#a2a9b0] leading-relaxed">
                  Choose Run or Cycle and set Casual, Tempo, or Endurance across Solo Route, Link
                  Arena, or Squad Room.
                </p>
              </div>
              <div className="p-6 space-y-2">
                <div className="text-xs font-display font-bold text-[#4f6f61] dark:text-[#8eb3a2]">
                  03
                </div>
                <h3 className="font-display text-sm font-bold text-[#232629] dark:text-[#ecebe4]">
                  Clear &amp; rank up
                </h3>
                <p className="text-sm text-[#4e555b] dark:text-[#a2a9b0] leading-relaxed">
                  Track your live line on the map, finish routes for XP, and climb from Rookie
                  Runner to Grand Champion.
                </p>
              </div>
            </div>

            {/* Final CTA */}
            <div className="kx-card bg-[#232629] dark:bg-[#1c2024] border-[#232629] dark:border-[#4b535c] p-8 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h2
                  className="font-display text-xl sm:text-2xl font-bold text-[#faf9f5]"
                  style={{ textWrap: 'balance' }}
                >
                  Ready to press start on Kinetix?
                </h2>
                <p className="text-sm text-[#c4c9ce] leading-relaxed">
                  Sign up or log in to enter the map, earn XP on real neighborhood streets, and run
                  with players near or far.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onSignUp}
                  className="kx-btn px-6 py-3 text-xs font-display font-bold text-[#232629] bg-[#f3f2ed] hover:bg-white border-[#0e1012] inline-flex items-center gap-2 whitespace-nowrap"
                >
                  ▸ Start Journey
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onLogin}
                  className="kx-btn px-5 py-3 text-xs font-display font-bold text-[#faf9f5] bg-[#4f6f61] hover:bg-[#5e8272] border-[#0e1012] whitespace-nowrap"
                >
                  Log In
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t-2 border-[#232629]/15 dark:border-[#2e353b] bg-[#faf9f5] dark:bg-[#1c2024] transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#5c636a] dark:text-[#98a0a8]">
          <div className="flex items-center gap-2.5">
            <KinetixMark size={20} />
            <span className="font-display font-bold text-[#232629] dark:text-[#ecebe4]">
              KINETIX
            </span>
            <span aria-hidden="true">·</span>
            <span>Real-world run &amp; cycle adventure</span>
          </div>

          <div className="flex items-center gap-5">
            <a href="#overview" className="hover:text-[#232629] dark:hover:text-[#ecebe4]">
              Overview
            </a>
            <a href="#modes" className="hover:text-[#232629] dark:hover:text-[#ecebe4]">
              Modes
            </a>
            <a href="#badges" className="hover:text-[#232629] dark:hover:text-[#ecebe4]">
              Badges
            </a>
            <button
              type="button"
              onClick={() => onThemeChange(theme === 'dark' ? 'light' : 'dark')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border-2 border-[#232629]/25 dark:border-[#4b535c] text-[#232629] dark:text-[#ecebe4] hover:bg-[#e9e7e0] dark:hover:bg-[#252a2f] font-display text-[11px] font-bold rounded-[2px] transition-colors whitespace-nowrap"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="w-3.5 h-3.5" />
                  Light
                </>
              ) : (
                <>
                  <Moon className="w-3.5 h-3.5" />
                  Dark
                </>
              )}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
