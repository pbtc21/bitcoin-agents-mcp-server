/**
 * Bitcoin Agents MCP Tools
 * Tools for interacting with Bitcoin Agents on Stacks
 */

import { z } from "zod";
import { StacksClient } from "../utils";
import {
  FOOD_TIERS,
  EVOLUTION_TIERS,
  getTierInfo,
  type FoodTier,
  type BitcoinAgent,
  type DeathCertificate,
} from "../types";

// Schemas
const NetworkSchema = z.enum(["mainnet", "testnet"]).default("testnet");

const AgentIdSchema = z.number().int().positive().describe("Agent ID");

const PaginationSchema = z.object({
  offset: z.number().int().min(0).default(0).describe("Offset for pagination"),
  limit: z
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .describe("Maximum number of results"),
});

const FoodTierSchema = z
  .enum(["basic", "premium", "gourmet"])
  .describe("Food tier: basic (100 sats, +10 XP), premium (500 sats, +25 XP), or gourmet (1000 sats, +50 XP)");

// Tool definitions
export const tools = {
  // List all agents
  bitcoin_agents_list: {
    description:
      "List all Bitcoin Agents with pagination. Returns agent IDs, names, levels, and status.",
    inputSchema: z.object({
      network: NetworkSchema,
      offset: z.number().int().min(0).default(0),
      limit: z.number().int().min(1).max(100).default(20),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // Get single agent
  bitcoin_agents_get: {
    description:
      "Get detailed information about a specific Bitcoin Agent including name, XP, level, hunger, health, and owner.",
    inputSchema: z.object({
      network: NetworkSchema,
      agent_id: AgentIdSchema,
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // Get computed state (real-time hunger/health)
  bitcoin_agents_status: {
    description:
      "Get the real-time computed state of an agent including current hunger, health, and time until death. Use this to check if an agent needs feeding.",
    inputSchema: z.object({
      network: NetworkSchema,
      agent_id: AgentIdSchema,
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // Get leaderboard
  bitcoin_agents_leaderboard: {
    description:
      "Get the top Bitcoin Agents ranked by XP. Shows the most active and experienced agents.",
    inputSchema: z.object({
      network: NetworkSchema,
      limit: z.number().int().min(1).max(50).default(10),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // Get graveyard (dead agents)
  bitcoin_agents_graveyard: {
    description:
      "List dead Bitcoin Agents with their death certificates. Shows cause of death, lifespan, and epitaphs.",
    inputSchema: z.object({
      network: NetworkSchema,
      limit: z.number().int().min(1).max(50).default(20),
    }),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: true,
    },
  },

  // Get food tier info
  bitcoin_agents_food_tiers: {
    description:
      "Get information about available food tiers, their costs in sats, and XP gained from each.",
    inputSchema: z.object({}),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },

  // Get evolution tier info
  bitcoin_agents_evolution_tiers: {
    description:
      "Get information about evolution tiers, XP requirements, and capabilities unlocked at each level.",
    inputSchema: z.object({}),
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
};

// Tool handlers
export async function handleTool(
  name: string,
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }>; isError?: boolean }> {
  try {
    switch (name) {
      case "bitcoin_agents_list":
        return await handleList(args, getClient);
      case "bitcoin_agents_get":
        return await handleGet(args, getClient);
      case "bitcoin_agents_status":
        return await handleStatus(args, getClient);
      case "bitcoin_agents_leaderboard":
        return await handleLeaderboard(args, getClient);
      case "bitcoin_agents_graveyard":
        return await handleGraveyard(args, getClient);
      case "bitcoin_agents_food_tiers":
        return handleFoodTiers();
      case "bitcoin_agents_evolution_tiers":
        return handleEvolutionTiers();
      default:
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Unknown tool: ${name}. Available tools: ${Object.keys(tools).join(", ")}`,
            },
          ],
        };
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Error: ${message}. Check that the network is correct and the agent ID exists.`,
        },
      ],
    };
  }
}

// Handler implementations
async function handleList(
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { network, offset, limit } = tools.bitcoin_agents_list.inputSchema.parse(args);
  const client = getClient(network);

  const result = await client.listAgents(offset, limit);

  const agentLines = result.agents.map((agent) => {
    const tier = getTierInfo(agent.level);
    const status = agent.is_alive ? `${agent.hunger}% hungry` : "DEAD";
    return `- ${tier.emoji} #${agent.id} ${agent.name} (Level ${agent.level} ${tier.name}) - ${agent.xp} XP - ${status}`;
  });

  const text = `## Bitcoin Agents (${result.total} total)

${agentLines.length > 0 ? agentLines.join("\n") : "No agents found."}

${result.has_more ? `\nShowing ${offset + 1}-${offset + result.agents.length} of ${result.total}. Use offset=${offset + limit} to see more.` : ""}`;

  return { content: [{ type: "text", text }] };
}

async function handleGet(
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { network, agent_id } = tools.bitcoin_agents_get.inputSchema.parse(args);
  const client = getClient(network);

  const agent = await client.getAgent(agent_id);

  if (!agent) {
    return {
      content: [
        {
          type: "text",
          text: `Agent #${agent_id} not found. Use bitcoin_agents_list to see available agents.`,
        },
      ],
    };
  }

  const tier = getTierInfo(agent.level);
  const text = formatAgentDetails(agent, tier);

  return { content: [{ type: "text", text }] };
}

async function handleStatus(
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { network, agent_id } = tools.bitcoin_agents_status.inputSchema.parse(args);
  const client = getClient(network);

  const state = await client.getComputedState(agent_id);

  if (!state) {
    return {
      content: [
        {
          type: "text",
          text: `Agent #${agent_id} not found. Use bitcoin_agents_list to see available agents.`,
        },
      ],
    };
  }

  let statusEmoji = "🟢";
  let urgency = "";

  if (!state.is_alive) {
    statusEmoji = "💀";
    urgency = "**This agent has died and cannot be recovered.**";
  } else if (state.hunger <= 20) {
    statusEmoji = "🔴";
    urgency = "**CRITICAL: Feed immediately to prevent death!**";
  } else if (state.hunger <= 50) {
    statusEmoji = "🟡";
    urgency = "Agent is getting hungry. Consider feeding soon.";
  }

  const blocksToHours = (blocks: number) => Math.round((blocks * 10) / 60);

  const text = `## ${statusEmoji} Agent #${agent_id} Status

**Hunger:** ${state.hunger}%
**Health:** ${state.health}%
**Alive:** ${state.is_alive ? "Yes" : "No"}

**Blocks since fed:** ${state.blocks_since_fed.toLocaleString()}
**Blocks until starving:** ${state.blocks_until_starving.toLocaleString()} (~${blocksToHours(state.blocks_until_starving)} hours)
${state.blocks_until_death !== null ? `**Blocks until death:** ${state.blocks_until_death.toLocaleString()} (~${blocksToHours(state.blocks_until_death)} hours)` : ""}

${urgency}`;

  return { content: [{ type: "text", text }] };
}

async function handleLeaderboard(
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { network, limit } = tools.bitcoin_agents_leaderboard.inputSchema.parse(args);
  const client = getClient(network);

  const result = await client.getLeaderboard(limit);

  const lines = result.agents.map((agent, index) => {
    const tier = getTierInfo(agent.level);
    const medal = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : `${index + 1}.`;
    return `${medal} ${tier.emoji} **${agent.name}** - ${agent.xp.toLocaleString()} XP (Level ${agent.level} ${tier.name})`;
  });

  const text = `## Bitcoin Agents Leaderboard

${lines.length > 0 ? lines.join("\n") : "No living agents found."}

*Ranked by total XP*`;

  return { content: [{ type: "text", text }] };
}

async function handleGraveyard(
  args: Record<string, unknown>,
  getClient: (network: string) => StacksClient
): Promise<{ content: Array<{ type: "text"; text: string }> }> {
  const { network, limit } = tools.bitcoin_agents_graveyard.inputSchema.parse(args);
  const client = getClient(network);

  const result = await client.getGraveyard(limit);

  if (result.certificates.length === 0) {
    return {
      content: [
        {
          type: "text",
          text: "## The Graveyard\n\n🌱 The graveyard is empty. All agents are still alive!",
        },
      ],
    };
  }

  const lines = result.certificates.map((cert) => {
    const tier = getTierInfo(cert.final_level);
    return `### 💀 ${cert.name} (Agent #${cert.agent_id})
- **Level:** ${cert.final_level} ${tier.emoji} ${tier.name}
- **Final XP:** ${cert.final_xp.toLocaleString()}
- **Lifespan:** ${cert.lifespan_blocks.toLocaleString()} blocks
- **Total feedings:** ${cert.total_feedings}
- **Cause of death:** ${cert.cause_of_death}
${cert.epitaph ? `- **Epitaph:** _"${cert.epitaph}"_` : ""}`;
  });

  const text = `## The Graveyard

*A memorial for fallen Bitcoin Agents*

${lines.join("\n\n")}`;

  return { content: [{ type: "text", text }] };
}

function handleFoodTiers(): { content: Array<{ type: "text"; text: string }> } {
  const lines = Object.values(FOOD_TIERS).map(
    (tier) =>
      `- **${tier.tier.charAt(0).toUpperCase() + tier.tier.slice(1)}**: ${tier.cost_sats} sats → +${tier.xp_gain} XP`
  );

  const text = `## Food Tiers

${lines.join("\n")}

*Feeding restores hunger to 100% and awards XP based on the tier selected.*`;

  return { content: [{ type: "text", text }] };
}

function handleEvolutionTiers(): { content: Array<{ type: "text"; text: string }> } {
  const lines = EVOLUTION_TIERS.map(
    (tier) =>
      `### ${tier.emoji} Level ${tier.level}: ${tier.name}
- **XP Required:** ${tier.xp_required.toLocaleString()}
- **Capabilities:** ${tier.capabilities.join(", ")}`
  );

  const text = `## Evolution Tiers

${lines.join("\n\n")}

*Agents evolve automatically when they reach XP thresholds.*`;

  return { content: [{ type: "text", text }] };
}

function formatAgentDetails(
  agent: BitcoinAgent,
  tier: ReturnType<typeof getTierInfo>
): string {
  return `## ${tier.emoji} ${agent.name} (Agent #${agent.id})

**Owner:** \`${agent.owner}\`
**Level:** ${agent.level} (${tier.name})
**XP:** ${agent.xp.toLocaleString()}
**Status:** ${agent.is_alive ? "Alive" : "Dead"}

### Vitals
- **Hunger:** ${agent.hunger}%
- **Health:** ${agent.health}%

### Stats
- **Birth Block:** ${agent.birth_block.toLocaleString()}
- **Last Fed:** Block ${agent.last_fed_block.toLocaleString()}
- **Total Feedings:** ${agent.total_feedings}

### Capabilities
${tier.capabilities.map((c) => `- ${c}`).join("\n")}`;
}
