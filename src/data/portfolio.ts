export interface ProjectItem {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  category: string;
  year: string;
  summary: string;
  architecture: string;
  metrics: { label: string; value: string }[];
  stack: string[];
  repoUrl: string;
  morphMode: 'ulpin' | 'traffic' | 'territory' | 'k617' | 'pipeline';
}

export interface ExperienceItem {
  period: string;
  role: string;
  organization: string;
  location: string;
  impact: string;
  highlight?: string;
}

export const PROFILE = {
  name: 'Ayush Arya',
  handle: 'AYUSH // NEXUS',
  tagline: 'Autonomous Systems, Neural World Models & Production AI Engineering',
  summary:
    'Building physically grounded intelligence—from 4.2ms receding-horizon robotics planners in unstructured Indian corridors to production LLM automation pipelines.',
  email: 'ayusharya.25a@gmail.com',
  github: 'https://github.com/Ayush-00-hui',
  linkedin: 'https://linkedin.com/in/ayush-arya-0b7b89331',
  discord: 'https://discord.com/users/743835311792062495',
  certifications: [
    'Oracle OCI 2025 — Certified AI Foundations Associate',
    'Google Cloud Gen AI Academy 2.0',
  ],
};

export const INDRA_DATA = {
  id: 'indra',
  index: '01',
  title: 'PROJECT INDRA',
  subtitle: 'Indian Neural Dynamics, Reasoning & Autonomy',
  summary:
    'Autonomous ground robotics & neural world-model MPC designed for high-entropy Indian urban corridors—navigating shared rights-of-way, auto-rickshaws, sacred cattle, monsoon waterlogging (μ ≈ 0.28), and geometric dead-ends.',
  metrics: [
    { label: 'MPC Rollout Latency', value: '4.2 ms' },
    { label: 'World Model Success', value: '94%–97%' },
    { label: 'Lookahead Horizon', value: 'H = 14 (300+ paths)' },
    { label: 'Test Suite', value: '84 / 84 Passed' },
  ],
  stack: ['PyTorch', 'Three.js', 'TypeScript', 'CUDA / Tensor MPC', '16-Beam LiDAR'],
  repoUrl: 'https://github.com/Ayush-00-hui/INDRA',
};

export const PROJECTS: ProjectItem[] = [
  {
    id: '3d-ulpin',
    index: '02',
    title: '3D-ULPIN',
    subtitle: 'AI-Powered 3D Cadastral Registry',
    category: 'Spatial AI / Digital Twins',
    year: '2026',
    summary:
      'Transforms flat 2D land records into volumetric 3D digital twins—combining satellite imagery and Gemini Vision AI to generate multi-storey, strata-level ULPINs with subsurface utility mapping and topological validation.',
    architecture:
      'FastAPI spatial backend with PostGIS volumetric validation, Gemini Vision multi-floor inference, and an interactive React + Three.js cadastral twin renderer.',
    metrics: [
      { label: 'Spatial Model', value: 'Multi-Storey Strata' },
      { label: 'Validation', value: 'PostGIS Topological' },
    ],
    stack: ['FastAPI', 'React', 'Three.js', 'Gemini Vision', 'PostGIS'],
    repoUrl: 'https://github.com/Ayush-00-hui/3D-ULPIN',
    morphMode: 'ulpin',
  },
  {
    id: 'traffic-rl',
    index: '03',
    title: 'Traffic Lights RL',
    subtitle: 'Multi-Agent Signal Control',
    category: 'Reinforcement Learning',
    year: '2026',
    summary:
      '16 decentralized PPO agents optimizing urban intersections inside SUMO using curriculum learning and prioritized experience replay to reduce gridlock and average queue wait times.',
    architecture:
      'Decentralized Proximal Policy Optimization (PyTorch) interfaced with SUMO TraCI telemetry and a TypeScript real-time intersection visualizer.',
    metrics: [
      { label: 'Congestion Delta', value: '~30% Reduction' },
      { label: 'Active Agents', value: '16 Decentralized PPO' },
    ],
    stack: ['PyTorch', 'PPO', 'SUMO', 'TypeScript'],
    repoUrl: 'https://github.com/Ayush-00-hui/Traffic-Lights-RL',
    morphMode: 'traffic',
  },
  {
    id: 'territory-runner',
    index: '04',
    title: 'Territory Runner',
    subtitle: 'Real-Time Spatial Strategy Engine',
    category: 'Game Systems / AI',
    year: '2026',
    summary:
      'Real-time territory-capture strategy game where players claim dynamic grid space against adaptive ML-driven opponent agents.',
    architecture:
      'Cross-platform Flutter/Dart engine with deterministic grid-flood capture mechanics and adaptive opponent state policies.',
    metrics: [
      { label: 'Runtime', value: '60 FPS Grid Flood' },
      { label: 'AI Layer', value: 'ML Opponent Brain' },
    ],
    stack: ['Dart', 'Flutter', 'AI/ML'],
    repoUrl: 'https://github.com/Ayush-00-hui/Territory-Runner-Game',
    morphMode: 'territory',
  },
  {
    id: 'k617-studio',
    index: '05',
    title: 'K617 Studio',
    subtitle: 'WebHID Hardware & RGB Configurator',
    category: 'Systems / Hardware UI',
    year: '2026',
    summary:
      'Precision Svelte studio interface for configuring 60% mechanical keyboard keymaps, actuation layers, and real-time lighting matrices.',
    architecture:
      'Reactive Svelte frontend with low-latency key-matrix state mapping and hardware profile serialization.',
    metrics: [
      { label: 'Framework', value: 'Svelte' },
      { label: 'Form Factor', value: '60% Matrix' },
    ],
    stack: ['Svelte', 'TypeScript', 'WebHID'],
    repoUrl: 'https://github.com/Ayush-00-hui/K617-studio',
    morphMode: 'k617',
  },
  {
    id: 'rag-sous-chef',
    index: '06',
    title: 'RAG-Sous-Chef',
    subtitle: 'Retrieval-Augmented Culinary Engine',
    category: 'Applied GenAI',
    year: '2026',
    summary:
      'Context-grounded culinary reasoning assistant built with TypeScript and vector retrieval for structured recipe synthesis and ingredient substitution.',
    architecture:
      'Hybrid embedding retrieval pipeline paired with structured prompt orchestration and deterministic ingredient constraints.',
    metrics: [
      { label: 'Pipeline', value: 'Hybrid RAG' },
      { label: 'Runtime', value: 'TypeScript' },
    ],
    stack: ['TypeScript', 'RAG', 'Vector Search'],
    repoUrl: 'https://github.com/Ayush-00-hui/RAG-Sous-Chef',
    morphMode: 'pipeline',
  },
  {
    id: 'crudeflow',
    index: '07',
    title: 'CrudeFlow',
    subtitle: 'Modular Workflow & Pipeline Runtime',
    category: 'Developer Tooling',
    year: '2026',
    summary:
      'TypeScript workflow orchestration and automation runtime engineered for composable, observable multi-step execution.',
    architecture:
      'Strongly-typed DAG execution pipeline with structured telemetry and deterministic step recovery.',
    metrics: [
      { label: 'Type Safety', value: 'Strict TypeScript' },
      { label: 'Execution', value: 'DAG Pipeline' },
    ],
    stack: ['TypeScript', 'Node.js', 'DAG'],
    repoUrl: 'https://github.com/Ayush-00-hui/crudeflow',
    morphMode: 'pipeline',
  },
];

export const EXPERIENCE: ExperienceItem[] = [
  {
    period: 'Aug 2026 — Present',
    role: 'Automation Developer',
    organization: 'Max Power Nutrition',
    location: 'Freelance · Production',
    impact:
      'Architected and operate an end-to-end marketing & content agent—covering system design, prompt engineering, deployment, and live monitoring.',
    highlight: '300+ requests/day in production',
  },
  {
    period: 'Jul — Aug 2026',
    role: 'DevOps & MLOps Intern',
    organization: 'PIET',
    location: 'Panipat',
    impact:
      'Built CI/CD pipelines, containerized ML services, and managed cloud deployment and model lifecycle automation.',
  },
  {
    period: 'Mar — May 2026',
    role: 'AI & Automation Intern',
    organization: 'Swaptech Technology',
    location: 'Engineering',
    impact:
      'Delivered AI-driven automation workflows and production engineering initiatives.',
  },
  {
    period: 'Jul — Aug 2025',
    role: 'Data Science & ML Intern',
    organization: 'The Brain Hub',
    location: 'Applied ML',
    impact:
      'Executed exploratory data analysis, predictive modeling, and applied machine learning pipelines.',
  },
];
