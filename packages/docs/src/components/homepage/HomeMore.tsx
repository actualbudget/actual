import Link from '@docusaurus/Link';

import styles from './homepage.module.css';

type IncludedFeature = {
  name: string;
  to: string;
  description: string;
};

const includedFeatures: IncludedFeature[] = [
  {
    name: 'Bank sync',
    to: '/docs/advanced/bank-sync',
    description:
      'Have transactions arrive automatically through a supported provider.',
  },
  {
    name: 'File import',
    to: '/docs/transactions/importing',
    description: 'Bring in CSV, QIF, OFX, QFX and CAMT files from your bank.',
  },
  {
    name: 'Sync with encryption',
    to: '/docs/getting-started/sync',
    description:
      'Keep your devices in step, with optional end-to-end encryption.',
  },
  {
    name: 'Schedules',
    to: '/docs/schedules',
    description: 'See upcoming bills and income before they land.',
  },
  {
    name: 'Rules',
    to: '/docs/budgeting/rules/',
    description: 'Rename payees and set categories automatically.',
  },
  {
    name: 'API',
    to: '/docs/api/',
    description: 'Write your own importers and tools against your budget.',
  },
];

export function HomeMore() {
  return (
    <section className={styles.section}>
      <div className={`${styles.shell} ${styles.intro}`}>
        <div>
          <h2 className={styles.columnTitle}>Who it suits</h2>
          <ul className={styles.audience}>
            <li>
              People who would rather their financial history stayed on their
              own devices.
            </li>
            <li>
              Anyone switching from another budgeting app.{' '}
              <Link to="/docs/migration/">The migration guide</Link> lists the
              apps you can import from, history included.
            </li>
            <li>
              Self-hosters and tinkerers. Run the server yourself, script it
              with the API, or{' '}
              <Link to="/docs/custom-themes">build your own theme</Link>.
            </li>
          </ul>
        </div>

        <div>
          <h2 className={styles.columnTitle}>Also included</h2>
          <dl className={styles.included}>
            {includedFeatures.map(feature => (
              <div key={feature.name} className={styles.includedRow}>
                <dt>
                  <Link to={feature.to}>{feature.name}</Link>
                </dt>
                <dd>{feature.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}
