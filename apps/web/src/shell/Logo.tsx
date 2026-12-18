import { Link } from 'react-router-dom';

export function Mark({ size = 28 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" rx="8" fill="#9146FF" />
    <path d="M10 7v18M10 16l9-9M13 13l8 12" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" fill="none" />
  </svg>;
}

export function Logo({ compact }: { compact?: boolean }) {
  return <Link to="/dashboard" className="flex items-center gap-2.5" aria-label="Kash Studio">
    <Mark />{!compact && <span className="display text-[17px]">Kash Studio</span>}
  </Link>;
}
