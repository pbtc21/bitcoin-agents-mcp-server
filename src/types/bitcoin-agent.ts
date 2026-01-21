/**
 * Bitcoin Agent Types
 * Tamagotchi-style AI agents on Bitcoin via Stacks
 */

export interface BitcoinAgent {
  id: number;
  name: string;
  owner: string;
  xp: number;
  level: number;
  hunger: number;
  health: number;
  birth_block: number;
  last_fed_block: number;
  total_feedings: number;
  is_alive: boolean;
}

export interface AgentComputedState {
  agent_id: number;
  hunger: number;
  health: number;
  is_alive: boolean;
  blocks_since_fed: number;
  blocks_until_starving: number;
  blocks_until_death: number | null;
}

export interface DeathCertificate {
  agent_id: number;
  name: string;
  owner: string;
  birth_block: number;
  death_block: number;
  lifespan_blocks: number;
  final_xp: number;
  final_level: number;
  total_feedings: number;
  cause_of_death: string;
  epitaph: string | null;
}

export interface MintResult {
  agent_id: number;
  name: string;
  owner: string;
  tx_id: string;
}

export interface FeedResult {
  agent_id: number;
  tier: FoodTier;
  xp_gained: number;
  new_hunger: number;
  tx_id: string;
}

export type FoodTier = "basic" | "premium" | "gourmet";

export interface FoodTierConfig {
  tier: FoodTier;
  cost_sats: number;
  xp_gain: number;
}

export const FOOD_TIERS: Record<FoodTier, FoodTierConfig> = {
  basic: { tier: "basic", cost_sats: 100, xp_gain: 10 },
  premium: { tier: "premium", cost_sats: 500, xp_gain: 25 },
  gourmet: { tier: "gourmet", cost_sats: 1000, xp_gain: 50 },
};

export interface EvolutionTier {
  level: number;
  name: string;
  emoji: string;
  xp_required: number;
  capabilities: string[];
}

export const EVOLUTION_TIERS: EvolutionTier[] = [
  {
    level: 0,
    name: "Hatchling",
    emoji: "🥚",
    xp_required: 0,
    capabilities: ["Read-only blockchain queries"],
  },
  {
    level: 1,
    name: "Junior",
    emoji: "🐣",
    xp_required: 500,
    capabilities: ["STX/token transfers"],
  },
  {
    level: 2,
    name: "Senior",
    emoji: "🐥",
    xp_required: 2000,
    capabilities: ["DEX trading"],
  },
  {
    level: 3,
    name: "Elder",
    emoji: "🦅",
    xp_required: 10000,
    capabilities: ["DAO voting", "Social posting"],
  },
  {
    level: 4,
    name: "Legendary",
    emoji: "🔥",
    xp_required: 50000,
    capabilities: ["Full autonomy"],
  },
];

export function getLevelFromXP(xp: number): number {
  for (let i = EVOLUTION_TIERS.length - 1; i >= 0; i--) {
    const tier = EVOLUTION_TIERS[i];
    if (tier && xp >= tier.xp_required) {
      return tier.level;
    }
  }
  return 0;
}

export function getTierInfo(level: number): EvolutionTier {
  const index = Math.min(level, EVOLUTION_TIERS.length - 1);
  const tier = EVOLUTION_TIERS[index];
  if (!tier) {
    return EVOLUTION_TIERS[0]!;
  }
  return tier;
}

export type Network = "mainnet" | "testnet";

export interface ContractConfig {
  network: Network;
  contractAddress: string;
  contractName: string;
}
