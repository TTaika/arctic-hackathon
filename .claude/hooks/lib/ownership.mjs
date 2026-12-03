// Who may edit what. Workers and managers are limited to their folders in ownership.json; the leader and
// humans (no role) are not. A worker started by a manager has no entry of its own and works in its
// manager's sector.
export function decide({ role, name, manager = '', relPath, map }) {
  if (role !== 'worker' && role !== 'manager') return { allow: true };
  const p = relPath.replaceAll('\\', '/');
  if (p.startsWith('../') || /^[a-z]:\//i.test(p)) return { allow: true };
  const owns = (prefixes) => prefixes.some((prefix) => p.startsWith(prefix));
  const mine = map.owners[name] ?? (manager ? map.owners[manager] : undefined) ?? [];
  if (owns(mine)) return { allow: true };
  const other = Object.entries(map.owners).find(([, prefixes]) => owns(prefixes));
  return { allow: false, owner: other ? other[0] : map.leader };
}
