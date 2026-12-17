import React from 'react';
import { Chips } from './ui';
import { setSetting } from '../db/repo';
import { useScope, useStore } from '../state/store';

/**
 * Switches the whole app between "All accounts" and one account. Hidden until there is more than one account.
 * The choice is saved, so every screen shows the same account until it is changed here.
 */
export function AccountScope() {
  const mutate = useStore((s) => s.mutate);
  const all = useStore((s) => s.accounts);
  const { scope } = useScope();
  const live = all.filter((a) => !a.archived);
  if (live.length < 2) return null;
  return (
    <Chips row label="Showing" value={scope} onChange={(id) => mutate((db) => setSetting(db, 'activeAccount', id))}
      options={[{ value: '', label: 'All accounts', icon: 'wallet-outline' }, ...live.map((a) => ({ value: a.id, label: a.name }))]} />
  );
}
