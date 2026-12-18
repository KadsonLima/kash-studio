// lucide-react v1 has no brand icons; minimal glyphs for the Twitch login button and YouTube links
export const Twitch = ({ size = 16, className = '' }: { size?: number; className?: string }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d="M4.3 2 3 5.4v13.8h4.6V22h2.6l2.7-2.8h3.8l5.3-5.3V2H4.3Zm15.5 11-3 3h-4.3l-2.6 2.6V16H6.2V3.8h13.6V13ZM16.7 6.6v5.3h-1.8V6.6h1.8Zm-4.8 0v5.3h-1.8V6.6h1.8Z" /></svg>;
export const Youtube = ({ size = 16, className = '' }: { size?: number; className?: string }) =>
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true"><path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.7 15V9l5.8 3-5.8 3Z" /></svg>;
