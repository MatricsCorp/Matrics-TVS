import { lazy, Suspense, useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Cog,
  Handshake,
  Headphones,
  Home,
  LayoutDashboard,
  MapPin,
  Menu,
  Phone,
  ShieldCheck,
  Wrench,
  X,
} from 'lucide-react';
import { TVS_MODELS_CATALOG } from '../data/seedData';
import type { ErpStore } from '../store/erpStore';
import type { NavSection } from '../types/erp';
import { formatINR } from '../utils/format';
import { useBackDismiss } from '../utils/navigationHistory';

const TvsBike3DStudio = lazy(() =>
  import('./TvsBike3DStudio').then((m) => ({ default: m.TvsBike3DStudio }))
);

interface TvsRideNextLandingProps {
  store: ErpStore;
  onEnterErp: (targetTab?: NavSection) => void;
}

interface StripModel {
  displayTitle: string;
  tagline: string;
  modelKey: string;
  imageSrc: string;
  italicStyle?: boolean;
}

const LINEUP_STRIP: StripModel[] = [
  {
    displayTitle: 'Apache',
    tagline: 'Unleash the Beast',
    modelKey: 'TVS Apache RTR 160',
    imageSrc: '/assets/bikes/tvs_apache_rtr160.webp',
    italicStyle: true,
  },
  {
    displayTitle: 'RAIDER',
    tagline: 'The Street Smart',
    modelKey: 'TVS Raider 125',
    imageSrc: '/assets/bikes/tvs_raider_125.webp',
  },
  {
    displayTitle: 'Jupiter',
    tagline: 'Smart. Stylish. Reliable.',
    modelKey: 'TVS Jupiter',
    imageSrc: '/assets/bikes/tvs_jupiter.webp',
    italicStyle: true,
  },
  {
    displayTitle: 'iQUBE',
    tagline: 'Electric for a Better Tomorrow',
    modelKey: 'TVS iQube S',
    imageSrc: '/assets/bikes/tvs_iqube_s.webp',
  },
  {
    displayTitle: 'XL100',
    tagline: 'Load More. Earn More.',
    modelKey: 'TVS XL100',
    imageSrc: '/assets/bikes/tvs_xl100.webp',
  },
];

const SPECIAL_OFFERS = [
  {
    id: 'OFF-1',
    title: 'Zero Down-Payment Finance Scheme',
    models: 'TVS Jupiter & StaR City+',
    benefit: 'Low 7.99% p.a. introductory rate with 15-minute instant approval.',
  },
  {
    id: 'OFF-2',
    title: 'Exchange Bonus up to ₹6,000',
    models: 'TVS Apache RTR 160 & Raider 125',
    benefit: 'Spot valuation of any two-wheeler plus complimentary helmet & accessories.',
  },
  {
    id: 'OFF-3',
    title: 'EV Home Charger & Warranty Pack',
    models: 'TVS iQube S',
    benefit: 'Free standard home charger installation & 5-year SmartXonnect coverage.',
  },
];

function TvsLeapingHorseMark({ className = 'w-11 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 48"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 36c6-3 14-8 23-12 7-3 16-4 24-8 5-2 10-7 15-10 3-2 7-2 11 0 3 2 8 1 11 4-2 2-6 3-9 2-3-1-5 1-7 4 4 1 10 0 15-1-3 4-9 6-15 6-4 0-7 2-9 6 7 3 15 8 24 14l-5 2c-10-5-19-10-28-12-4 3-8 7-13 12l-5-2c3-5 6-9 8-13-7-1-14 0-21 4-6 3-11 8-16 12l-4-2c3-4 6-8 8-11-5 1-11 3-17 7z" />
    </svg>
  );
}

function TvsLogoLockup({ size = 'md' }: { size?: 'sm' | 'md' | 'hero' }) {
  if (size === 'hero') {
    return (
      <div className="inline-flex items-center gap-3 select-none">
        <span className="font-display text-3xl sm:text-4xl font-extrabold italic tracking-tight text-white leading-none">
          TVS
        </span>
        <TvsLeapingHorseMark className="w-16 sm:w-20 h-7 sm:h-8 text-[#e21836]" />
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2 select-none">
      <span
        className={`font-display font-extrabold italic tracking-tight text-white leading-none ${
          size === 'sm' ? 'text-xl' : 'text-2xl'
        }`}
      >
        TVS
      </span>
      <TvsLeapingHorseMark
        className={`text-[#e21836] ${size === 'sm' ? 'w-10 h-4' : 'w-12 h-5'}`}
      />
    </div>
  );
}

export function TvsRideNextLanding({ store, onEnterErp }: TvsRideNextLandingProps) {
  const { state, activeTenant } = store;

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bikesMenuOpen, setBikesMenuOpen] = useState(false);
  const [servicesMenuOpen, setServicesMenuOpen] = useState(false);

  const [studioModel, setStudioModel] = useState<string | null>(null);
  const [testRideModalOpen, setTestRideModalOpen] = useState(false);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [offersModalOpen, setOffersModalOpen] = useState(false);
  const [emiModalOpen, setEmiModalOpen] = useState(false);
  const [infoModal, setInfoModal] = useState<'about' | 'privacy' | 'terms' | null>(null);

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [giftImgFailed, setGiftImgFailed] = useState(false);
  const [serviceImgFailed, setServiceImgFailed] = useState(false);
  const [showroomImgFailed, setShowroomImgFailed] = useState(false);

  // Test ride booking state
  const [leadName, setLeadName] = useState('');
  const [leadMobile, setLeadMobile] = useState('');
  const [leadModel, setLeadModel] = useState('TVS Apache RTR 160');
  const [leadDate, setLeadDate] = useState('2026-12-22');
  const [leadFinance, setLeadFinance] = useState(true);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadSuccess, setLeadSuccess] = useState<string | null>(null);

  // Service booking state
  const [svcName, setSvcName] = useState('');
  const [svcMobile, setSvcMobile] = useState('');
  const [svcModel, setSvcModel] = useState('TVS Apache RTR 160');
  const [svcRegNo, setSvcRegNo] = useState('');
  const [svcDate, setSvcDate] = useState('2026-12-23');
  const [svcSlot, setSvcSlot] = useState<'09:30 AM' | '11:30 AM' | '02:30 PM' | '04:30 PM'>('09:30 AM');
  const [svcType, setSvcType] = useState<'Free Periodic Service' | 'Paid Service' | 'General Checkup'>('Paid Service');
  const [svcNote, setSvcNote] = useState('');
  const [svcError, setSvcError] = useState<string | null>(null);
  const [svcSuccess, setSvcSuccess] = useState<string | null>(null);

  useBackDismiss(Boolean(studioModel), () => setStudioModel(null), 'rn-studio');
  useBackDismiss(testRideModalOpen, () => setTestRideModalOpen(false), 'rn-test-ride');
  useBackDismiss(serviceModalOpen, () => setServiceModalOpen(false), 'rn-service');
  useBackDismiss(offersModalOpen, () => setOffersModalOpen(false), 'rn-offers');
  useBackDismiss(emiModalOpen, () => setEmiModalOpen(false), 'rn-emi');
  useBackDismiss(Boolean(infoModal), () => setInfoModal(null), 'rn-info');

  // Quick EMI state
  const [emiModel, setEmiModel] = useState('TVS Apache RTR 160');
  const [emiDownPct, setEmiDownPct] = useState(20);
  const [emiTenure, setEmiTenure] = useState(36);

  const dealerShortName = activeTenant.dealershipName
    .replace(/\s+Pvt\.\s*Ltd\.?$/i, '')
    .replace(/\s+Motors$/i, '');

  const availableModelsForStudio = useMemo(() => {
    const counts: Record<string, number> = {};
    state.vehicles.forEach((v) => {
      if (v.status === 'In Stock') {
        counts[v.model] = (counts[v.model] || 0) + 1;
      }
    });
    return TVS_MODELS_CATALOG.map((item) => ({
      model: item.model,
      variant: item.variant,
      price: item.price,
      inStockCount: counts[item.model] || 0,
      category: /iQube/i.test(item.model)
        ? 'Electric EV'
        : /Jupiter|NTORQ/i.test(item.model)
        ? 'Scooters'
        : 'Motorcycles',
    }));
  }, [state.vehicles]);

  const emiSummary = useMemo(() => {
    const entry = TVS_MODELS_CATALOG.find((m) => m.model === emiModel) || TVS_MODELS_CATALOG[0];
    const onRoad = Math.round(entry.price * 1.15);
    const downPayment = Math.round((onRoad * emiDownPct) / 100);
    const principal = Math.max(0, onRoad - downPayment);
    const monthlyRate = 8.99 / 12 / 100;
    const emi =
      principal > 0
        ? Math.round(
            (principal * monthlyRate * Math.pow(1 + monthlyRate, emiTenure)) /
              (Math.pow(1 + monthlyRate, emiTenure) - 1)
          )
        : 0;
    return { entry, onRoad, downPayment, principal, emi };
  }, [emiModel, emiDownPct, emiTenure]);

  const openTestRideFor = (model?: string) => {
    if (model) setLeadModel(model);
    setLeadError(null);
    setLeadSuccess(null);
    setTestRideModalOpen(true);
    setMobileMenuOpen(false);
  };

  const openServiceBooking = () => {
    setSvcError(null);
    setSvcSuccess(null);
    setServiceModalOpen(true);
    setMobileMenuOpen(false);
  };

  const handleSubmitTestRide = (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    const cleanName = leadName.trim();
    const digits = leadMobile.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setLeadError('Please enter your full name.');
      return;
    }
    if (digits.length < 10) {
      setLeadError('Please enter a valid 10-digit mobile number.');
      return;
    }
    const chosen = TVS_MODELS_CATALOG.find((m) => m.model === leadModel) || TVS_MODELS_CATALOG[0];
    store.createSalesLead({
      customerName: cleanName,
      mobile: leadMobile.trim(),
      model: chosen.model,
      variant: chosen.variant,
      stage: 'Test Drive',
      notes: `Showroom test ride requested for ${leadDate} via Ride the Next Homepage`,
      financeRequired: leadFinance,
    });
    setLeadSuccess(
      `Saved in this browser (demo preview) for ${cleanName} — ${chosen.model} (${leadDate}). Live dealership CRM submission is not connected yet.`
    );
    setLeadName('');
    setLeadMobile('');
  };

  const handleSubmitService = (e: React.FormEvent) => {
    e.preventDefault();
    setSvcError(null);
    const cleanName = svcName.trim();
    const digits = svcMobile.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setSvcError('Please enter your full name.');
      return;
    }
    if (digits.length < 10) {
      setSvcError('Please enter a valid 10-digit mobile number.');
      return;
    }
    const regClean = svcRegNo.trim().toUpperCase() || 'PENDING-REG';
    const visitorId = `WEB-${Date.now().toString().slice(-6)}`;
    store.customerBookAppointment({
      customerId: visitorId,
      customerName: cleanName,
      mobile: svcMobile.trim(),
      vin: regClean,
      model: svcModel,
      date: svcDate,
      preferredSlot: svcSlot,
      serviceType: svcType,
      notes: `${svcNote.trim() || 'Requested via website Express Service card'} — Visitor: ${cleanName} (${svcMobile.trim()})`,
    });
    setSvcSuccess(
      `Saved in this browser (demo preview) for ${cleanName} — ${svcModel} (${regClean}) on ${svcDate} at ${svcSlot}. Live workshop queue sync is not connected yet.`
    );
    setSvcName('');
    setSvcMobile('');
    setSvcRegNo('');
    setSvcNote('');
  };

  return (
    <div className="min-h-screen bg-[#f3f6fb] text-[#0b193c] flex flex-col font-sans">
      {/* TOP NAVIGATION BAR — Midnight Navy Showroom Header matching attachment */}
      <header className="sticky top-0 z-40 bg-[#07143a] text-white border-b border-white/10 shadow-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-4">
          {/* Brand Lockup: TVS + Leaping Horse | Dealer Name / Authorised Dealer */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-3 text-left shrink-0 focus-visible:rounded"
            aria-label="Home"
          >
            <TvsLogoLockup size="md" />
            <span className="hidden sm:block h-7 w-px bg-white/30" aria-hidden="true" />
            <span className="hidden sm:flex flex-col leading-tight">
              <span className="font-display text-sm font-bold text-white whitespace-nowrap">
                {dealerShortName} TVS
              </span>
              <span className="text-[11px] text-slate-300 whitespace-nowrap">
                Authorised Dealer
              </span>
            </span>
          </button>

          {/* Center Navigation Links */}
          <nav
            className="hidden xl:flex items-center gap-6 text-[13px] font-medium text-slate-100"
            aria-label="Primary showroom navigation"
          >
            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              className="relative h-16 inline-flex items-center gap-1.5 text-white whitespace-nowrap shrink-0"
            >
              <Home className="w-3.5 h-3.5 text-amber-400" />
              <span>Home</span>
              <span className="absolute bottom-0 left-0 right-0 h-[3px] bg-[#e21836] rounded-t-sm" />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setBikesMenuOpen((v) => !v);
                  setServicesMenuOpen(false);
                }}
                className="inline-flex items-center gap-1 hover:text-white text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Our Bikes</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {bikesMenuOpen && (
                <div
                  onMouseLeave={() => setBikesMenuOpen(false)}
                  className="absolute top-full left-0 mt-2 w-56 rounded-xl bg-white text-[#0b193c] border border-slate-200 shadow-xl p-1.5 z-50"
                >
                  {availableModelsForStudio.map((m) => (
                    <button
                      key={m.model}
                      type="button"
                      onClick={() => {
                        setBikesMenuOpen(false);
                        setStudioModel(m.model);
                      }}
                      className="w-full flex items-center justify-between px-3 py-2 text-xs font-semibold rounded-lg hover:bg-slate-100 text-left"
                    >
                      <span className="truncate">{m.model.replace(/^TVS\s+/i, '')}</span>
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        {formatINR(m.price)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOffersModalOpen(true)}
              className="hover:text-white text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Offers
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setServicesMenuOpen((v) => !v);
                  setBikesMenuOpen(false);
                }}
                className="inline-flex items-center gap-1 hover:text-white text-slate-200 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Services</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
              {servicesMenuOpen && (
                <div
                  onMouseLeave={() => setServicesMenuOpen(false)}
                  className="absolute top-full left-0 mt-2 w-52 rounded-xl bg-white text-[#0b193c] border border-slate-200 shadow-xl p-1.5 z-50"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setServicesMenuOpen(false);
                      openServiceBooking();
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-slate-100"
                  >
                    Book Express Service
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServicesMenuOpen(false);
                      onEnterErp('warranty');
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-slate-100"
                  >
                    Warranty & Free Service
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServicesMenuOpen(false);
                      onEnterErp('spares');
                    }}
                    className="w-full text-left px-3 py-2 text-xs font-semibold rounded-lg hover:bg-slate-100"
                  >
                    Genuine Spare Parts
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setInfoModal('about')}
              className="hover:text-white text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              About Us
            </button>
            <button
              type="button"
              onClick={() => openTestRideFor()}
              className="hover:text-white text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Contact
            </button>
          </nav>

          {/* Right Contact + Primary Red CTA */}
          <div className="flex items-center gap-3 sm:gap-5 shrink-0">
            <button
              type="button"
              onClick={() => openTestRideFor()}
              className="hidden md:inline-flex items-center gap-2 text-xs font-semibold text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0"
              title="Demo placeholder — configure client phone number before launch"
            >
              <Phone className="w-4 h-4 fill-white/10" />
              <span>Showroom Desk (Demo)</span>
            </button>

            <button
              type="button"
              onClick={() => openTestRideFor()}
              className="inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs font-bold text-white bg-[#e21836] hover:bg-[#c5122d] rounded-full shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              <span>Book a Test Ride</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="xl:hidden p-2 text-slate-200 hover:text-white rounded-md"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="xl:hidden border-t border-white/10 bg-[#0a1b4a] px-4 py-3 space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setStudioModel('TVS Apache RTR 160');
              }}
              className="block w-full text-left px-3 py-2 text-sm font-medium text-white hover:bg-white/10 rounded-lg"
            >
              Our Bikes (360° Studio)
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setOffersModalOpen(true);
              }}
              className="block w-full text-left px-3 py-2 text-sm font-medium text-white hover:bg-white/10 rounded-lg"
            >
              Special Offers
            </button>
            <button
              type="button"
              onClick={openServiceBooking}
              className="block w-full text-left px-3 py-2 text-sm font-medium text-white hover:bg-white/10 rounded-lg"
            >
              Book Service
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setEmiModalOpen(true);
              }}
              className="block w-full text-left px-3 py-2 text-sm font-medium text-white hover:bg-white/10 rounded-lg"
            >
              Easy Finance & EMI
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onEnterErp('overview');
              }}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold text-[#07143a] bg-white rounded-lg"
            >
              <LayoutDashboard className="w-4 h-4" />
              Open 3S Dealership ERP Console
            </button>
          </div>
        )}
      </header>

      {/* HERO BANNER — Dramatic Twilight Rider + Illuminated TVS Showroom */}
      <section className="relative overflow-hidden bg-[#040d2a] min-h-[360px] sm:min-h-[410px] lg:min-h-[460px] flex items-center">
        {/* Right-aligned dramatic rider & illuminated dealership photo */}
        {!heroImgFailed ? (
          <img
            src="/assets/landing/ride_next_hero_bg.webp"
            alt="TVS rider leaning on track motorcycle in front of illuminated TVS 3S showroom at twilight"
            width={1080}
            height={341}
            fetchPriority="high"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute right-0 top-0 h-full w-full lg:w-[74%] object-cover object-center select-none pointer-events-none"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-[#040d2a] via-[#0f2664] to-[#1a3478]"
          />
        )}

        {/* Seamless left-to-right midnight-navy fade + subtle electric-blue speed streak */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, #040c29 0%, #061542 28%, rgba(6,21,66,0.78) 42%, rgba(6,21,66,0.12) 60%, transparent 78%)',
          }}
        />
        <div
          aria-hidden="true"
          className="absolute left-0 bottom-[26%] w-[42%] h-[3px] pointer-events-none opacity-80"
          style={{
            background:
              'linear-gradient(90deg, #38bdf8 0%, #2563eb 45%, transparent 100%)',
            boxShadow: '0 0 18px rgba(56,189,248,0.8)',
          }}
        />

        <div className="relative z-10 max-w-[1440px] mx-auto w-full px-5 sm:px-8 lg:px-14 py-12 lg:py-16">
          <div className="max-w-lg space-y-3 sm:space-y-4">
            <TvsLogoLockup size="hero" />

            <div className="space-y-0.5 pt-1">
              <p className="font-display text-2xl sm:text-3xl lg:text-[2.15rem] font-extrabold italic tracking-wide text-white leading-none uppercase">
                Ride The
              </p>
              <div className="relative inline-block">
                <h1 className="font-display text-6xl sm:text-7xl lg:text-[5.25rem] font-black italic tracking-tight text-white leading-[0.88] uppercase drop-shadow-[0_4px_24px_rgba(0,0,0,0.45)]">
                  Next
                </h1>
                <span
                  aria-hidden="true"
                  className="block h-[5px] w-full mt-1 rounded-full"
                  style={{
                    background:
                      'linear-gradient(90deg, #e21836 0%, #f43f5e 65%, transparent 100%)',
                  }}
                />
              </div>
            </div>

            <p className="font-display text-lg sm:text-xl font-bold italic text-white/95 tracking-tight drop-shadow">
              Smarter. Stronger. Together.
            </p>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => setStudioModel('TVS Apache RTR 160')}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold text-white bg-[#e21836] hover:bg-[#c5122d] rounded-full shadow-[0_8px_24px_rgba(226,24,54,0.45)] transition-all whitespace-nowrap shrink-0"
              >
                <span>Explore TVS Bikes</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 5-MODEL LINEUP STRIP + ANGLED "A Ride for Every You" NAVY RIBBON */}
      <section
        className="relative border-b border-slate-200/80 overflow-hidden"
        style={{
          background:
            'linear-gradient(135deg, #f8fafd 0%, #eef3fb 45%, #dbe5f4 100%)',
        }}
      >
        <div className="max-w-[1440px] mx-auto flex flex-col xl:flex-row items-stretch">
          {/* 5 Interactive Model Columns */}
          <div className="flex-1 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-300/70 px-2 sm:px-4 lg:px-6 py-5 sm:py-6">
            {LINEUP_STRIP.map((item) => (
              <button
                key={item.modelKey}
                type="button"
                onClick={() => setStudioModel(item.modelKey)}
                className="group flex flex-col items-center justify-between px-3 py-2 text-center hover:bg-white/60 rounded-xl transition-colors"
                title={`Open ${item.modelKey} in 360° Studio`}
              >
                <div className="h-24 sm:h-28 w-full flex items-center justify-center">
                  <img
                    src={item.imageSrc}
                    alt={item.modelKey}
                    width={192}
                    height={144}
                    loading="eager"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="max-h-24 sm:max-h-28 w-auto object-contain mix-blend-multiply transition-transform duration-200 group-hover:scale-105 select-none"
                  />
                </div>
                <div className="mt-1 space-y-0.5">
                  <div
                    className={`font-display text-lg font-extrabold tracking-tight text-[#07143a] leading-tight group-hover:text-[#e21836] transition-colors ${
                      item.italicStyle ? 'italic' : ''
                    }`}
                  >
                    {item.displayTitle}
                  </div>
                  <div className="text-[11px] font-medium text-slate-600 leading-snug">
                    {item.tagline}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* Right Diagonal Midnight-Navy Callout Ribbon */}
          <div
            className="relative xl:w-[270px] shrink-0 bg-gradient-to-br from-[#07194b] via-[#0d276b] to-[#061233] text-white flex items-center justify-center px-8 py-6 xl:py-0"
            style={{
              clipPath: 'polygon(14% 0, 100% 0, 100% 100%, 0% 100%)',
            }}
          >
            <div className="text-center xl:text-right pl-4">
              <div className="font-display text-2xl sm:text-[1.65rem] font-bold italic leading-tight">
                A Ride
                <span className="block">for Every You</span>
              </div>
              <span
                aria-hidden="true"
                className="inline-block mt-2 h-[3px] w-24 rounded-full bg-gradient-to-r from-[#e21836] to-transparent"
              />
            </div>
          </div>
        </div>
      </section>

      {/* MIDNIGHT NAVY 5-PILLAR TRUST BAR */}
      <section className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-10 pt-5">
        <div
          className="rounded-2xl text-white grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-white/20 shadow-md overflow-hidden"
          style={{
            background:
              'linear-gradient(180deg, #091d50 0%, #051133 100%)',
          }}
        >
          {[
            {
              label: 'Trusted Brand',
              icon: ShieldCheck,
              action: () => setInfoModal('about'),
            },
            {
              label: 'Expert Service',
              icon: Wrench,
              action: openServiceBooking,
            },
            {
              label: 'Genuine Parts',
              icon: Cog,
              action: () => onEnterErp('spares'),
            },
            {
              label: 'Easy Finance',
              icon: Handshake,
              action: () => setEmiModalOpen(true),
            },
            {
              label: 'Dedicated Support',
              icon: Headphones,
              action: () => openTestRideFor(),
            },
          ].map((pillar) => {
            const Icon = pillar.icon;
            return (
              <button
                key={pillar.label}
                type="button"
                onClick={pillar.action}
                className="flex items-center justify-center gap-3 px-4 py-4 hover:bg-white/[0.06] transition-colors text-xs sm:text-sm font-semibold whitespace-nowrap"
              >
                <Icon className="w-6 h-6 text-white/95 shrink-0 stroke-[1.75]" />
                <span>{pillar.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3-CARD PROMO, SERVICE & SHOWROOM ROW */}
      <section className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-10 py-6 flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
          {/* Card 1: Special Offer */}
          <div
            className="relative rounded-2xl overflow-hidden border border-rose-100/90 shadow-sm flex items-stretch min-h-[210px]"
            style={{
              background:
                'linear-gradient(125deg, #fff6f7 0%, #fdf2f4 55%, #ffffff 100%)',
            }}
          >
            {/* Diagonal Crimson Special Offer Ribbon */}
            <div
              className="absolute top-0 left-0 bg-[#d91b38] text-white text-xs font-bold px-5 py-1.5 z-10 shadow-sm"
              style={{
                clipPath: 'polygon(0 0, 100% 0, 86% 100%, 0 100%)',
              }}
            >
              Special Offer
            </div>

            <div className="relative z-10 flex-1 flex flex-col justify-between p-6 pt-12 min-w-0">
              <div className="space-y-1.5">
                <h2 className="font-display text-xl sm:text-[1.4rem] font-extrabold text-[#07143a] leading-tight">
                  Ride Home Happiness with TVS
                </h2>
                <p className="text-xs sm:text-[13px] text-slate-600">
                  Attractive offers on select models.
                </p>
              </div>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={() => setOffersModalOpen(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-full transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Know More</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {!giftImgFailed && (
              <div className="w-[40%] max-w-[190px] shrink-0 flex items-end justify-end overflow-hidden">
                <img
                  src="/assets/landing/ride_next_gift.webp"
                  alt="Festive white gift box with red ribbon"
                  width={216}
                  height={194}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setGiftImgFailed(true)}
                  className="w-full h-full object-cover object-center mix-blend-multiply select-none pointer-events-none"
                />
              </div>
            )}
          </div>

          {/* Card 2: TVS Service Made Easy */}
          <div className="rounded-2xl overflow-hidden bg-[#e6ecf5] border border-slate-200/90 shadow-sm flex items-stretch min-h-[210px]">
            {!serviceImgFailed && (
              <div className="w-[52%] shrink-0 overflow-hidden bg-slate-200">
                <img
                  src="/assets/landing/ride_next_service_tech.webp"
                  alt="TVS certified service technician inspecting motorcycle"
                  width={320}
                  height={198}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setServiceImgFailed(true)}
                  className="w-full h-full object-cover object-center select-none pointer-events-none"
                />
              </div>
            )}
            <div className="flex-1 flex flex-col justify-between p-5 sm:p-6 min-w-0">
              <div className="space-y-2">
                <div className="flex items-start gap-2.5">
                  <Wrench className="w-6 h-6 text-[#07143a] shrink-0 mt-0.5" />
                  <h2 className="font-display text-lg sm:text-[1.25rem] font-extrabold text-[#07143a] leading-tight">
                    TVS Service Made Easy
                  </h2>
                </div>
                <p className="text-xs sm:text-[13px] text-slate-600 leading-snug">
                  Keep your ride always at its best.
                </p>
              </div>
              <div className="pt-4">
                <button
                  type="button"
                  onClick={openServiceBooking}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#07143a] bg-white/70 hover:bg-white border border-[#07143a]/60 rounded-full transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Book Service</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: Visit Our Showroom */}
          <button
            type="button"
            onClick={() => openTestRideFor()}
            className="text-left rounded-2xl overflow-hidden text-white border border-[#0e2664] shadow-md flex items-stretch min-h-[210px] hover:brightness-110 transition-all"
            style={{
              background:
                'linear-gradient(125deg, #07194b 0%, #051133 65%, #040d28 100%)',
            }}
          >
            <div className="flex-1 flex flex-col justify-center gap-3 p-5 sm:p-6 min-w-0">
              <div className="flex items-center gap-2">
                <MapPin className="w-5 h-5 text-[#e21836] fill-[#e21836]/20 shrink-0" />
                <h2 className="font-display text-lg sm:text-xl font-bold leading-tight">
                  Visit Our Showroom
                </h2>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                <MapPin className="w-4 h-4 text-[#f43f5e] shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold text-white">{dealerShortName} TVS Showroom</div>
                  <div>{activeTenant.city} – 492001</div>
                </div>
              </div>
              <div className="flex items-start gap-2.5 text-xs text-slate-200 leading-relaxed">
                <Clock className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                <div>
                  <div>Mon – Sat: 9:00 AM – 8:00 PM</div>
                  <div>Sun: 10:00 AM – 6:00 PM</div>
                </div>
              </div>
            </div>
            {!showroomImgFailed && (
              <div className="hidden sm:block w-[42%] shrink-0 overflow-hidden">
                <img
                  src="/assets/landing/ride_next_showroom_night.webp"
                  alt="Illuminated TVS showroom building at night"
                  width={244}
                  height={194}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setShowroomImgFailed(true)}
                  className="w-full h-full object-cover object-center select-none pointer-events-none"
                />
              </div>
            )}
          </button>
        </div>
      </section>

      {/* DEEP NAVY FOOTER BAR — Built for a Better Tomorrow */}
      <footer className="relative bg-[#06143a] text-white border-t border-white/10 overflow-hidden pb-16 sm:pb-0">
        {/* Decorative diagonal TVS racing stripes bottom-right */}
        <div
          aria-hidden="true"
          className="hidden sm:block pointer-events-none absolute right-0 top-0 bottom-0 w-44"
          style={{
            background:
              'linear-gradient(125deg, transparent 36%, #1d4ed8 36%, #1d4ed8 54%, #e21836 54%, #e21836 78%, #040c29 78%)',
          }}
        />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-4 flex flex-col sm:flex-row items-center justify-between gap-4 sm:pr-32">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
            <TvsLogoLockup size="sm" />
            <span className="h-4 w-px bg-white/30" aria-hidden="true" />
            <span className="font-display text-sm font-semibold italic text-slate-100">
              Built for a Better Tomorrow
            </span>
            <span className="text-[#e21836] font-black text-base leading-none" aria-hidden="true">
              /
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 text-xs text-slate-300">
            <button
              type="button"
              onClick={() => setInfoModal('privacy')}
              className="hover:text-white transition-colors"
            >
              Privacy Policy
            </button>
            <span className="text-white/30" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => setInfoModal('terms')}
              className="hover:text-white transition-colors"
            >
              Terms & Conditions
            </button>
            <span className="text-white/30" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => onEnterErp('overview')}
              className="hover:text-white font-semibold text-[#fda4b6] transition-colors"
            >
              3S ERP Console
            </button>
          </div>
        </div>
      </footer>

      {/* MODAL 1: Interactive 360° Studio Turntable for any clicked bike */}
      {studioModel && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setStudioModel(null)}
        >
          <div
            className="relative w-full max-w-[1100px] bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setStudioModel(null)}
              aria-label="Close 360-degree bike studio"
              className="absolute top-3 right-3 z-30 w-9 h-9 rounded-full bg-white/95 border border-slate-200 text-[#07143a] hover:bg-slate-100 flex items-center justify-center shadow-sm"
            >
              <X className="w-4 h-4" />
            </button>
            <Suspense
              fallback={
                <div className="h-[540px] flex items-center justify-center text-sm text-slate-600">
                  Loading 360° studio turntable...
                </div>
              }
            >
              <TvsBike3DStudio
                selectedModel={studioModel}
                onSelectModel={setStudioModel}
                availableModels={availableModelsForStudio}
                onBookTestRide={(model) => {
                  setStudioModel(null);
                  openTestRideFor(model);
                }}
                onEstimateEmi={(model) => {
                  setStudioModel(null);
                  setEmiModel(model);
                  setEmiModalOpen(true);
                }}
              />
            </Suspense>
          </div>
        </div>
      )}

      {/* MODAL 2: Book a Test Ride (Live ERP Lead Creation) */}
      {testRideModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setTestRideModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#07143a] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Book a Test Ride</h3>
                <p className="text-xs text-slate-300">{dealerShortName} TVS · {activeTenant.city}</p>
              </div>
              <button
                type="button"
                onClick={() => setTestRideModalOpen(false)}
                aria-label="Close test ride modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitTestRide} className="p-6 space-y-4">
              {leadError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {leadError}
                </div>
              )}
              {leadSuccess && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800">
                  {leadSuccess}
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  value={leadName}
                  onChange={(e) => setLeadName(e.target.value)}
                  placeholder="Enter your name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#e21836]"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                <input
                  type="tel"
                  value={leadMobile}
                  onChange={(e) => setLeadMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#e21836]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <select
                    value={leadModel}
                    onChange={(e) => setLeadModel(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#e21836]"
                  >
                    {TVS_MODELS_CATALOG.map((m) => (
                      <option key={m.model} value={m.model}>
                        {m.model}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Date</label>
                  <input
                    type="date"
                    value={leadDate}
                    onChange={(e) => setLeadDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-[#e21836]"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={leadFinance}
                  onChange={(e) => setLeadFinance(e.target.checked)}
                  className="accent-[#e21836]"
                />
                Interested in low-interest TVS Finance & EMI options
              </label>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-bold text-white bg-[#e21836] hover:bg-[#c5122d] rounded-full transition-colors"
              >
                Confirm Test Ride
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Book Service (Live ERP Workshop Appointment) */}
      {serviceModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setServiceModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#07143a] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">TVS Service Made Easy</h3>
                <p className="text-xs text-slate-300">Demo preview — saved in your browser until backend sync is configured</p>
              </div>
              <button
                type="button"
                onClick={() => setServiceModalOpen(false)}
                aria-label="Close service booking modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitService} className="p-6 space-y-4">
              {svcError && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {svcError}
                </div>
              )}
              {svcSuccess && (
                <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900">
                  {svcSuccess}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={svcName}
                    onChange={(e) => setSvcName(e.target.value)}
                    placeholder="Enter your name"
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="tel"
                    value={svcMobile}
                    onChange={(e) => setSvcMobile(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Model</label>
                  <select
                    value={svcModel}
                    onChange={(e) => setSvcModel(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    {TVS_MODELS_CATALOG.map((m) => (
                      <option key={m.model} value={m.model}>
                        {m.model}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reg. Number</label>
                  <input
                    type="text"
                    value={svcRegNo}
                    onChange={(e) => setSvcRegNo(e.target.value)}
                    placeholder="CG-04-AB-1234"
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Service Date</label>
                  <input
                    type="date"
                    value={svcDate}
                    onChange={(e) => setSvcDate(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Time Slot</label>
                  <select
                    value={svcSlot}
                    onChange={(e) => setSvcSlot(e.target.value as typeof svcSlot)}
                    className="w-full px-2.5 py-2 text-xs border border-slate-300 rounded-lg"
                  >
                    <option value="09:30 AM">09:30 AM</option>
                    <option value="11:30 AM">11:30 AM</option>
                    <option value="02:30 PM">02:30 PM</option>
                    <option value="04:30 PM">04:30 PM</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Service Type</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {(['Free Periodic Service', 'Paid Service', 'General Checkup'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSvcType(t)}
                      className={`py-1.5 px-2 text-[11px] font-semibold rounded-lg border transition-colors ${
                        svcType === t
                          ? 'bg-[#07143a] border-[#07143a] text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {t === 'Free Periodic Service' ? 'Free Service' : t}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notes (Optional)</label>
                <input
                  type="text"
                  value={svcNote}
                  onChange={(e) => setSvcNote(e.target.value)}
                  placeholder="Oil change, brake check, washing..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 text-sm font-bold text-white bg-[#07143a] hover:bg-[#0f2664] rounded-full transition-colors"
              >
                Confirm Service Slot
              </button>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Special Offers */}
      {offersModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setOffersModalOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#d91b38] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Special Showroom Offers</h3>
                <p className="text-xs text-rose-100">Valid this month at {dealerShortName} TVS</p>
              </div>
              <button
                type="button"
                onClick={() => setOffersModalOpen(false)}
                aria-label="Close offers modal"
                className="p-1.5 text-rose-100 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              {SPECIAL_OFFERS.map((offer) => (
                <div
                  key={offer.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-display text-sm font-bold text-[#07143a]">
                      {offer.title}
                    </div>
                  </div>
                  <div className="text-[11px] font-semibold text-[#d91b38]">{offer.models}</div>
                  <p className="text-xs text-slate-600">{offer.benefit}</p>
                </div>
              ))}
              <button
                type="button"
                onClick={() => {
                  setOffersModalOpen(false);
                  openTestRideFor();
                }}
                className="w-full mt-2 py-2.5 text-sm font-bold text-white bg-[#07143a] hover:bg-[#0f2664] rounded-full transition-colors"
              >
                Claim Offer & Book Test Ride
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: Quick EMI Calculator */}
      {emiModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEmiModalOpen(false)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#07143a] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold">Easy Finance & EMI</h3>
                <p className="text-xs text-slate-300">Illustrative 8.99% p.a. reducing balance</p>
              </div>
              <button
                type="button"
                onClick={() => setEmiModalOpen(false)}
                aria-label="Close EMI modal"
                className="p-1.5 text-slate-300 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Select Model</label>
                <select
                  value={emiModel}
                  onChange={(e) => setEmiModel(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {TVS_MODELS_CATALOG.map((m) => (
                    <option key={m.model} value={m.model}>
                      {m.model} — {formatINR(m.price)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <div className="flex justify-between text-xs font-semibold text-slate-700">
                  <span>Down Payment ({emiDownPct}%)</span>
                  <span className="font-mono tabular-nums">{formatINR(emiSummary.downPayment)}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={60}
                  step={5}
                  value={emiDownPct}
                  onChange={(e) => setEmiDownPct(Number(e.target.value))}
                  className="w-full accent-[#e21836]"
                />
              </div>
              <div className="flex gap-2">
                {[12, 24, 36, 48].map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setEmiTenure(t)}
                    className={`flex-1 py-1.5 text-xs font-semibold rounded-lg border ${
                      emiTenure === t
                        ? 'bg-[#07143a] border-[#07143a] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {t} mo
                  </button>
                ))}
              </div>
              <div className="rounded-xl bg-[#f3f6fb] border border-slate-200 p-4 text-center space-y-1">
                <div className="text-xs text-slate-600">Estimated Monthly EMI</div>
                <div className="font-display text-3xl font-extrabold text-[#e21836] tabular-nums">
                  {formatINR(emiSummary.emi)}/mo
                </div>
                <div className="text-[11px] font-mono text-slate-500 tabular-nums">
                  Est. On-Road {formatINR(emiSummary.onRoad)} · Loan {formatINR(emiSummary.principal)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmiModalOpen(false);
                  openTestRideFor(emiModel);
                }}
                className="w-full py-2.5 text-sm font-bold text-white bg-[#e21836] hover:bg-[#c5122d] rounded-full transition-colors"
              >
                Apply & Book Test Ride
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 6: About / Privacy / Terms */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#07143a]">
                {infoModal === 'about'
                  ? `About ${dealerShortName} TVS`
                  : infoModal === 'privacy'
                  ? 'Privacy Policy'
                  : 'Terms & Conditions'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                aria-label="Close modal"
                className="p-1 text-slate-500 hover:text-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {infoModal === 'about'
                ? `${activeTenant.dealershipName} (Code ${activeTenant.dealerCode}) is an authorised TVS 3S dealership in ${activeTenant.city}, integrating Showroom Sales, Certified Service Workshop, Genuine Spare Parts, Warranty Claims, and transparent GST billing.`
                : infoModal === 'privacy'
                ? 'In this demo preview, booking and service forms save entries only inside your own browser so no visitor data leaves your device. Replace this notice with the dealership’s approved privacy policy before going live.'
                : 'Indicative ex-showroom prices, finance rates, and promotional offers are subject to change as per TVS Motor Company guidelines, RTO levies, and financier eligibility at the time of invoicing.'}
            </p>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="px-4 py-2 text-xs font-bold text-white bg-[#07143a] rounded-full"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
