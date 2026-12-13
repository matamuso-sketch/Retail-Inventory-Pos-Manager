import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  FileText,
  HelpCircle,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  PRIVACY_POLICY_META,
  PRIVACY_POLICY_SECTIONS,
  TERMS_OF_USE_META,
  TERMS_OF_USE_SECTIONS,
  USER_MANUAL_META,
  USER_MANUAL_SECTIONS,
} from '../../data/legalAndManualContent';
import { navigateToPublicPage, PublicPageRoute } from '../../utils/publicRoutes';
import { MusoPosMark } from '../branding/MusoPosLogo';

interface PublicLegalManualPagesProps {
  route: PublicPageRoute;
  initialSection?: string;
  onBack: () => void;
  isAuthenticated?: boolean;
}

export const PublicLegalManualPages: React.FC<PublicLegalManualPagesProps> = ({
  route,
  initialSection,
  onBack,
  isAuthenticated = false,
}) => {
  const [manualQuery, setManualQuery] = useState('');
  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    initialSection || USER_MANUAL_SECTIONS[0].id
  );
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    if (route === 'PRIVACY_POLICY') {
      document.title = PRIVACY_POLICY_META.title;
    } else if (route === 'USER_MANUAL') {
      document.title = USER_MANUAL_META.title;
    } else if (route === 'TERMS') {
      document.title = TERMS_OF_USE_META.title;
    }
    return () => {
      document.title = 'Muso Pos';
    };
  }, [route]);

  useEffect(() => {
    if (route !== 'USER_MANUAL') return;
    if (initialSection && USER_MANUAL_SECTIONS.some((s) => s.id === initialSection)) {
      setSelectedSectionId(initialSection);
      setManualQuery('');
      const timer = window.setTimeout(() => {
        const el = sectionRefs.current[initialSection];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
      return () => window.clearTimeout(timer);
    }
  }, [route, initialSection]);

  const filteredManualSections = useMemo(() => {
    const q = manualQuery.trim().toLowerCase();
    if (!q) return USER_MANUAL_SECTIONS;
    return USER_MANUAL_SECTIONS.filter((sec) => {
      if (sec.title.toLowerCase().includes(q)) return true;
      if (sec.summary && sec.summary.toLowerCase().includes(q)) return true;
      if (sec.keywords.some((k) => k.toLowerCase().includes(q))) return true;
      if ((sec.lines || []).some((line) => line.toLowerCase().includes(q))) return true;
      return (sec.steps || []).some(
        (st) =>
          st.title.toLowerCase().includes(q) ||
          st.body.toLowerCase().includes(q) ||
          (st.bullets || []).some((b) => b.toLowerCase().includes(q))
      );
    });
  }, [manualQuery]);

  const jumpToSection = (secId: string) => {
    setSelectedSectionId(secId);
    setManualQuery('');
    window.setTimeout(() => {
      const el = sectionRefs.current[secId];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 30);
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 bg-neutral-950/95 backdrop-blur-xs border-b border-neutral-800">
        <div className="max-w-4xl mx-auto px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[38px] px-3 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-100 rounded-xl text-[12px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isAuthenticated ? 'Back to App' : 'Back to Login'}</span>
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <MusoPosMark size={26} />
              <span className="text-[13px] font-extrabold text-white truncate">
                Muso POS
              </span>
            </div>
          </div>

          {/* Public Page Switcher */}
          <nav className="flex flex-wrap items-center gap-1 bg-neutral-900 p-1 rounded-xl border border-neutral-800 text-[11px] font-bold">
            <button
              type="button"
              onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                route === 'PRIVACY_POLICY'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigateToPublicPage('USER_MANUAL')}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                route === 'USER_MANUAL'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              User Manual
            </button>
            <button
              type="button"
              onClick={() => navigateToPublicPage('TERMS')}
              className={`px-2.5 py-1.5 rounded-lg cursor-pointer transition-colors ${
                route === 'TERMS'
                  ? 'bg-emerald-600 text-white'
                  : 'text-neutral-300 hover:text-white'
              }`}
            >
              Terms of Use
            </button>
          </nav>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-3 sm:px-5 py-5 space-y-4">
        {/* PRIVACY POLICY */}
        {route === 'PRIVACY_POLICY' && (
          <article className="space-y-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-[12px] font-bold uppercase tracking-wide">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{PRIVACY_POLICY_META.appName}</span>
              </div>
              <h1 className="text-[20px] sm:text-[24px] font-extrabold text-white leading-tight">
                {PRIVACY_POLICY_META.documentHeading}
              </h1>
              <p className="text-[12px] text-neutral-400">
                {PRIVACY_POLICY_META.lastUpdatedLabel}
              </p>
            </div>

            <div className="space-y-3">
              {PRIVACY_POLICY_SECTIONS.map((sec) => (
                <section
                  key={sec.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-2.5"
                >
                  <h2 className="text-[15px] font-bold text-white">{sec.heading}</h2>
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx} className="text-[13px] text-neutral-300 leading-relaxed">
                      {p}
                    </p>
                  ))}
                  {sec.bullets && (
                    <ul className="list-disc list-inside space-y-1.5 text-[13px] text-neutral-300 leading-relaxed pt-1">
                      {sec.bullets.map((b, idx) => (
                        <li key={idx}>{b}</li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          </article>
        )}

        {/* TERMS OF USE */}
        {route === 'TERMS' && (
          <article className="space-y-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-2">
              <div className="flex items-center gap-2 text-emerald-400 text-[12px] font-bold uppercase tracking-wide">
                <FileText className="w-4 h-4 shrink-0" />
                <span>Muso POS &amp; Stock Management</span>
              </div>
              <h1 className="text-[20px] sm:text-[24px] font-extrabold text-white leading-tight">
                {TERMS_OF_USE_META.documentHeading}
              </h1>
              <p className="text-[12px] text-neutral-400">
                {TERMS_OF_USE_META.lastUpdatedLabel}
              </p>
            </div>

            <div className="space-y-3">
              {TERMS_OF_USE_SECTIONS.map((sec) => (
                <section
                  key={sec.id}
                  className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-2.5"
                >
                  <h2 className="text-[15px] font-bold text-white">{sec.heading}</h2>
                  {sec.paragraphs.map((p, idx) => (
                    <p key={idx} className="text-[13px] text-neutral-300 leading-relaxed">
                      {p}
                    </p>
                  ))}
                </section>
              ))}
            </div>
          </article>
        )}

        {/* USER MANUAL */}
        {route === 'USER_MANUAL' && (
          <div className="space-y-4">
            <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex items-center gap-2 text-emerald-400 text-[12px] font-bold uppercase tracking-wide">
                <BookOpen className="w-4 h-4 shrink-0" />
                <span>Muso POS Help Guide</span>
              </div>
              <div>
                <h1 className="text-[20px] sm:text-[24px] font-extrabold text-white leading-tight">
                  {USER_MANUAL_META.documentHeading}
                </h1>
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Search User Manual (e.g. Bluetooth, discount, GRV, credit, PIN, contacts)..."
                  className="w-full min-h-[42px] bg-neutral-950 border border-neutral-700 rounded-xl pl-9 pr-9 text-[13px] text-white placeholder:text-neutral-500 focus:border-emerald-500 focus:outline-hidden"
                />
                {manualQuery && (
                  <button
                    type="button"
                    onClick={() => setManualQuery('')}
                    aria-label="Clear manual search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* 11 Section Jump Pills */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {USER_MANUAL_SECTIONS.map((sec) => {
                  const isActive = !manualQuery.trim() && selectedSectionId === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => jumpToSection(sec.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                        isActive
                          ? 'bg-emerald-600 border-emerald-500 text-white'
                          : 'bg-neutral-950 border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white'
                      }`}
                    >
                      {sec.title}
                    </button>
                  );
                })}
              </div>
            </div>

            {manualQuery.trim() && (
              <div className="text-[12px] text-neutral-400 px-1">
                Showing <strong className="text-white">{filteredManualSections.length}</strong> of{' '}
                {USER_MANUAL_SECTIONS.length} sections for &ldquo;{manualQuery.trim()}&rdquo;
              </div>
            )}

            {filteredManualSections.length === 0 ? (
              <div className="bg-neutral-900 border border-neutral-800 rounded-2xl p-6 text-center space-y-2">
                <p className="text-[13px] text-neutral-300 font-semibold">
                  No manual topics matched &ldquo;{manualQuery.trim()}&rdquo;.
                </p>
                <button
                  type="button"
                  onClick={() => setManualQuery('')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-[12px] font-bold cursor-pointer"
                >
                  Show All Sections
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {filteredManualSections.map((sec) => {
                  const isFocused = selectedSectionId === sec.id;
                  return (
                    <section
                      key={sec.id}
                      id={`manual-${sec.id}`}
                      ref={(el) => {
                        sectionRefs.current[sec.id] = el;
                      }}
                      className={`scroll-mt-20 bg-neutral-900 rounded-2xl p-4 sm:p-5 space-y-3 border transition-colors ${
                        isFocused ? 'border-emerald-600/80' : 'border-neutral-800'
                      }`}
                    >
                      <div className="border-b border-neutral-800 pb-2.5">
                        <h2 className="text-[16px] font-extrabold text-white">{sec.title}</h2>
                        {sec.summary && (
                          <p className="text-[12px] text-neutral-400 mt-0.5">{sec.summary}</p>
                        )}
                      </div>

                      {sec.lines && sec.lines.length > 0 && (
                        <div className="space-y-2">
                          {sec.lines.map((line, idx) => (
                            <p
                              key={idx}
                              className="text-[13px] text-neutral-200 leading-relaxed bg-neutral-950 border border-neutral-800 rounded-xl px-3.5 py-2.5"
                            >
                              {line}
                            </p>
                          ))}
                        </div>
                      )}

                      {sec.steps && sec.steps.length > 0 && (
                        <div className="space-y-2.5">
                          {sec.steps.map((st, idx) => (
                            <div
                              key={idx}
                              className="bg-neutral-950 border border-neutral-800 rounded-xl p-3 space-y-1"
                            >
                              <h3 className="text-[13px] font-bold text-emerald-300">{st.title}</h3>
                              <p className="text-[13px] text-neutral-300 leading-relaxed">{st.body}</p>
                              {st.bullets && (
                                <ul className="list-disc list-inside text-[12px] text-neutral-300 space-y-1 pt-1">
                                  {st.bullets.map((b, bIdx) => (
                                    <li key={bIdx}>{b}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

interface HelpManualButtonProps {
  sectionId: string;
  label?: string;
  className?: string;
}

export const HelpManualButton: React.FC<HelpManualButtonProps> = ({
  sectionId,
  label = 'Help',
  className = '',
}) => (
  <button
    type="button"
    onClick={() => navigateToPublicPage('USER_MANUAL', sectionId)}
    title={`Open User Manual: ${sectionId}`}
    className={`h-9 px-2.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 hover:text-white rounded-xl text-[12px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 ${className}`}
  >
    <HelpCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
    <span>? {label}</span>
  </button>
);
