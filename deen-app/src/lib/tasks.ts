import { db, type Task } from '../db/db';

/** المهام غير المنجزة من أيام سابقة تنتقل إلى اليوم مع علامة carriedFrom */
export function planCarryOver(tasks: Task[], today: string): { moved: Task[] } {
  const open = tasks.filter((t) => !t.done && t.date < today).sort((a, b) => a.date.localeCompare(b.date) || a.sortOrder - b.sortOrder);
  const todayMax = Math.max(-1, ...tasks.filter((t) => t.date === today).map((t) => t.sortOrder));
  return {
    moved: open.map((t, i) => ({ ...t, carriedFrom: t.carriedFrom ?? t.date, date: today, sortOrder: todayMax + 1 + i })),
  };
}

export async function carryOverTasks(today: string) {
  const old = await db.tasks.where('date').below(today).filter((t) => !t.done).toArray();
  if (!old.length) return 0;
  const todays = await db.tasks.where('date').equals(today).toArray();
  const { moved } = planCarryOver([...old, ...todays], today);
  await db.tasks.bulkPut(moved);
  return moved.length;
}
