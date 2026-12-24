import { Link } from 'react-router-dom';
import JsonLd from './JsonLd';

export interface Crumb {
  label: string;
  to?: string;
}

export default function Crumbs({ items }: { items: Crumb[] }) {
  const all: Crumb[] = [{ label: 'Home', to: '/' }, ...items];
  return (
    <nav className="crumbs" aria-label="You are here">
      <ol>
        {all.map((c) => (
          <li key={c.label}>{c.to ? <Link to={c.to}>{c.label}</Link> : <span aria-current="page">{c.label}</span>}</li>
        ))}
      </ol>
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: all.map((c, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: c.label,
            ...(c.to ? { item: window.location.origin + c.to } : {}),
          })),
        }}
      />
    </nav>
  );
}
