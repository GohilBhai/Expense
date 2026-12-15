import type { Member, Txn } from '../db/types';
import { totals } from './calc';
import type { Range } from './dates';

/** The id used for entries that belong to the phone's owner (stored as null). */
export const SELF = 'self';
export const MEMBER_COLORS = ['#B8125A', '#0B6E78', '#B4480C', '#4B2FB0', '#1D4ED8', '#08702F'];

export const everyone = (members: Member[], ownerName = ''): Member[] =>
  [{ id: SELF, name: ownerName || 'Myself', groupName: '', color: MEMBER_COLORS[0], archived: 0 }, ...members];

/** Scope is '' (household), 'group:<name>' or a member id. */
export function inScope(txns: Txn[], scope: string, members: Member[]): Txn[] {
  if (!scope) return txns;
  if (scope.startsWith('group:')) {
    const ids = new Set(members.filter((m) => m.groupName === scope.slice(6)).map((m) => m.id));
    return txns.filter((t) => ids.has(t.memberId ?? SELF));
  }
  return txns.filter((t) => (t.memberId ?? SELF) === scope);
}

/** Income, expenses and net for the period, plus the all-time balance (income - expenses) up to its end. */
export function memberSummaries(txns: Txn[], members: Member[], range: Range) {
  const by = new Map<string, Txn[]>();
  for (const t of txns) {
    const key = t.memberId ?? SELF;
    const list = by.get(key);
    if (list) list.push(t); else by.set(key, [t]);
  }
  return members.map((member) => {
    const own = by.get(member.id) ?? [];
    return { member, ...totals(own, range), balance: totals(own, { from: '0000-01-01', to: range.to }).savings, count: own.filter((t) => t.date >= range.from && t.date <= range.to).length };
  }).filter((s) => !s.member.archived || s.count || s.balance);
}
