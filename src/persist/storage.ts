/** Browser save slots (localStorage). IndexedDB is planned for later phases. */
const PREFIX = 'genesis.save.';

export function writeSlot(slot: string, text: string): void {
  localStorage.setItem(PREFIX + slot, text);
}

export function readSlot(slot: string): string | null {
  return localStorage.getItem(PREFIX + slot);
}
