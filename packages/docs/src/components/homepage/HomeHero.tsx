import Link from '@docusaurus/Link';
import IconExternalLink from '@theme/Icon/ExternalLink';
import ThemedImage from '@theme/ThemedImage';

import styles from './homepage.module.css';

export function HomeHero() {
  return (
    <header className={styles.hero}>
      <div className={styles.shell}>
        <h1 className={styles.heroTitle}>Your Finances&nbsp;— made simple</h1>
        <p className={styles.heroLead}>
          Actual is a free, open-source budgeting app used by over 140,000
          people. It runs on your own computer, with no account to create and no
          subscription to pay. You can also use it on your phone and link it to
          your bank.
        </p>
        <div className={styles.actions}>
          <Link
            className={`${styles.button} ${styles.buttonPrimary}`}
            to="/download"
          >
            Download Actual
          </Link>
          <Link
            className={`${styles.button} ${styles.buttonSecondary}`}
            to="https://demo.actualbudget.org/"
          >
            Try the demo
            <IconExternalLink />
          </Link>
        </div>
        <p className={styles.heroNote}>
          For Windows, macOS and Linux. There are{' '}
          <Link to="#run">hosted and self-hosted options</Link> too.
        </p>
        <div className={styles.shotFrame}>
          <ThemedImage
            className={styles.shot}
            alt="The budget screen in Actual. Each month has a column showing what was budgeted, spent and left over in every category."
            sources={{
              light: '/img/homepage/actual-main-budget.webp',
              dark: '/img/homepage/actual-main-budget-dark.webp',
            }}
            width={1900}
            height={1069}
            // Both themes' images are in the page, and an eager one downloads
            // even while hidden. Lazy fetches only the one that is shown.
            loading="lazy"
          />
        </div>
      </div>
    </header>
  );
}
