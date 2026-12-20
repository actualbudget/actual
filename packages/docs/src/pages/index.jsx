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
  // "run" from the hero.
  const brokenLinks = useBrokenLinks();
  brokenLinks.collectAnchor('features');
  brokenLinks.collectAnchor('run');

  return (
    <Layout
      title="Free, open-source budgeting app"
      description="Actual is a free, open-source budgeting app. Your budget lives on your own computer, with optional sync between devices, bank connections and end-to-end encryption."
    >
      <main>
        <HomeHero />
        <HomeShowcase />
        <HomeRunOptions />
        <HomeMore />
        <HomeCommunity />
      </main>
    </Layout>
  );
}
