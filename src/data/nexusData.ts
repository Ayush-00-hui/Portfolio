export interface ProjectWorldMeta {
  id: string;
  index: string;
  title: string;
  subtitle: string;
  category: string;
  paletteHex: string;
  accentHex: string;
  summary: string;
  contribution: string;
  architecture: string;
  metrics: { label: string; value: string }[];
  stack: string[];
  domains: string[];
  repoUrl: string;
  disclaimer?: string;
}

export interface ExperienceItem {
  period: string;
  role: string;
  organization: string;
  location: string;
  impact: string;
  highlight?: string;
}

export interface SkillNode {
  id: string;
  label: string;
  domain: string;
  projects: string[];
}

export const PROFILE = {
  name: 'AYUSH ARYA',
  roleLine: 'AI/ML ENGINEERING · AUTOMATION · APPLIED SOFTWARE',
  headline: 'Building intelligence beyond the interface.',
  location: 'Delhi, India',
  education: 'B.Tech CSE (AI & ML) · PIET, Panipat (Expected 2028)',
  email: 'ayusharya.25a@gmail.com',
  github: 'https://github.com/Ayush-00-hui',
  linkedin: 'https://linkedin.com/in/ayush-arya-0b7b89331',
  discord: 'https://discord.com/users/743835311792062495',
  certifications: [
    'Oracle Cloud Infrastructure (OCI) 2025 Certified AI Foundations Associate (Oct 2025 – Oct 2027)',
    'Google Cloud & H2S — Gen AI Academy 2.0 (Security & Data Tracks, Jan 2026)',
  ],
};

export const WORLD_PROJECTS: ProjectWorldMeta[] = [
  {
    id: 'indra',
    index: '01',
    title: 'PROJECT INDRA',
    subtitle: 'Indian Neural Dynamics, Reasoning & Autonomy',
    category: 'Robotics Simulation · Neural World Models',
    paletteHex: '#0b0a08',
    accentHex: '#e8b86d',
    summary:
      'Autonomous ground robotics simulation for high-entropy Indian urban corridors—navigating shared rights-of-way, auto-rickshaws, cattle, and monsoon waterlogging (μ ≈ 0.28).',
    contribution:
      'Designed the PyTorch residual neural world model, vectorized MPC trajectory rollout planner (H=14), 16-beam radial LiDAR simulation, and Three.js urban visualizer.',
    architecture:
      'Learn-Imagine-Act loop: residual dynamics network + PyTorch tensor MPC evaluating 300+ candidate rollouts in 4.2 ms with a Stagnation Watchdog.',
    metrics: [
      { label: 'Planning Latency', value: '4.2 ms' },
      { label: 'World Model Success', value: '94%–97%' },
      { label: 'Test Suite', value: '84 / 84 Passed' },
    ],
    stack: ['Python', 'PyTorch', 'Three.js', 'TypeScript', 'MPC'],
    domains: ['Robotics', 'AI & ML', 'Simulation'],
    repoUrl: 'https://github.com/Ayush-00-hui/INDRA',
    disclaimer: 'Simulation & research system (not a deployed physical robot).',
  },
  {
    id: 'territory-runner',
    index: '02',
    title: 'TERRITORY RUNNER',
    subtitle: 'Server-Authoritative GPS Territory Conquest',
    category: 'Spatial Gaming · Full-Stack & ML',
    paletteHex: '#070a0d',
    accentHex: '#38d9c0',
    summary:
      'Turns real-world running and cycling into continuous 2D spatial gameplay—claim closed-loop GPS polygons, defend turf with 120-minute shields, and race 14-day seasons.',
    contribution:
      'Built the Flutter spatial client, Go backend concurrency with PostGIS advisory locks, and multi-tier PyTorch GPS Transformer + LightGBM anti-cheat pipeline.',
    architecture:
      'Flutter + Clipper2 optimistic preview -> Go API + PostgreSQL 16 / PostGIS 3.4 (ST_Union/ST_Difference) -> PyTorch TorchScript anti-cheat & Gemini 2.5 coaching.',
    metrics: [
      { label: 'Flutter Tests', value: '847 Passing' },
      { label: 'Go Backend', value: '11 Packages' },
      { label: 'PostGIS Schema', value: '39 Migrations' },
    ],
    stack: ['Flutter', 'Dart', 'Go', 'PostGIS 16', 'PyTorch', 'LightGBM'],
    domains: ['Geospatial', 'AI & ML', 'Full-Stack'],
    repoUrl: 'https://github.com/Ayush-00-hui/Territory-Runner-Game',
  },
  {
    id: 'traffic-rl',
    index: '03',
    title: 'TRAFFIC LIGHTS RL',
    subtitle: 'Multi-Agent Urban Signal Optimization',
    category: 'Reinforcement Learning · SUMO',
    paletteHex: '#070c0a',
    accentHex: '#22c55e',
    summary:
      '16 decentralized PPO agents optimizing a 4×4 urban intersection grid inside SUMO using curriculum learning and GAE advantage estimation.',
    contribution:
      'Implemented the Multi-Agent Gymnasium environment over SUMO TraCI, PyTorch Actor-Critic PPO trainer, and React/TypeScript evaluation workbench.',
    architecture:
      'Decentralized PPO actor-critic networks per intersection communicating queue states via SUMO TraCI.',
    metrics: [
      { label: 'Congestion Delta', value: '~30% Reduction' },
      { label: 'Agents', value: '16 Decentralized PPO' },
      { label: 'Grid Topology', value: '4×4 Intersections' },
    ],
    stack: ['Python', 'PyTorch', 'PPO', 'SUMO', 'TypeScript', 'React'],
    domains: ['Reinforcement Learning', 'AI & ML', 'Simulation'],
    repoUrl: 'https://github.com/Ayush-00-hui/Traffic-Lights-RL',
    disclaimer: 'Browser preview illustrates recorded PPO vs Fixed-Time behavior.',
  },
  {
    id: '3d-ulpin',
    index: '04',
    title: '3D-ULPIN',
    subtitle: 'AI-Powered 3D Cadastral Registry',
    category: 'Geospatial Digital Twins',
    paletteHex: '#0b0a0e',
    accentHex: '#eab308',
    summary:
      'Converts flat 2D land records into volumetric 3D digital twins—combining satellite imagery and Gemini Vision AI for multi-storey strata ULPINs and subsurface utilities.',
    contribution:
      'Engineered the FastAPI + PostGIS topological validation backend, Gemini Vision floor inference pipeline, and Three.js volumetric parcel renderer.',
    architecture:
      '2D Parcel Geometry -> Gemini Vision Strata Inference -> PostGIS 3D Validation -> Interactive Three.js Strata & Subsurface Twin.',
    metrics: [
      { label: 'Representation', value: 'Multi-Storey Strata' },
      { label: 'Validation', value: 'PostGIS Topological' },
    ],
    stack: ['FastAPI', 'React', 'Three.js', 'Gemini Vision', 'PostGIS'],
    domains: ['Geospatial', 'Computer Vision', 'Full-Stack'],
    repoUrl: 'https://github.com/Ayush-00-hui/3D-ULPIN',
  },
  {
    id: 'crudeflow',
    index: '05',
    title: 'CRUDEFLOW',
    subtitle: 'Maritime Supply-Chain Intelligence',
    category: 'Planetary Data · ML Risk Index',
    paletteHex: '#050a12',
    accentHex: '#38bdf8',
    summary:
      'Maritime command-center dashboard modeling global crude oil tanker corridors, 5 critical chokepoints, a scikit-learn Supply Disruption Risk Index, and What-If crisis scenarios.',
    contribution:
      'Built the React 19 + TypeScript command UI, FastAPI WebSocket streaming layer, and scikit-learn disruption risk scoring pipeline.',
    architecture:
      'FastAPI + WebSocket telemetry stream + scikit-learn risk model -> React 19 + Vite 8 + Tailwind 4 command interface.',
    metrics: [
      { label: 'Chokepoints', value: '5 Global Corridors' },
      { label: 'Risk Engine', value: 'scikit-learn + What-If' },
    ],
    stack: ['React 19', 'TypeScript', 'FastAPI', 'scikit-learn', 'WebSocket'],
    domains: ['AI & ML', 'Full-Stack', 'Geospatial'],
    repoUrl: 'https://github.com/Ayush-00-hui/crudeflow',
    disclaimer: 'Globe visualization uses illustrative scenario routes, not live AIS tracking.',
  },
];

export const LAB_PROJECTS: ProjectWorldMeta[] = [
  {
    id: 'rag-sous-chef',
    index: '06',
    title: 'RAG-SOUS-CHEF',
    subtitle: 'Culinary Vector-Retrieval Assistant',
    category: 'Applied GenAI · RAG',
    paletteHex: '#070910',
    accentHex: '#818cf8',
    summary:
      'Full-stack RAG culinary AI application delivering personalized recipe recommendations via custom vector embeddings, Flask vector search, and TypeScript/Vite UI.',
    contribution: 'Built end-to-end TypeScript/Vite frontend, Flask vector-search API, OpenAI embedding pipeline, and Vercel/Render CI/CD.',
    architecture: 'Query -> Embedding Vector -> Cosine Retrieval -> Context Prompt -> Structured Recipe Output.',
    metrics: [{ label: 'Stack', value: 'TypeScript + Flask' }, { label: 'Deployment', value: 'Vercel / Render' }],
    stack: ['TypeScript', 'Vite', 'Flask', 'OpenAI', 'Vector DB'],
    domains: ['AI & ML', 'Automation', 'Full-Stack'],
    repoUrl: 'https://github.com/Ayush-00-hui/RAG-Sous-Chef',
  },
  {
    id: 'sentiment-traccia',
    index: '07',
    title: 'TRACCIA / SENTIMENT',
    subtitle: 'NLP Sentiment & Crisis Anomaly Engine',
    category: 'NLP · Anomaly Detection',
    paletteHex: '#070910',
    accentHex: '#38bdf8',
    summary:
      'End-to-end NLP sentiment classification (DistilBERT, RF, SVM, LogReg, LSTM, TF-IDF + SMOTE) paired with Z-score anomaly detection (Z >= 2.5σ) and n8n alert workflows.',
    contribution: 'Engineered preprocessing, multi-model benchmarking, SMOTE balancing, and n8n escalation specs.',
    architecture: 'Text -> Tokenize/Lemmatize -> TF-IDF / DistilBERT -> Classifiers + Z-Score Anomaly Gate -> n8n.',
    metrics: [{ label: 'Models', value: 'DistilBERT · RF · SVM · LSTM' }, { label: 'Anomaly', value: 'Z ≥ 2.5σ' }],
    stack: ['Python', 'DistilBERT', 'scikit-learn', 'NLTK', 'n8n'],
    domains: ['AI & ML', 'Automation'],
    repoUrl: 'https://github.com/Ayush-00-hui/Social-Media-Sentiment-Analysis',
  },
  {
    id: 'k617-studio',
    index: '08',
    title: 'K617 STUDIO',
    subtitle: 'Desktop USB-HID RGB & Three.js Studio',
    category: 'Systems · Desktop Hardware',
    paletteHex: '#09090d',
    accentHex: '#e8b86d',
    summary:
      'Open-source Windows desktop RGB studio for Redragon K617 Fizz 60% keyboards using Rust, Tauri, Svelte 5, Three.js, and volatile USB HID streaming (Effect 21).',
    contribution: 'Built the Rust/Tauri USB-HID streaming layer, Svelte 5 UI, and Blender-to-GLB Three.js keyboard preview.',
    architecture: 'Svelte 5 + Three.js GLB -> Tauri IPC -> Rust USB-HID Volatile Effect 21 Stream.',
    metrics: [{ label: 'Runtime', value: 'Rust + Tauri' }, { label: 'Protocol', value: 'USB HID Effect 21' }],
    stack: ['Rust', 'Tauri', 'Svelte 5', 'TypeScript', 'Three.js'],
    domains: ['Full-Stack', 'Systems'],
    repoUrl: 'https://github.com/Ayush-00-hui/K617-studio',
  },
  {
    id: 'doseband',
    index: '09',
    title: 'DOSEBAND',
    subtitle: 'Industrial H₂S Optical Dosimeter Prototype',
    category: 'Computer Vision · Safety Prototype',
    paletteHex: '#09090d',
    accentHex: '#22c55e',
    summary:
      'Optical dosimeter & worker safety intelligence prototype using OpenCV colorimetry, scikit-learn calibration, Flutter mobile client, and SQLite logging.',
    contribution: 'Designed the OpenCV colorimetric strip analysis pipeline, scikit-learn calibration model, and Streamlit/Flutter interfaces.',
    architecture: 'Optical Strip Capture -> OpenCV Colorimetry -> scikit-learn Calibration -> Safety Alerting.',
    metrics: [{ label: 'Status', value: 'Research Prototype' }, { label: 'Vision', value: 'OpenCV + sklearn' }],
    stack: ['Python', 'OpenCV', 'scikit-learn', 'Streamlit', 'Flutter'],
    domains: ['Computer Vision', 'AI & ML'],
    repoUrl: 'https://github.com/Ayush-00-hui/DoseBand',
    disclaimer: 'Early-stage prototype; lab chemical testing requires certified industrial controls.',
  },
  {
    id: 'notenest',
    index: '10',
    title: 'NOTENEST',
    subtitle: 'Lecture Summarizer & Prompt Comparison Lab',
    category: 'Applied GenAI · Evaluation',
    paletteHex: '#09090d',
    accentHex: '#38bdf8',
    summary:
      'Ingests PDF, PPTX, and DOCX lectures into executive summaries, 3D flashcards, and a side-by-side Prompt Comparison Lab with objective NLP readability and coverage metrics.',
    contribution: 'Built FastAPI document ingestion, React 18 comparison workbench, and NLP evaluation scoring.',
    architecture: 'PDF/PPTX/DOCX Parser -> Parallel Prompt Execution -> Readability & Coverage Diff Lab.',
    metrics: [{ label: 'Formats', value: 'PDF · PPTX · DOCX' }, { label: 'Lab', value: 'A/B Prompt Diff' }],
    stack: ['FastAPI', 'React 18', 'TypeScript', 'Python'],
    domains: ['AI & ML', 'Full-Stack'],
    repoUrl: 'https://github.com/Ayush-00-hui/Lecture-Notes-Summarizer',
  },
];

export const EXPERIENCE: ExperienceItem[] = [
  {
    period: 'Aug 2026 – Present',
    role: 'Automation Developer (Freelance Client Project)',
    organization: 'Max Power Nutrition',
    location: 'Production',
    impact:
      'Co-developed and operate a marketing and content automation agent end-to-end—workflow design, prompt logic, deployment, and daily monitoring.',
    highlight: '300+ requests/day in production',
  },
  {
    period: 'Jul 2026 – Aug 2026',
    role: 'DevOps & MLOps Intern (Training Program)',
    organization: 'PIET',
    location: 'Panipat',
    impact:
      'Hands-on CI/CD pipelines, Docker containerization, cloud deployment, and ML model lifecycle management.',
  },
  {
    period: 'Mar 2026 – May 2026',
    role: 'AI & Automation Engineer Intern',
    organization: 'Swaptech Technology',
    location: 'Pune',
    impact:
      'Contributed to automation and AI-driven engineering initiatives across a 2-month internship.',
  },
  {
    period: 'Jul 2025 – Aug 2025',
    role: 'Data Science & Machine Learning Intern',
    organization: 'The Brain Hub',
    location: '45-Day Summer Internship',
    impact:
      'Completed structured data analysis, model building, and applied ML workflows (overall rating: "Good").',
  },
];

export const SKILL_NODES: SkillNode[] = [
  { id: 'pytorch', label: 'PyTorch & Deep Learning', domain: 'AI & ML', projects: ['indra', 'territory-runner', 'traffic-rl'] },
  { id: 'sklearn', label: 'scikit-learn & Classical ML', domain: 'AI & ML', projects: ['crudeflow', 'sentiment-traccia', 'doseband'] },
  { id: 'llm-rag', label: 'LLM Agents, RAG & Prompting', domain: 'Automation', projects: ['rag-sous-chef', 'notenest', '3d-ulpin'] },
  { id: 'robotics', label: 'World Models, MPC & LiDAR', domain: 'Robotics', projects: ['indra'] },
  { id: 'marl', label: 'Multi-Agent RL (PPO / SUMO)', domain: 'Reinforcement Learning', projects: ['traffic-rl'] },
  { id: 'cv', label: 'OpenCV, YOLO & Vision AI', domain: 'Computer Vision', projects: ['3d-ulpin', 'doseband'] },
  { id: 'geospatial', label: 'PostGIS & 3D Spatial Systems', domain: 'Geospatial', projects: ['territory-runner', '3d-ulpin', 'crudeflow'] },
  { id: 'threejs', label: 'Three.js, WebGL & Shaders', domain: 'Graphics & UI', projects: ['indra', '3d-ulpin', 'k617-studio'] },
  { id: 'backend', label: 'Python, FastAPI, Go & TypeScript', domain: 'Full-Stack', projects: ['territory-runner', 'crudeflow', 'notenest', '3d-ulpin'] },
  { id: 'devops', label: 'Docker, CI/CD & MLOps', domain: 'DevOps & Cloud', projects: ['rag-sous-chef', 'territory-runner'] },
];
