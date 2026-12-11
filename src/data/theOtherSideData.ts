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

export interface MusicArtistEntry {
  artist: string;
  vibe: string;
  note: string;
  spotifyUrl: string; // Configure your Spotify artist/track URL here
}

export const IDENTITY = {
  brand: 'AYUSH ARYA / THE OTHER SIDE',
  tagline: "An engineer's world, beyond the screen.",
  name: 'AYUSH ARYA',
  heroHeadline: "I build things that don't exist yet.",
  heroSubheading: 'AI/ML Engineering · Software Development · Automation',
  heroInvite: "There's more on the other side.",
  aboutBio:
    'I am a B.Tech Computer Science (AI & ML) student at Panipat Institute of Engineering and Technology (expected 2028), based in Delhi, India. My focus sits at the intersection of intelligent systems, automation infrastructure, and applied software—building things that hold up in production as well as they look on screen.',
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
      'A real-world running game where closing a GPS loop on foot captures that city block as your territory.',
    problem:
      'Standard fitness trackers only record passive 1D lines on a map. Territory Runner turns everyday outdoor runs into live spatial strategy—where routes become defensible turf.',
    workflow:
      'Start a run on the Flutter mobile app → stream GPS coordinates → close a loop back near your path (Snap-to-Close) → Go backend & PostGIS compute polygon union/difference and award shielded territory.',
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
      'Turns flat 2D land parcel records into layered 3D building twins that distinguish individual floors and underground space.',
    problem:
      'Traditional land records describe property boundaries in two dimensions. In dense urban buildings, multiple owners, separate floors, and underground utilities all share the exact same 2D footprint.',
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

export const ROBOTICS_WORKSHOP = {
  status: 'IN PROGRESS',
  headline: 'Something new is taking shape.',
  summary:
    'An early-stage robotics project currently on the workbench. Hardware layout, perception stack, and mechanical architecture are actively being prototyped.',
  devLog: [
    { date: 'Phase 01', note: 'Compact differential-drive chassis & wheel geometry layout.' },
    { date: 'Phase 02', note: 'Modular top compute deck & sensor mast mounting.' },
    { date: 'Phase 03', note: 'Upcoming: low-level motor control & simulation bridge.' },
  ],
};

// Editable music collection — configure Spotify track/artist/playlist URLs directly here
export const AFTER_HOURS_COLLECTION: MusicArtistEntry[] = [
  {
    artist: 'Parmish Verma',
    vibe: 'Heavy Bass · Energetic',
    note: 'Late-night drive & high-energy coding rotation.',
    spotifyUrl: 'https://open.spotify.com/search/Parmish%20Verma',
  },
  {
    artist: 'Diljit Dosanjh',
    vibe: 'Anthemic · Rhythm',
    note: 'Studio momentum & weekend energy.',
    spotifyUrl: 'https://open.spotify.com/search/Diljit%20Dosanjh',
  },
  {
    artist: 'Aditya Rikhari',
    vibe: 'Warm Acoustic · Late Night',
    note: 'After-hours wind-down when the lights drop.',
    spotifyUrl: 'https://open.spotify.com/search/Aditya%20Rikhari',
  },
];
