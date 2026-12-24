import { Link } from 'react-router-dom';
import { usePageMeta } from '../lib/meta';
import { trackWhatsApp } from '../lib/track';
import { GENERAL_MSG, waLink } from '../lib/whatsapp';
import Crumbs from '../components/Crumbs';
import JsonLd from '../components/JsonLd';
import Page from '../components/Page';
import WaIcon from '../components/WaIcon';

interface QA {
  q: string;
  a: string;
  link?: { to: string; label: string };
}

const GROUPS: { title: string; items: QA[] }[] = [
  {
    title: 'Ordering and paying',
    items: [
      {
        q: 'How do I order?',
        a: 'Open a piece, pick your size, add it to your bag and check out. You do not need an account. We call or WhatsApp you to confirm before we send it.',
      },
      {
        q: 'How can I pay?',
        a: 'In India: UPI, debit or credit card, netbanking or wallet through Razorpay, or cash or UPI on delivery. From abroad: by card, online.',
      },
      {
        q: 'My payment failed but money left my account. What now?',
        a: 'Open your order page: if the payment went through, it shows as paid within a few minutes. If it does not, message us with your order number. A failed payment is normally sent back by your bank.',
      },
      {
        q: 'Can I cancel?',
        a: 'Yes, free of charge, any time before we send your order. Message us with your order number.',
        link: { to: '/policies#cancellation', label: 'Cancellation policy' },
      },
    ],
  },
  {
    title: 'Delivery',
    items: [
      {
        q: 'How long does delivery take?',
        a: 'Delhi: usually 1-3 days after we confirm. Rest of India: usually 4-7 working days after dispatch. Abroad: usually 7-15 working days after dispatch.',
      },
      {
        q: 'What does delivery cost?',
        a: 'It is free in Delhi. For orders from abroad, shipping is shown at checkout before you pay. Customs duty in your country, if any, is paid by you.',
        link: { to: '/policies#shipping', label: 'Shipping policy' },
      },
      {
        q: 'Where is my order?',
        a: 'Open the order link from your confirmation. If you ordered on this phone or computer, you will also find it under My account, even without logging in.',
        link: { to: '/account', label: 'See my orders' },
      },
    ],
  },
  {
    title: 'Pieces, photos and sizes',
    items: [
      {
        q: 'Are the photos of the real piece?',
        a: 'Some photos show the piece on a computer-generated model, to give you an idea of the fit. For a closer look, ask us for a WhatsApp video call. If what arrives does not look like the photos, you can return it.',
      },
      {
        q: 'Which size should I take?',
        a: 'See the size guide, or send us your measurements and we will check the piece for you.',
        link: { to: '/size-guide', label: 'Size guide' },
      },
      {
        q: 'Can I try it on first?',
        a: 'Yes. Come to the shop in Sultanate Plaza, Batla House. Message us first to check the piece is there.',
        link: { to: '/#visit', label: 'Visit us' },
      },
    ],
  },
  {
    title: 'Returns',
    items: [
      {
        q: 'Can I return a piece?',
        a: 'Yes, within 7 days of delivery if it is damaged, does not look like the photos, or is the wrong piece or size. It must be unused, with its tags. We cannot take back a piece for a change of mind.',
        link: { to: '/policies#returns', label: 'Return policy' },
      },
      {
        q: 'When do I get my money back?',
        a: 'Usually within 5-7 working days after we receive and check the piece. Online payments go back the way you paid; for cash on delivery we send it by UPI or bank transfer.',
      },
    ],
  },
];

export default function Faq() {
  usePageMeta(
    'Questions and answers: ordering, delivery, sizes, returns | Numera',
    'How to order from Numera, how to pay, delivery times in Delhi, India and abroad, sizes and returns.',
  );
  return (
    <Page className="wrap plain-main prose">
      <JsonLd
        data={{
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: GROUPS.flatMap((g) => g.items).map((i) => ({
            '@type': 'Question',
            name: i.q,
            acceptedAnswer: { '@type': 'Answer', text: i.a },
          })),
        }}
      />
      <Crumbs items={[{ label: 'Questions and answers' }]} />
      <h1 className="section-title">Questions and answers</h1>
      {GROUPS.map((g) => (
        <section key={g.title}>
          <h2>{g.title}</h2>
          <div className="product-info-list">
            {g.items.map((i) => (
              <details key={i.q}>
                <summary>{i.q}</summary>
                <p>
                  {i.a} {i.link && <Link to={i.link.to}>{i.link.label}</Link>}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <h2>Something else?</h2>
      <p>
        <a className="btn btn-wa" href={waLink(GENERAL_MSG)} target="_blank" rel="noopener" onClick={() => trackWhatsApp('faq')}>
          <WaIcon size={18} /> Ask us on WhatsApp
        </a>
      </p>
    </Page>
  );
}
