import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  MapPin,
  Menu,
  MessageCircle,
  PackageCheck,
  Plus,
  Send,
  Smartphone,
  Trash2,
  Wallet,
  WifiOff,
  X,
} from 'lucide-react';
import { BillingCycle, PLAN_CATALOG } from '../../types/retail';
import { usePWAInstall } from '../../utils/usePWAInstall';
import { MusoPosMark } from '../branding/MusoPosLogo';
import { navigateToPublicPage } from '../../utils/publicRoutes';

type AuthEntryTab = 'NEW_SHOP' | 'JOIN_SHOP' | 'PIN_LOGIN';

interface LandingPageProps {
  onLaunchApp: (initialTab?: AuthEntryTab) => void;
  hasExistingShop?: boolean;
}

interface DemoPosItem {
  id: string;
  name: string;
  priceUsd: number;
}

const WHATSAPP_NUMBER = '263719109755';
const WHATSAPP_DISPLAY = '+263 71 910 9755';
const SUPPORT_EMAIL = 'matamuso@gmail.com';
const ZIG_RATE = 27.5;

const DEMO_POS_CATALOG: DemoPosItem[] = [
  { id: 'oil', name: 'Cooking Oil 2L', priceUsd: 3.5 },
  { id: 'mazoe', name: 'Mazoe Orange 2L', priceUsd: 3.0 },
  { id: 'mealie', name: 'Roller Meal 10kg', priceUsd: 6.5 },
  { id: 'braids', name: 'Salon Braiding', priceUsd: 10.0 },
];

function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

const FEATURES = [
  {
    icon: WifiOff,
    title: 'Sell Offline',
    description: 'No data needed, works during load-shedding.',
  },
  {
    icon: Wallet,
    title: 'EcoCash & Cash & Card',
    description: 'Accept all payments in USD or ZiG on one screen.',
  },
  {
    icon: PackageCheck,
    title: 'Stock Tracking',
    description: 'Know what is finished before shelves go empty.',
  },
  {
    icon: MessageCircle,
    title: 'WhatsApp Receipts',
    description: 'Send receipt to customer instantly without paper.',
  },
  {
    icon: BarChart3,
    title: 'Daily Sales Report',
    description: 'See how much you made today in one tap.',
  },
  {
    icon: Smartphone,
    title: 'Works on Any Android Phone',
    description: 'No extra machine or expensive cash register needed.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onLaunchApp,
  hasExistingShop = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  // Interactive Phone Mockup POS State
  const [demoCart, setDemoCart] = useState<Record<string, number>>({
    oil: 1,
    mazoe: 1,
  });
  const [demoMethod, setDemoMethod] = useState<'EcoCash' | 'Cash'>('EcoCash');
  const [demoSaleDone, setDemoSaleDone] = useState(false);

  // Optional Paid Plans visibility / billing cycle
  const [showAllPlans, setShowAllPlans] = useState(false);
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSent, setContactSent] = useState(false);

  const demoTotalUsd = DEMO_POS_CATALOG.reduce(
    (sum, item) => sum + item.priceUsd * (demoCart[item.id] || 0),
    0
  );
  const demoItemCount = Object.values(demoCart).reduce((sum, qty) => sum + qty, 0);

  const addDemoItem = (id: string) => {
    setDemoSaleDone(false);
    setDemoCart((prev) => ({
      ...prev,
      [id]: (prev[id] || 0) + 1,
    }));
  };

  const clearDemoCart = () => {
    setDemoSaleDone(false);
    setDemoCart({});
  };

  const completeDemoSale = () => {
    if (demoItemCount === 0) return;
    setDemoSaleDone(true);
  };

  const handleDownloadClick = async () => {
    setDownloadStatus(null);

    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setDownloadStatus('Muso Pos installed on your phone. Open it from your home screen!');
        return;
      }
    }

    setShowDownloadModal(true);
  };

  const handleCopyInstallUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);

    if (!contactName.trim()) {
      setContactError('Please enter your name or shop name.');
      return;
    }
    if (contactPhone.trim().replace(/\D/g, '').length < 9) {
      setContactError('Please enter a valid Zimbabwe phone number (e.g. 0772 123 456).');
      return;
    }

    setContactSent(true);
  };

  const whatsappDirectUrl = buildWhatsAppUrl(
    'Hello Muso Pos, I want to start using Muso Pos for my shop in Zimbabwe.'
  );
  const whatsappApkUrl = buildWhatsAppUrl(
    'Hello Muso Pos, please send me the Muso Pos Android APK download link.'
  );
  const whatsappShareLinkUrl = buildWhatsAppUrl(
    `Install Muso Pos on Android here: ${typeof window !== 'undefined' ? window.location.origin : ''}`
  );
  const whatsappContactUrl = buildWhatsAppUrl(
    `Hello Muso Pos, my name is ${contactName.trim() || 'Shop Owner'} (${contactPhone.trim() || 'no phone'}). ${contactMessage.trim() || 'Please help me set up Muso Pos.'}`
  );

  return (
    <div className="min-h-screen bg-[#000000] text-white flex flex-col">
      {/* 1. TOP NAVBAR: Logo left, 4 links center, Download App button right */}
      <header className="sticky top-0 z-40 bg-[#000000]/95 backdrop-blur-md border-b border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Logo "Muso Pos" */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00C853] rounded-md"
          >
            <MusoPosMark size={32} />
            <span>Muso Pos</span>
          </a>

          {/* Zone 2: Nav Links */}
          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-neutral-300"
          >
            <a
              href="#features"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#pricing"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#contact"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          {/* Zone 3: Download App CTA + Mobile Menu Toggle */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownloadClick}
              className="hidden md:inline-flex items-center justify-center min-h-[42px] px-4 py-2 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black text-sm font-extrabold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C853]"
            >
              Download App
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-xl border border-neutral-800 bg-neutral-900 text-white cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-neutral-800 bg-[#0a0a0a] px-4 py-4 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                How It Works
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Pricing
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Contact
              </a>
            </div>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                handleDownloadClick();
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black text-sm font-extrabold cursor-pointer"
            >
              Download App
            </button>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* 2. HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Hero Left: Headline, Subtext, 2 Buttons */}
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs sm:text-sm font-semibold text-[#00C853] tracking-wide">
                Mungate Village Domboshava <span aria-hidden="true">·</span> Tuckshops, Salons &amp; Vendors
              </p>

              <h1
                className="font-extrabold text-white tracking-tight leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.25rem, 4.3vw, 3.75rem)',
                  textWrap: 'balance',
                }}
              >
                Muso Pos - Sell Faster, Even Without Network
              </h1>

              <p className="text-base sm:text-lg text-neutral-300 leading-relaxed max-w-xl">
                Made for tuckshops, salons &amp; vendors in Harare. Works offline. EcoCash
                ready. No expensive till needed.
              </p>

              {/* 2 Hero Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={handleDownloadClick}
                  className="min-h-[54px] px-7 py-3.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C853]"
                >
                  <Download className="w-5 h-5" />
                  <span>Download Muso Pos App</span>
                </button>

                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[54px] px-7 py-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C853]"
                >
                  <MessageCircle className="w-5 h-5 text-[#00C853]" />
                  <span>WhatsApp Us</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-neutral-400 pt-1">
                <span>Works offline on Android</span>
                <span aria-hidden="true">·</span>
                <span>Free to start</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => onLaunchApp(hasExistingShop ? 'PIN_LOGIN' : 'NEW_SHOP')}
                  className="text-[#00C853] hover:underline underline-offset-4 font-semibold cursor-pointer"
                >
                  {hasExistingShop ? 'Open POS Login' : 'Open Web POS Now'}
                </button>
              </div>

              {downloadStatus && (
                <div className="max-w-lg rounded-xl bg-emerald-950/60 border border-[#00C853]/50 px-4 py-3 text-sm text-emerald-200 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00C853] shrink-0" />
                  <span>{downloadStatus}</span>
                </div>
              )}
            </div>

            {/* Hero Right: Interactive Phone Mockup with Live POS Screen */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div
                aria-label="Interactive Muso Pos phone screen preview"
                className="w-full max-w-[330px] rounded-[2.25rem] bg-[#0f0f0f] border-2 border-neutral-800 p-3 shadow-2xl"
              >
                {/* Phone Top Speaker */}
                <div className="w-16 h-1.5 bg-neutral-800 rounded-full mx-auto mb-2.5" />

                {/* Phone Screen */}
                <div className="rounded-[1.6rem] bg-[#080808] border border-neutral-800 overflow-hidden">
                  {/* POS Screen Top Bar */}
                  <div className="px-4 py-3 bg-[#111111] border-b border-neutral-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MusoPosMark size={24} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          Tadiwa Tuckshop
                        </div>
                        <div className="text-[11px] text-[#00C853] font-medium truncate">
                          Offline Till Ready
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-neutral-400">
                      USD / ZiG
                    </span>
                  </div>

                  {/* Quick Tap Products */}
                  <div className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between text-[11px] text-neutral-400">
                      <span>Tap item to ring up</span>
                      {demoItemCount > 0 && (
                        <button
                          type="button"
                          onClick={clearDemoCart}
                          className="inline-flex items-center gap-1 text-neutral-400 hover:text-white cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {DEMO_POS_CATALOG.map((item) => {
                        const qty = demoCart[item.id] || 0;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => addDemoItem(item.id)}
                            className={`text-left p-2.5 rounded-xl border transition-colors cursor-pointer ${
                              qty > 0
                                ? 'bg-[#0b1f13] border-[#00C853]/70'
                                : 'bg-[#121212] border-neutral-800 hover:border-neutral-700'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-1">
                              <span className="text-xs font-bold text-white leading-snug">
                                {item.name}
                              </span>
                              <Plus className="w-3.5 h-3.5 text-[#00C853] shrink-0" />
                            </div>
                            <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums">
                              <span className="text-[#00C853] font-bold">
                                ${item.priceUsd.toFixed(2)}
                              </span>
                              {qty > 0 && (
                                <span className="text-white font-bold">×{qty}</span>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* Payment Method Selector */}
                    <div className="grid grid-cols-2 gap-1.5 bg-[#121212] p-1 rounded-xl border border-neutral-800">
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMethod('EcoCash');
                          setDemoSaleDone(false);
                        }}
                        className={`min-h-[34px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          demoMethod === 'EcoCash'
                            ? 'bg-[#00C853] text-black'
                            : 'text-neutral-300 hover:text-white'
                        }`}
                      >
                        EcoCash
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDemoMethod('Cash');
                          setDemoSaleDone(false);
                        }}
                        className={`min-h-[34px] rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          demoMethod === 'Cash'
                            ? 'bg-[#00C853] text-black'
                            : 'text-neutral-300 hover:text-white'
                        }`}
                      >
                        USD Cash
                      </button>
                    </div>

                    {/* Cart Total & Charge Button */}
                    <div className="bg-[#121212] border border-neutral-800 rounded-xl p-3 space-y-2.5">
                      <div className="flex items-baseline justify-between">
                        <span className="text-xs text-neutral-400">
                          Total ({demoItemCount} {demoItemCount === 1 ? 'item' : 'items'})
                        </span>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-lg font-extrabold text-white">
                            ${demoTotalUsd.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-neutral-400">
                            ZiG {(demoTotalUsd * ZIG_RATE).toFixed(2)}
                          </div>
                        </div>
                      </div>

                      {!demoSaleDone ? (
                        <button
                          type="button"
                          onClick={completeDemoSale}
                          disabled={demoItemCount === 0}
                          className="w-full min-h-[42px] rounded-xl bg-[#00C853] hover:bg-[#00E676] disabled:opacity-40 text-black font-extrabold text-xs cursor-pointer transition-colors"
                        >
                          {demoItemCount === 0
                            ? 'Tap an item above'
                            : `Complete ${demoMethod} Sale · $${demoTotalUsd.toFixed(2)}`}
                        </button>
                      ) : (
                        <div className="rounded-xl bg-[#0b1f13] border border-[#00C853]/50 p-2.5 text-center space-y-1">
                          <div className="text-xs font-bold text-[#00C853] flex items-center justify-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Saved Offline · {demoMethod} Paid</span>
                          </div>
                          <div className="text-[11px] text-neutral-300">
                            Ready to send WhatsApp receipt
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. FEATURES SECTION - 6 cards with icons */}
        <section
          id="features"
          className="border-t border-neutral-800 bg-[#080808] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                Features
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Built for how shops actually sell in Zimbabwe
              </h2>
              <p className="text-sm sm:text-base text-neutral-400 leading-relaxed">
                Simple, fast tools for tuckshops, salons, and market vendors — no training
                needed.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <article
                    key={feature.title}
                    className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 space-y-4"
                  >
                    <div className="w-11 h-11 rounded-xl bg-[#00C853]/15 border border-[#00C853]/30 flex items-center justify-center">
                      <Icon className="w-5 h-5 text-[#00C853]" />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-lg font-bold text-white">{feature.title}</h3>
                      <p className="text-sm text-neutral-300 leading-relaxed">
                        {feature.description}
                      </p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. HOW IT WORKS - 3 steps */}
        <section id="how-it-works" className="border-t border-neutral-800 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                How It Works
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Start selling in 3 easy steps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-3">
                <div className="font-mono text-sm font-bold text-[#00C853]">Step 1</div>
                <h3 className="text-xl font-bold text-white">Download App</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Install Muso Pos on any Android phone in seconds. Create your shop name
                  and 4-digit PIN.
                </p>
              </div>

              <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-3">
                <div className="font-mono text-sm font-bold text-[#00C853]">Step 2</div>
                <h3 className="text-xl font-bold text-white">Add Your Products</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Type your groceries, salon services, or stock items with USD or ZiG
                  prices.
                </p>
              </div>

              <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-3">
                <div className="font-mono text-sm font-bold text-[#00C853]">Step 3</div>
                <h3 className="text-xl font-bold text-white">Sell &amp; Share Receipt</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Accept Cash, EcoCash, or Card even offline, then send a WhatsApp receipt
                  to your customer.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* 5. PRICING SECTION */}
        <section
          id="pricing"
          className="border-t border-neutral-800 bg-[#080808] py-16 sm:py-20"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="text-center space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                Pricing
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Simple pricing for growing shops
              </h2>
            </div>

            {/* Primary Card: Free To Start */}
            <div className="bg-[#111111] border-2 border-[#00C853] rounded-3xl p-7 sm:p-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-3 max-w-xl">
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-extrabold font-mono tabular-nums text-[#00C853]">
                    $0
                  </span>
                  <h3 className="text-2xl font-extrabold text-white">Free To Start</h3>
                </div>
                <p className="text-base text-neutral-200 leading-relaxed">
                  Try Muso Pos free. No monthly fee to start.
                </p>
                <p className="text-xs sm:text-sm text-neutral-400">
                  Full 30-day shop trial included <span aria-hidden="true">·</span> No bank
                  card needed <span aria-hidden="true">·</span> Your shop data stays safe
                </p>
              </div>

              <div className="flex flex-col gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onLaunchApp('NEW_SHOP')}
                  className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <span>Start Free Now</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllPlans((v) => !v)}
                  className="min-h-[38px] text-xs font-semibold text-neutral-300 hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  {showAllPlans
                    ? 'Hide upgrade plans'
                    : 'See optional upgrade plans ($5 – $20/mo)'}
                </button>
              </div>
            </div>

            {/* Expandable Paid Upgrade Tiers (aligned with app PaywallModal) */}
            {showAllPlans && (
              <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between flex-wrap gap-3">
                  <span className="text-sm text-neutral-300 font-semibold">
                    Optional plans after your 30-day free trial:
                  </span>
                  <div className="inline-grid grid-cols-2 gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setBillingCycle('MONTHLY')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        billingCycle === 'MONTHLY'
                          ? 'bg-[#00C853] text-black'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      Monthly
                    </button>
                    <button
                      type="button"
                      onClick={() => setBillingCycle('YEARLY')}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        billingCycle === 'YEARLY'
                          ? 'bg-[#00C853] text-black'
                          : 'text-neutral-300 hover:text-white'
                      }`}
                    >
                      Yearly (Save 2 Months)
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {PLAN_CATALOG.map((plan) => {
                    const price =
                      billingCycle === 'MONTHLY'
                        ? plan.priceMonthlyUsd
                        : plan.priceYearlyUsd;
                    const period = billingCycle === 'MONTHLY' ? '/month' : '/year';

                    return (
                      <div
                        key={plan.tier}
                        className="bg-[#111111] border border-neutral-800 rounded-2xl p-5 flex flex-col justify-between space-y-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-baseline justify-between">
                            <h4 className="text-sm font-extrabold text-white">
                              {plan.name.charAt(0) + plan.name.slice(1).toLowerCase()}
                            </h4>
                            <span className="text-xl font-extrabold font-mono tabular-nums text-[#00C853]">
                              ${price}
                              <span className="text-xs text-neutral-400 font-sans font-normal">
                                {period}
                              </span>
                            </span>
                          </div>
                          <ul className="space-y-2 text-xs text-neutral-300">
                            {plan.features.map((feat) => (
                              <li key={feat} className="flex items-start gap-2">
                                <Check className="w-3.5 h-3.5 text-[#00C853] shrink-0 mt-0.5" />
                                <span>{feat}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <button
                          type="button"
                          onClick={() => onLaunchApp('NEW_SHOP')}
                          className="w-full min-h-[40px] rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Try Free for 30 Days
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 6. DOWNLOAD SECTION */}
        <section id="download" className="border-t border-neutral-800 py-16 sm:py-24">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
            <div className="inline-flex justify-center">
              <MusoPosMark size={64} />
            </div>

            <h2
              className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Get Muso Pos Today
            </h2>

            <p className="text-base sm:text-lg text-neutral-300 max-w-xl mx-auto leading-relaxed">
              Start selling faster at your tuckshop, salon, or market stall — even when the
              network is down.
            </p>

            <div className="pt-2 flex flex-col items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadClick}
                className="w-full sm:w-auto min-w-[290px] min-h-[62px] px-10 py-4 rounded-2xl bg-[#00C853] hover:bg-[#00E676] active:scale-[0.99] text-black font-extrabold text-lg inline-flex items-center justify-center gap-3 transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00C853]"
              >
                <Download className="w-6 h-6" />
                <span>
                  {isInstalled ? 'Open Installed Muso Pos' : 'Download Muso Pos App'}
                </span>
              </button>

              <p className="text-xs sm:text-sm text-neutral-400">
                Works on Android. Size small, fast install.
              </p>
            </div>
          </div>
        </section>

        {/* 7. CONTACT & FOOTER */}
        <section
          id="contact"
          className="border-t border-neutral-800 bg-[#080808] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-5 space-y-5">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                Contact
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Mungate Village, Domboshava, Zimbabwe
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                Need help installing Muso Pos or adding your shop items? Message us on
                WhatsApp and we will help you get started.
              </p>

              <div className="space-y-3 text-sm text-neutral-300 pt-1">
                <div className="flex items-center gap-2.5">
                  <MapPin className="w-4 h-4 text-[#00C853] shrink-0" />
                  <span>Mungate Village, Domboshava, Zimbabwe</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MessageCircle className="w-4 h-4 text-[#00C853] shrink-0" />
                  <a
                    href={whatsappDirectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono text-white hover:text-[#00C853] underline underline-offset-4"
                  >
                    {WHATSAPP_DISPLAY}
                  </a>
                </div>
              </div>

              <div className="pt-2">
                <a
                  href={whatsappDirectUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[52px] px-7 py-3.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Chat on WhatsApp</span>
                </a>
              </div>
            </div>

            {/* Quick Setup Inquiry Form */}
            <div className="lg:col-span-7 bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-8">
              {!contactSent ? (
                <form onSubmit={handleContactSubmit} className="space-y-4" noValidate>
                  <div>
                    <h3 className="text-lg font-bold text-white">
                      Ask a question or request setup help
                    </h3>
                    <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                      Leave your shop name and WhatsApp number below.
                    </p>
                  </div>

                  {contactError && (
                    <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs sm:text-sm text-rose-200 font-semibold">
                      {contactError}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="muso-contact-name"
                        className="block text-xs font-semibold text-neutral-300 mb-1.5"
                      >
                        Your Name or Shop Name
                      </label>
                      <input
                        id="muso-contact-name"
                        type="text"
                        required
                        value={contactName}
                        onChange={(e) => {
                          setContactName(e.target.value);
                          setContactError(null);
                        }}
                        placeholder="e.g. Mbare Fresh Mart"
                        className="w-full min-h-[44px] bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-[#00C853] focus:outline-hidden"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="muso-contact-phone"
                        className="block text-xs font-semibold text-neutral-300 mb-1.5"
                      >
                        WhatsApp Number
                      </label>
                      <input
                        id="muso-contact-phone"
                        type="tel"
                        required
                        value={contactPhone}
                        onChange={(e) => {
                          setContactPhone(e.target.value);
                          setContactError(null);
                        }}
                        placeholder="0772 123 456"
                        className="w-full min-h-[44px] bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white font-mono placeholder:text-neutral-500 focus:border-[#00C853] focus:outline-hidden"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="muso-contact-msg"
                      className="block text-xs font-semibold text-neutral-300 mb-1.5"
                    >
                      Message (Optional)
                    </label>
                    <textarea
                      id="muso-contact-msg"
                      rows={3}
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="I run a tuckshop / salon in Harare and want to try Muso Pos..."
                      className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-[#00C853] focus:outline-hidden resize-none"
                    />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <button
                      type="submit"
                      className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>Send Request</span>
                    </button>
                    <a
                      href={whatsappContactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[48px] px-5 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4 text-[#00C853]" />
                      <span>Send on WhatsApp</span>
                    </a>
                  </div>
                </form>
              ) : (
                <div className="py-4 space-y-4">
                  <div className="w-11 h-11 rounded-xl bg-[#00C853]/15 border border-[#00C853]/30 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-[#00C853]" />
                  </div>
                  <h3 className="text-xl font-bold text-white">
                    Thank you, {contactName}
                  </h3>
                  <p className="text-sm text-neutral-300 leading-relaxed">
                    We got your request for{' '}
                    <span className="font-mono text-white">{contactPhone}</span>. Tap
                    below to open WhatsApp if you want an instant reply right now.
                  </p>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href={whatsappContactUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-sm inline-flex items-center gap-2"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Open WhatsApp</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setContactSent(false);
                        setContactName('');
                        setContactPhone('');
                        setContactMessage('');
                      }}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-neutral-200 text-sm font-semibold cursor-pointer"
                    >
                      Send Another
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-neutral-800 bg-[#000000] py-7">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs sm:text-sm text-neutral-400">
          <div className="flex flex-wrap items-center gap-3">
            <MusoPosMark size={24} />
            <span className="font-bold text-white">© 2026 Muso Pos</span>
            <span aria-hidden="true">·</span>
            <span>Mungate Village, Domboshava, Zimbabwe</span>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <button
              type="button"
              onClick={() => navigateToPublicPage('PRIVACY_POLICY')}
              className="hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              Privacy Policy
            </button>
            <button
              type="button"
              onClick={() => navigateToPublicPage('USER_MANUAL')}
              className="hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              User Manual
            </button>
            <button
              type="button"
              onClick={() => navigateToPublicPage('TERMS')}
              className="hover:text-white hover:underline underline-offset-4 cursor-pointer"
            >
              Terms of Use
            </button>
            <a href={`mailto:${SUPPORT_EMAIL}`} className="hover:text-white">
              {SUPPORT_EMAIL}
            </a>
            <button
              type="button"
              onClick={() => onLaunchApp(hasExistingShop ? 'PIN_LOGIN' : 'NEW_SHOP')}
              className="text-[#00C853] hover:underline underline-offset-4 font-semibold cursor-pointer"
            >
              {hasExistingShop ? 'Open POS Login' : 'Open POS App'}
            </button>
          </div>
        </div>
      </footer>

      {/* WORKING DOWNLOAD / INSTALL MODAL */}
      {showDownloadModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setShowDownloadModal(false)}
        >
          <div
            className="w-full sm:max-w-md bg-[#111111] border border-neutral-800 rounded-t-3xl sm:rounded-2xl p-6 space-y-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <MusoPosMark size={40} />
                <div>
                  <h3 className="text-base font-extrabold text-white">
                    Download Muso Pos App
                  </h3>
                  <p className="text-xs text-neutral-400">
                    Small size · Works offline on Android &amp; iPhone
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDownloadModal(false)}
                aria-label="Close download modal"
                className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center rounded-xl bg-neutral-900 border border-neutral-800 text-neutral-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Option 1: Install Directly / Launch */}
            <div className="bg-black border border-neutral-800 rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-white">
                1. Fast Install (No Play Store needed)
              </div>
              {isIOS ? (
                <ol className="text-xs text-neutral-300 space-y-1.5 list-decimal list-inside leading-relaxed">
                  <li>
                    Tap <strong className="text-white">Share</strong> in Safari below.
                  </li>
                  <li>
                    Tap <strong className="text-white">Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong className="text-white">Add</strong> to sell offline
                    anytime.
                  </li>
                </ol>
              ) : (
                <p className="text-xs text-neutral-300 leading-relaxed">
                  In Chrome on Android, tap the menu (three dots at top right) and choose{' '}
                  <strong className="text-white">Install app</strong> or{' '}
                  <strong className="text-white">Add to Home screen</strong> — or launch
                  the full offline app right now.
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowDownloadModal(false);
                  onLaunchApp(hasExistingShop ? 'PIN_LOGIN' : 'NEW_SHOP');
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Open &amp; Start Selling Now</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Option 2: Get Android APK or Send Link to Phone */}
            <div className="bg-black border border-neutral-800 rounded-2xl p-4 space-y-3">
              <div className="text-sm font-bold text-white">
                2. Want the Android APK on WhatsApp?
              </div>
              <p className="text-xs text-neutral-400 leading-relaxed">
                Ask our Domboshava support team for the direct Android APK file, or send
                this app link to your shop phone.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={whatsappApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[42px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#00C853]" />
                  <span>Get APK on WhatsApp</span>
                  <ExternalLink className="w-3 h-3 text-neutral-400" />
                </a>

                <button
                  type="button"
                  onClick={handleCopyInstallUrl}
                  className="min-h-[42px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#00C853]" />
                  <span>{copiedLink ? 'Link Copied!' : 'Copy App Link'}</span>
                </button>
              </div>
              <a
                href={whatsappShareLinkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="block text-center text-xs text-[#00C853] hover:underline underline-offset-4 pt-0.5"
              >
                Send install link to my WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
