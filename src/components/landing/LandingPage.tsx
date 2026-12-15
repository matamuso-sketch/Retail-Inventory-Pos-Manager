import React, { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  KeyRound,
  MapPin,
  Menu,
  MessageCircle,
  PackageCheck,
  Plus,
  Smartphone,
  Trash2,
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

const BUSINESS_CHIPS = [
  'Shops',
  'Tuckshops',
  'Butcheries',
  'Hardware',
  'Salons',
  'Vendors',
];

const CONTACT_BUSINESS_TYPES = [
  'Shop',
  'Tuckshop',
  'Butchery',
  'Hardware',
  'Salon',
  'Vendor',
];

const DEMO_POS_CATALOG: DemoPosItem[] = [
  { id: 'oil', name: 'Cooking Oil 2L', priceUsd: 3.5 },
  { id: 'mazoe', name: 'Mazoe Orange 2L', priceUsd: 3.0 },
  { id: 'mealie', name: 'Roller Meal 10kg', priceUsd: 6.5 },
  { id: 'bread', name: 'Bread Loaf', priceUsd: 1.0 },
];

export function buildWhatsAppUrl(message: string): string {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
}

export function formatContactWhatsAppMessage(fields: {
  shopName: string;
  businessType: string;
  whatsappPhone: string;
  message: string;
}): string {
  const lines = [
    'Hello Muso Pos, I want setup help.',
    `Shop Name: ${fields.shopName.trim()}`,
    `Business Type: ${fields.businessType.trim()}`,
    `My WhatsApp: ${fields.whatsappPhone.trim()}`,
  ];
  if (fields.message.trim()) {
    lines.push(`Message: ${fields.message.trim()}`);
  } else {
    lines.push('Message: Please help me set up Muso Pos.');
  }
  return lines.join('\n');
}

function openExternalWhatsAppUrl(url: string) {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

const FEATURES = [
  {
    icon: WifiOff,
    title: 'Sell Offline',
    description: 'No data bundle needed. Sell fast even when network drops.',
  },
  {
    icon: PackageCheck,
    title: 'Stock Tracking',
    description: 'Track units, packs, and kg stock before shelves go empty.',
  },
  {
    icon: MessageCircle,
    title: 'WhatsApp Receipts',
    description: 'Send receipt to customer on WhatsApp without buying paper.',
  },
  {
    icon: BarChart3,
    title: 'Daily Reports',
    description: 'See today Cash, EcoCash, USD/ZiG totals and profit in one tap.',
  },
  {
    icon: KeyRound,
    title: 'Staff PIN Control',
    description: 'Cashiers log in to POS Till only while you control Back Office.',
  },
  {
    icon: Smartphone,
    title: 'Works on Android',
    description: 'Runs on any Android phone — no expensive cash register needed.',
  },
];

const BUSINESS_EXAMPLES = [
  {
    label: 'Butchery',
    examples: 'Sell by kg e.g. Beef 0.5kg, mince, pork chops, boerewors.',
  },
  {
    label: 'Hardware',
    examples: 'Track cement, nails (kg or pack), paint, pipes, and fittings.',
  },
  {
    label: 'Shop / Tuckshop',
    examples: 'Fast taps for bread, milk, airtime, cooking oil, and mealie meal.',
  },
  {
    label: 'Salon',
    examples: 'Track haircut, braiding, cornrows, and hair products sold.',
  },
];

const PROOF_CARDS = [
  {
    id: 'tuckshop',
    shopType: 'Tuckshop',
    shopName: 'Domboshava Tuckshop',
    slotLabel: 'Tuckshop Screenshot Placeholder',
    quote:
      '“Even when ZESA goes and network is weak, my cashier rings up bread and airtime fast. End of day I check EcoCash and cash totals in one minute.”',
  },
  {
    id: 'butchery',
    shopType: 'Butchery',
    shopName: 'Highfield Quality Butchery',
    slotLabel: 'Butchery Screenshot Placeholder',
    quote:
      '“Customers buy 0.5kg or 1.25kg of beef steak and Muso Pos calculates the exact price and deducts the right kg from our cold room stock.”',
  },
  {
    id: 'hardware',
    shopType: 'Hardware',
    shopName: 'Chitungwiza Hardware Supply',
    slotLabel: 'Hardware Screenshot Placeholder',
    quote:
      '“Cement bags, nails, and 5L paint are easy to count. My worker uses a cashier PIN at the counter so profit numbers stay private.”',
  },
];

const FAQS = [
  {
    id: 'no-data',
    question: 'Does it work without data?',
    answer:
      'Yes. Muso Pos works 100% offline. Unokwanisa kutengesa usina data kana bundle, and your sales stay saved on your phone.',
  },
  {
    id: 'pay-after-30',
    question: 'How do I pay after 30 days?',
    answer:
      'After your free 30 days, pay with EcoCash on WhatsApp (+263 71 910 9755) and we send your activation code. Enter the code in the app to continue — hapana bank card inodiwa.',
  },
  {
    id: 'worker-pin',
    question: 'Can my worker use it with PIN?',
    answer:
      'Yes. Create a cashier PIN so your worker opens POS Till only to sell. Only you enter Back Office with your Admin PIN to check stock, profit, and settings.',
  },
  {
    id: 'lost-phone-zesa',
    question: 'What if my phone is lost or load-shedding?',
    answer:
      'During load-shedding, sales save safely on your phone without power or Wi-Fi. When you turn on Google Cloud backup in Settings, you can restore your whole shop on a new phone using your Shop Code — hapana basa rinorasika.',
  },
  {
    id: 'butchery-hardware',
    question: 'Does it work for butchery kg and hardware stock?',
    answer:
      'Hongu! When you create your shop, pick Butchery or Hardware and starter items load ready for you — including decimal kg like Beef 0.5kg, cement bags, nails, and paint.',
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

  // Interactive Phone Mockup POS State (Tuckshop only)
  const [demoCart, setDemoCart] = useState<Record<string, number>>({
    oil: 1,
    bread: 2,
  });
  const [demoMethod, setDemoMethod] = useState<'EcoCash' | 'Cash'>('EcoCash');
  const [demoSaleDone, setDemoSaleDone] = useState(false);

  // Pricing billing cycle toggle (Monthly vs Yearly)
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('MONTHLY');

  // FAQ accordion state
  const [openFaqId, setOpenFaqId] = useState<string>(FAQS[0].id);

  // Contact form state
  const [contactShopName, setContactShopName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactBusinessType, setContactBusinessType] = useState(CONTACT_BUSINESS_TYPES[0]);
  const [contactMessage, setContactMessage] = useState('');
  const [contactError, setContactError] = useState<string | null>(null);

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

  const handleContactWhatsAppSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);

    if (!contactShopName.trim() || !contactPhone.trim()) {
      setContactError('Please fill shop name and WhatsApp number');
      return;
    }

    const msg = formatContactWhatsAppMessage({
      shopName: contactShopName,
      businessType: contactBusinessType,
      whatsappPhone: contactPhone,
      message: contactMessage,
    });
    openExternalWhatsAppUrl(buildWhatsAppUrl(msg));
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

  return (
    <div className="min-h-screen bg-[#000000] text-white flex flex-col pb-24 md:pb-0">
      {/* 1. TOP NAVBAR: Logo left, section links, small Login link in top menu only */}
      <header className="sticky top-0 z-40 bg-[#000000]/95 backdrop-blur-md border-b border-neutral-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#00C853] rounded-md"
          >
            <MusoPosMark size={32} />
            <span>Muso Pos</span>
          </a>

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
              href="#proof"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Shops
            </a>
            <a
              href="#pricing"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pricing
            </a>
            <a
              href="#faq"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
            <a
              href="#contact"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onLaunchApp(hasExistingShop ? 'PIN_LOGIN' : 'PIN_LOGIN')}
              className="inline-flex items-center justify-center min-h-[40px] px-3.5 py-1.5 rounded-xl border border-neutral-700 hover:border-[#00C853] bg-neutral-900/70 hover:bg-neutral-900 text-neutral-100 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C853]"
            >
              Login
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
                href="#proof"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Shops
              </a>
              <a
                href="#pricing"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Pricing
              </a>
              <a
                href="#faq"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                FAQ
              </a>
              <a
                href="#contact"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-semibold text-neutral-200 hover:bg-neutral-900"
              >
                Contact
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onLaunchApp('PIN_LOGIN');
                }}
                className="min-h-[44px] flex items-center px-3 rounded-xl text-sm font-bold text-[#00C853] hover:bg-neutral-900 cursor-pointer text-left"
              >
                Login
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top" className="flex-1">
        {/* 2. HERO SECTION */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 sm:pt-14 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs sm:text-sm font-semibold text-[#00C853] tracking-wide">
                For Shops, Tuckshops, Butcheries, Hardware &amp; Salons in Zimbabwe
              </p>

              <h1
                className="font-extrabold text-white tracking-tight leading-[1.08]"
                style={{
                  fontSize: 'clamp(2.15rem, 4.2vw, 3.65rem)',
                  textWrap: 'balance',
                }}
              >
                Muso Pos – Sell Faster, Even Without Network
              </h1>

              <p className="text-base sm:text-lg text-neutral-300 leading-relaxed max-w-xl">
                Works offline, even during load-shedding. EcoCash, cash neUSD, zvese
                panzvimbo imwe chete. No expensive till needed.
              </p>

              {/* 2 Hero Buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => onLaunchApp('NEW_SHOP')}
                  className="min-h-[54px] px-7 py-3.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#00C853]"
                >
                  <span>Start Free 30 Days</span>
                  <ArrowRight className="w-5 h-5" />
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

              <div className="space-y-3 pt-1">
                <p className="text-xs sm:text-sm text-neutral-400">
                  Works offline on Android · Free 30 days · Then from $5/month
                </p>

                <div
                  aria-label="Supported shop types"
                  className="flex flex-wrap items-center gap-2"
                >
                  {BUSINESS_CHIPS.map((chip, idx) => (
                    <React.Fragment key={chip}>
                      <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[#111111] border border-neutral-800 text-xs font-semibold text-neutral-200">
                        {chip}
                      </span>
                      {idx < BUSINESS_CHIPS.length - 1 && (
                        <span className="text-neutral-700 text-xs select-none" aria-hidden="true">
                          |
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              {downloadStatus && (
                <div className="max-w-lg rounded-xl bg-emerald-950/60 border border-[#00C853]/50 px-4 py-3 text-sm text-emerald-200 font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#00C853] shrink-0" />
                  <span>{downloadStatus}</span>
                </div>
              )}
            </div>

            {/* Hero Right: Interactive Phone Mockup with Tuckshop POS Screen */}
            <div className="lg:col-span-5 flex justify-center lg:justify-end">
              <div
                aria-label="Interactive Muso Pos phone screen preview"
                className="w-full max-w-[330px] rounded-[2.25rem] bg-[#0f0f0f] border-2 border-neutral-800 p-3 shadow-2xl"
              >
                <div className="w-16 h-1.5 bg-neutral-800 rounded-full mx-auto mb-2.5" />

                <div className="rounded-[1.6rem] bg-[#080808] border border-neutral-800 overflow-hidden">
                  <div className="px-4 py-3 bg-[#111111] border-b border-neutral-800 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MusoPosMark size={24} />
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          Tadiwa Tuckshop
                        </div>
                        <div className="text-[11px] text-[#00C853] font-medium truncate">
                          Offline Till
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-neutral-400">
                      USD / ZiG
                    </span>
                  </div>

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

        {/* 3. FEATURES SECTION */}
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
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                Works during load-shedding. Your sales are saved on your phone and sync
                when network returns.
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

            {/* Business Examples Strip */}
            <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-white">
                Starter items ready for your shop type
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {BUSINESS_EXAMPLES.map((item) => (
                  <div
                    key={item.label}
                    className="bg-black border border-neutral-800 rounded-xl p-4 space-y-1.5"
                  >
                    <div className="text-sm font-extrabold text-[#00C853]">
                      {item.label}
                    </div>
                    <p className="text-xs sm:text-sm text-neutral-300 leading-relaxed">
                      {item.examples}
                    </p>
                  </div>
                ))}
              </div>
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
                <h3 className="text-xl font-bold text-white">Create Your Shop</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Pick Shop, Tuckshop, Butchery, Hardware, Salon, or Vendor and set your
                  4-digit PIN in under 1 minute.
                </p>
              </div>

              <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-7 space-y-3">
                <div className="font-mono text-sm font-bold text-[#00C853]">Step 2</div>
                <h3 className="text-xl font-bold text-white">Starter Items Load</h3>
                <p className="text-sm text-neutral-300 leading-relaxed">
                  Your products load automatically — including kg items like Beef 0.5kg for
                  butcheries, cement for hardware, or groceries.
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

        {/* 5. PROOF SECTION */}
        <section
          id="proof"
          className="border-t border-neutral-800 bg-[#080808] py-16 sm:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-10">
            <div className="max-w-2xl space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                Real Shops
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Shops using Muso Pos
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {PROOF_CARDS.map((card) => (
                <article
                  key={card.id}
                  className="bg-[#111111] border border-neutral-800 rounded-2xl p-5 flex flex-col justify-between space-y-4"
                >
                  <div className="space-y-4">
                    {/* Screenshot placeholder slot for real shop photo */}
                    <div className="aspect-video w-full rounded-xl bg-black border border-dashed border-neutral-700 flex flex-col items-center justify-center gap-2 text-center px-4">
                      <Camera className="w-6 h-6 text-[#00C853]" />
                      <span className="text-xs font-bold text-neutral-300">
                        {card.slotLabel}
                      </span>
                      <span className="text-[11px] text-neutral-500">
                        Real shop screen photo coming soon
                      </span>
                    </div>

                    <p className="text-sm text-neutral-200 leading-relaxed">
                      {card.quote}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-neutral-800 flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-white">
                      {card.shopName}
                    </span>
                    <span className="text-xs font-semibold text-[#00C853]">
                      {card.shopType}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* 6. PRICING SECTION - Clear, no confusion */}
        <section id="pricing" className="border-t border-neutral-800 py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="text-center max-w-2xl mx-auto space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">
                Pricing
              </p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Clear pricing for every shop
              </h2>
              <p className="text-sm sm:text-base text-neutral-300 leading-relaxed">
                Start with a full 30-day free trial. Pick a monthly or yearly plan when you
                are ready.
              </p>

              <div className="pt-1 flex justify-center">
                <div className="inline-grid grid-cols-2 gap-1 p-1 bg-neutral-950 border border-neutral-800 rounded-xl">
                  <button
                    type="button"
                    onClick={() => setBillingCycle('MONTHLY')}
                    className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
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
                    className={`min-h-[38px] px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      billingCycle === 'YEARLY'
                        ? 'bg-[#00C853] text-black'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    Yearly (Save 2 Months)
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Free Trial */}
              <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold text-white">Free Trial</h3>
                    <span className="text-xs font-bold text-[#00C853]">30 Days</span>
                  </div>
                  <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span className="text-3xl font-extrabold text-[#00C853]">$0</span>
                    <span className="text-xs text-neutral-400">for 30 days</span>
                  </div>
                  <p className="text-xs text-neutral-300">Full app, no bank card</p>
                  <ul className="space-y-2 text-xs text-neutral-300 pt-1">
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#00C853] shrink-0 mt-0.5" />
                      <span>All POS &amp; stock features unlocked</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#00C853] shrink-0 mt-0.5" />
                      <span>No bank card needed to start</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#00C853] shrink-0 mt-0.5" />
                      <span>Works offline from day one</span>
                    </li>
                  </ul>
                </div>

                <button
                  type="button"
                  onClick={() => onLaunchApp('NEW_SHOP')}
                  className="w-full min-h-[44px] rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black text-xs font-extrabold cursor-pointer transition-colors"
                >
                  Start Free 30 Days
                </button>
              </div>

              {/* Paid Plans: Starter, Growth (Most Popular), Pro */}
              {PLAN_CATALOG.map((plan) => {
                const isGrowth = plan.tier === 'GROWTH';
                const price =
                  billingCycle === 'MONTHLY' ? plan.priceMonthlyUsd : plan.priceYearlyUsd;
                const period = billingCycle === 'MONTHLY' ? '/month' : '/year';
                const displayName =
                  plan.name.charAt(0) + plan.name.slice(1).toLowerCase();

                return (
                  <div
                    key={plan.tier}
                    className={`rounded-2xl p-6 flex flex-col justify-between space-y-5 ${
                      isGrowth
                        ? 'bg-[#0b1810] border-2 border-[#00C853]'
                        : 'bg-[#111111] border border-neutral-800'
                    }`}
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-base font-extrabold text-white">
                          {displayName}
                        </h3>
                        {isGrowth && (
                          <span className="px-2 py-0.5 rounded-md bg-[#00C853] text-black text-[11px] font-extrabold">
                            Most Popular
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline gap-1 font-mono tabular-nums">
                        <span className="text-3xl font-extrabold text-white">${price}</span>
                        <span className="text-xs text-neutral-400 font-sans">{period}</span>
                      </div>

                      <p className="text-xs text-neutral-400">{plan.tagline}</p>

                      <ul className="space-y-2 text-xs text-neutral-300 pt-1">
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
                      className={`w-full min-h-[44px] rounded-xl text-xs font-extrabold cursor-pointer transition-colors ${
                        isGrowth
                          ? 'bg-[#00C853] hover:bg-[#00E676] text-black'
                          : 'bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white'
                      }`}
                    >
                      Start Free 30 Days
                    </button>
                  </div>
                );
              })}
            </div>

            {/* EcoCash WhatsApp Code Payment Note */}
            <div className="bg-[#111111] border border-neutral-800 rounded-2xl p-5 text-center">
              <p className="text-sm sm:text-base font-semibold text-neutral-200">
                After free trial, pay with EcoCash on WhatsApp and get activation code.
                Enter code in app to continue.
              </p>
            </div>
          </div>
        </section>

        {/* 7. FAQ SECTION */}
        <section
          id="faq"
          className="border-t border-neutral-800 bg-[#080808] py-16 sm:py-20"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-3">
              <p className="text-xs font-semibold text-[#00C853] tracking-wide">FAQ</p>
              <h2
                className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
                style={{ textWrap: 'balance' }}
              >
                Common questions from shop owners
              </h2>
            </div>

            <div className="space-y-3">
              {FAQS.map((item) => {
                const isOpen = openFaqId === item.id;
                return (
                  <div
                    key={item.id}
                    className="bg-[#111111] border border-neutral-800 rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaqId(isOpen ? '' : item.id)}
                      className="w-full min-h-[54px] px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-neutral-900/60 transition-colors"
                    >
                      <span className="text-sm sm:text-base font-bold text-white">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-5 h-5 text-[#00C853] shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-neutral-300 leading-relaxed border-t border-neutral-800/80 pt-3">
                        {item.answer}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 8. DOWNLOAD SECTION */}
        <section id="download" className="border-t border-neutral-800 py-16 sm:py-20">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center space-y-6">
            <div className="inline-flex justify-center">
              <MusoPosMark size={56} />
            </div>

            <h2
              className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              Get Muso Pos on Your Phone
            </h2>

            <p className="text-sm sm:text-base text-neutral-300 max-w-xl mx-auto leading-relaxed">
              Install Muso Pos directly on Android or start in your browser now — works
              offline during load-shedding.
            </p>

            <div className="pt-1 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => onLaunchApp('NEW_SHOP')}
                className="w-full sm:w-auto min-w-[230px] min-h-[54px] px-8 py-3.5 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <span>Start Free 30 Days</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleDownloadClick}
                className="w-full sm:w-auto min-w-[230px] min-h-[54px] px-8 py-3.5 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-5 h-5 text-[#00C853]" />
                <span>{isInstalled ? 'Open Installed App' : 'Install on Android'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* 9. CONTACT & FOOTER */}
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
                Need help setting up your shop, loading kg items, or activating your plan?
                Message us directly on WhatsApp.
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
            </div>

            {/* WhatsApp Setup Help Form */}
            <div className="lg:col-span-7 bg-[#111111] border border-neutral-800 rounded-2xl p-6 sm:p-8">
              <form onSubmit={handleContactWhatsAppSubmit} className="space-y-4" noValidate>
                <div>
                  <h3 className="text-lg font-bold text-white">
                    Ask a question or request setup help
                  </h3>
                  <p className="text-xs sm:text-sm text-neutral-400 mt-1">
                    Fill your details below to send directly to our WhatsApp team.
                  </p>
                </div>

                {contactError && (
                  <div
                    role="alert"
                    className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-800 text-xs sm:text-sm text-rose-200 font-semibold"
                  >
                    {contactError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="muso-contact-name"
                      className="block text-xs font-semibold text-neutral-300 mb-1.5"
                    >
                      Shop Name
                    </label>
                    <input
                      id="muso-contact-name"
                      type="text"
                      value={contactShopName}
                      onChange={(e) => {
                        setContactShopName(e.target.value);
                        setContactError(null);
                      }}
                      placeholder="e.g. Muso Pos"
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
                    htmlFor="muso-contact-business-type"
                    className="block text-xs font-semibold text-neutral-300 mb-1.5"
                  >
                    Business Type
                  </label>
                  <select
                    id="muso-contact-business-type"
                    value={contactBusinessType}
                    onChange={(e) => setContactBusinessType(e.target.value)}
                    className="w-full min-h-[44px] bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white focus:border-[#00C853] focus:outline-hidden"
                  >
                    {CONTACT_BUSINESS_TYPES.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="muso-contact-msg"
                    className="block text-xs font-semibold text-neutral-300 mb-1.5"
                  >
                    Message
                  </label>
                  <textarea
                    id="muso-contact-msg"
                    rows={3}
                    value={contactMessage}
                    onChange={(e) => setContactMessage(e.target.value)}
                    placeholder="I run a tuckshop / butchery / hardware and want help starting..."
                    className="w-full bg-black border border-neutral-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-neutral-500 focus:border-[#00C853] focus:outline-hidden resize-none"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[52px] px-6 py-3 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-base inline-flex items-center justify-center gap-2.5 cursor-pointer transition-colors"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>Send on WhatsApp</span>
                </button>
              </form>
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
          </div>
        </div>
      </footer>

      {/* STICKY MOBILE BOTTOM BAR */}
      <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#080808]/95 backdrop-blur-md border-t border-neutral-800 px-3 py-2.5">
        <div className="grid grid-cols-2 gap-2.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => onLaunchApp('NEW_SHOP')}
            className="min-h-[46px] px-3 rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Start Free 30 Days</span>
          </button>
          <a
            href={whatsappDirectUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-3 rounded-xl bg-neutral-900 hover:bg-neutral-800 border border-neutral-700 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-4 h-4 text-[#00C853]" />
            <span>WhatsApp</span>
          </a>
        </div>
      </div>

      {/* DOWNLOAD / INSTALL MODAL */}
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
                    Install Muso Pos App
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
                  <strong className="text-white">Add to Home screen</strong> — or start
                  setting up your shop right now.
                </p>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowDownloadModal(false);
                  onLaunchApp('NEW_SHOP');
                }}
                className="w-full min-h-[46px] rounded-xl bg-[#00C853] hover:bg-[#00E676] text-black font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Start Free 30 Days</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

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
