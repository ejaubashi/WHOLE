import Link from 'next/link';

export default function Home() {
  return (
    <main style={{ padding: '2rem' }}>
      <h1>WHOLE</h1>
      <p>Milestone 1: technical prototype.</p>
      <p>
        <Link href="/lab/">Open the lab</Link>
      </p>
    </main>
  );
}
