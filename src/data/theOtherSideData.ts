export interface CaseStudyData {
  id: 'territory-runner' | '3d-ulpin';
  index: string;
  title: string;
  oneLiner: string;
  problem: string;
  workflow: string;
  architecture: string[];
  challenges: string;
  contribution: string;
  technologies: string[];
  screenshots: { src: string; caption: string }[];
  repoUrl: string;
}

export interface ExperienceItem {
  period: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
  highlight?: string;
}

export interface HipHopTrack {
  id: string;
  title: string;
  artists: string;
  accentHex: string;
  spotifySearchUrl: string;
  youtubeSearchUrl: string;
}

export const IDENTITY = {
  brand: 'AYUSH ARYA / THE OTHER SIDE',
  name: 'AYUSH ARYA',
  heroRole: 'AI/ML Engineering · Software Development · Automation',
  heroLead: "I build things that don't exist yet.",
  whoAmI:
    "I'm Ayush, an AI/ML engineering student who enjoys building intelligent systems and turning ideas into working software. Currently pursuing B.Tech in Computer Science (AI & ML) at PIET, graduating in 2028.",
  whoMeta: 'Delhi, India / AI & ML / Class of 2028',
  email: 'ayusharya.25a@gmail.com',
  github: 'https://github.com/Ayush-00-hui',
  linkedin: 'https://linkedin.com/in/ayush-arya-0b7b89331',
  discord: 'https://discord.com/users/743835311792062495',
};

export const EXPERIENCE: ExperienceItem[] = [
  {
    period: 'Aug 2026 – Present',
    role: 'Freelance Automation Developer',
    organization: 'Max Power Nutrition',
    location: 'Production',
    summary:
      'Co-developed and operate a marketing and content automation agent end-to-end—workflow design, prompt logic, deployment, and daily monitoring.',
    highlight: '300+ requests/day in production',
  },
  {
    period: 'Jul 2026 – Aug 2026',
    role: 'DevOps & MLOps Intern (Training)',
    organization: 'PIET',
    location: 'Panipat',
    summary:
      'Hands-on CI/CD pipelines, Docker containerization, cloud deployment, and ML model lifecycle management.',
  },
  {
    period: 'Mar 2026 – May 2026',
    role: 'AI & Automation Engineering Intern',
    organization: 'Swaptech Technology',
    location: 'Pune',
    summary:
      'Contributed to automation workflows and AI-driven software engineering initiatives across a two-month internship.',
  },
  {
    period: 'Jul 2025 – Aug 2025',
    role: 'Data Science & Machine Learning Intern',
    organization: 'The Brain Hub',
    location: 'Summer Internship',
    summary:
      'Completed a 45-day internship focused on data analysis, model building, and applied machine learning workflows.',
  },
];

export const CERTIFICATIONS = [
  'Oracle Cloud Infrastructure (OCI) 2025 Certified AI Foundations Associate (Issued Oct 2025, Valid until Oct 2027)',
  'Google Cloud & H2S — Gen AI Academy 2.0 (Security & Data Tracks, Jan 2026)',
];

export const TECHNICAL_SKILLS = [
  { group: 'Languages', items: ['Python', 'Dart', 'TypeScript', 'JavaScript', 'Java', 'SQL'] },
  { group: 'AI & ML', items: ['PyTorch', 'scikit-learn', 'OpenCV', 'Pandas', 'NumPy', 'LLM Agents & Prompting'] },
  { group: 'Spatial & 3D', items: ['Three.js', 'WebGL / GLSL', 'PostGIS', 'Blender', 'Flutter Maps'] },
  { group: 'Backend & DevOps', items: ['Go', 'FastAPI', 'Node.js', 'Docker', 'GitHub Actions', 'AWS'] },
];

export const CASE_STUDIES: Record<'territory-runner' | '3d-ulpin', CaseStudyData> = {
  'territory-runner': {
    id: 'territory-runner',
    index: '01',
    title: 'TERRITORY RUNNER',
    oneLiner:
      'Turn real-world runs into territory. Complete a GPS loop, claim an area and compete with other players.',
    problem:
      'Standard fitness trackers only record passive 1D lines on a map. Territory Runner turns outdoor runs into spatial gameplay—where closed loops become defensible turf.',
    workflow:
      'Start a run on the Flutter app → stream GPS coordinates → close a loop back near your path (Snap-to-Close) → Go backend & PostGIS compute polygon union/difference and award shielded territory.',
    architecture: [
      'Flutter App (Offline-first GPS + Clipper2 optimistic preview)',
      'Go Backend (Concurrent API + WebSocket intrusion alerts)',
      'PostgreSQL 16 + PostGIS 3.4 (ST_Union, ST_Difference, advisory locks)',
      'ML Anti-Cheat (Kinematic gate, LightGBM, PyTorch GPS Transformer)',
    ],
    challenges:
      'Preventing spatial race conditions when multiple runners claim overlapping streets simultaneously, solved with transaction-scoped PostGIS advisory locks and kinematic spoofing checks.',
    contribution:
      'Primary author and architect (343 commits; collaborator: Prateek Singh Bisht, 12 commits)—built the Flutter spatial gameplay, Go server-authoritative geometry engine, and anti-cheat pipeline.',
    technologies: ['Flutter', 'Dart', 'Go', 'PostgreSQL / PostGIS', 'PyTorch', 'LightGBM'],
    screenshots: [
      { src: './assets/territory/map_screen.png', caption: 'Live GPS territory map & polygon capture' },
      { src: './assets/territory/live_run.png', caption: 'Active run HUD & loop closure guidance' },
      { src: './assets/territory/home_screen.png', caption: 'Daily Pulse home & season standings' },
    ],
    repoUrl: 'https://github.com/Ayush-00-hui/Territory-Runner-Game',
  },
  '3d-ulpin': {
    id: '3d-ulpin',
    index: '02',
    title: '3D ULPIN',
    oneLiner:
      'Turns flat 2D land records into layered 3D building twins that distinguish individual floors and underground space.',
    problem:
      'Traditional land records describe property boundaries in two dimensions. In dense urban buildings, multiple owners, separate floors, and underground utilities all share the same 2D footprint.',
    workflow:
      'Select a 2D parcel boundary → estimate storey structure & strata layout (assisted by Gemini Vision & OSM footprints) → validate 3D volumetric envelopes in PostGIS → inspect floors and subsurface layers in Three.js.',
    architecture: [
      'React 18 + Vite + Three.js / deck.gl volumetric viewer',
      'FastAPI spatial processing service',
      'PostgreSQL + PostGIS 3D topological validation',
      'Gemini Vision AI for structural floor & facade estimation',
    ],
    challenges:
      'Aligning 2D parcel footprints cleanly with multi-storey volumetric units and subsurface utility corridors without overlapping geometry.',
    contribution:
      'Collaborative geospatial engineering project (with Harsh, Prateek Singh Bisht, and Rishabh) exploring volumetric cadastral representation and interactive 3D inspection.',
    technologies: ['React', 'TypeScript', 'Three.js', 'deck.gl', 'FastAPI', 'PostGIS', 'Gemini Vision'],
    screenshots: [
      { src: './assets/ulpin/snapshot.png', caption: '3D-ULPIN volumetric twin snapshot' },
    ],
    repoUrl: 'https://github.com/Ayush-00-hui/3D-ULPIN',
  },
};

export const DESI_HIPHOP_TRACKS: HipHopTrack[] = [
  {
    id: 'gumaan',
    title: 'Gumaan',
    artists: 'Young Stunners',
    accentHex: '#be123c',
    spotifySearchUrl: 'https://open.spotify.com/search/Gumaan%20Young%20Stunners',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Gumaan+Young+Stunners',
  },
  {
    id: 'afsanay',
    title: 'Afsanay',
    artists: 'Young Stunners',
    accentHex: '#9f1239',
    spotifySearchUrl: 'https://open.spotify.com/search/Afsanay%20Young%20Stunners',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Afsanay+Young+Stunners',
  },
  {
    id: 'quarantine',
    title: 'Quarantine',
    artists: 'Young Stunners & KR$NA',
    accentHex: '#e11d48',
    spotifySearchUrl: 'https://open.spotify.com/search/Quarantine%20Young%20Stunners%20KRSNA',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Quarantine+Young+Stunners+KRSNA',
  },
  {
    id: 'dont-mind',
    title: "Don't Mind",
    artists: 'Young Stunners & Rap Demon',
    accentHex: '#be123c',
    spotifySearchUrl: 'https://open.spotify.com/search/Dont%20Mind%20Young%20Stunners%20Rap%20Demon',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Dont+Mind+Young+Stunners+Rap+Demon',
  },
  {
    id: 'downers-at-dusk',
    title: 'Downers At Dusk',
    artists: 'Talha Anjum',
    accentHex: '#881337',
    spotifySearchUrl: 'https://open.spotify.com/search/Downers%20At%20Dusk%20Talha%20Anjum',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Downers+At+Dusk+Talha+Anjum',
  },
  {
    id: '4am-in-karachi',
    title: '4AM in Karachi',
    artists: 'Talha Anjum',
    accentHex: '#9f1239',
    spotifySearchUrl: 'https://open.spotify.com/search/4AM%20in%20Karachi%20Talha%20Anjum',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=4AM+in+Karachi+Talha+Anjum',
  },
  {
    id: 'baaz',
    title: 'BAAZ',
    artists: 'JJ47, Talha Anjum & Talhah Yunus',
    accentHex: '#be123c',
    spotifySearchUrl: 'https://open.spotify.com/search/BAAZ%20JJ47%20Talha%20Anjum%20Talhah%20Yunus',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=BAAZ+JJ47+Talha+Anjum+Talhah+Yunus',
  },
  {
    id: 'backseat',
    title: 'BACKSEAT',
    artists: 'Jokhay, Umair, JANI, Jevin Gill & Talhah Yunus',
    accentHex: '#881337',
    spotifySearchUrl: 'https://open.spotify.com/search/BACKSEAT%20Jokhay%20Umair%20JANI%20Talhah%20Yunus',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=BACKSEAT+Jokhay+Umair+JANI+Talhah+Yunus',
  },
  {
    id: 'god-knows',
    title: 'GOD KNOWS',
    artists: 'Jokhay, Umair, Talha Anjum, Talhah Yunus & JJ47',
    accentHex: '#be123c',
    spotifySearchUrl: 'https://open.spotify.com/search/GOD%20KNOWS%20Jokhay%20Umair%20Talha%20Anjum',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=GOD+KNOWS+Jokhay+Umair+Talha+Anjum',
  },
  {
    id: 'mafia',
    title: 'MAFIA',
    artists: 'Jokhay, Umair, Rap Demon, Talha Anjum & Talhah Yunus',
    accentHex: '#e11d48',
    spotifySearchUrl: 'https://open.spotify.com/search/MAFIA%20Jokhay%20Umair%20Rap%20Demon%20Talha%20Anjum',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=MAFIA+Jokhay+Umair+Rap+Demon+Talha+Anjum',
  },
  {
    id: 'been-a-while',
    title: 'Been a While',
    artists: 'KR$NA, Talha Anjum & Umair',
    accentHex: '#9f1239',
    spotifySearchUrl: 'https://open.spotify.com/search/Been%20a%20While%20KRSNA%20Talha%20Anjum%20Umair',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Been+a+While+KRSNA+Talha+Anjum+Umair',
  },
  {
    id: 'moonlight',
    title: 'Moonlight',
    artists: 'Talha Anjum, JJ47 & Jokhay',
    accentHex: '#881337',
    spotifySearchUrl: 'https://open.spotify.com/search/Moonlight%20Talha%20Anjum%20JJ47%20Jokhay',
    youtubeSearchUrl: 'https://www.youtube.com/results?search_query=Moonlight+Talha+Anjum+JJ47+Jokhay',
  },
];
