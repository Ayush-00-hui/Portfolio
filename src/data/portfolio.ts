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
  handle: 'AYUSH // STUDIO',
  tagline: 'Software, Spatial Systems & AI Engineering',
  summary:
    "I'm Ayush Arya — a software and AI engineer building real-time spatial games, full-stack ML pipelines, and production automation tools.",
  email: 'ayusharya.25a@gmail.com',
  github: 'https://github.com/Ayush-00-hui',
  linkedin: 'https://linkedin.com/in/ayush-arya-0b7b89331',
  discord: 'https://discord.com/users/743835311792062495',
  certifications: [
    'Oracle OCI 2025 — Certified AI Foundations Associate',
    'Google Cloud Gen AI Academy 2.0',
  ],
};

export const TERRITORY_DATA = {
  id: 'territory-runner',
  index: '01',
  title: 'TERRITORY RUNNER',
  subtitle: 'Real-Time GPS Territory Conquest & Athletic Platform',
  summary:
    'Turns real-world running, walking, and cycling into continuous 2D spatial gameplay—claim closed-loop GPS polygons, defend turf from rivals with 120-minute shields, and race 14-day neighborhood seasons with ML anti-cheat.',
  metrics: [
    { label: 'Flutter Tests', value: '847 Passing' },
    { label: 'Go Backend', value: '11 Packages' },
    { label: 'Spatial Engine', value: 'PostGIS 16 (39 Mig.)' },
    { label: 'Anti-Cheat & AI', value: 'PyTorch + LightGBM' },
  ],
  stack: ['Flutter', 'Dart', 'Go', 'PostGIS 16', 'PyTorch', 'Gemini 2.5'],
  repoUrl: 'https://github.com/Ayush-00-hui/Territory-Runner-Game',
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
    id: 'k617-studio',
    index: '04',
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
    index: '05',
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
    index: '06',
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
  {
    id: 'sentiment-pipeline',
    index: '07',
    title: 'Sentiment Pipeline',
    subtitle: 'Multi-Class NLP Classification',
    category: 'Machine Learning / NLP',
    year: '2026',
    summary:
      'End-to-end NLP preprocessing (tokenization, lemmatization, TF-IDF) benchmarking Random Forest, SVM, Logistic Regression, and LSTM models with SMOTE for class imbalance.',
    architecture:
      'Modular scikit-learn & TensorFlow training pipeline paired with a TypeScript evaluation dashboard.',
    metrics: [
      { label: 'Models', value: 'RF · SVM · LR · LSTM' },
      { label: 'Balancing', value: 'SMOTE + TF-IDF' },
    ],
    stack: ['scikit-learn', 'TensorFlow', 'NLTK', 'TypeScript'],
    repoUrl: 'https://github.com/Ayush-00-hui/Social-Media-Sentiment-Analysis',
    morphMode: 'territory',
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
