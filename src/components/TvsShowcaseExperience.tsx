import { Suspense, useMemo, useRef, useState } from 'react';
import { motion, useScroll, useSpring, useTransform } from 'motion/react';
import {
  ArrowRight,
  BatteryCharging,
  Box,
  CalendarCheck,
  CheckCircle2,
  Clock,
  Gauge,
  LayoutDashboard,
  MapPin,
  Menu,
  Percent,
  Phone,
  Settings,
  ShieldCheck,
  Star,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { TVS_MODELS_CATALOG } from '../data/seedData';
import { getTvsBikeArtwork } from '../data/tvsBikeMedia';
import { ErpStore } from '../store/erpStore';
import { NavSection } from '../types/erp';
import { formatINR } from '../utils/format';
import { lazyWithRetry } from '../utils/lazyWithRetry';
import { useBackDismiss } from '../utils/navigationHistory';

const TvsBike3DStudio = lazyWithRetry(() =>
  import('./TvsBike3DStudio').then((m) => ({ default: m.TvsBike3DStudio }))
);

interface TvsShowcaseExperienceProps {
  store: ErpStore;
  onEnterErp: (tab?: NavSection) => void;
}

type VehicleCategory = 'All' | 'Motorcycles' | 'Scooters' | 'Electric EV';

interface ShowcaseVehicle {
  model: string;
  variant: string;
  colour: string;
  price: number;
  freeServices: number;
  category: Exclude<VehicleCategory, 'All'>;
  headlineSpec: string;
  powerMetric: string;
  efficiencyMetric: string;
  techTag: string;
  accentHex: string;
  inStockCount: number;
}

interface DealershipHotspot {
  id: string;
  label: string;
  xPct: string;
  yPct: string;
  title: string;
  metric: string;
  detail: string;
  targetTab: NavSection;
}

const MODEL_META: Record<
  string,
  {
    category: Exclude<VehicleCategory, 'All'>;
    headlineSpec: string;
    powerMetric: string;
    efficiencyMetric: string;
    techTag: string;
    accentHex: string;
  }
> = {
  'TVS Apache RTR 160': {
    category: 'Motorcycles',
    headlineSpec: '159.7 cc Oil-Cooled · 4V RT-Fi',
    powerMetric: '17.55 PS @ 9250 RPM',
    efficiencyMetric: '3 Ride Modes · Dual ABS',
    techTag: 'Race-Tuned Slipper Clutch',
    accentHex: '#d91b38',
  },
  'TVS Raider 125': {
    category: 'Motorcycles',
    headlineSpec: '124.8 cc 3V · Reverse LCD / TFT',
    powerMetric: '11.38 PS · 0–60 in 5.9 s',
    efficiencyMetric: 'SmartXonnect Voice Assist',
    techTag: 'Eco & Power Dual Modes',
    accentHex: '#0f1f4b',
  },
  'TVS StaR City+': {
    category: 'Motorcycles',
    headlineSpec: '109.7 cc ET-Fi · Sync Braking',
    powerMetric: '8.19 PS · 8.7 Nm Torque',
    efficiencyMetric: '15% Higher Mileage',
    techTag: 'LED Headlamp · USB Port',
    accentHex: '#1d3a80',
  },
  'TVS Jupiter': {
    category: 'Scooters',
    headlineSpec: '113.3 cc iGO Assist · SmartXonnect',
    powerMetric: '33 L Dual-Helmet Storage',
    efficiencyMetric: 'Front Fuel Fill · MetalMax',
    techTag: 'Turn-by-Turn Navigation',
    accentHex: '#1e4e8c',
  },
  'TVS NTorq 125': {
    category: 'Scooters',
    headlineSpec: '124.8 cc RaceXP · 3-Valve RT-Fi',
    powerMetric: '10.2 PS · 98 km/h Top Speed',
    efficiencyMetric: '60+ SmartXonnect Telemetry',
    techTag: 'Street & Race Ride Modes',
    accentHex: '#d91b38',
  },
  'TVS iQube S': {
    category: 'Electric EV',
    headlineSpec: '3.4 kWh IP67 Li-Ion · Hub Motor',
    powerMetric: '100 km Real-World Range',
    efficiencyMetric: '0–80% Charge in 2h 50m',
    techTag: '7" TFT · Q-Park Reverse',
    accentHex: '#0f9d58',
  },
  'TVS XL100': {
    category: 'Scooters',
    headlineSpec: '99.7 cc Heavy Duty · i-Touchstart',
    powerMetric: '130 kg Payload Capacity',
    efficiencyMetric: 'Detachable Rear Seat',
    techTag: 'Eco-Thrust Fuel Injection',
    accentHex: '#334155',
  },
};

const DEALERSHIP_HOTSPOTS: DealershipHotspot[] = [
  {
    id: 'apache-bay',
    label: '01',
    xPct: '21%',
    yPct: '53%',
    title: 'Apache Racing & Test-Ride Paddock',
    metric: 'Instant VIN Allocation',
    detail: 'Dedicated test-ride fleet for Apache RTR 160 4V, Raider 125, and NTorq RaceXP with digital KYC gate pass.',
    targetTab: 'showroom',
  },
  {
    id: 'solar-canopy',
    label: '02',
    xPct: '62%',
    yPct: '25%',
    title: 'Solar-Powered 3S Flagship Showroom',
    metric: 'Zero-Emission Showroom',
    detail: 'Rooftop solar micro-grid powers our customer lounge, digital Vahan desk, and EV charging bays.',
    targetTab: 'overview',
  },
  {
    id: 'ev-charger',
    label: '03',
    xPct: '63%',
    yPct: '72%',
    title: 'TVS iQube EV Fast-Charge Dock',
    metric: '1.5 kW Rapid Top-Up',
    detail: 'Complimentary quick charging for TVS iQube owners with battery health diagnostics and SmartXonnect pairing.',
    targetTab: 'showroom',
  },
  {
    id: 'service-bay',
    label: '04',
    xPct: '78%',
    yPct: '49%',
    title: 'Authorized 3S Express Workshop',
    metric: '60-Min Express Service',
    detail: 'Factory-certified TVS technicians, genuine barcode-tracked spares, and automated free-service warranty claims.',
    targetTab: 'workshop',
  },
];

const HERO_EASE = [0.16, 1, 0.3, 1] as const;

/** Minimal geometric TVS-style galloping mark + brand wordmark */
function TvsBrandWordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <span className="font-display text-lg font-extrabold italic tracking-tight text-[#0f1f4b]">
        TVS
      </span>
      <svg
        width="26"
        height="16"
        viewBox="0 0 36 22"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M3 16.5C8.5 14 14 9.2 19.5 7.5C22.2 6.7 25.4 6.5 28.5 4.2C29.8 3.2 31.2 4.1 30.5 5.6C29.4 7.7 27.2 8.7 25.2 9.4C27.5 10.6 29.8 12.2 33 15.2C30.1 14.9 27.6 14 25.3 12.6C22.1 13.7 18.6 15.1 14.5 17.5C15.9 14.7 16.9 13.2 18.1 11.7C13.6 13.1 9.1 15.5 3 16.5Z"
          fill="#d91b38"
        />
      </svg>
      <span className="h-4 w-px bg-slate-300" aria-hidden="true" />
      <span className="font-display text-sm font-bold tracking-tight text-[#0f1f4b]">
        APEX TVS
      </span>
    </span>
  );
}

/** Custom animated automotive silhouette illustration tailored per TVS segment */
function AnimatedVehicleVector({
  category,
  accentHex,
}: {
  category: Exclude<VehicleCategory, 'All'>;
  accentHex: string;
}) {
  const isEv = category === 'Electric EV';
  const isMoto = category === 'Motorcycles';

  return (
    <div className="relative h-40 w-full overflow-hidden rounded-lg bg-gradient-to-br from-[#f6f9fe] via-[#ffffff] to-[#edf3fb] border border-slate-200/80 flex items-center justify-center">
      {/* Subtle racing speed lines animating horizontally on hover */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-50">
        <div
          className="tvs-speed-beam absolute top-8 left-0 h-px w-28"
          style={{ background: `linear-gradient(90deg, transparent, ${accentHex}, transparent)` }}
        />
        <div
          className="tvs-speed-beam absolute top-20 left-0 h-px w-20"
          style={{
            background: 'linear-gradient(90deg, transparent, #0f1f4b, transparent)',
            animationDelay: '1.1s',
          }}
        />
        <div
          className="tvs-speed-beam absolute bottom-10 left-0 h-px w-32"
          style={{
            background: `linear-gradient(90deg, transparent, ${accentHex}, transparent)`,
            animationDelay: '2.1s',
          }}
        />
      </div>

      {/* Road baseline */}
      <div className="absolute bottom-6 left-6 right-6 h-px bg-slate-200" />

      <svg
        viewBox="0 0 260 120"
        className="relative z-10 w-56 h-28 transition-transform duration-300 group-hover:translate-x-1"
        fill="none"
        aria-hidden="true"
      >
        {/* Headlamp illumination cone on hover */}
        <path
          d="M210 46 L254 34 L254 64 L210 54 Z"
          fill={isEv ? 'rgba(15,157,88,0.14)' : 'rgba(217,27,56,0.12)'}
          className="opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        />

        {isMoto ? (
          <>
            {/* Sport Motorcycle Frame & Sculpted Tank (Apache / Raider style) */}
            <path
              d="M66 64 L96 42 L148 40 L182 48 L194 36 L206 42 L192 58 L166 76 L108 76 Z"
              fill="#0f1f4b"
            />
            <path
              d="M114 40 L152 38 L178 48 L158 60 L122 56 Z"
              fill={accentHex}
            />
            {/* Tail cowl & race stripe */}
            <path d="M52 50 L98 42 L86 58 L58 58 Z" fill={accentHex} />
            {/* Front USD Fork */}
            <line x1="184" y1="44" x2="202" y2="86" stroke="#42526b" strokeWidth="4.5" strokeLinecap="round" />
            {/* Exhaust & Swingarm */}
            <path d="M62 84 L118 76" stroke="#42526b" strokeWidth="4.5" strokeLinecap="round" />
            <path d="M62 72 L106 82" stroke="#94a3b8" strokeWidth="3.5" strokeLinecap="round" />
            {/* Windshield & LED DRL */}
            <path d="M188 34 L204 28 L208 42" stroke="#0f1f4b" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="206" cy="46" r="3" fill="#ffffff" />
          </>
        ) : (
          <>
            {/* Modern Smart Scooter / EV iQube Body */}
            <path
              d="M64 62 C72 44 108 42 136 52 L144 74 L172 74 L178 42 L198 44 L204 76 L184 86 L74 86 Z"
              fill={isEv ? '#ffffff' : '#0f1f4b'}
              stroke={isEv ? '#0f1f4b' : 'none'}
              strokeWidth={isEv ? '2.2' : '0'}
            />
            {/* Side accent panel */}
            <path
              d="M72 62 C82 52 114 52 132 60 L126 76 L72 76 Z"
              fill={accentHex}
            />
            {/* Seat */}
            <path d="M74 48 C92 43 118 44 134 50 L128 56 L72 54 Z" fill="#17274d" />
            {/* Front Shield & Handlebar */}
            <path d="M182 32 L196 32 L192 44" stroke="#0f1f4b" strokeWidth="3" strokeLinecap="round" />
            <rect x="197" y="45" width="7" height="10" rx="2" fill={isEv ? '#0f9d58' : accentHex} />
            {/* EV Energy Indicator on iQube */}
            {isEv && (
              <path
                d="M104 61 L99 69 L104 69 L101 76 L110 67 L105 67 Z"
                fill="#ffffff"
              />
            )}
          </>
        )}

        {/* Rear Alloy Wheel (Rotates smoothly on hover) */}
        <g className="tvs-wheel-spin-hover">
          <circle cx="72" cy="86" r="20" stroke="#0f1f4b" strokeWidth="5" fill="#ffffff" />
          <circle cx="72" cy="86" r="12" stroke={accentHex} strokeWidth="1.5" strokeDasharray="5 4" />
          <line x1="72" y1="69" x2="72" y2="103" stroke="#5d6e87" strokeWidth="1.8" />
          <line x1="55" y1="86" x2="89" y2="86" stroke="#5d6e87" strokeWidth="1.8" />
          <line x1="60" y1="74" x2="84" y2="98" stroke="#5d6e87" strokeWidth="1.4" />
          <line x1="84" y1="74" x2="60" y2="98" stroke="#5d6e87" strokeWidth="1.4" />
          <circle cx="72" cy="86" r="4" fill="#0f1f4b" />
        </g>

        {/* Front Alloy Wheel (Rotates smoothly on hover) */}
        <g className="tvs-wheel-spin-hover">
          <circle cx="200" cy="86" r="20" stroke="#0f1f4b" strokeWidth="5" fill="#ffffff" />
          <circle cx="200" cy="86" r="12" stroke={accentHex} strokeWidth="1.5" strokeDasharray="5 4" />
          <line x1="200" y1="69" x2="200" y2="103" stroke="#5d6e87" strokeWidth="1.8" />
          <line x1="183" y1="86" x2="217" y2="86" stroke="#5d6e87" strokeWidth="1.8" />
          <line x1="188" y1="74" x2="212" y2="98" stroke="#5d6e87" strokeWidth="1.4" />
          <line x1="212" y1="74" x2="188" y2="98" stroke="#5d6e87" strokeWidth="1.4" />
          <circle cx="200" cy="86" r="4" fill="#0f1f4b" />
        </g>
      </svg>
    </div>
  );
}

export function TvsShowcaseExperience({ store, onEnterErp }: TvsShowcaseExperienceProps) {
  const { state, financials, ledger, activeTenant } = store;

  // Scroll-linked motion progress & hero depth
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 160, damping: 28, restDelta: 0.001 });
  const heroRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress: heroProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const heroImageY = useTransform(heroProgress, [0, 1], [0, 32]);

  // Interactive UI states
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  useBackDismiss(mobileNavOpen, () => setMobileNavOpen(false), 'showcase-mobile-nav');
  const [selectedCategory, setSelectedCategory] = useState<VehicleCategory>('All');
  const [selected3DModel, setSelected3DModel] = useState<string>(TVS_MODELS_CATALOG[1].model);
  const [failedThumbModels, setFailedThumbModels] = useState<Record<string, boolean>>({});
  const [activeHotspotId, setActiveHotspotId] = useState<string>(DEALERSHIP_HOTSPOTS[0].id);
  const [clusterMode, setClusterMode] = useState<'race' | 'ev'>('race');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  // Interactive EMI Calculator state
  const [emiModelName, setEmiModelName] = useState<string>(TVS_MODELS_CATALOG[1].model);
  const [downPaymentPct, setDownPaymentPct] = useState<number>(20);
  const [tenureMonths, setTenureMonths] = useState<number>(36);
  const [interestRate, setInterestRate] = useState<number>(9.5);

  // Interactive Test Ride / Booking Form (wired to store.createSalesLead)
  const [leadName, setLeadName] = useState('');
  const [leadMobile, setLeadMobile] = useState('');
  const [leadModel, setLeadModel] = useState<string>(TVS_MODELS_CATALOG[1].model);
  const [leadMode, setLeadMode] = useState<'Showroom Visit' | 'Doorstep Test Ride'>('Showroom Visit');
  const [leadDate, setLeadDate] = useState('2026-12-14');
  const [leadFinance, setLeadFinance] = useState(true);
  const [leadError, setLeadError] = useState<string | null>(null);
  const [leadConfirmation, setLeadConfirmation] = useState<string | null>(null);

  // Interactive Express Service Booking Form (wired to local browser demo store)
  const [svcName, setSvcName] = useState('');
  const [svcMobile, setSvcMobile] = useState('');
  const [svcModel, setSvcModel] = useState<string>(TVS_MODELS_CATALOG[0].model);
  const [svcRegNo, setSvcRegNo] = useState('');
  const [svcDate, setSvcDate] = useState('2026-12-15');
  const [svcSlot, setSvcSlot] = useState('10:00 AM — Express Bay');
  const [svcType, setSvcType] = useState<'Free Periodic Service' | 'Paid Service' | 'General Checkup'>(
    'Free Periodic Service'
  );
  const [svcNote, setSvcNote] = useState('');
  const [svcError, setSvcError] = useState<string | null>(null);
  const [svcConfirmation, setSvcConfirmation] = useState<string | null>(null);

  // Live ERP derived data
  const vehiclesInStockTotal = useMemo(
    () => state.vehicles.filter((v) => v.status === 'In Stock').length,
    [state.vehicles]
  );

  const openWorkshopJobs = useMemo(
    () => state.jobCards.filter((j) => j.stage !== 'Billed & Delivered').length,
    [state.jobCards]
  );

  const showcaseVehicles: ShowcaseVehicle[] = useMemo(() => {
    return TVS_MODELS_CATALOG.map((item) => {
      const meta = MODEL_META[item.model] || {
        category: 'Motorcycles' as const,
        headlineSpec: item.variant,
        powerMetric: 'TVS Engineering',
        efficiencyMetric: `${item.freeServices} Free Services`,
        techTag: item.colour,
        accentHex: '#0f1f4b',
      };
      const inStockCount = state.vehicles.filter(
        (v) => v.model === item.model && v.status === 'In Stock'
      ).length;
      return {
        ...item,
        ...meta,
        inStockCount,
      };
    });
  }, [state.vehicles]);

  const filteredVehicles = useMemo(() => {
    if (selectedCategory === 'All') return showcaseVehicles;
    return showcaseVehicles.filter((v) => v.category === selectedCategory);
  }, [showcaseVehicles, selectedCategory]);

  const selectedEmiVehicle = useMemo(
    () => TVS_MODELS_CATALOG.find((m) => m.model === emiModelName) || TVS_MODELS_CATALOG[1],
    [emiModelName]
  );

  const emiSummary = useMemo(() => {
    const exShowroom = selectedEmiVehicle.price;
    const isEv = selectedEmiVehicle.model.includes('iQube');
    const rtoCharges = Math.round(exShowroom * (isEv ? 0.025 : 0.095));
    const insurance = Math.round(exShowroom * 0.055);
    const onRoadPrice = exShowroom + rtoCharges + insurance;
    const downPayment = Math.round((onRoadPrice * downPaymentPct) / 100);
    const loanAmount = Math.max(0, onRoadPrice - downPayment);
    const monthlyRate = interestRate / 12 / 100;
    const emi =
      monthlyRate > 0
        ? Math.round(
            (loanAmount * monthlyRate * Math.pow(1 + monthlyRate, tenureMonths)) /
              (Math.pow(1 + monthlyRate, tenureMonths) - 1)
          )
        : Math.round(loanAmount / tenureMonths);
    const totalPayable = emi * tenureMonths;
    const totalInterest = Math.max(0, totalPayable - loanAmount);
    const principalPct = totalPayable > 0 ? Math.round((loanAmount / totalPayable) * 100) : 100;

    return {
      exShowroom,
      rtoCharges,
      insurance,
      onRoadPrice,
      downPayment,
      loanAmount,
      emi,
      totalInterest,
      principalPct,
    };
  }, [selectedEmiVehicle, downPaymentPct, tenureMonths, interestRate]);

  const activeHotspot =
    DEALERSHIP_HOTSPOTS.find((h) => h.id === activeHotspotId) || DEALERSHIP_HOTSPOTS[0];

  const scrollToSection = (id: string) => {
    setMobileNavOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleBookModelClick = (modelName: string) => {
    setLeadModel(modelName);
    setLeadConfirmation(null);
    scrollToSection('book-test-ride');
  };

  const handleEstimateModelEmi = (modelName: string) => {
    setEmiModelName(modelName);
    scrollToSection('finance-emi');
  };

  const handleInspectModelIn3D = (modelName: string) => {
    setSelected3DModel(modelName);
    scrollToSection('studio-3d');
  };

  const handleSubmitTestRide = (e: React.FormEvent) => {
    e.preventDefault();
    setLeadError(null);
    const cleanName = leadName.trim();
    const digitsOnly = leadMobile.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setLeadError('Please enter your full name.');
      return;
    }
    if (digitsOnly.length < 10) {
      setLeadError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    const chosen = TVS_MODELS_CATALOG.find((m) => m.model === leadModel) || TVS_MODELS_CATALOG[0];
    store.createSalesLead({
      customerName: cleanName,
      mobile: leadMobile.trim(),
      model: chosen.model,
      variant: chosen.variant,
      stage: 'Test Drive',
      notes: `${leadMode} requested for ${leadDate} via Apex TVS Flagship Showcase`,
      financeRequired: leadFinance,
    });
    setLeadConfirmation(
      `Saved in this browser (demo preview) for ${cleanName} — ${chosen.model} (${leadDate} · ${leadMode}). Live dealership CRM submission is not connected yet.`
    );
    setLeadName('');
    setLeadMobile('');
  };

  const handleSubmitServiceBooking = (e: React.FormEvent) => {
    e.preventDefault();
    setSvcError(null);
    const cleanName = svcName.trim();
    const digits = svcMobile.replace(/\D/g, '');
    if (cleanName.length < 2) {
      setSvcError('Please enter your full name.');
      return;
    }
    if (digits.length < 10) {
      setSvcError('Please enter a valid 10-digit Indian mobile number.');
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
      notes: `${svcNote.trim() || 'Requested via online Express Service form'} — Visitor: ${cleanName} (${svcMobile.trim()})`,
    });
    setSvcConfirmation(
      `Saved in this browser (demo preview) for ${cleanName} — ${svcModel} (${regClean}) on ${svcDate} at ${svcSlot}. Live workshop queue sync is not connected yet.`
    );
    setSvcName('');
    setSvcMobile('');
    setSvcRegNo('');
    setSvcNote('');
  };

  return (
    <div className="min-h-screen bg-[#f8fafd] text-[#0f1f4b] flex flex-col">
      {/* Scroll-linked TVS Racing Red progress hairline */}
      <motion.div
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[3px] bg-[#d91b38] origin-left z-50 pointer-events-none"
      />

      {/* Sticky Top Navigation Bar (Clean 3-Zone Contract inspired by reference) */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Single clean TVS + Apex TVS wordmark */}
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-left focus-visible:rounded"
            aria-label="Apex TVS Home"
          >
            <TvsBrandWordmark />
          </button>

          {/* Zone 2: Clean single-line section links */}
          <nav
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-slate-600"
            aria-label="Showroom navigation"
          >
            <button
              type="button"
              onClick={() => scrollToSection('lineup')}
              className="hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
            >
              Lineup
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('engineering')}
              className="hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
            >
              Engineering
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('finance-emi')}
              className="hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
            >
              Finance
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('service-3s')}
              className="hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
            >
              Service
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('book-test-ride')}
              className="hover:text-[#d91b38] transition-colors whitespace-nowrap shrink-0"
            >
              Showroom
            </button>
          </nav>

          {/* Zone 3: 3S ERP Console Switch + Primary TVS Red CTA */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onEnterErp('overview')}
              className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0f1f4b] bg-white border border-slate-300 rounded-full hover:border-[#0f1f4b] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-[#0f1f4b]" />
              3S ERP Console
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('book-test-ride')}
              className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              Book Test Ride
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((v) => !v)}
              aria-label="Toggle mobile menu"
              className="lg:hidden p-2 text-slate-600 hover:text-[#0f1f4b] rounded-md"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileNavOpen && (
          <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2">
            {[
              { id: 'lineup', label: '2027 Lineup' },
              { id: 'engineering', label: 'TVS Engineering & Telemetry' },
              { id: 'finance-emi', label: 'Finance & EMI Calculator' },
              { id: 'service-3s', label: '3S Express Service' },
              { id: 'book-test-ride', label: 'Book Test Ride & Showroom' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollToSection(item.id)}
                className="block w-full text-left px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 rounded-md"
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onEnterErp('overview')}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0f1f4b] rounded-md"
            >
              <LayoutDashboard className="w-4 h-4" />
              Open Full 3S Dealership ERP Console
            </button>
          </div>
        )}
      </header>

      {/* SECTION 1: HERO SHOWCASE (Image-Inspired Luminous TVS Smart Mobility Stage) */}
      <section ref={heroRef} className="tvs-hero-canvas relative overflow-hidden border-b border-slate-200/80">
        {/* Subtle automotive racing grid accent in background */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              'radial-gradient(#cbd5e1 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />

        <div className="relative max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Left Copy Column */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: HERO_EASE }}
              className="lg:col-span-5 space-y-6"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
                <span className="text-[#d91b38]">Authorized TVS 3S Partner</span>
                <span aria-hidden="true">·</span>
                <span>2027 Lineup</span>
                <span aria-hidden="true">·</span>
                <span>{activeTenant.city}</span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl xl:text-[3.75rem] font-bold tracking-tight leading-[1.06] text-[#0f1f4b]">
                Ride Into{' '}
                <span className="block text-[#d91b38]">Smart Mobility</span>
              </h1>

              <p className="text-base sm:text-[17px] leading-relaxed text-slate-600 max-w-lg">
                Experience race-bred Apache performance, connected Jupiter intelligence, and TVS iQube
                electric innovation — backed by real-time VIN inventory and factory-certified 3S service.
              </p>

              {/* Primary & Secondary Action Pair */}
              <div className="flex flex-wrap items-center gap-3.5 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToSection('book-test-ride')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-full shadow-sm transition-all whitespace-nowrap shrink-0"
                >
                  Book Now
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('lineup')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-[#0f1f4b] bg-white border-2 border-[#0f1f4b] hover:bg-[#0f1f4b] hover:text-white rounded-full transition-all whitespace-nowrap shrink-0"
                >
                  Explore Models
                </button>
              </div>

              {/* Clean Unboxed Proof Line */}
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs sm:text-sm text-slate-600 pt-1">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#0f1f4b]">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  4.8/5 Rating
                </span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span>50,000+ Happy Riders</span>
                <span aria-hidden="true" className="text-slate-300">·</span>
                <span className="font-mono tabular-nums font-medium text-[#0f1f4b]">
                  {vehiclesInStockTotal} VINs Ready for Delivery
                </span>
              </div>
            </motion.div>

            {/* Right Hero Stage: Isometric TVS 3S Dealership Visual with Interactive Hotspots */}
            <motion.div
              style={{ y: heroImageY }}
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.55, ease: HERO_EASE }}
              className="lg:col-span-7"
            >
              <div className="relative rounded-2xl bg-white/80 border border-slate-200/80 p-3 sm:p-4">
                <div className="relative overflow-hidden rounded-xl bg-[#f7fafe]">
                  {!heroImgFailed ? (
                    <img
                      src="/assets/aistudio/tvs_3s_showroom_isometric.webp"
                      alt="Authorized TVS 3S Dealership Isometric Showroom, EV Charging Station, and Service Workshop"
                      width={1380}
                      height={1090}
                      fetchPriority="high"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="w-full h-auto block select-none"
                    />
                  ) : (
                    <div className="aspect-[16/10] w-full flex flex-col items-center justify-center bg-gradient-to-br from-[#0f1f4b] to-[#1d3a80] text-white p-8 text-center">
                      <Gauge className="w-12 h-12 text-[#fda4b6] mb-3" />
                      <div className="font-display text-lg font-bold">Apex TVS Flagship 3S Showroom</div>
                      <p className="text-xs text-slate-300 mt-1">Sales · Service · Genuine Spares · EV Fast-Charge</p>
                    </div>
                  )}

                  {/* Interactive 3S Dealership Hotspots mapped onto the isometric illustration */}
                  {DEALERSHIP_HOTSPOTS.map((spot) => {
                    const isSelected = activeHotspot.id === spot.id;
                    return (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => setActiveHotspotId(spot.id)}
                        aria-label={`Inspect ${spot.title}`}
                        style={{ left: spot.xPct, top: spot.yPct }}
                        className={`hidden sm:flex absolute -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full items-center justify-center font-mono text-[11px] font-bold transition-transform duration-200 ${
                          isSelected
                            ? 'bg-[#d91b38] text-white scale-110 ring-4 ring-[#d91b38]/25'
                            : 'bg-[#0f1f4b]/90 text-white hover:bg-[#d91b38] hover:scale-105'
                        }`}
                      >
                        {spot.label}
                      </button>
                    );
                  })}
                </div>

                {/* Contextual 3S Hotspot Telemetry Readout */}
                <div className="mt-3 px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-[#d91b38]">{activeHotspot.label}</span>
                      <span className="font-semibold text-[#0f1f4b]">{activeHotspot.title}</span>
                      <span aria-hidden="true" className="text-slate-300">·</span>
                      <span className="font-mono text-slate-600">{activeHotspot.metric}</span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{activeHotspot.detail}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {DEALERSHIP_HOTSPOTS.map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        onClick={() => setActiveHotspotId(spot.id)}
                        className={`px-2 py-1 text-[11px] font-mono rounded transition-colors ${
                          activeHotspot.id === spot.id
                            ? 'bg-[#0f1f4b] text-white'
                            : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-400'
                        }`}
                      >
                        {spot.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* Full-Width 4-Column Authorized 3S Trust Strip (directly matching attached design) */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.12, ease: HERO_EASE }}
            className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {[
              {
                icon: ShieldCheck,
                title: 'Authorized 3S Dealer',
                detail: `TVS Code ${activeTenant.dealerCode} · Direct Factory VINs`,
              },
              {
                icon: Percent,
                title: 'Easy EMI Options',
                detail: 'TVS Credit & HDFC instant approval from 7.9% p.a.',
              },
              {
                icon: Settings,
                title: 'Genuine TVS Spares',
                detail: `${state.spareParts.length} barcode-verified OEM SKU lines in stock`,
              },
              {
                icon: Wrench,
                title: 'Express 3S Service',
                detail: '60-minute periodic bays · Automated warranty claims',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="bg-white border border-slate-200 rounded-xl p-4 flex items-start gap-3.5 hover:border-slate-300 transition-colors"
                >
                  <div className="w-10 h-10 rounded-lg bg-[#f1f5fb] border border-slate-200/80 flex items-center justify-center shrink-0 text-[#0f1f4b]">
                    <Icon className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#0f1f4b]">{item.title}</div>
                    <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{item.detail}</p>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </div>
      </section>

      {/* SECTION 2: INTERACTIVE 3D STUDIO & TVS 2027 LINEUP SHOWCASE */}
      <section id="lineup" className="py-16 lg:py-20 bg-white border-b border-slate-200/80">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="space-y-2 max-w-2xl">
              <div className="text-xs font-semibold text-[#d91b38]">01. Interactive 3D Showroom & 2027 Lineup</div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f1f4b]">
                Precision Machines for Every Indian Road
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Spin each model through a matched multi-angle 360° studio turntable with drag, auto-spin, and zoom controls, or switch to Hotspots to inspect interactive engineering callouts.
              </p>
            </div>

            {/* Interactive Category Filter Control */}
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start md:self-auto">
              {(['All', 'Motorcycles', 'Scooters', 'Electric EV'] as VehicleCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    selectedCategory === cat
                      ? 'bg-white text-[#0f1f4b] shadow-sm'
                      : 'text-slate-600 hover:text-[#0f1f4b]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Flagship Interactive Multi-Angle 360° Studio Turntable & Hotspots Viewer */}
          <div id="studio-3d" className="mb-10 scroll-mt-20">
            <Suspense
              fallback={
                <div className="w-full h-[540px] sm:h-[600px] lg:h-[640px] rounded-2xl bg-[#f3f5f8] border border-slate-200 flex flex-col items-center justify-center text-[#0f1f4b] p-6">
                  <div className="font-display text-lg font-bold">Loading TVS 360° Studio</div>
                  <p className="text-xs text-slate-500 mt-1">
                    Preparing multi-angle studio turntable and showroom controls...
                  </p>
                </div>
              }
            >
              <TvsBike3DStudio
                selectedModel={selected3DModel}
                onSelectModel={setSelected3DModel}
                availableModels={showcaseVehicles}
                onBookTestRide={handleBookModelClick}
                onEstimateEmi={handleEstimateModelEmi}
              />
            </Suspense>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVehicles.map((v, idx) => {
              const artwork = getTvsBikeArtwork(v.model);
              const imgFailed = Boolean(failedThumbModels[v.model]);
              const isSelectedInStudio = selected3DModel === v.model;
              return (
                <motion.article
                  key={v.model}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.15 }}
                  transition={{ duration: 0.4, delay: Math.min(idx * 0.06, 0.24), ease: HERO_EASE }}
                  className={`group bg-white border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                    isSelectedInStudio
                      ? 'border-[#d91b38] ring-1 ring-[#d91b38]/20'
                      : 'border-slate-200 hover:border-[#0f1f4b]/40'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Model-Accurate 3D Cartoon Studio Card (click to inspect in flagship studio) */}
                    <button
                      type="button"
                      onClick={() => handleInspectModelIn3D(v.model)}
                      aria-label={`Inspect ${v.model} in 3D Studio`}
                      style={{ backgroundColor: artwork.studioBg }}
                      className="relative block w-full aspect-[4/3] overflow-hidden rounded-lg border border-slate-200/80 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d91b38]"
                    >
                      {!imgFailed ? (
                        <img
                          src={artwork.imageSrc}
                          alt={`Stylized 3D cartoon model of ${v.model}`}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          onError={() =>
                            setFailedThumbModels((prev) => ({ ...prev, [v.model]: true }))
                          }
                          className="w-full h-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <AnimatedVehicleVector category={v.category} accentHex={v.accentHex} />
                        </div>
                      )}
                      <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-white bg-[#0f1f4b]/90 rounded-md group-hover:bg-[#d91b38] transition-colors">
                        <Box className="w-3 h-3" />
                        {isSelectedInStudio ? 'Active in Studio' : 'Inspect 3D'}
                      </span>
                    </button>

                    {/* Quiet unboxed metadata line */}
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {v.category} · {v.colour}
                      </span>
                      <span
                        className={`font-mono font-medium ${
                          v.inStockCount > 0 ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {v.inStockCount > 0 ? `${v.inStockCount} VIN Ready` : 'Priority Order'}
                      </span>
                    </div>

                    <div>
                      <h3 className="font-display text-lg font-bold text-[#0f1f4b]">{v.model}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">{v.variant}</p>
                    </div>

                    {/* Engineering specs grid */}
                    <dl className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                      <div>
                        <dt className="text-slate-500">Powertrain</dt>
                        <dd className="font-medium text-[#0f1f4b] mt-0.5">{v.powerMetric}</dd>
                      </div>
                      <div>
                        <dt className="text-slate-500">Highlight</dt>
                        <dd className="font-medium text-[#0f1f4b] mt-0.5">{v.techTag}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="pt-4 border-t border-slate-100 space-y-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[11px] text-slate-500">Ex-Showroom Raipur</div>
                        <div className="font-mono text-xl font-bold tabular-nums text-[#0f1f4b]">
                          {formatINR(v.price)}
                        </div>
                      </div>
                      <div className="text-right text-[11px] text-slate-500 font-mono tabular-nums">
                        {v.freeServices} Free Services
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleEstimateModelEmi(v.model)}
                        className="px-3 py-2 text-xs font-semibold text-[#0f1f4b] bg-slate-50 border border-slate-200 hover:border-[#0f1f4b] rounded-lg transition-colors whitespace-nowrap"
                      >
                        Estimate EMI
                      </button>
                      <button
                        type="button"
                        onClick={() => handleBookModelClick(v.model)}
                        className="px-3 py-2 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-lg transition-colors whitespace-nowrap"
                      >
                        Book Test Ride
                      </button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      {/* SECTION 3: TVS PERFORMANCE & SMART MOBILITY ANIMATED TELEMETRY CLUSTER */}
      <section
        id="engineering"
        className="py-16 lg:py-22 tvs-navy-rail text-white border-b border-white/10 overflow-hidden tvs-cv-auto"
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 space-y-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            {/* Left: Interactive Telemetry Cluster Switcher */}
            <motion.div
              initial={{ opacity: 0, x: -18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, ease: HERO_EASE }}
              className="lg:col-span-5 space-y-6"
            >
              <div className="text-xs font-semibold text-[#fda4b6]">
                02. TVS Racing DNA & Electric Intelligence
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white">
                Engineered on the Track. Proven Every Morning.
              </h2>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                Toggle between TVS Racing RT-Fi performance telemetry and TVS iQube electric range dynamics to see how SmartXonnect elevates rider control.
              </p>

              {/* Mode Switcher */}
              <div className="inline-flex items-center gap-1 p-1 bg-white/10 rounded-lg border border-white/15">
                <button
                  type="button"
                  onClick={() => setClusterMode('race')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    clusterMode === 'race'
                      ? 'bg-[#d91b38] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Gauge className="w-3.5 h-3.5" />
                  Apache RT-Fi Sport
                </button>
                <button
                  type="button"
                  onClick={() => setClusterMode('ev')}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    clusterMode === 'ev'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <BatteryCharging className="w-3.5 h-3.5" />
                  TVS iQube Electric
                </button>
              </div>

              {/* Engineering Specifications List */}
              <div className="grid grid-cols-2 gap-4 pt-2 border-t border-white/10 text-xs">
                {clusterMode === 'race' ? (
                  <>
                    <div>
                      <div className="text-slate-400">Fuel Delivery</div>
                      <div className="font-semibold text-white mt-0.5">Race-Tuned RT-Fi</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Traffic Assist</div>
                      <div className="font-semibold text-white mt-0.5">Glide Through Tech (GTT)</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Braking Safety</div>
                      <div className="font-semibold text-white mt-0.5">Dual-Channel Super-Moto ABS</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Connectivity</div>
                      <div className="font-semibold text-white mt-0.5">SmartXonnect Lean Angle & Nav</div>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <div className="text-slate-400">Battery Architecture</div>
                      <div className="font-semibold text-white mt-0.5">3.4 kWh IP67 Water-Resistant</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Real-World Range</div>
                      <div className="font-semibold text-white mt-0.5">100 km Certified Eco Range</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Home Fast Charge</div>
                      <div className="font-semibold text-white mt-0.5">0–80% in 2 hrs 50 mins</div>
                    </div>
                    <div>
                      <div className="text-slate-400">Parking Assist</div>
                      <div className="font-semibold text-white mt-0.5">Q-Park Forward & Reverse</div>
                    </div>
                  </>
                )}
              </div>
            </motion.div>

            {/* Right: Animated SVG Digital Instrument Cluster */}
            <motion.div
              initial={{ opacity: 0, x: 18 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.45, ease: HERO_EASE }}
              className="lg:col-span-7"
            >
              <div className="rounded-2xl bg-[#091330]/90 border border-white/15 p-6 sm:p-8">
                <div className="flex items-center justify-between text-xs text-slate-400 pb-4 border-b border-white/10">
                  <span className="font-semibold text-white">
                    {clusterMode === 'race'
                      ? 'TVS Apache RTR 160 4V · SmartXonnect Console'
                      : 'TVS iQube S · 7-Inch TFT EV Cluster'}
                  </span>
                  <span className="font-mono text-slate-300">
                    {clusterMode === 'race' ? 'SPORT MODE' : 'ECO REGEN'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center pt-6">
                  {/* Animated Radial Gauge SVG */}
                  <div className="sm:col-span-7 flex items-center justify-center">
                    <svg viewBox="0 0 260 175" className="w-full max-w-[300px]" aria-hidden="true">
                      {/* Background Arc */}
                      <path
                        d="M 32 145 A 100 100 0 0 1 228 145"
                        fill="none"
                        stroke="rgba(255,255,255,0.12)"
                        strokeWidth="16"
                        strokeLinecap="round"
                      />
                      {/* Animated Active Sweeping Arc */}
                      <motion.path
                        key={clusterMode}
                        d="M 32 145 A 100 100 0 0 1 228 145"
                        fill="none"
                        stroke={clusterMode === 'race' ? '#d91b38' : '#10b981'}
                        strokeWidth="16"
                        strokeLinecap="round"
                        initial={{ pathLength: 0.1 }}
                        animate={{ pathLength: clusterMode === 'race' ? 0.84 : 0.78 }}
                        transition={{ type: 'spring', stiffness: 75, damping: 16 }}
                      />
                      {/* Tick marks */}
                      {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((tick) => {
                        const angle = Math.PI + (tick / 8) * Math.PI;
                        const x1 = 130 + Math.cos(angle) * 78;
                        const y1 = 145 + Math.sin(angle) * 78;
                        const x2 = 130 + Math.cos(angle) * 86;
                        const y2 = 145 + Math.sin(angle) * 86;
                        return (
                          <line
                            key={tick}
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={tick >= 7 && clusterMode === 'race' ? '#f43f5e' : 'rgba(255,255,255,0.4)'}
                            strokeWidth="2"
                          />
                        );
                      })}
                      {/* Center Speed / Range Metric */}
                      <text
                        x="130"
                        y="112"
                        textAnchor="middle"
                        className="fill-white font-mono font-bold"
                        fontSize="36"
                      >
                        {clusterMode === 'race' ? '114' : '100'}
                      </text>
                      <text
                        x="130"
                        y="134"
                        textAnchor="middle"
                        className="fill-slate-400 font-mono"
                        fontSize="11"
                      >
                        {clusterMode === 'race' ? 'KM/H · 9,250 RPM' : 'KM TRUE RANGE'}
                      </text>
                      <text
                        x="130"
                        y="158"
                        textAnchor="middle"
                        fill={clusterMode === 'race' ? '#fda4b6' : '#6ee7b7'}
                        className="font-mono font-semibold"
                        fontSize="10"
                      >
                        {clusterMode === 'race' ? 'GEAR 5 · 17.55 PS PEAK' : 'SOC 88% · REGEN ACTIVE'}
                      </text>
                    </svg>
                  </div>

                  {/* Right Telemetry Readouts */}
                  <div className="sm:col-span-5 space-y-4">
                    {(clusterMode === 'race'
                      ? [
                          { label: '0–60 km/h Sprint', value: '4.4 sec', pct: 88, bar: 'bg-[#d91b38]' },
                          { label: 'Peak Torque Delivery', value: '14.73 Nm', pct: 82, bar: 'bg-[#f43f5e]' },
                          { label: 'Cooling Efficiency', value: 'Oil-Cooled 4V', pct: 91, bar: 'bg-sky-400' },
                        ]
                      : [
                          { label: 'Battery State of Charge', value: '88% Ready', pct: 88, bar: 'bg-emerald-400' },
                          { label: 'Running Cost / km', value: '₹0.28 / km', pct: 95, bar: 'bg-teal-400' },
                          { label: 'IP67 Water Sealing', value: 'Certified', pct: 100, bar: 'bg-sky-400' },
                        ]
                    ).map((m) => (
                      <div key={m.label} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-slate-300">{m.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-white">
                            {m.value}
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                          <motion.div
                            key={`${clusterMode}-${m.label}`}
                            initial={{ scaleX: 0 }}
                            animate={{ scaleX: m.pct / 100 }}
                            transition={{ duration: 0.65, ease: HERO_EASE }}
                            className={`h-full origin-left rounded-full ${m.bar}`}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          {/* 4-Stage Animated 3S Ownership Track */}
          <div className="pt-8 border-t border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Seamless 3S Dealership Ownership Track
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Every milestone from chassis booking to periodic workshop service is synced live in our dealership ERP.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onEnterErp('movements')}
                className="text-xs font-semibold text-[#fda4b6] hover:text-white transition-colors whitespace-nowrap"
              >
                Inspect Live Movement Chain →
              </button>
            </div>

            <div className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Animated connecting road beam on desktop */}
              <div
                aria-hidden="true"
                className="hidden lg:block absolute top-5 left-12 right-12 h-px bg-white/15 overflow-hidden"
              >
                <div className="tvs-speed-beam h-full w-40 bg-gradient-to-r from-transparent via-[#d91b38] to-transparent" />
              </div>

              {[
                {
                  step: '01',
                  title: 'Live VIN Selection',
                  desc: 'Reserve your exact chassis & colour from verified dealership stock with zero duplicate allocation.',
                },
                {
                  step: '02',
                  title: 'Instant Finance & Vahan',
                  desc: 'Digital loan disbursement tracking, RTO tax filing, and HSRP plate laser-code sync.',
                },
                {
                  step: '03',
                  title: '42-Point PDI & Handover',
                  desc: 'Factory pre-delivery inspection checklist, GST tax invoice, and digital gate pass.',
                },
                {
                  step: '04',
                  title: 'Connected 3S Service',
                  desc: 'Automated free-service reminders, genuine spare parts, and transparent warranty claims.',
                },
              ].map((item) => (
                <div
                  key={item.step}
                  className="relative bg-white/[0.04] border border-white/10 rounded-xl p-5 space-y-2"
                >
                  <div className="w-9 h-9 rounded-full bg-[#d91b38] text-white font-mono text-xs font-bold flex items-center justify-center">
                    {item.step}
                  </div>
                  <div className="font-display text-sm font-bold text-white pt-1">{item.title}</div>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE TVS FINANCE & ON-ROAD EMI STUDIO */}
      <section id="finance-emi" className="py-16 lg:py-20 bg-[#f6f8fc] border-b border-slate-200/80 tvs-cv-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="max-w-2xl mb-10 space-y-2">
            <div className="text-xs font-semibold text-[#d91b38]">03. Transparent On-Road Finance</div>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f1f4b]">
              Plan Your Monthly TVS EMI in Seconds
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Compare Ex-Showroom, estimated RTO registration, 5-year insurance, and instant loan installments from TVS Credit, HDFC, and Bajaj Auto Finance.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left Controls Card */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="space-y-1.5">
                <label htmlFor="emi-model-select" className="text-xs font-semibold text-[#0f1f4b]">
                  Select TVS Vehicle Model
                </label>
                <select
                  id="emi-model-select"
                  value={emiModelName}
                  onChange={(e) => setEmiModelName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm font-medium text-[#0f1f4b] bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                >
                  {TVS_MODELS_CATALOG.map((m) => (
                    <option key={m.model} value={m.model}>
                      {m.model} — {m.variant} ({formatINR(m.price)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">Down Payment ({downPaymentPct}%)</span>
                    <span className="font-mono font-bold tabular-nums text-[#0f1f4b]">
                      {formatINR(emiSummary.downPayment)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={60}
                    step={5}
                    value={downPaymentPct}
                    onChange={(e) => setDownPaymentPct(Number(e.target.value))}
                    aria-label="Down payment percentage"
                    className="w-full accent-[#d91b38]"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">Loan Tenure</span>
                    <span className="font-mono font-bold tabular-nums text-[#0f1f4b]">
                      {tenureMonths} Months
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {[12, 24, 36, 48].map((months) => (
                      <button
                        key={months}
                        type="button"
                        onClick={() => setTenureMonths(months)}
                        className={`py-2 text-xs font-mono font-semibold rounded-lg border transition-colors ${
                          tenureMonths === months
                            ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {months} mo
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">Interest Rate (p.a.)</span>
                    <span className="font-mono font-bold tabular-nums text-[#0f1f4b]">
                      {interestRate.toFixed(1)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={7.9}
                    max={13.5}
                    step={0.1}
                    value={interestRate}
                    onChange={(e) => setInterestRate(Number(e.target.value))}
                    aria-label="Annual interest rate"
                    className="w-full accent-[#d91b38]"
                  />
                </div>
              </div>
            </div>

            {/* Right Live Breakdown Card */}
            <div className="lg:col-span-5 tvs-navy-card border border-[#1d2f5e] rounded-xl p-6 text-white flex flex-col justify-between gap-6">
              <div className="space-y-5">
                <div>
                  <div className="text-xs text-slate-300">Estimated Monthly EMI</div>
                  <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
                    {formatINR(emiSummary.emi)}
                    <span className="text-sm font-normal text-slate-400"> / mo</span>
                  </div>
                  <div className="text-xs text-[#fda4b6] mt-1">
                    {selectedEmiVehicle.model} · {selectedEmiVehicle.variant}
                  </div>
                </div>

                <dl className="divide-y divide-white/10 text-xs">
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-300">Ex-Showroom Price</dt>
                    <dd className="font-mono tabular-nums font-semibold">{formatINR(emiSummary.exShowroom)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-300">Est. RTO & Registration</dt>
                    <dd className="font-mono tabular-nums">{formatINR(emiSummary.rtoCharges)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-300">5-Yr Comprehensive Insurance</dt>
                    <dd className="font-mono tabular-nums">{formatINR(emiSummary.insurance)}</dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-white font-semibold">Est. On-Road Total</dt>
                    <dd className="font-mono tabular-nums font-bold text-[#fda4b6]">
                      {formatINR(emiSummary.onRoadPrice)}
                    </dd>
                  </div>
                  <div className="py-2.5 flex justify-between">
                    <dt className="text-slate-300">Loan Principal / Est. Interest</dt>
                    <dd className="font-mono tabular-nums">
                      {formatINR(emiSummary.loanAmount)} / {formatINR(emiSummary.totalInterest)}
                    </dd>
                  </div>
                </dl>

                {/* Principal vs Interest Visual Split Bar */}
                <div className="space-y-1.5">
                  <div className="h-2 w-full rounded-full bg-white/15 overflow-hidden flex">
                    <div
                      className="h-full bg-emerald-400 transition-all duration-300"
                      style={{ width: `${emiSummary.principalPct}%` }}
                    />
                    <div
                      className="h-full bg-[#d91b38] transition-all duration-300"
                      style={{ width: `${100 - emiSummary.principalPct}%` }}
                    />
                  </div>
                  <div className="flex justify-between text-[11px] font-mono text-slate-300">
                    <span>Principal {emiSummary.principalPct}%</span>
                    <span>Interest {100 - emiSummary.principalPct}%</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setLeadModel(selectedEmiVehicle.model);
                  setLeadFinance(true);
                  scrollToSection('book-test-ride');
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-lg transition-colors"
              >
                Lock Quote & Book Test Ride
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: AUTHORIZED 3S WORKSHOP, EXPRESS SERVICE & GENUINE SPARES */}
      <section id="service-3s" className="py-16 lg:py-20 bg-white border-b border-slate-200/80 tvs-cv-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Workshop Telemetry & Genuine Parts */}
            <div className="lg:col-span-6 space-y-6">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#d91b38]">04. Authorized 3S Service & Spares</div>
                <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0f1f4b]">
                  60-Minute Express Service & 100% Genuine Spares
                </h2>
                <p className="text-sm sm:text-base text-slate-600">
                  Every job card is tracked digitally from vehicle gate-in to final quality inspection, using genuine TVS parts and factory diagnostic tools.
                </p>
              </div>

              {/* Live Workshop Metrics */}
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Active Bays</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0f1f4b]">
                    {openWorkshopJobs}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Live Job Cards</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">OEM Spares</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#0f1f4b]">
                    {state.spareParts.length}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Genuine SKUs</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                  <div className="text-xs text-slate-500">Express Turnaround</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#d91b38]">
                    60 min
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">Periodic Service</div>
                </div>
              </div>

              {/* Live Genuine Spares Table Preview from ERP */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0f1f4b]">Featured Genuine TVS Parts in Store</span>
                  <button
                    type="button"
                    onClick={() => onEnterErp('spares')}
                    className="font-semibold text-[#d91b38] hover:underline"
                  >
                    Full Inventory →
                  </button>
                </div>
                <div className="divide-y divide-slate-100">
                  {state.spareParts.slice(0, 4).map((part) => (
                    <div
                      key={part.partNumber}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-medium text-[#0f1f4b] truncate">{part.name}</div>
                        <div className="font-mono text-[11px] text-slate-500">
                          {part.partNumber} · {part.category}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-semibold tabular-nums text-[#0f1f4b]">
                          {formatINR(part.mrp)}
                        </div>
                        <div className="font-mono text-[11px] text-emerald-700">
                          {part.currentQty} in stock
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Real Interactive Express Service Slot Booking Form */}
            <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="font-display text-lg font-bold text-[#0f1f4b]">
                    Schedule Express Service Bay
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Demo preview: saves inside your browser until backend CRM sync is connected.
                  </p>
                </div>
                <Clock className="w-5 h-5 text-[#d91b38] shrink-0" />
              </div>

              <form onSubmit={handleSubmitServiceBooking} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="svc-name" className="font-semibold text-[#0f1f4b]">
                      Your Full Name
                    </label>
                    <input
                      id="svc-name"
                      type="text"
                      value={svcName}
                      onChange={(e) => setSvcName(e.target.value)}
                      placeholder="Enter your name"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="svc-mobile" className="font-semibold text-[#0f1f4b]">
                      Mobile Number
                    </label>
                    <input
                      id="svc-mobile"
                      type="tel"
                      value={svcMobile}
                      onChange={(e) => setSvcMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="svc-model" className="font-semibold text-[#0f1f4b]">
                      TVS Model
                    </label>
                    <select
                      id="svc-model"
                      value={svcModel}
                      onChange={(e) => setSvcModel(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                    >
                      {TVS_MODELS_CATALOG.map((m) => (
                        <option key={m.model} value={m.model}>
                          {m.model}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="svc-reg" className="font-semibold text-[#0f1f4b]">
                      Registration / VIN
                    </label>
                    <input
                      id="svc-reg"
                      value={svcRegNo}
                      onChange={(e) => setSvcRegNo(e.target.value)}
                      placeholder="e.g. CG-04-MX-4821"
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#d91b38]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="svc-date" className="font-semibold text-[#0f1f4b]">
                      Preferred Date
                    </label>
                    <input
                      id="svc-date"
                      type="date"
                      value={svcDate}
                      onChange={(e) => setSvcDate(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="svc-slot" className="font-semibold text-[#0f1f4b]">
                      Bay Time Slot
                    </label>
                    <select
                      id="svc-slot"
                      value={svcSlot}
                      onChange={(e) => setSvcSlot(e.target.value)}
                      className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                    >
                      <option>09:30 AM — Express Bay</option>
                      <option>10:00 AM — Express Bay</option>
                      <option>12:00 PM — General Service</option>
                      <option>03:00 PM — EV / Diagnostics</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="font-semibold text-[#0f1f4b]">Service Type</label>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      ['Free Periodic Service', 'Paid Service', 'General Checkup'] as const
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setSvcType(st)}
                        className={`px-2.5 py-2 rounded-lg border text-[11px] font-semibold transition-colors ${
                          svcType === st
                            ? 'bg-[#0f1f4b] text-white border-[#0f1f4b]'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                        }`}
                      >
                        {st.replace(' Periodic', '')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1">
                  <label htmlFor="svc-note" className="font-semibold text-[#0f1f4b]">
                    Additional Requests (Optional)
                  </label>
                  <input
                    id="svc-note"
                    value={svcNote}
                    onChange={(e) => setSvcNote(e.target.value)}
                    placeholder="e.g. Chain lube, brake pad check, SmartXonnect update"
                    className="w-full px-3 py-2.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                  />
                </div>

                {svcError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                    {svcError}
                  </div>
                )}

                {svcConfirmation && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{svcConfirmation}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#0f1f4b] hover:bg-[#17274d] rounded-lg transition-colors"
                >
                  <CalendarCheck className="w-4 h-4" />
                  Confirm Express Service Slot
                </button>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: BOOK TEST RIDE & SHOWROOM + 3S ERP CONSOLE LAUNCHER */}
      <section id="book-test-ride" className="py-16 lg:py-20 bg-[#f6f8fc] tvs-cv-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Interactive Test Ride Booking Form (Wired to Showroom ERP) */}
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#d91b38]">05. Book Your Ride</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0f1f4b]">
                  Schedule a Test Ride or Priority Booking
                </h2>
                <p className="text-xs sm:text-sm text-slate-600">
                  Submissions register directly into our Apex TVS Showroom Sales Pipeline for instant callback and test-ride allocation.
                </p>
              </div>

              <form onSubmit={handleSubmitTestRide} className="space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label htmlFor="lead-name" className="font-semibold text-[#0f1f4b]">
                      Full Name
                    </label>
                    <input
                      id="lead-name"
                      value={leadName}
                      onChange={(e) => setLeadName(e.target.value)}
                      placeholder="e.g. Aarav Verma"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lead-mobile" className="font-semibold text-[#0f1f4b]">
                      Mobile Number
                    </label>
                    <input
                      id="lead-mobile"
                      type="tel"
                      value={leadMobile}
                      onChange={(e) => setLeadMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lead-model" className="font-semibold text-[#0f1f4b]">
                      Preferred TVS Model
                    </label>
                    <select
                      id="lead-model"
                      value={leadModel}
                      onChange={(e) => setLeadModel(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#d91b38]"
                    >
                      {TVS_MODELS_CATALOG.map((m) => (
                        <option key={m.model} value={m.model}>
                          {m.model} ({m.variant})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lead-date" className="font-semibold text-[#0f1f4b]">
                      Preferred Date
                    </label>
                    <input
                      id="lead-date"
                      type="date"
                      value={leadDate}
                      onChange={(e) => setLeadDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg font-mono focus:outline-none focus:border-[#d91b38]"
                      required
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(['Showroom Visit', 'Doorstep Test Ride'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setLeadMode(mode)}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          leadMode === mode
                            ? 'bg-white text-[#0f1f4b] shadow-sm'
                            : 'text-slate-600 hover:text-[#0f1f4b]'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={leadFinance}
                      onChange={(e) => setLeadFinance(e.target.checked)}
                      className="rounded border-slate-300 accent-[#d91b38]"
                    />
                    <span>Interested in Easy EMI / Exchange Offer</span>
                  </label>
                </div>

                {leadError && (
                  <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800">
                    {leadError}
                  </div>
                )}

                {leadConfirmation && (
                  <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{leadConfirmation}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onEnterErp('showroom')}
                      className="text-xs font-semibold text-[#0f1f4b] underline whitespace-nowrap"
                    >
                      View in Showroom ERP →
                    </button>
                  </div>
                )}

                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-full transition-colors"
                >
                  Confirm Test Ride Request
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>

            {/* Right: Showroom Location + Executive 3S ERP Console Access */}
            <div className="lg:col-span-5 space-y-5">
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#0f1f4b]">
                      {state.geofenceConfig.siteName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1">{state.geofenceConfig.address}</p>
                  </div>
                  <MapPin className="w-5 h-5 text-[#d91b38] shrink-0" />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <div className="text-slate-500">Showroom & Workshop</div>
                    <div className="font-medium text-[#0f1f4b] mt-0.5">Mon–Sun · 09:30 – 20:00</div>
                  </div>
                  <div>
                    <div className="text-slate-500">GPS Coordinates</div>
                    <div className="font-mono text-[#0f1f4b] mt-0.5">
                      {state.geofenceConfig.lat.toFixed(4)}, {state.geofenceConfig.lng.toFixed(4)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-mono text-slate-700">
                    <Phone className="w-3.5 h-3.5 text-[#d91b38]" />
                    +91 771 402 8800
                  </span>
                  <button
                    type="button"
                    onClick={() => onEnterErp('attendance')}
                    className="font-semibold text-[#d91b38] hover:underline"
                  >
                    Open Live Google Map →
                  </button>
                </div>
              </div>

              {/* Integrated 3S Dealership ERP Executive Portal Card */}
              <div className="tvs-navy-card border border-[#1d2f5e] rounded-xl p-6 text-white space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-[#fda4b6]">Dealership Staff & Management</div>
                    <h3 className="font-display text-lg font-bold text-white mt-0.5">
                      Full 3S Dealership ERP Console
                    </h3>
                  </div>
                  <Zap className="w-5 h-5 text-[#fda4b6] shrink-0" />
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Access all 16 live modules: VIN Inventory, Workshop Job Cards, Billing & QR Invoices, GST & Double-Entry Bookkeeping, TVS Current Account, Geo-Attendance, and AI Copilot.
                </p>
                <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                  <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2.5">
                    <div className="font-mono text-sm font-bold tabular-nums text-white">
                      {vehiclesInStockTotal}
                    </div>
                    <div className="text-[10px] text-slate-300">VIN Stock</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2.5">
                    <div className="font-mono text-sm font-bold tabular-nums text-white">
                      {openWorkshopJobs}
                    </div>
                    <div className="text-[10px] text-slate-300">Open Jobs</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.06] border border-white/10 p-2.5">
                    <div className="font-mono text-sm font-bold tabular-nums text-emerald-400">
                      {ledger.isBalanced ? 'Balanced' : 'Check'}
                    </div>
                    <div className="text-[10px] text-slate-300">
                      {formatINR(financials.netProfit)}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onEnterErp('overview')}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#d91b38] hover:bg-[#b8142e] rounded-lg transition-colors whitespace-nowrap"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Launch 3S ERP Console
                  </button>
                  <button
                    type="button"
                    onClick={() => onEnterErp('billing')}
                    className="px-3.5 py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15 border border-white/15 rounded-lg transition-colors whitespace-nowrap"
                  >
                    Billing Desk
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 7: QUIET AUTOMOTIVE FOOTER */}
      <footer className="bg-[#091330] text-slate-300 border-t border-white/10">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-10 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-extrabold italic text-white">TVS</span>
              <span className="h-3.5 w-px bg-white/25" aria-hidden="true" />
              <span className="font-display text-sm font-bold text-white">
                {activeTenant.dealershipName}
              </span>
            </div>
            <div className="font-mono text-xs text-slate-400">
              Authorized TVS 3S Dealer · Code {activeTenant.dealerCode} · GSTIN {activeTenant.gstin}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
            <button
              type="button"
              onClick={() => onEnterErp('showroom')}
              className="hover:text-white transition-colors"
            >
              Showroom & VINs
            </button>
            <button
              type="button"
              onClick={() => onEnterErp('workshop')}
              className="hover:text-white transition-colors"
            >
              Service Workshop
            </button>
            <button
              type="button"
              onClick={() => onEnterErp('warranty')}
              className="hover:text-white transition-colors"
            >
              Warranty & Free Service
            </button>
            <button
              type="button"
              onClick={() => onEnterErp('accounts')}
              className="hover:text-white transition-colors"
            >
              Bookkeeping & GST
            </button>
            <button
              type="button"
              onClick={() => onEnterErp('attendance')}
              className="hover:text-white transition-colors"
            >
              Geo-Attendance
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
