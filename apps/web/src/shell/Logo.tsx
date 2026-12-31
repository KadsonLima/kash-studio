import { Link } from 'react-router-dom';

export function Mark({ size = 28 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect width="64" height="64" rx="16" fill="#009B3A" />
    <path d="M31 13C39 13 42 20 51 23V31C46 30 42 28 39 25V39C39 48 33 53 24 53C16 53 11 48 11 41V35H20V39C20 43 22 45 25 45C29 45 31 42 31 38Z" fill="#FED100" />
  </svg>;
}

export function Logo({ compact }: { compact?: boolean }) {
  return <Link to="/dashboard" className="flex items-center gap-2.5" aria-label="Jamaica Studio">
    <Mark />{!compact && <span className="display whitespace-nowrap text-[15px]">Jamaica Studio</span>}
  </Link>;
}
