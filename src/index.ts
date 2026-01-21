#!/usr/bin/env node
/**
 * Bitcoin Agents MCP Server
 *
 * MCP server for interacting with Bitcoin Agents on Stacks blockchain.
 * Supports both stdio and streamable HTTP transports.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { StacksClient } from "./utils";
import { tools, handleTool } from "./tools";
import type { ContractConfig, Network } from "./types";

// Configuration from environment
const CONTRACT_ADDRESS_MAINNET =
  process.env.BITCOIN_AGENTS_CONTRACT_MAINNET ||
  "SP000000000000000000000000000000.bitcoin-agents";
const CONTRACT_ADDRESS_TESTNET =
  process.env.BITCOIN_AGENTS_CONTRACT_TESTNET ||
  "ST000000000000000000000000000000.bitcoin-agents";

// Create server instance
const server = new McpServer({
  name: "bitcoin-agents-mcp-server",
  version: "1.0.0",
});

// Client cache
const clients: Map<string, StacksClient> = new Map();

function getClient(network: string): StacksClient {
  const net = network as Network;
  if (!clients.has(net)) {
    const config: ContractConfig = {
      network: net,
      contractAddress:
        net === "mainnet" ? CONTRACT_ADDRESS_MAINNET : CONTRACT_ADDRESS_TESTNET,
      contractName: "bitcoin-agents",
    };
    clients.set(net, new StacksClient(config));
  }
  return clients.get(net)!;
}

// Register tools
server.registerTool(
  "bitcoin_agents_list",
  {
    title: "List Bitcoin Agents",
    description: tools.bitcoin_agents_list.description,
    inputSchema: tools.bitcoin_agents_list.inputSchema,
    annotations: tools.bitcoin_agents_list.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_list", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_get",
  {
    title: "Get Bitcoin Agent",
    description: tools.bitcoin_agents_get.description,
    inputSchema: tools.bitcoin_agents_get.inputSchema,
    annotations: tools.bitcoin_agents_get.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_get", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_status",
  {
    title: "Get Agent Status",
    description: tools.bitcoin_agents_status.description,
    inputSchema: tools.bitcoin_agents_status.inputSchema,
    annotations: tools.bitcoin_agents_status.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_status", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_leaderboard",
  {
    title: "Agent Leaderboard",
    description: tools.bitcoin_agents_leaderboard.description,
    inputSchema: tools.bitcoin_agents_leaderboard.inputSchema,
    annotations: tools.bitcoin_agents_leaderboard.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_leaderboard", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_graveyard",
  {
    title: "Agent Graveyard",
    description: tools.bitcoin_agents_graveyard.description,
    inputSchema: tools.bitcoin_agents_graveyard.inputSchema,
    annotations: tools.bitcoin_agents_graveyard.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_graveyard", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_food_tiers",
  {
    title: "Food Tier Info",
    description: tools.bitcoin_agents_food_tiers.description,
    inputSchema: tools.bitcoin_agents_food_tiers.inputSchema,
    annotations: tools.bitcoin_agents_food_tiers.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_food_tiers", params, getClient);
  }
);

server.registerTool(
  "bitcoin_agents_evolution_tiers",
  {
    title: "Evolution Tier Info",
    description: tools.bitcoin_agents_evolution_tiers.description,
    inputSchema: tools.bitcoin_agents_evolution_tiers.inputSchema,
    annotations: tools.bitcoin_agents_evolution_tiers.annotations,
  },
  async (params) => {
    return handleTool("bitcoin_agents_evolution_tiers", params, getClient);
  }
);

// Start server with stdio transport
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("Bitcoin Agents MCP Server running on stdio");
}

main().catch((error) => {
  console.error("Server error:", error);
  process.exit(1);
});
