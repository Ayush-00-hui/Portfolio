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
  id: string;
  period: string;
  role: string;
  organization: string;
  location: string;
  summary: string;
  highlight?: string;
  technologies: string[];
}

export interface SkillCategory {
  group: string;
  icon: 'code' | 'brain' | 'layers' | 'cube' | 'server' | 'database';
  items: string[];
  projectLink?: { label: string; href: string };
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
  linkedin: 'https://www.linkedin.com/in/ayush-arya-0b7b89331',
  discord: 'https://discord.com/users/743835311792062495',
};

export const EXPERIENCE: ExperienceItem[] = [
  {
    id: 'exp-maxpower',
    period: 'August 2026 – Present',
    role: 'Freelance Automation Developer',
    organization: 'Max Power Nutrition',
    location: 'Production',
    summary:
      'Co-developed and operate a marketing and content automation agent end-to-end—workflow design, prompt logic, deployment, and daily monitoring.',
    highlight: '300+ requests/day in production',
    technologies: ['Python', 'LLM Agents', 'FastAPI', 'Workflow Automation'],
  },
  {
    id: 'exp-piet',
    period: 'July 2026 – August 2026',
    role: 'DevOps and MLOps Internship Training',
    organization: 'Panipat Institute of Engineering and Technology',
    location: 'Panipat',
    summary:
      'Hands-on CI/CD pipelines, Docker containerization, cloud deployment, and ML model lifecycle management.',
    technologies: ['Docker', 'GitHub Actions', 'CI/CD', 'MLOps'],
  },
  {
    id: 'exp-swaptech',
    period: 'March 2026 – May 2026',
    role: 'AI and Automation Engineering Internship',
    organization: 'Swaptech Technology, Pune',
    location: 'Pune',
    summary:
      'Contributed to automation workflows and AI-driven software engineering initiatives across a two-month internship.',
    technologies: ['Python', 'Automation Pipelines', 'AI Systems'],
  },
  {
    id: 'exp-brainhub',
    period: 'July – August 2025',
    role: 'Data Science and Machine Learning Internship',
    organization: 'The Brain Hub',
    location: 'Summer Internship',
    summary:
      'Completed a 45-day internship focused on data analysis, model building, and applied machine learning workflows.',
    technologies: ['Python', 'Pandas', 'scikit-learn', 'PyTorch'],
  },
];

export const TECHNICAL_SKILLS: SkillCategory[] = [
  {
    group: 'Programming Languages',
    icon: 'code',
    items: ['Python', 'Dart', 'TypeScript', 'JavaScript', 'Java', 'SQL'],
    projectLink: { label: 'Used in Territory Runner', href: '#territory' },
  },
  {
    group: 'AI & Machine Learning',
    icon: 'brain',
    items: ['PyTorch', 'scikit-learn', 'OpenCV', 'Pandas', 'NumPy', 'LLM Agents'],
    projectLink: { label: 'Max Power · 300+ req/day', href: '#experience' },
  },
  {
    group: 'Software Development',
    icon: 'layers',
    items: ['Flutter', 'Go', 'React 18', 'FastAPI', 'Node.js', 'REST / WebSockets'],
    projectLink: { label: 'Used in Territory Runner', href: '#territory' },
  },
  {
    group: 'Spatial & 3D Engineering',
    icon: 'cube',
    items: ['Three.js', 'WebGL / GLSL', 'PostGIS', 'Blender', 'deck.gl', 'Clipper2'],
    projectLink: { label: 'Used in 3D ULPIN', href: '#ulpin' },
  },
  {
    group: 'DevOps & MLOps',
    icon: 'server',
    items: ['Docker', 'GitHub Actions', 'Oracle Cloud (OCI)', 'AWS', 'Google Cloud', 'Vite'],
    projectLink: { label: 'Credentials', href: '#credentials' },
  },
  {
    group: 'Databases & Tools',
    icon: 'database',
    items: ['PostgreSQL 16', 'PostGIS 3.4', 'Git', 'Playwright', 'Linux'],
    projectLink: { label: 'Explore Work', href: '#selected-work' },
  },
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
      { src: './assets/territory/map_screen.webp', caption: 'Live GPS territory map & polygon capture' },
      { src: './assets/territory/live_run.webp', caption: 'Active run HUD & loop closure guidance' },
      { src: './assets/territory/home_screen.webp', caption: 'Daily Pulse home & season standings' },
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
      { src: './assets/ulpin/snapshot.webp', caption: '3D-ULPIN volumetric twin snapshot' },
    ],
    repoUrl: 'https://github.com/Ayush-00-hui/3D-ULPIN',
  },
};
