import { ReactNode } from 'react';
import SiteFooter from './SiteFooter';
import SiteHeader from './SiteHeader';

/** The shop's frame: header, content, footer. */
export default function Page({
  children,
  ribbon,
  floating,
  className,
}: {
  children: ReactNode;
  ribbon?: boolean;
  floating?: boolean;
  className?: string;
}) {
  return (
    <div className="page">
      <SiteHeader ribbon={ribbon} />
      <main id="main" className={className}>
        {children}
      </main>
      <SiteFooter floating={floating} />
    </div>
  );
}
