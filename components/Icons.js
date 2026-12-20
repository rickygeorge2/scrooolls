const base = { fill: 'none', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
export const Back = ({ c = '#15171C' }) => <svg width="24" height="24" viewBox="0 0 24 24" stroke={c} {...base}><path d="M15 18l-6-6 6-6" /></svg>;
export const Chevron = ({ c = '#15171C' }) => <svg width="20" height="20" viewBox="0 0 24 24" stroke={c} {...base}><path d="M9 18l6-6-6-6" /></svg>;
export const Up = ({ c = '#15171C' }) => <svg width="18" height="18" viewBox="0 0 24 24" stroke={c} {...base}><path d="M18 15l-6-6-6 6" /></svg>;
export const Down = ({ c = '#15171C' }) => <svg width="18" height="18" viewBox="0 0 24 24" stroke={c} {...base}><path d="M6 9l6 6 6-6" /></svg>;
export const Bell = ({ c = '#FFC93C' }) => <svg width="20" height="20" viewBox="0 0 24 24" stroke={c} {...base}><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>;
export const Download = ({ c = '#FFC93C' }) => <svg width="20" height="20" viewBox="0 0 24 24" stroke={c} {...base}><path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" /></svg>;
export const Check = ({ c = '#15171C' }) => <svg width="30" height="30" viewBox="0 0 24 24" stroke={c} {...base} strokeWidth="2.4"><path d="M20 6L9 17l-5-5" /></svg>;
// Scrooolls mark on a black tile (the app icon look)
export const Logo = ({ size = 40 }) => (
  <div style={{ width: size, height: size, borderRadius: size * 0.28, background: '#141614', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
    <img src="/brand/mark-yellow.svg" alt="" aria-hidden="true" style={{ height: size * 0.56, width: 'auto' }} />
  </div>
);

// Full "Scrooolls" wordmark. tone="dark" for light backgrounds, "yellow" for dark ones.
export const Wordmark = ({ height = 24, tone = 'dark' }) => (
  <img src={tone === 'yellow' ? '/brand/wordmark-yellow.svg' : '/brand/wordmark-black.svg'} alt="Scrooolls" style={{ height, width: 'auto', display: 'block' }} />
);
export const BookmarkIcon = ({ filled = false, c = '#15171C', size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" stroke={c} fill={filled ? c : 'none'} {...base}><path d="M6 3h12v18l-6-4-6 4z" /></svg>
);
export const ShareIcon = ({ c = '#15171C', size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" stroke={c} {...base}><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></svg>
);
export const SearchIcon = ({ c = '#5B6070', size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" stroke={c} {...base}><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
);
