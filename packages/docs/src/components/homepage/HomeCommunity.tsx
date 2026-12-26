import Link from '@docusaurus/Link';
import IconExternalLink from '@theme/Icon/ExternalLink';

import styles from './homepage.module.css';

export function HomeCommunity() {
  return (
    <section className={`${styles.section} ${styles.community}`}>
      <div className={`${styles.shell} ${styles.intro}`}>
        <div>
          <h2 className={styles.introTitle}>
            Open source, and built in the open
          </h2>
          <p className={styles.communityText}>
            Actual is MIT licensed and developed in the open{' '}
            <Link to="https://github.com/actualbudget/actual">on GitHub</Link>{' '}
            by its community. There is no paid tier and nothing to upsell: the
            project runs on{' '}
            <Link to="https://opencollective.com/actual">donations</Link>.{' '}
            <Link to="/docs/contributing/">Find out how to contribute</Link>.
          </p>
        </div>

        <div className={styles.closing}>
          <h3 className={styles.closingTitle}>
            Try it with sample data, or install it.
          </h3>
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
        </div>
      </div>
    </section>
  );
}
