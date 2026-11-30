import { NavLink } from 'react-router-dom';
import Icon from './Icon';

const tabs = [
  { to: '/', label: 'الرئيسية', icon: 'home' },
  { to: '/prayers', label: 'الصلاة', icon: 'prayer' },
  { to: '/quran', label: 'القرآن', icon: 'quran' },
  { to: '/library', label: 'المكتبة', icon: 'library' },
  { to: '/more', label: 'المزيد', icon: 'more' },
];

export default function TabBar() {
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
      <ul className="mx-auto flex max-w-2xl">
        {tabs.map((t) => (
          <li key={t.to} className="flex-1">
            <NavLink
              to={t.to}
              end={t.to === '/'}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${isActive ? 'text-teal-700 dark:text-teal-400' : 'text-slate-500 dark:text-slate-400'}`
              }
            >
              <Icon name={t.icon} />
              {t.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
