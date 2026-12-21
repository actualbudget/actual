import type { ReactNode } from 'react';

import Link from '@docusaurus/Link';
import ThemedImage from '@theme/ThemedImage';

import styles from './homepage.module.css';

type Screenshot = {
  light: string;
  dark: string;
  alt: string;
  width: number;
  height: number;
};

type FeatureProps = {
  title: string;
  // Left out for the first feature, which explains the hero screenshot.
  screenshot?: Screenshot;
  children: ReactNode;
};

export function HomeShowcase() {
  return (
    // The navbar's "Features" link points at this id.
    <div id="features" className={styles.anchorTarget}>
      <Feature title="Budget with the money you actually have">
        <p>
          Actual uses envelope budgeting. You divide the money that is already
          in your accounts between categories, and anything you don't spend
          rolls over to next month. Because you can only budget what you have,
          the numbers stay honest.
        </p>
        <p>
          <Link to="/docs/budgeting/">See how budgeting works</Link>, or use a{' '}
          <Link to="/docs/getting-started/tracking-budget">
            tracking budget
          </Link>{' '}
          if you would rather plan against expected income.
        </p>
      </Feature>

      <Feature
        title="Transactions you can get through quickly"
        screenshot={{
          light: '/img/homepage/actual-main-transaction.webp',
          dark: '/img/homepage/actual-main-transaction-dark.webp',
          alt: 'An account in Actual, listing transactions with their date, payee, category and amount.',
          width: 1900,
          height: 1069,
        }}
      >
        <p>
          Add transactions by hand, import a file from your bank, or connect
          your bank and let them arrive on their own. Splits and transfers are
          edited in the same table, rules categorize for you, and every change
          can be undone.
        </p>
        <p>
          <Link to="/docs/transactions/importing">
            Read about importing transactions
          </Link>
        </p>
      </Feature>

      <Feature
        title="Reports that answer your questions"
        screenshot={{
          light: '/img/homepage/actual-report-dashboard-light.webp',
          dark: '/img/homepage/actual-report-dashboard-dark.webp',
          alt: 'The reports dashboard in Actual, with net worth, cash flow and spending charts.',
          width: 1440,
          height: 725,
        }}
      >
        <p>
          Net worth and cash flow come ready to use. When you need something
          else, build a custom report and arrange your own dashboard.
        </p>
        <p>
          <Link to="/docs/reports/">Explore the reports</Link>
        </p>
      </Feature>
    </div>
  );
}

function Feature({ title, screenshot, children }: FeatureProps) {
  return (
    <section className={`${styles.section} ${styles.feature}`}>
      <div className={styles.shell}>
        <div className={styles.intro}>
          <h2 className={styles.introTitle}>{title}</h2>
          <div className={styles.introBody}>{children}</div>
        </div>
        {screenshot && (
          <div className={styles.shotFrame}>
            <ThemedImage
              className={styles.shot}
              alt={screenshot.alt}
              sources={{ light: screenshot.light, dark: screenshot.dark }}
              width={screenshot.width}
              height={screenshot.height}
              loading="lazy"
            />
          </div>
        )}
      </div>
    </section>
  );
}
