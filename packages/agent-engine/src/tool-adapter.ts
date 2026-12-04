import type { ToolAdapter as ToolCallAdapter } from '@gaas/agent-contracts';

/**
 * Adapter registry for the three planned tool families. Each adapter is
 * responsible for one family; the engine calls them through the single
 * ToolAdapter interface so nothing in the runtime knows a provider SDK.
 *
 *   1. model.complete      → ModelAdapter (in-house gateway)
 *   2. native tools        → platform tool implementations
 *   3. mcp / http          → external adapter (next phase)
 */
export class ToolAdapterRegistry {
  private readonly adapters = new Map<string, ToolCallAdapter>();

  register(adapter: ToolCallAdapter): void {
    this.adapters.set(adapter.name, adapter);
  }

  get(toolCode: string): ToolCallAdapter | undefined {
    return this.adapters.get(toolCode);
  }
}

export function createToolAdapter(): ToolAdapterRegistry {
  return new ToolAdapterRegistry();
}
