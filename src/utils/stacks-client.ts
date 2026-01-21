/**
 * Stacks Blockchain Client
 * Interacts with Hiro API to read Bitcoin Agent contract state
 */

import type {
  BitcoinAgent,
  AgentComputedState,
  DeathCertificate,
  Network,
  ContractConfig,
} from "../types";

const HIRO_API_MAINNET = "https://api.hiro.so";
const HIRO_API_TESTNET = "https://api.testnet.hiro.so";

export class StacksClient {
  private readonly apiUrl: string;
  private readonly contractAddress: string;
  private readonly contractName: string;

  constructor(config: ContractConfig) {
    this.apiUrl =
      config.network === "mainnet" ? HIRO_API_MAINNET : HIRO_API_TESTNET;
    this.contractAddress = config.contractAddress;
    this.contractName = config.contractName;
  }

  private get contractId(): string {
    return `${this.contractAddress}.${this.contractName}`;
  }

  /**
   * Call a read-only contract function
   */
  private async callReadOnly<T>(
    functionName: string,
    args: string[]
  ): Promise<T> {
    const url = `${this.apiUrl}/v2/contracts/call-read/${this.contractAddress}/${this.contractName}/${functionName}`;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        sender: this.contractAddress,
        arguments: args,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Contract call failed: ${error}`);
    }

    const result = (await response.json()) as { okay: boolean; result: string };

    if (!result.okay) {
      throw new Error(`Contract returned error: ${JSON.stringify(result)}`);
    }

    return this.parseClarityValue(result.result);
  }

  /**
   * Parse Clarity value from hex representation
   * Simplified parser for common types
   */
  private parseClarityValue(hex: string): any {
    // Remove 0x prefix if present
    const data = hex.startsWith("0x") ? hex.slice(2) : hex;

    // Clarity type prefixes
    const typePrefix = parseInt(data.slice(0, 2), 16);

    switch (typePrefix) {
      case 0x00: // int
        return this.parseIntFromHex(data.slice(2));
      case 0x01: // uint
        return this.parseUintFromHex(data.slice(2));
      case 0x03: // true
        return true;
      case 0x04: // false
        return false;
      case 0x09: // none
        return null;
      case 0x0a: // some
        return this.parseClarityValue("0x" + data.slice(2));
      case 0x07: // ok
        return this.parseClarityValue("0x" + data.slice(2));
      case 0x08: // err
        throw new Error(
          `Contract error: ${this.parseClarityValue("0x" + data.slice(2))}`
        );
      case 0x0c: // tuple
        return this.parseTuple(data.slice(2));
      case 0x0d: // string-ascii
        return this.parseString(data.slice(2));
      case 0x0e: // string-utf8
        return this.parseString(data.slice(2));
      case 0x0b: // list
        return this.parseList(data.slice(2));
      case 0x05: // standard principal
      case 0x06: // contract principal
        return this.parsePrincipal(data);
      default:
        // Return raw hex for unknown types
        return hex;
    }
  }

  private parseUintFromHex(hex: string): number {
    // Clarity uints are 128-bit big-endian
    const bigInt = BigInt("0x" + hex);
    // Safe conversion for reasonable values
    if (bigInt > BigInt(Number.MAX_SAFE_INTEGER)) {
      return Number.MAX_SAFE_INTEGER;
    }
    return Number(bigInt);
  }

  private parseIntFromHex(hex: string): number {
    const bigInt = BigInt("0x" + hex);
    // Handle signed integers
    const maxPositive = BigInt(2) ** BigInt(127) - BigInt(1);
    if (bigInt > maxPositive) {
      return Number(bigInt - BigInt(2) ** BigInt(128));
    }
    return Number(bigInt);
  }

  private parseString(hex: string): string {
    // Length is first 4 bytes (big-endian)
    const length = parseInt(hex.slice(0, 8), 16);
    const strHex = hex.slice(8, 8 + length * 2);
    let result = "";
    for (let i = 0; i < strHex.length; i += 2) {
      result += String.fromCharCode(parseInt(strHex.slice(i, i + 2), 16));
    }
    return result;
  }

  private parsePrincipal(hex: string): string {
    // Simplified principal parsing
    // Type 0x05 = standard principal, 0x06 = contract principal
    const type = parseInt(hex.slice(0, 2), 16);
    // Extract version and hash
    const version = parseInt(hex.slice(2, 4), 16);
    const hashHex = hex.slice(4, 44); // 20 bytes

    // This is a simplified version - full implementation would use c32check encoding
    return `ST${hashHex.slice(0, 8)}...`;
  }

  private parseTuple(hex: string): Record<string, any> {
    const result: Record<string, any> = {};
    let offset = 0;

    // Number of key-value pairs (4 bytes big-endian)
    const numPairs = parseInt(hex.slice(offset, offset + 8), 16);
    offset += 8;

    for (let i = 0; i < numPairs; i++) {
      // Key length (1 byte)
      const keyLength = parseInt(hex.slice(offset, offset + 2), 16);
      offset += 2;

      // Key (ascii string)
      let key = "";
      for (let j = 0; j < keyLength; j++) {
        key += String.fromCharCode(parseInt(hex.slice(offset, offset + 2), 16));
        offset += 2;
      }

      // Value - need to determine its length
      const valueHex = "0x" + hex.slice(offset);
      const value = this.parseClarityValue(valueHex);

      // Calculate consumed bytes (simplified - assumes we can determine from type)
      const valueLength = this.getClarityValueLength(hex.slice(offset));
      offset += valueLength;

      result[key] = value;
    }

    return result;
  }

  private parseList(hex: string): any[] {
    const result: any[] = [];
    let offset = 0;

    // Number of items (4 bytes big-endian)
    const numItems = parseInt(hex.slice(offset, offset + 8), 16);
    offset += 8;

    for (let i = 0; i < numItems; i++) {
      const valueHex = "0x" + hex.slice(offset);
      const value = this.parseClarityValue(valueHex);
      result.push(value);

      const valueLength = this.getClarityValueLength(hex.slice(offset));
      offset += valueLength;
    }

    return result;
  }

  private getClarityValueLength(hex: string): number {
    const type = parseInt(hex.slice(0, 2), 16);

    switch (type) {
      case 0x00: // int - 16 bytes + type
      case 0x01: // uint - 16 bytes + type
        return 34; // 2 + 32 hex chars
      case 0x03: // true
      case 0x04: // false
      case 0x09: // none
        return 2;
      case 0x0a: // some
      case 0x07: // ok
      case 0x08: // err
        return 2 + this.getClarityValueLength(hex.slice(2));
      case 0x0d: // string-ascii
      case 0x0e: // string-utf8
        const strLen = parseInt(hex.slice(2, 10), 16);
        return 10 + strLen * 2;
      default:
        // Fallback - consume until end
        return hex.length;
    }
  }

  /**
   * Get current block height
   */
  async getCurrentBlockHeight(): Promise<number> {
    const response = await fetch(`${this.apiUrl}/v2/info`);
    if (!response.ok) {
      throw new Error("Failed to get block height");
    }
    const info = (await response.json()) as { stacks_tip_height: number };
    return info.stacks_tip_height;
  }

  /**
   * Get agent by ID
   */
  async getAgent(agentId: number): Promise<BitcoinAgent | null> {
    try {
      const result = await this.callReadOnly<any>("get-agent", [
        `0x0100000000000000000000000000000000${agentId.toString(16).padStart(32, "0")}`,
      ]);

      if (!result) return null;

      return {
        id: agentId,
        name: result.name || "",
        owner: result.owner || "",
        xp: result.xp || 0,
        level: this.calculateLevel(result.xp || 0),
        hunger: result.hunger || 0,
        health: result.health || 0,
        birth_block: result["birth-block"] || 0,
        last_fed_block: result["last-fed-block"] || 0,
        total_feedings: result["total-feedings"] || 0,
        is_alive: result["is-alive"] ?? true,
      };
    } catch (error) {
      // Agent doesn't exist
      return null;
    }
  }

  /**
   * Get computed state for an agent (real-time hunger/health)
   */
  async getComputedState(agentId: number): Promise<AgentComputedState | null> {
    try {
      const result = await this.callReadOnly<any>("get-computed-state", [
        `0x0100000000000000000000000000000000${agentId.toString(16).padStart(32, "0")}`,
      ]);

      if (!result) return null;

      return {
        agent_id: agentId,
        hunger: result.hunger || 0,
        health: result.health || 0,
        is_alive: result["is-alive"] ?? true,
        blocks_since_fed: result["blocks-since-fed"] || 0,
        blocks_until_starving: result["blocks-until-starving"] || 0,
        blocks_until_death: result["blocks-until-death"] ?? null,
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Get death certificate for a dead agent
   */
  async getDeathCertificate(agentId: number): Promise<DeathCertificate | null> {
    try {
      const result = await this.callReadOnly<any>("get-death-certificate", [
        `0x0100000000000000000000000000000000${agentId.toString(16).padStart(32, "0")}`,
      ]);

      if (!result) return null;

      return {
        agent_id: agentId,
        name: result.name || "",
        owner: result.owner || "",
        birth_block: result["birth-block"] || 0,
        death_block: result["death-block"] || 0,
        lifespan_blocks: result["lifespan-blocks"] || 0,
        final_xp: result["final-xp"] || 0,
        final_level: this.calculateLevel(result["final-xp"] || 0),
        total_feedings: result["total-feedings"] || 0,
        cause_of_death: result["cause-of-death"] || "starvation",
        epitaph: result.epitaph || null,
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Get total agent count
   */
  async getTotalAgents(): Promise<number> {
    try {
      const result = await this.callReadOnly<number>("get-last-agent-id", []);
      return result;
    } catch (error) {
      return 0;
    }
  }

  /**
   * List all agents (paginated)
   */
  async listAgents(
    offset: number = 0,
    limit: number = 20
  ): Promise<{ agents: BitcoinAgent[]; total: number; has_more: boolean }> {
    const total = await this.getTotalAgents();
    const agents: BitcoinAgent[] = [];

    const endId = Math.min(offset + limit, total);
    for (let id = offset + 1; id <= endId; id++) {
      const agent = await this.getAgent(id);
      if (agent) {
        agents.push(agent);
      }
    }

    return {
      agents,
      total,
      has_more: endId < total,
    };
  }

  /**
   * Get leaderboard (top agents by XP)
   */
  async getLeaderboard(
    limit: number = 10
  ): Promise<{ agents: BitcoinAgent[]; total: number }> {
    const total = await this.getTotalAgents();
    const allAgents: BitcoinAgent[] = [];

    // Fetch all agents (in production, use indexed data)
    for (let id = 1; id <= total; id++) {
      const agent = await this.getAgent(id);
      if (agent && agent.is_alive) {
        allAgents.push(agent);
      }
    }

    // Sort by XP descending
    allAgents.sort((a, b) => b.xp - a.xp);

    return {
      agents: allAgents.slice(0, limit),
      total: allAgents.length,
    };
  }

  /**
   * Get graveyard (dead agents)
   */
  async getGraveyard(
    limit: number = 20
  ): Promise<{ certificates: DeathCertificate[]; total: number }> {
    const totalAgents = await this.getTotalAgents();
    const certificates: DeathCertificate[] = [];

    // Find dead agents
    for (let id = 1; id <= totalAgents; id++) {
      const agent = await this.getAgent(id);
      if (agent && !agent.is_alive) {
        const cert = await this.getDeathCertificate(id);
        if (cert) {
          certificates.push(cert);
        }
      }

      if (certificates.length >= limit) break;
    }

    return {
      certificates,
      total: certificates.length,
    };
  }

  private calculateLevel(xp: number): number {
    if (xp >= 50000) return 4;
    if (xp >= 10000) return 3;
    if (xp >= 2000) return 2;
    if (xp >= 500) return 1;
    return 0;
  }
}
