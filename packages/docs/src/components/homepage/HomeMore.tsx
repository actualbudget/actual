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
    <>
      {/* The same shape as the features above it: a heading and a paragraph,
          then something across the full width. */}
      <section className={`${styles.section} ${styles.following}`}>
        <div className={styles.shell}>
          <div className={styles.intro}>
            <h2 className={styles.introTitle}>There's more to Actual</h2>
            <div className={styles.introBody}>
              <p>
                Budgeting is only the start. Here are a few highlights, and with
                a new release every month the list keeps growing.
              </p>
              <p>
                <Link to="/docs/">Browse the docs</Link>
              </p>
            </div>
          </div>
          <dl className={styles.included}>
            {includedFeatures.map(feature => (
              <div key={feature.name} className={styles.includedItem}>
                <dt>
                  <Link to={feature.to}>{feature.name}</Link>
                </dt>
                <dd>{feature.description}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={`${styles.section} ${styles.following}`}>
        <div className={`${styles.shell} ${styles.intro}`}>
          <h2 className={styles.introTitle}>Who it's for</h2>
          <ul className={styles.audience}>
            <li>
              <strong className={styles.audienceName}>
                People who want their budget kept private.
              </strong>{' '}
              It stays on your own devices, and syncing can be end-to-end
              encrypted.
            </li>
            <li>
              <strong className={styles.audienceName}>
                People switching from another budgeting app.
              </strong>{' '}
              <Link to="/docs/migration/">The migration guide</Link> lists which
              apps you can import from.
            </li>
            <li>
              <strong className={styles.audienceName}>
                People who like to run things themselves.
              </strong>{' '}
              Host your own server and build on it with{' '}
              <Link to="/docs/api/">the API</Link>.
            </li>
            <li>
              <strong className={styles.audienceName}>
                People new to budgeting.
              </strong>{' '}
              <Link to="/docs/getting-started/envelope-budgeting">
                The guide to envelope budgeting
              </Link>{' '}
              starts from the beginning.
            </li>
          </ul>
        </div>
      </section>
    </>
  );
}
