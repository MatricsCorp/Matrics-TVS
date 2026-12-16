export interface BikeFeatureHotspot {
  id: string;
  code: string;
  xPct: string;
  yPct: string;
  title: string;
  detail: string;
}

export interface TurntableFrame {
  id: string;
  angleDeg: number;
  label: string;
  shortLabel: string;
  src: string;
  mirrorX?: boolean;
}

export interface TvsBikeArtworkEntry {
  model: string;
  imageSrc: string;
  studioBg: string;
  defaultDisplayColour: string;
  engineOrMotorLabel: string;
  kerbWeightLabel: string;
  wheelbaseLabel: string;
  tagline: string;
  hotspots: BikeFeatureHotspot[];
  turntableFrames: TurntableFrame[];
}

function buildEightAngleRing(slug: string, heroSrc: string): TurntableFrame[] {
  const base = `/assets/bikes/turntable/${slug}`;
  return [
    { id: 'front', angleDeg: 0, label: 'Front Head-On', shortLabel: 'Front', src: `${base}_000_front.webp` },
    { id: 'front-right', angleDeg: 45, label: 'Front 3/4', shortLabel: '3/4 Front', src: heroSrc },
    { id: 'right-side', angleDeg: 90, label: 'Right Side Profile', shortLabel: 'Side', src: `${base}_090_side.webp` },
    { id: 'rear-right', angleDeg: 135, label: 'Rear 3/4 Exhaust', shortLabel: 'Rear 3/4', src: `${base}_135_rear34.webp` },
    { id: 'rear', angleDeg: 180, label: 'Rear Tail View', shortLabel: 'Rear', src: `${base}_180_rear.webp` },
    { id: 'rear-left', angleDeg: 225, label: 'Rear Left 3/4', shortLabel: 'Rear L', src: `${base}_135_rear34.webp`, mirrorX: true },
    { id: 'left-side', angleDeg: 270, label: 'Left Side Profile', shortLabel: 'Left', src: `${base}_090_side.webp`, mirrorX: true },
    { id: 'front-left', angleDeg: 315, label: 'Front Left 3/4', shortLabel: 'Front L', src: heroSrc, mirrorX: true },
  ];
}

export const TVS_BIKE_ARTWORK: Record<string, TvsBikeArtworkEntry> = {
  'TVS Apache RTR 160': {
    model: 'TVS Apache RTR 160',
    imageSrc: '/assets/bikes/tvs_apache_rtr160.webp',
    turntableFrames: buildEightAngleRing('apache_rtr160', '/assets/bikes/tvs_apache_rtr160.webp'),
    studioBg: '#f0efed',
    defaultDisplayColour: 'Racing Red',
    engineOrMotorLabel: '159.7 cc Oil-Cooled 4V',
    kerbWeightLabel: '146 kg',
    wheelbaseLabel: '1,357 mm',
    tagline: 'Track-bred 4V naked streetfighter with twin-fang LED DRL & golden USD forks',
    hotspots: [
      {
        id: 'apache-drl',
        code: '01',
        xPct: '70%',
        yPct: '33%',
        title: 'Class-D Projector & Twin-Fang LED DRL',
        detail: 'Signature razor-sharp claw DRLs flanking a high-intensity LED projector headlamp.',
      },
      {
        id: 'apache-usd',
        code: '02',
        xPct: '67%',
        yPct: '52%',
        title: 'Golden USD Forks & Petal Disc ABS',
        detail: 'Upside-down front suspension paired with dual-channel ABS and racing red brake caliper.',
      },
      {
        id: 'apache-tank',
        code: '03',
        xPct: '49%',
        yPct: '37%',
        title: 'Muscular 12L Tank & Aero Shrouds',
        detail: 'Wind-tunnel sculpted shrouds channeling air to the 159.7 cc Oil-Cooled 4V RT-Fi engine.',
      },
      {
        id: 'apache-exhaust',
        code: '04',
        xPct: '26%',
        yPct: '60%',
        title: 'Twin-Barrel Bullpup Exhaust',
        detail: 'Compact race-tuned muffler with brushed silver heat shield and deep RTR exhaust note.',
      },
    ],
  },
  'TVS Raider 125': {
    model: 'TVS Raider 125',
    imageSrc: '/assets/bikes/tvs_raider_125.webp',
    turntableFrames: buildEightAngleRing('raider_125', '/assets/bikes/tvs_raider_125.webp'),
    studioBg: '#ececed',
    defaultDisplayColour: 'Fiery Yellow',
    engineOrMotorLabel: '124.8 cc Air & Oil-Cooled 3V',
    kerbWeightLabel: '123 kg',
    wheelbaseLabel: '1,326 mm',
    tagline: 'Futuristic 125cc street commuter with X-DRL split headlamp & SmartXonnect TFT',
    hotspots: [
      {
        id: 'raider-drl',
        code: '01',
        xPct: '69%',
        yPct: '36%',
        title: 'Transformer X-DRL Split LED Headlamp',
        detail: 'Unmistakable geometric cross-shaped LED DRLs with split high/low beam optics.',
      },
      {
        id: 'raider-tank',
        code: '02',
        xPct: '50%',
        yPct: '38%',
        title: 'Sculpted Tank Extensions & 5" TFT',
        detail: 'Muscular Fiery Yellow & Wicked Black shrouds with voice-assisted SmartXonnect navigation.',
      },
      {
        id: 'raider-engine',
        code: '03',
        xPct: '49%',
        yPct: '65%',
        title: '124.8 cc 3V Engine & Belly Pan',
        detail: '11.38 PS dual Eco/Power modes sprinting 0–60 km/h in 5.9 seconds with silent iGO start.',
      },
      {
        id: 'raider-exhaust',
        code: '04',
        xPct: '27%',
        yPct: '61%',
        title: 'Upswept Stub Exhaust & Split Saddle',
        detail: 'Metallic heat-shielded stub muffler paired with a sporty two-piece stepped seat.',
      },
    ],
  },
  'TVS Jupiter': {
    model: 'TVS Jupiter',
    imageSrc: '/assets/bikes/tvs_jupiter.webp',
    turntableFrames: buildEightAngleRing('jupiter', '/assets/bikes/tvs_jupiter.webp'),
    studioBg: '#f6f5f2',
    defaultDisplayColour: 'Dawn Blue',
    engineOrMotorLabel: '113.3 cc iGO Assist',
    kerbWeightLabel: '108 kg',
    wheelbaseLabel: '1,275 mm',
    tagline: 'Family metal-body scooter with Infinity LED light bar & 33L dual-helmet storage',
    hotspots: [
      {
        id: 'jupiter-drl',
        code: '01',
        xPct: '69%',
        yPct: '48%',
        title: 'Infinity Full-Width LED Light Bar',
        detail: 'Seamless horizontal DRL with integrated turn indicators spanning the Dawn Blue apron.',
      },
      {
        id: 'jupiter-headlamp',
        code: '02',
        xPct: '64%',
        yPct: '26%',
        title: 'Handlebar LED Headlamp & Chrome Mirrors',
        detail: 'Follow-me-home LED beam with SmartXonnect turn-by-turn cluster and chrome trim.',
      },
      {
        id: 'jupiter-floor',
        code: '03',
        xPct: '49%',
        yPct: '64%',
        title: 'Front Fuel Fill & Wide Beige Floorboard',
        detail: 'Convenient external front fuel lid plus generous legroom and balanced front weight.',
      },
      {
        id: 'jupiter-seat',
        code: '04',
        xPct: '35%',
        yPct: '43%',
        title: '33L Under-Seat Storage & Plush Saddle',
        detail: 'Fits two half-face helmets beneath the longest seat in its class with iGO Assist boost.',
      },
    ],
  },
  'TVS NTorq 125': {
    model: 'TVS NTorq 125',
    imageSrc: '/assets/bikes/tvs_ntorq_125.webp',
    turntableFrames: buildEightAngleRing('ntorq_125', '/assets/bikes/tvs_ntorq_125.webp'),
    studioBg: '#f4f2ee',
    defaultDisplayColour: 'Race Red Black',
    engineOrMotorLabel: '124.8 cc RT-Fi RaceXP',
    kerbWeightLabel: '118 kg',
    wheelbaseLabel: '1,285 mm',
    tagline: 'Stealth-aircraft inspired 125cc performance scooter with signature T-LED DRL',
    hotspots: [
      {
        id: 'ntorq-drl',
        code: '01',
        xPct: '68%',
        yPct: '50%',
        title: 'Signature T-Shaped Apron LED Headlamp',
        detail: 'Stealth aerodynamic front apron featuring TVS NTorq’s iconic glowing T-DRL unit.',
      },
      {
        id: 'ntorq-cockpit',
        code: '02',
        xPct: '59%',
        yPct: '24%',
        title: 'SmartXonnect Telemetry & Voice Assist',
        detail: '60+ connected stats including lap timer, top-speed recorder, and Street/Race modes.',
      },
      {
        id: 'ntorq-seat',
        code: '03',
        xPct: '37%',
        yPct: '41%',
        title: 'Stepped Race Saddle & Split Grab Rails',
        detail: 'Red-stitched sporty seat with RaceXP chequered graphics and red split grab handles.',
      },
      {
        id: 'ntorq-exhaust',
        code: '04',
        xPct: '23%',
        yPct: '65%',
        title: 'Stubby Sport Exhaust & 12" Wide Alloys',
        detail: '10.2 PS 3-valve RT-Fi powertrain with throaty exhaust note and red-striped alloy rims.',
      },
    ],
  },
  'TVS iQube S': {
    model: 'TVS iQube S',
    imageSrc: '/assets/bikes/tvs_iqube_s.webp',
    turntableFrames: buildEightAngleRing('iqube_s', '/assets/bikes/tvs_iqube_s.webp'),
    studioBg: '#f2f2f1',
    defaultDisplayColour: 'Pearl White EV',
    engineOrMotorLabel: '4.4 kW Hub BLDC · 3.4 kWh IP67',
    kerbWeightLabel: '118.8 kg',
    wheelbaseLabel: '1,301 mm',
    tagline: 'Smart zero-emission urban EV with U-bar LED DRL, 3.4 kWh IP67 pack & hub BLDC motor',
    hotspots: [
      {
        id: 'iqube-drl',
        code: '01',
        xPct: '65%',
        yPct: '48%',
        title: 'Crystal U-Bar LED DRL & Square Headlamp',
        detail: 'Clean minimalist EV fascia with full-width U-bar DRL and handlebar-mounted crystal lamp.',
      },
      {
        id: 'iqube-battery',
        code: '02',
        xPct: '50%',
        yPct: '68%',
        title: '3.4 kWh IP67 Waterproof Li-Ion Pack',
        detail: 'Under-floor twin battery architecture delivering 100 km real-world range and low CG.',
      },
      {
        id: 'iqube-seat',
        code: '03',
        xPct: '36%',
        yPct: '38%',
        title: '7" TFT Cluster & Q-Park Reverse Assist',
        detail: '5-way joystick console with Alexa/navigation, crash alert, and effortless reverse mode.',
      },
      {
        id: 'iqube-motor',
        code: '04',
        xPct: '27%',
        yPct: '68%',
        title: '4.4 kW Silent Rear Hub BLDC Motor',
        detail: 'Instant electric torque with regenerative braking and completely silent zero-exhaust rear.',
      },
    ],
  },
  'TVS StaR City+': {
    model: 'TVS StaR City+',
    imageSrc: '/assets/bikes/tvs_starcity_plus.webp',
    turntableFrames: buildEightAngleRing('starcity_plus', '/assets/bikes/tvs_starcity_plus.webp'),
    studioBg: '#f2f7fb',
    defaultDisplayColour: 'Black Blue',
    engineOrMotorLabel: '109.7 cc ET-Fi Eco-Thrust',
    kerbWeightLabel: '116 kg',
    wheelbaseLabel: '1,260 mm',
    tagline: 'Refined everyday 110cc commuter with ET-Fi mileage, LED headlamp & chrome twin shocks',
    hotspots: [
      {
        id: 'starcity-headlamp',
        code: '01',
        xPct: '68%',
        yPct: '35%',
        title: 'Cowl-Mounted LED Headlamp & DRL',
        detail: 'Sharp dual-tone headlamp cowl delivering bright night visibility for daily commuting.',
      },
      {
        id: 'starcity-tank',
        code: '02',
        xPct: '54%',
        yPct: '40%',
        title: 'Ergonomic Tank & 109.7 cc ET-Fi Engine',
        detail: 'Eco-Thrust Fuel Injection engineered for 15% higher fuel efficiency and smooth throttle.',
      },
      {
        id: 'starcity-seat',
        code: '03',
        xPct: '36%',
        yPct: '39%',
        title: 'Long Contoured Commuter Saddle',
        detail: 'Extra-long cushioned flat seat with convenient USB mobile charger and pillion grab rail.',
      },
      {
        id: 'starcity-exhaust',
        code: '04',
        xPct: '33%',
        yPct: '61%',
        title: '5-Step Adjustable Shocks & Chrome Muffler',
        detail: 'Twin hydraulic rear shock absorbers and stainless-shielded silent commuter exhaust.',
      },
    ],
  },
  'TVS XL100': {
    model: 'TVS XL100',
    imageSrc: '/assets/bikes/tvs_xl100.webp',
    turntableFrames: [
      { id: 'front-right', angleDeg: 45, label: 'Right 3/4 Utility View', shortLabel: 'Right 3/4', src: '/assets/bikes/tvs_xl100.webp' },
      { id: 'front-left', angleDeg: 315, label: 'Left 3/4 Utility View', shortLabel: 'Left 3/4', src: '/assets/bikes/tvs_xl100.webp', mirrorX: true },
    ],
    studioBg: '#f1f4fb',
    defaultDisplayColour: 'Mineral Purple',
    engineOrMotorLabel: '99.7 cc ET-Fi Heavy Duty',
    kerbWeightLabel: '89 kg',
    wheelbaseLabel: '1,228 mm',
    tagline: 'Iconic Indian heavy-duty step-through utility moped with flat cargo deck & detachable pillion seat',
    hotspots: [
      {
        id: 'xl100-headlamp',
        code: '01',
        xPct: '66%',
        yPct: '37%',
        title: 'Classic Chrome Headlamp & Fork Gaiters',
        detail: 'Dust-protected hydraulic telescopic front forks built for heavy rural and urban loads.',
      },
      {
        id: 'xl100-deck',
        code: '02',
        xPct: '51%',
        yPct: '60%',
        title: 'Wide Ribbed Flat Cargo Floorboard',
        detail: 'Open step-through tubular steel frame carrying gas cylinders, crates, and daily deliveries.',
      },
      {
        id: 'xl100-seat',
        code: '03',
        xPct: '31%',
        yPct: '42%',
        title: 'Split Seat & 130 kg Heavy-Duty Carrier',
        detail: 'Quick-detach rear pillion cushion transforms the tail into a reinforced flatbed luggage rack.',
      },
      {
        id: 'xl100-engine',
        code: '04',
        xPct: '46%',
        yPct: '70%',
        title: '99.7 cc ET-Fi i-Touchstart & Wire Wheels',
        detail: 'Silent electric start, effortless torque, and rugged heavy-duty wire-spoke rims.',
      },
    ],
  },
};

export function getTvsBikeArtwork(modelName: string): TvsBikeArtworkEntry {
  return TVS_BIKE_ARTWORK[modelName] || TVS_BIKE_ARTWORK['TVS Apache RTR 160'];
}
