export type DiscoveryId =
  | 'torchbearer'
  | 'midnight-engineer'
  | 'territory-explorer'
  | 'robot-annoyer'
  | 'after-hours-regular';

export interface DiscoveryMeta {
  id: DiscoveryId;
  title: string;
  hint: string;
}

export const DISCOVERIES: readonly DiscoveryMeta[] = [
  {
    id: 'torchbearer',
    title: 'Torchbearer',
    hint: 'Lit the obsidian spatial field or toggled studio lamp atmosphere',
  },
  {
    id: 'midnight-engineer',
    title: 'Midnight Engineer',
    hint: 'Inspected hardware or ran a command in the Studio Terminal',
  },
  {
    id: 'territory-explorer',
    title: 'Territory Explorer',
    hint: 'Explored Territory Runner GPS conquest or Anti-Cheat / Neural ML labs',
  },
  {
    id: 'robot-annoyer',
    title: 'Robot Annoyer',
    hint: 'Poked the Companion Robot to its fifth-poke limit',
  },
  {
    id: 'after-hours-regular',
    title: 'After Hours Regular',
    hint: 'Listened in After Hours or triggered the hidden Doge Party',
  },
] as const;

const STORAGE_KEY = 'nexus_discoveries_v1';

/**
 * Unobtrusive, account-free local discovery tracker backed optionally by localStorage.
 * Surfacing quiet studio status pills only when a new interaction milestone is reached.
 */
class LocalDiscoveryTracker {
  private readonly unlocked = new Set<DiscoveryId>();
  private readonly listeners = new Set<(meta: DiscoveryMeta) => void>();

  constructor() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const id of parsed) {
            if (DISCOVERIES.some((d) => d.id === id)) {
              this.unlocked.add(id as DiscoveryId);
            }
          }
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }

  public unlock(id: DiscoveryId): boolean {
    if (this.unlocked.has(id)) return false;
    this.unlocked.add(id);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(this.unlocked)));
    } catch {
      // Ignore storage failures
    }
    const meta = DISCOVERIES.find((d) => d.id === id);
    if (meta) {
      for (const cb of this.listeners) cb(meta);
    }
    return true;
  }

  public getUnlockedIds(): DiscoveryId[] {
    return Array.from(this.unlocked);
  }

  public isAllUnlocked(): boolean {
    return this.unlocked.size >= DISCOVERIES.length;
  }

  public getTotalCount(): number {
    return DISCOVERIES.length;
  }

  public getStatusList(): Array<DiscoveryMeta & { unlocked: boolean }> {
    return DISCOVERIES.map((d) => ({
      ...d,
      unlocked: this.unlocked.has(d.id),
    }));
  }

  public subscribe(cb: (meta: DiscoveryMeta) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export const DiscoveryTracker = new LocalDiscoveryTracker();
