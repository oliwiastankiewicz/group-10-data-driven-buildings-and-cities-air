import { Link } from 'react-router-dom';

interface PlaceholderPageProps {
  title: string;
  ticketNumber: number;
}

export function PlaceholderPage({ title, ticketNumber }: PlaceholderPageProps) {
  return (
    <main className="page" id="main">
      <div className="page__head">
        <div>
          <span className="kicker">Route pending implementation</span>
          <h1>{title}</h1>
        </div>
        <Link className="btn btn--sm" to="/">
          ← Back to Overview
        </Link>
      </div>
      <div className="card">
        <p className="lede">
          This route will be implemented in ticket #{ticketNumber}.
        </p>
      </div>
    </main>
  );
}
