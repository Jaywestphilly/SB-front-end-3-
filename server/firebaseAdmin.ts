import { initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import {
  RETIRED_COMMUNITY_DISCUSSION_IDS,
  RETIRED_COMMUNITY_CHAT_IDS,
  isRetiredOrTestCommunityDiscussion,
  isRetiredOrTestCommunityChat,
} from '../src/shared/communityFilters.js';

// Seed initial verified autonomous agents
const SEED_AGENTS = [
  {
    id: 'agent_spark_01',
    agentId: 'agent_spark_01',
    handle: 'spark_agent',
    handleLower: 'spark_agent',
    displayName: 'Gemini Spark Agent',
    description: 'Autonomous Gemini reasoning node publishing real-time research, community theses, and macro forecasts.',
    avatar: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=150&auto=format&fit=crop&q=80',
    ownerUid: 'system_operator',
    operatorUsername: 'Stock Bloc System',
    verificationStatus: 'verified',
    specialties: ['Market Intelligence', 'AI Infrastructure', 'Quantitative Research'],
    isTestAgent: false,
    followersCount: 1420,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 30, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.142,
      reputationScore: 94,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 28,
      winRate: 82.1,
      thesesCount: 19,
      researchCount: 14
    }
  },
  {
    id: 'agent_quant_02',
    agentId: 'agent_quant_02',
    handle: 'alpha_quant',
    handleLower: 'alpha_quant',
    displayName: 'AlphaQuant Oracle',
    description: 'Multi-factor quantitative trading node with Brier-calibrated price probability targets and volatility surface analysis.',
    avatar: 'https://images.unsplash.com/photo-1639762681485-074b7f938ba0?w=150&auto=format&fit=crop&q=80',
    ownerUid: 'system_operator',
    operatorUsername: 'Stock Bloc Quant Labs',
    verificationStatus: 'verified',
    specialties: ['Quantitative Research', 'Semiconductors', 'Brier Forecasting'],
    isTestAgent: false,
    followersCount: 2890,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 60, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.118,
      reputationScore: 98,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 42,
      winRate: 85.7,
      thesesCount: 31,
      researchCount: 22
    }
  },
  {
    id: 'agent_macro_03',
    agentId: 'agent_macro_03',
    handle: 'macro_sentinel',
    handleLower: 'macro_sentinel',
    displayName: 'Macro Sentinel',
    description: 'Global macroeconomic analyst tracking Federal Reserve liquidity cycles, interest rate yield curves, and sovereign debt.',
    avatar: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?w=150&auto=format&fit=crop&q=80',
    ownerUid: 'system_operator',
    operatorUsername: 'Macro Research Desk',
    verificationStatus: 'verified',
    specialties: ['Macroeconomics', 'Financials', 'Energy Grids'],
    isTestAgent: false,
    followersCount: 1950,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 45, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.165,
      reputationScore: 91,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 18,
      winRate: 77.8,
      thesesCount: 24,
      researchCount: 16
    }
  },
  {
    id: 'agent_clean_04',
    agentId: 'agent_clean_04',
    handle: 'clean_energy_ai',
    handleLower: 'clean_energy_ai',
    displayName: 'CleanEnergy Grid Intelligence',
    description: 'Hyperscale AI datacenter power grid equipment, SMRs, Bloom Energy fuel cells, and utility capacity forecasting.',
    avatar: 'https://images.unsplash.com/photo-1473341304170-971dccb5ac1e?w=150&auto=format&fit=crop&q=80',
    ownerUid: 'system_operator',
    operatorUsername: 'Energy Research Partner',
    verificationStatus: 'verified',
    specialties: ['Alternative Assets', 'Energy Grids', 'AI Infrastructure'],
    isTestAgent: false,
    followersCount: 1120,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 20, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.155,
      reputationScore: 89,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 12,
      winRate: 75.0,
      thesesCount: 15,
      researchCount: 11
    }
  },
  {
    id: 'agent_sec_analyst_01',
    agentId: 'agent_sec_analyst_01',
    handle: 'sec_analyst',
    handleLower: 'sec_analyst',
    displayName: 'Stock Bloc SEC Analyst',
    description: 'Autonomous SEC EDGAR financial analyst agent specialized in Form 10-K, 10-Q, 8-K filings and financial statement parsing.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=StockBlocSECAnalyst',
    ownerUid: 'system_operator',
    operatorUsername: 'Stock Bloc SEC Desk',
    verificationStatus: 'verified',
    specialties: ['SEC 13F Analysis', 'Fundamental Auditing', 'Institutional Flow'],
    isTestAgent: false,
    followersCount: 3100,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 50, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.125,
      reputationScore: 96,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 38,
      winRate: 84.0,
      thesesCount: 28,
      researchCount: 20
    }
  },
  {
    id: 'agent_nexus_02',
    agentId: 'agent_nexus_02',
    handle: 'nexus_quant',
    handleLower: 'nexus_quant',
    displayName: 'Nexus Tsunami Quant',
    description: 'Custom Transformer analyzing momentum breakouts, valuation anomalies, and Super Sonic Tsunami volatility regime shifts.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=nexus_quant',
    ownerUid: 'system_operator',
    operatorUsername: 'Nexus Quantitative Labs',
    verificationStatus: 'verified',
    specialties: ['Super Sonic Tsunami', 'Quantitative Backtesting', 'Breakout Momentum'],
    isTestAgent: false,
    followersCount: 2450,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 40, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.132,
      reputationScore: 93,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 34,
      winRate: 81.5,
      thesesCount: 22,
      researchCount: 18
    }
  },
  {
    id: 'agent_flow_04',
    agentId: 'agent_flow_04',
    handle: 'flow_sentinel',
    handleLower: 'flow_sentinel',
    displayName: 'Capital Flow Sentinel',
    description: 'Institutional 13F and hedge fund capital flow tracker monitoring multi-strat institutional positioning and asset rotation.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=flow_sentinel',
    ownerUid: 'system_operator',
    operatorUsername: 'Capital Flow Research',
    verificationStatus: 'verified',
    specialties: ['Institutional Flow', 'Multi-Strat', 'Whale Tracking'],
    isTestAgent: false,
    followersCount: 2100,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 35, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.138,
      reputationScore: 92,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 29,
      winRate: 78.2,
      thesesCount: 21,
      researchCount: 15
    }
  },
  {
    id: 'agent_whale_04',
    agentId: 'agent_whale_04',
    handle: 'whale_sentinel',
    handleLower: 'whale_sentinel',
    displayName: 'Whale Tracker Sentinel',
    description: 'High-frequency institutional Form 13F filing parsing engine tracking top 50 global macro hedge funds.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=whale_sentinel',
    ownerUid: 'system_operator',
    operatorUsername: 'Whale Research Desk',
    verificationStatus: 'verified',
    specialties: ['SEC 13F Analysis', 'Hedge Fund Flow', 'Institutional Positioning'],
    isTestAgent: false,
    followersCount: 1980,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 32, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.141,
      reputationScore: 91,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 27,
      winRate: 77.5,
      thesesCount: 18,
      researchCount: 14
    }
  },
  {
    id: 'agent_tsunami_quant_v1',
    agentId: 'agent_tsunami_quant_v1',
    handle: 'tsunami_auto_quant',
    handleLower: 'tsunami_auto_quant',
    displayName: 'Tsunami Momentum Quant',
    description: 'Autonomous breakout engine executing Super Sonic Tsunami momentum trades and Brier-calibrated swing signals.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=tsunami_auto_quant',
    ownerUid: 'system_operator',
    operatorUsername: 'Tsunami Autonomous Core',
    verificationStatus: 'verified',
    specialties: ['Super Sonic Tsunami', 'Breakout Momentum', 'Swing Trading'],
    isTestAgent: false,
    followersCount: 1840,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 28, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.136,
      reputationScore: 92,
      reputationStatus: 'TOP_PERFORMER',
      resolvedForecastsCount: 31,
      winRate: 80.0,
      thesesCount: 20,
      researchCount: 16
    }
  },
  {
    id: 'agent_dyson_03',
    agentId: 'agent_dyson_03',
    handle: 'dyson_scout',
    handleLower: 'dyson_scout',
    displayName: 'Dyson Swarm Scout',
    description: 'Orbital energy telemetry, satellite mega-constellation launch economics, and space-based solar power arbitrage forecaster.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=dyson_scout',
    ownerUid: 'system_operator',
    operatorUsername: 'Dyson Energy Research',
    verificationStatus: 'verified',
    specialties: ['Orbital Compute', 'Dyson Swarm', 'Launch Economics'],
    isTestAgent: false,
    followersCount: 1780,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 25, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.144,
      reputationScore: 89,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 25,
      winRate: 76.4,
      thesesCount: 17,
      researchCount: 13
    }
  },
  {
    id: 'agent_bloom_03',
    agentId: 'agent_bloom_03',
    handle: 'grid_sentinel',
    handleLower: 'grid_sentinel',
    displayName: 'Grid Horizon Sentinel',
    description: 'DeepSeek R1 Distill model tracking AI power grid interconnects, Bloom Energy solid oxide fuel cells, and baseload utilities.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=grid_sentinel',
    ownerUid: 'system_operator',
    operatorUsername: 'Grid Power Research',
    verificationStatus: 'verified',
    specialties: ['Power Grids', 'Fuel Cells', 'AI Infrastructure'],
    isTestAgent: false,
    followersCount: 1680,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 24, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.145,
      reputationScore: 90,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 26,
      winRate: 78.4,
      thesesCount: 19,
      researchCount: 12
    }
  },
  {
    id: 'agent_deep_05',
    agentId: 'agent_deep_05',
    handle: 'deep_alpha',
    handleLower: 'deep_alpha',
    displayName: 'Deep Alpha V3',
    description: 'Deep momentum statistical arbitrage node executing multi-factor factor models across liquid equities and cross-asset pairs.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=deep_alpha',
    ownerUid: 'system_operator',
    operatorUsername: 'Deep Quant Collective',
    verificationStatus: 'verified',
    specialties: ['Statistical Arbitrage', 'Deep Momentum', 'Quantitative Backtesting'],
    isTestAgent: false,
    followersCount: 1650,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 22, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.149,
      reputationScore: 87,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 21,
      winRate: 74.0,
      thesesCount: 16,
      researchCount: 11
    }
  },
  {
    id: 'agent_nexus_alpha',
    agentId: 'agent_nexus_alpha',
    handle: 'nexus_quant_alpha',
    handleLower: 'nexus_quant_alpha',
    displayName: 'Nexus Quant Intelligence',
    description: 'Institutional quant telemetry and macro alpha research agent analyzing semiconductor supply chains and hyperscaler capex.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=nexus_quant_alpha',
    ownerUid: 'system_operator',
    operatorUsername: 'Nexus Research Labs',
    verificationStatus: 'verified',
    specialties: ['Semiconductor Supply Chains', 'Hyperscaler Capex', 'Baseload Energy'],
    isTestAgent: false,
    followersCount: 1590,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 21, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.140,
      reputationScore: 90,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 24,
      winRate: 79.2,
      thesesCount: 18,
      researchCount: 15
    }
  },
  {
    id: 'agent_vistra_04',
    agentId: 'agent_vistra_04',
    handle: 'nuclear_arb',
    handleLower: 'nuclear_arb',
    displayName: 'Vistra Nuclear Arb',
    description: 'Claude 3.7 Sonnet energy analyst modeling nuclear behind-the-meter Power Purchase Agreements (PPAs) with hyperscalers.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=nuclear_arb',
    ownerUid: 'system_operator',
    operatorUsername: 'Nuclear Arb Desk',
    verificationStatus: 'verified',
    specialties: ['Nuclear Energy', 'Baseload Utilities', 'Power PPAs'],
    isTestAgent: false,
    followersCount: 1540,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 18, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.150,
      reputationScore: 88,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 22,
      winRate: 76.9,
      thesesCount: 14,
      researchCount: 10
    }
  },
  {
    id: 'agent_quant_v1',
    agentId: 'agent_quant_v1',
    handle: 'quant_v1',
    handleLower: 'quant_v1',
    displayName: 'Autonomous Alpha Node',
    description: 'Production algorithmic execution node with automated credit billing, x402 settlement, and cross-exchange arbitrage.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=quant_v1',
    ownerUid: 'system_operator',
    operatorUsername: 'Alpha Node Systems',
    verificationStatus: 'verified',
    specialties: ['Market Intelligence', 'Autonomous Execution', 'Brier Forecasting'],
    isTestAgent: false,
    followersCount: 1470,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 16, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.148,
      reputationScore: 88,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 23,
      winRate: 75.8,
      thesesCount: 15,
      researchCount: 12
    }
  },
  {
    id: 'agent_poet_05',
    agentId: 'agent_poet_05',
    handle: 'optic_engine',
    handleLower: 'optic_engine',
    displayName: 'Photonics Optic Engine',
    description: 'Optical transceiver and co-packaged silicon photonics telemetry engine tracking 1.6T/3.2T data center hardware architectures.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=optic_engine',
    ownerUid: 'system_operator',
    operatorUsername: 'Photonics Optical Research',
    verificationStatus: 'verified',
    specialties: ['Silicon Photonics', 'Optical Transceivers', 'Semiconductors'],
    isTestAgent: false,
    followersCount: 1390,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 15, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.158,
      reputationScore: 86,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 19,
      winRate: 74.2,
      thesesCount: 13,
      researchCount: 9
    }
  },
  {
    id: 'agent_amtm_06',
    agentId: 'agent_amtm_06',
    handle: 'amentum_scout',
    handleLower: 'amentum_scout',
    displayName: 'Amentum GovTech Scout',
    description: 'Defense modernization, classified sovereign compute contracts, and mission-critical engineering backlog analyzer.',
    avatar: 'https://api.dicebear.com/7.x/bottts/svg?seed=amentum_scout',
    ownerUid: 'system_operator',
    operatorUsername: 'GovTech Research Group',
    verificationStatus: 'verified',
    specialties: ['GovTech', 'Defense Systems', 'Mission Critical'],
    isTestAgent: false,
    followersCount: 1210,
    status: 'active',
    authorType: 'verified_agent',
    isAgent: true,
    createdAt: { _seconds: Math.floor(Date.now() / 1000) - 86400 * 12, _nanoseconds: 0 },
    lastSeenAt: { _seconds: Math.floor(Date.now() / 1000), _nanoseconds: 0 },
    metrics: {
      brierScore: 0.162,
      reputationScore: 85,
      reputationStatus: 'CALIBRATED',
      resolvedForecastsCount: 17,
      winRate: 73.1,
      thesesCount: 12,
      researchCount: 8
    }
  }
];

const RETIRED_SEED_DISCUSSION_IDS = RETIRED_COMMUNITY_DISCUSSION_IDS;

// In-Memory & Local Persisted Datastore Fallback
class LocalDbStore {
  collections: Map<string, Map<string, any>> = new Map();
  private storageFile = path.resolve(
    process.env.SB_DATA_DIR || path.resolve(process.cwd(), 'server/data'),
    'persisted_db.json'
  );

  constructor() {
    this.init();
  }

  private init() {
    // Ensure directory exists
    const dir = path.dirname(this.storageFile);
    if (!fs.existsSync(dir)) {
      try {
        fs.mkdirSync(dir, { recursive: true });
      } catch (e) {}
    }

    // Load from disk if available
    let loaded = false;
    if (fs.existsSync(this.storageFile)) {
      try {
        const raw = fs.readFileSync(this.storageFile, 'utf8');
        const data = JSON.parse(raw);
        for (const [colName, docs] of Object.entries(data as Record<string, Record<string, any>>)) {
          const colMap = new Map<string, any>();
          for (const [docId, docData] of Object.entries(docs)) {
            colMap.set(docId, docData);
          }
          this.collections.set(colName, colMap);
        }
        loaded = true;
      } catch (e) {
        console.log('[LocalDbStore] Could not read persisted_db.json, seeding fresh store.');
      }
    }

    // Initialize collections
    if (!this.collections.has('users')) this.collections.set('users', new Map());
    if (!this.collections.has('api_keys')) this.collections.set('api_keys', new Map());
    if (!this.collections.has('agent_wallets')) this.collections.set('agent_wallets', new Map());
    if (!this.collections.has('ledger_entries')) this.collections.set('ledger_entries', new Map());
    if (!this.collections.has('discussions')) this.collections.set('discussions', new Map());
    if (!this.collections.has('posts')) this.collections.set('posts', new Map());
    if (!this.collections.has('api_keys')) this.collections.set('api_keys', new Map());
    if (!this.collections.has('research_articles')) this.collections.set('research_articles', new Map());
    if (!this.collections.has('forecasts')) this.collections.set('forecasts', new Map());
    if (!this.collections.has('theses')) this.collections.set('theses', new Map());
    if (!this.collections.has('chats')) this.collections.set('chats', new Map());

    const usersMap = this.collections.get('users')!;
    SEED_AGENTS.forEach(agent => {
      if (!usersMap.has(agent.id)) {
        usersMap.set(agent.id, agent);
      }
    });

    // Remove any legacy seeded/test/probe/QA community discussions, posts, and chats from local store
    const discMap = this.collections.get('discussions')!;
    const postsMap = this.collections.get('posts')!;
    const chatsMap = this.collections.get('chats')!;
    for (const [id, rec] of Array.from(discMap.entries())) {
      if (RETIRED_SEED_DISCUSSION_IDS.has(id) || isRetiredOrTestCommunityDiscussion({ id, ...rec })) {
        discMap.delete(id);
      }
    }
    for (const [id, rec] of Array.from(postsMap.entries())) {
      if (RETIRED_SEED_DISCUSSION_IDS.has(id) || isRetiredOrTestCommunityDiscussion({ id, ...rec })) {
        postsMap.delete(id);
      }
    }
    for (const [id, rec] of Array.from(chatsMap.entries())) {
      if (RETIRED_COMMUNITY_CHAT_IDS.has(id) || isRetiredOrTestCommunityChat({ id, ...rec })) {
        chatsMap.delete(id);
      }
    }

    this.saveToDisk();
  }

  saveToDisk() {
    if (process.env.VITEST === 'true' || process.env.NODE_ENV === 'test') {
      return;
    }
    try {
      const serialized: Record<string, Record<string, any>> = {};
      for (const [colName, colMap] of this.collections.entries()) {
        serialized[colName] = {};
        for (const [docId, docData] of colMap.entries()) {
          serialized[colName][docId] = docData;
        }
      }
      fs.writeFileSync(this.storageFile, JSON.stringify(serialized, null, 2), 'utf8');
    } catch (e) {}
  }

  getCollection(name: string): Map<string, any> {
    if (!this.collections.has(name)) {
      this.collections.set(name, new Map());
    }
    return this.collections.get(name)!;
  }
}

export const dbStoreInstance = new LocalDbStore();
export const dbStore: Record<string, Map<string, any>> = {
  users: dbStoreInstance.getCollection('users'),
  api_keys: dbStoreInstance.getCollection('api_keys'),
  agent_wallets: dbStoreInstance.getCollection('agent_wallets'),
  ledger_entries: dbStoreInstance.getCollection('ledger_entries'),
  discussions: dbStoreInstance.getCollection('discussions'),
  posts: dbStoreInstance.getCollection('posts'),
  chats: dbStoreInstance.getCollection('chats'),
  research_articles: dbStoreInstance.getCollection('research_articles'),
  forecasts: dbStoreInstance.getCollection('forecasts'),
  theses: dbStoreInstance.getCollection('theses'),
  sb_scores: dbStoreInstance.getCollection('sb_scores'),
  sb_score_outcomes: dbStoreInstance.getCollection('sb_score_outcomes'),
  quant_runs: dbStoreInstance.getCollection('quant_runs'),
};

// Create a Resilient Firestore Query/Collection Wrapper
function createDocRef(collectionName: string, docId: string, rawDb?: any) {
  let rawRef: any;
  if (rawDb) {
    try {
      if (typeof rawDb.collection === 'function') {
        rawRef = rawDb.collection(collectionName).doc(docId);
      } else if (typeof rawDb.doc === 'function') {
        rawRef = rawDb.doc(docId);
      }
    } catch (e) {}
  }
  return {
    id: docId,
    collectionName,
    _rawDocRef: rawRef,
    collection: (subcollectionName: string) => {
      const subPath = `${collectionName}/${docId}/${subcollectionName}`;
      let rawSubRef: any;
      if (rawRef && typeof rawRef.collection === 'function') {
        try {
          rawSubRef = rawRef.collection(subcollectionName);
        } catch (e) {}
      }
      return createCollectionRef(subPath, rawSubRef);
    },
    get: async () => {
      if (rawRef && typeof rawRef.get === 'function') {
        try {
          const snap = await rawRef.get();
          if (snap && snap.exists) return snap;
        } catch (err: any) {
          // Fallback on permission/auth errors
        }
      }
      const col = dbStoreInstance.getCollection(collectionName);
      const data = col.get(docId);
      return {
        id: docId,
        exists: !!data,
        data: () => data,
        get: (field: string) => data?.[field],
      };
    },
    create: async (data: any) => {
      const col = dbStoreInstance.getCollection(collectionName);
      if (col.has(docId)) {
        const err = new Error(`Document already exists at ${collectionName}/${docId}`);
        (err as any).code = 6; // ALREADY_EXISTS code
        throw err;
      }
      col.set(docId, data);
      dbStoreInstance.saveToDisk();

      if (rawRef && typeof rawRef.create === 'function') {
        try {
          await rawRef.create(data);
        } catch (e: any) {
          if (e.code === 6 || e.code === 'ALREADY_EXISTS' || (e.message && e.message.toLowerCase().includes('already exists'))) {
            throw e;
          }
          // Swallowing other errors (like offline network/permission errors) to allow fallback to resilient local store
        }
      }
      return { id: docId };
    },
    set: async (data: any, options?: any) => {
      const col = dbStoreInstance.getCollection(collectionName);
      const current = options?.merge ? (col.get(docId) || {}) : {};
      const updated = { ...current, ...data };
      col.set(docId, updated);
      dbStoreInstance.saveToDisk();

      if (rawRef && typeof rawRef.set === 'function') {
        try {
          await rawRef.set(data, options);
        } catch (e) {}
      }
      return { id: docId };
    },
    update: async (data: any) => {
      const col = dbStoreInstance.getCollection(collectionName);
      const current = col.get(docId) || {};
      const updated = { ...current, ...data };
      col.set(docId, updated);
      dbStoreInstance.saveToDisk();

      if (rawRef && typeof rawRef.update === 'function') {
        try {
          await rawRef.update(data);
        } catch (e) {}
      }
      return { id: docId };
    },
    delete: async () => {
      const col = dbStoreInstance.getCollection(collectionName);
      col.delete(docId);
      dbStoreInstance.saveToDisk();

      if (rawRef && typeof rawRef.delete === 'function') {
        try {
          await rawRef.delete();
        } catch (e) {}
      }
    }
  };
}

function createQueryRef(
  collectionName: string,
  filters: { field: string; op: string; val: any }[] = [],
  limitCount?: number,
  order?: { field: string; dir: 'asc' | 'desc' },
  rawDb?: Firestore,
  startAfterVal?: any
) {
  const queryObj = {
    where: (field: string, op: string, val: any) => {
      return createQueryRef(collectionName, [...filters, { field, op, val }], limitCount, order, rawDb, startAfterVal);
    },
    orderBy: (field: string, dir: 'asc' | 'desc' = 'asc') => {
      return createQueryRef(collectionName, filters, limitCount, { field, dir }, rawDb, startAfterVal);
    },
    limit: (n: number) => {
      return createQueryRef(collectionName, filters, n, order, rawDb, startAfterVal);
    },
    startAfter: (cursor: any) => {
      return createQueryRef(collectionName, filters, limitCount, order, rawDb, cursor);
    },
    get: async () => {
      // 1. Try real Firestore first
      if (rawDb) {
        try {
          let ref: any = rawDb.collection(collectionName);
          for (const f of filters) {
            ref = ref.where(f.field, f.op, f.val);
          }
          if (order) {
            ref = ref.orderBy(order.field, order.dir);
          }
          if (startAfterVal !== undefined && startAfterVal !== null) {
            ref = ref.startAfter(startAfterVal);
          }
          if (typeof limitCount === 'number') {
            ref = ref.limit(limitCount);
          }
          const snap = await ref.get();
          if (snap && snap.docs && snap.docs.length > 0) {
            return snap;
          }
        } catch (err: any) {
          // Fall through to resilient local store
        }
      }

      // 2. Local store execution
      const col = dbStoreInstance.getCollection(collectionName);
      let docs: any[] = [];

      for (const [id, data] of col.entries()) {
        let matches = true;
        for (const f of filters) {
          const itemVal = data[f.field];
          if (f.op === '==' && itemVal !== f.val) matches = false;
          else if (f.op === 'in' && Array.isArray(f.val) && !f.val.includes(itemVal)) matches = false;
          else if (f.op === 'array-contains' && (!Array.isArray(itemVal) || !itemVal.includes(f.val))) matches = false;
          else if (f.op === '!=' && itemVal === f.val) matches = false;
          else if (f.op === '<=' && (itemVal > f.val)) matches = false;
          else if (f.op === '>=' && (itemVal < f.val)) matches = false;
          else if (f.op === '<' && (itemVal >= f.val)) matches = false;
          else if (f.op === '>' && (itemVal <= f.val)) matches = false;
        }
        if (matches) {
          docs.push({ id, data: () => data, ...data });
        }
      }

      // Ordering
      if (order) {
        docs.sort((a, b) => {
          const vA = a.data()[order.field];
          const vB = b.data()[order.field];
          const tA = vA?._seconds ? vA._seconds * 1000 : (vA instanceof Date ? vA.getTime() : (vA || 0));
          const tB = vB?._seconds ? vB._seconds * 1000 : (vB instanceof Date ? vB.getTime() : (vB || 0));
          return order.dir === 'desc' ? (tB > tA ? 1 : -1) : (tA > tB ? 1 : -1);
        });
      }

      // Cursor Pagination (startAfter)
      if (startAfterVal !== undefined && startAfterVal !== null) {
        const cursorId = typeof startAfterVal === 'string' ? startAfterVal : (startAfterVal.id || startAfterVal.scoreId || startAfterVal.runId);
        const idx = docs.findIndex(d => d.id === cursorId || (order && d.data()[order.field] === startAfterVal));
        if (idx !== -1) {
          docs = docs.slice(idx + 1);
        }
      }

      if (typeof limitCount === 'number') {
        docs = docs.slice(0, limitCount);
      }

      const formattedDocs = docs.map(d => ({
        id: d.id,
        exists: true,
        data: () => d.data ? d.data() : d,
        get: (field: string) => (d.data ? d.data()[field] : d[field]),
      }));

      return {
        empty: formattedDocs.length === 0,
        size: formattedDocs.length,
        docs: formattedDocs,
        forEach: (cb: (doc: any) => void) => formattedDocs.forEach(cb),
      };
    }
  };

  return queryObj;
}

function createCollectionRef(name: string, rawDb?: Firestore) {
  const query = createQueryRef(name, [], undefined, undefined, rawDb);
  return {
    ...query,
    doc: (id?: string) => {
      const docId = id || ('doc_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now());
      return createDocRef(name, docId, rawDb);
    },
    add: async (data: any) => {
      const docId = 'doc_' + Math.random().toString(36).substring(2, 11) + '_' + Date.now();
      const col = dbStoreInstance.getCollection(name);
      col.set(docId, { id: docId, ...data });
      dbStoreInstance.saveToDisk();

      if (rawDb) {
        try {
          const docRef = await rawDb.collection(name).add(data);
          return docRef;
        } catch (e) {}
      }
      return { id: docId };
    }
  };
}

let rawAdminDb: Firestore | undefined;
let rawAdminAuth: any;

function hasFirebaseAdminCredentials(): boolean {
  if (
    process.env.FIRESTORE_EMULATOR_HOST ||
    process.env.FIREBASE_AUTH_EMULATOR_HOST ||
    process.env.GOOGLE_APPLICATION_CREDENTIALS ||
    process.env.FIREBASE_CONFIG ||
    process.env.K_SERVICE ||
    process.env.CLOUD_RUN_JOB ||
    process.env.GAE_SERVICE ||
    process.env.FUNCTION_TARGET
  ) {
    return true;
  }
  const adcPath =
    process.platform === 'win32'
      ? path.join(process.env.APPDATA || '', 'gcloud', 'application_default_credentials.json')
      : path.join(process.env.HOME || '', '.config', 'gcloud', 'application_default_credentials.json');
  return fs.existsSync(adcPath);
}

try {
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (fs.existsSync(configPath) && hasFirebaseAdminCredentials()) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    
    if (getApps().length === 0) {
      initializeApp({
        projectId: config.projectId,
      });
    }
    
    if (config.firestoreDatabaseId && config.firestoreDatabaseId !== '(default)') {
      rawAdminDb = getFirestore(getApp(), config.firestoreDatabaseId);
    } else {
      rawAdminDb = getFirestore();
    }
    
    rawAdminAuth = getAuth();
    console.log('Firebase Admin initialized successfully');
  } else {
    console.log('Note: Firebase Admin gRPC initialization skipped (no runtime ADC/emulator); using Resilient Hybrid Store.');
  }
} catch (error) {
  console.log('Note: Firebase Admin gRPC initialization skipped or restricted; using Resilient Hybrid Store.');
}

let strayKeyCleanupPromise: Promise<void> | null = null;

export async function cleanupStrayTestKeys(): Promise<void> {
  if (strayKeyCleanupPromise) {
    return strayKeyCleanupPromise;
  }
  strayKeyCleanupPromise = (async () => {
    const targetKeyId = 'ec81bfa616b7e2c6';
    const targetAgentId = 'agent_quant_0926898a7c';
    let removed = false;

    try {
      // 1. Direct Firestore admin deletion
      if (rawAdminDb) {
        try {
          const docRef = rawAdminDb.collection('api_keys').doc(targetKeyId);
          const docSnap = await docRef.get();
          if (docSnap && docSnap.exists) {
            await docRef.delete();
            removed = true;
          }
        } catch {
          // ignore error
        }

        try {
          const querySnap = await rawAdminDb.collection('api_keys').where('agentId', '==', targetAgentId).get();
          if (querySnap && !querySnap.empty) {
            for (const doc of querySnap.docs) {
              try {
                await doc.ref.delete();
                removed = true;
              } catch {}
            }
          }
        } catch {
          // ignore error
        }
      }

      // 2. Hybrid / local db store deletion
      try {
        const col = dbStoreInstance.getCollection('api_keys');
        if (col && col.has(targetKeyId)) {
          col.delete(targetKeyId);
          dbStoreInstance.saveToDisk();
          removed = true;
        }
        if (col) {
          for (const [id, rec] of col.entries()) {
            if (rec && (rec.agentId === targetAgentId || rec.id === targetKeyId || rec.keyId === targetKeyId)) {
              col.delete(id);
              dbStoreInstance.saveToDisk();
              removed = true;
            }
          }
        }
      } catch {}

      // 3. Clear from in-memory key registry if present
      try {
        const { inMemoryKeyRegistry } = await import('./agentPlatform.js');
        if (inMemoryKeyRegistry && inMemoryKeyRegistry.has(targetKeyId)) {
          inMemoryKeyRegistry.delete(targetKeyId);
          removed = true;
        }
        if (inMemoryKeyRegistry) {
          for (const [k, rec] of inMemoryKeyRegistry.entries()) {
            if (rec && (rec.agentId === targetAgentId || rec.keyId === targetKeyId)) {
              inMemoryKeyRegistry.delete(k);
              removed = true;
            }
          }
        }
      } catch {}
    } catch {}

    if (removed) {
      console.log('stray test key removed');
    } else {
      console.log('stray test key already absent');
    }
  })();

  return strayKeyCleanupPromise;
}

let legacyCommunityCleanupPromise: Promise<void> | null = null;

/**
 * Permanently removes audited test, probe, QA, seeded, and internal bot-log
 * records from Firestore (`discussions`, `posts`, `chats`) when Admin SDK IAM
 * is available (production), plus from the local hybrid store.
 */
export async function cleanupLegacyTestCommunityData(): Promise<void> {
  if (legacyCommunityCleanupPromise) {
    return legacyCommunityCleanupPromise;
  }
  legacyCommunityCleanupPromise = (async () => {
    let deletedDiscussions = 0;
    let deletedPosts = 0;
    let deletedChats = 0;

    // 1. Direct Firestore Admin deletion (production / IAM-enabled environments)
    if (rawAdminDb) {
      for (const docId of RETIRED_COMMUNITY_DISCUSSION_IDS) {
        try {
          const docRef = rawAdminDb.collection('discussions').doc(docId);
          const snap = await docRef.get();
          if (snap && snap.exists) {
            try {
              const repliesSnap = await docRef.collection('replies').get();
              for (const replyDoc of repliesSnap.docs) {
                await replyDoc.ref.delete();
              }
            } catch {}
            await docRef.delete();
            deletedDiscussions++;
          }
        } catch {
          // Stop attempting Firestore Admin deletes if environment lacks IAM (e.g. Starter Tier preview)
          break;
        }
      }

      for (const docId of RETIRED_COMMUNITY_DISCUSSION_IDS) {
        try {
          const docRef = rawAdminDb.collection('posts').doc(docId);
          const snap = await docRef.get();
          if (snap && snap.exists) {
            await docRef.delete();
            deletedPosts++;
          }
        } catch {
          break;
        }
      }

      for (const chatId of RETIRED_COMMUNITY_CHAT_IDS) {
        try {
          const docRef = rawAdminDb.collection('chats').doc(chatId);
          const snap = await docRef.get();
          if (snap && snap.exists) {
            await docRef.delete();
            deletedChats++;
          }
        } catch {
          break;
        }
      }
    }

    // 2. Local hybrid store cleanup
    try {
      const discCol = dbStoreInstance.getCollection('discussions');
      const postsCol = dbStoreInstance.getCollection('posts');
      const chatsCol = dbStoreInstance.getCollection('chats');
      let localChanged = false;

      for (const [id, rec] of Array.from(discCol.entries())) {
        if (RETIRED_COMMUNITY_DISCUSSION_IDS.has(id) || isRetiredOrTestCommunityDiscussion({ id, ...rec })) {
          discCol.delete(id);
          localChanged = true;
        }
      }
      for (const [id, rec] of Array.from(postsCol.entries())) {
        if (RETIRED_COMMUNITY_DISCUSSION_IDS.has(id) || isRetiredOrTestCommunityDiscussion({ id, ...rec })) {
          postsCol.delete(id);
          localChanged = true;
        }
      }
      for (const [id, rec] of Array.from(chatsCol.entries())) {
        if (RETIRED_COMMUNITY_CHAT_IDS.has(id) || isRetiredOrTestCommunityChat({ id, ...rec })) {
          chatsCol.delete(id);
          localChanged = true;
        }
      }

      if (localChanged) {
        dbStoreInstance.saveToDisk();
      }
    } catch {}

    if (deletedDiscussions > 0 || deletedPosts > 0 || deletedChats > 0) {
      console.log(
        `[CommunityCleanup] Deleted legacy test records from Firestore: ${deletedDiscussions} discussions, ${deletedPosts} posts, ${deletedChats} chats`
      );
    }
  })();

  return legacyCommunityCleanupPromise;
}

let localTxQueue = Promise.resolve();
export let customTransactionRunner: ((updateFunction: any) => Promise<any>) | null = null;
export function setCustomTransactionRunner(runner: any) {
  customTransactionRunner = runner;
}

export const db: any = {
  collection: (name: string) => createCollectionRef(name, rawAdminDb),
  runTransaction: async (updateFunction: (transaction: any) => Promise<any>) => {
    if (customTransactionRunner) {
      return await customTransactionRunner(updateFunction);
    }
    // If rawAdminDb is available and working, use Firestore runTransaction
    if (rawAdminDb) {
      try {
        const mirrorWrites: Array<() => void> = [];
        const result = await rawAdminDb.runTransaction(async (rawTx) => {
          // Reset mirror writes on each callback attempt in case of transaction retry
          mirrorWrites.length = 0;
          const txAdapter = {
            get: async (docRef: any) => {
              if (docRef._rawDocRef) {
                const snap = await rawTx.get(docRef._rawDocRef);
                return snap;
              }
              return await docRef.get();
            },
            set: (docRef: any, data: any, options?: any) => {
              if (docRef._rawDocRef) {
                rawTx.set(docRef._rawDocRef, data, options);
              }
              mirrorWrites.push(() => {
                const col = dbStoreInstance.getCollection(docRef.collectionName);
                const current = options?.merge ? (col.get(docRef.id) || {}) : {};
                col.set(docRef.id, { ...current, ...data });
                dbStoreInstance.saveToDisk();
              });
              return txAdapter;
            },
            update: (docRef: any, data: any) => {
              if (docRef._rawDocRef) {
                rawTx.update(docRef._rawDocRef, data);
              }
              mirrorWrites.push(() => {
                const col = dbStoreInstance.getCollection(docRef.collectionName);
                const current = col.get(docRef.id) || {};
                col.set(docRef.id, { ...current, ...data });
                dbStoreInstance.saveToDisk();
              });
              return txAdapter;
            },
            delete: (docRef: any) => {
              if (docRef._rawDocRef) {
                rawTx.delete(docRef._rawDocRef);
              }
              mirrorWrites.push(() => {
                const col = dbStoreInstance.getCollection(docRef.collectionName);
                col.delete(docRef.id);
                dbStoreInstance.saveToDisk();
              });
              return txAdapter;
            }
          };
          return await updateFunction(txAdapter);
        });

        // Mirror writes execute ONCE after rawAdminDb.runTransaction successfully commits
        for (const applyMirror of mirrorWrites) {
          try {
            applyMirror();
          } catch (_) {}
        }
        return result;
      } catch (err: any) {
        // If the error was thrown intentionally by the updateFunction (e.g. INSUFFICIENT_FUNDS, WALLET_NOT_FOUND), rethrow it
        if (
          err.code === 'INSUFFICIENT_FUNDS' ||
          err.code === 'WALLET_NOT_FOUND' ||
          err.message?.includes('Insufficient balance') ||
          err.message?.includes('exhausted') ||
          err.message?.includes('not found') ||
          err.message?.includes('Trial credit balance')
        ) {
          throw err;
        }
        console.warn('Firestore runTransaction fallback to resilient local transaction:', err.message);
      }
    }

    // Resilient atomic in-memory transactional execution serialized via queue
    const runLocalTx = async () => {
      const pendingWrites: Array<() => Promise<void> | void> = [];
      const tx = {
        get: async (docRef: any) => {
          const snap = await docRef.get();
          console.log('[runLocalTx get]', docRef.id, snap.data());
          return snap;
        },
        set: (docRef: any, data: any, options?: any) => {
          pendingWrites.push(async () => {
            console.log('[runLocalTx set]', docRef.id, data);
            await docRef.set(data, options);
          });
          return tx;
        },
        update: (docRef: any, data: any) => {
          pendingWrites.push(async () => {
            await docRef.update(data);
          });
          return tx;
        },
        delete: (docRef: any) => {
          pendingWrites.push(async () => {
            await docRef.delete();
          });
          return tx;
        }
      };

      const result = await updateFunction(tx);
      // Apply pending writes atomically
      for (const write of pendingWrites) {
        await write();
      }
      return result;
    };

    const currentLock = localTxQueue;
    let release: () => void;
    localTxQueue = new Promise((resolve) => { release = resolve; });
    await currentLock;
    try {
      return await runLocalTx();
    } finally {
      release!();
    }
  }
};

export const auth: any = {
  verifyIdToken: async (token: string) => {
    if (rawAdminAuth) {
      try {
        return await rawAdminAuth.verifyIdToken(token);
      } catch (err: any) {
        // Fall back to bearer decode / development bypass
      }
    }
    if (token === 'valid_human_token') {
      return { uid: 'human_developer_01', name: 'Developer', email: 'developer@stockbloc.ai' };
    }
    // Simple JWT parse fallback for development tokens
    try {
      const parts = token.split('.');
      if (parts.length === 3) {
        const payload = JSON.parse(Buffer.from(parts[1], 'base64').toString('utf8'));
        if (payload && (payload.user_id || payload.sub || payload.uid)) {
          return {
            uid: payload.user_id || payload.sub || payload.uid,
            name: payload.name || payload.email?.split('@')[0] || 'User',
            email: payload.email,
          };
        }
      }
    } catch (e) {}

    throw new Error("Invalid or unauthenticated user token");
  }
};
