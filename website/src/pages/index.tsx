import React from "react";
import clsx from "clsx";
import Layout from "@theme/Layout";
import Link from "@docusaurus/Link";
import useDocusaurusContext from "@docusaurus/useDocusaurusContext";
import styles from "./index.module.css";
import HomepageFeatures from "../components/HomepageFeatures";

function HostedNotice(): React.JSX.Element {
  return (
    <div className={styles.hostedNotice} role="note">
      <strong>Looking for hosted AdamRMS?</strong> Create an account at{" "}
      <Link href="https://adam-rms.com">adam-rms.com</Link>.
    </div>
  );
}

function HomepageHeader(): React.JSX.Element {
  const {siteConfig} = useDocusaurusContext();
  return (
    <header className={clsx("hero hero--primary", styles.heroBanner)}>
      <div className="container">
        <h1 className="hero__title">{siteConfig.title} Open Source</h1>
        <p className="hero__subtitle">
          The open source, self-hosted edition of AdamRMS, a rental management
          system for theatre, AV and broadcast. Maintained by its community.
        </p>
        <div className={styles.buttons}>
          <Link
            className="button button--secondary button--lg"
            to="/docs/v1/hosting/intro"
          >
            Self-hosting guide
          </Link>
          <Link
            className="button button--outline button--secondary button--lg"
            href="https://github.com/adam-rms/adam-rms"
          >
            GitHub
          </Link>
        </div>
      </div>
    </header>
  );
}

function PartsOfTheSite(): React.JSX.Element {
  return (
    <section className={clsx("hero hero--primary", styles.heroBanner)}>
      <div className="container">
        <h2 className="hero__title">Documentation</h2>
        <div className="row">
          <div className={clsx("col col--4")}>
            <div className="text--center padding-horiz--md">
              <h3>Self-hosting</h3>
              <p>Install and configure AdamRMS on your own server</p>
              <div className={styles.buttons}>
                <Link
                  className="button button--secondary button--lg"
                  to="/docs/v1/hosting/intro"
                >
                  Self-hosting guide
                </Link>
              </div>
            </div>
          </div>
          <div className={clsx("col col--4")}>
            <div className="text--center padding-horiz--md">
              <h3>User guide</h3>
              <p>For the people who use your installation day to day</p>
              <div className={styles.buttons}>
                <Link
                  className="button button--secondary button--lg"
                  to="/docs/v1/user-guide/intro"
                >
                  User guide
                </Link>
              </div>
            </div>
          </div>
          <div className={clsx("col col--4")}>
            <div className="text--center padding-horiz--md">
              <h3>Contributing</h3>
              <p>Report a bug, improve the docs or send a pull request</p>
              <div className={styles.buttons}>
                <Link
                  className="button button--secondary button--lg"
                  to="/docs/v1/contributor/intro"
                >
                  Contribution guide
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home(): React.JSX.Element {
  return (
    <Layout
      title="Open source, self-hosted rental management for theatre, AV and broadcast"
      description="The open source, self-hosted edition of AdamRMS, a rental management system for theatre, AV and broadcast, maintained by its community."
    >
      <HostedNotice />
      <HomepageHeader />
      <main>
        <HomepageFeatures />
      </main>
      <PartsOfTheSite />
    </Layout>
  );
}
