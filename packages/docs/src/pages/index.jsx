import useBrokenLinks from '@docusaurus/useBrokenLinks';
import Layout from '@theme/Layout';

import { HomeCommunity } from '../components/homepage/HomeCommunity';
import { HomeHero } from '../components/homepage/HomeHero';
import { HomeMore } from '../components/homepage/HomeMore';
import { HomeRunOptions } from '../components/homepage/HomeRunOptions';
import { HomeShowcase } from '../components/homepage/HomeShowcase';

export default function Home() {
  // The broken-link checker cannot see anchors in React pages, so the ones
  // that links point at are registered here: "features" from the navbar and
  // "getting-started" from the hero.
  const brokenLinks = useBrokenLinks();
  brokenLinks.collectAnchor('features');
  brokenLinks.collectAnchor('getting-started');

  return (
    <Layout
      title="Your Finances — made simple"
      description="Actual is a free, open-source budgeting app. It runs on your own computer, with no account to create and no subscription to pay."
    >
      <main>
        <HomeHero />
        <HomeShowcase />
        <HomeMore />
        <HomeRunOptions />
        <HomeCommunity />
      </main>
    </Layout>
  );
}
