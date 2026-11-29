import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

/** FinTwin logo: full wordmark (dark-mode file on dark theme); icon only on small screens if `responsive`. */
export function Logo({ className, responsive = false, height = 32 }: { className?: string; responsive?: boolean; height?: number }) {
  const { theme } = useTheme();
  const src = theme === 'dark' ? '/fintwin-logo-dark-mode.png' : '/fintwin-logo.png';
  return (
    <span className={cn('inline-flex items-center', className)}>
      {responsive && <img src="/fintwin-icon-512.png" alt="FinTwin" style={{ height }} className="w-auto sm:hidden" />}
      <img src={src} alt="FinTwin" style={{ height }} className={cn('w-auto', responsive && 'hidden sm:block')} />
    </span>
  );
}
