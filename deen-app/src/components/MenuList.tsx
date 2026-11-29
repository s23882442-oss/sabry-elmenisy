import { Link } from 'react-router-dom';
import Icon from './Icon';

export interface MenuItem { to: string; title: string; hint: string }
export default function MenuList({ items }: { items: MenuItem[] }) {
  return (
    <ul className="grid gap-3">
      {items.map((i) => (
        <li key={i.to}>
          <Link to={i.to} className="card flex items-center gap-3 active:scale-[0.99]">
            <div className="flex-1">
              <p className="text-lg font-bold">{i.title}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{i.hint}</p>
            </div>
            <Icon name="back" className="h-5 w-5 rotate-180 text-slate-400" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
