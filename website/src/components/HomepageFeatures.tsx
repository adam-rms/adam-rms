import React from "react";
import clsx from "clsx";
import styles from "./HomepageFeatures.module.css";
import Image from "@theme/IdealImage";

interface FeatureItem {
  title: string;
  image: string;
  description: string;
}

const FeatureList: FeatureItem[] = [
  {
    title: "Asset Management",
    image: require("./../../static/img/features/assetManagement.png"),
    description: "Keep track of assets across multiple sites and events, and prevent clashing hires",
  },
  {
    title: "Project Management",
    image: require("./../../static/img/features/projectManagement.png"),
    description: "Track and manage crewing, assets, finance, files and invoices for events",
  },
  {
    title: "Asset Details",
    image: require("./../../static/img/features/asset.png"),
    description: "Manage every detail of an asset, with everything from barcodes to purchase receipts",
  },
  {
    title: "Dashboard & Calendar",
    image: require("./../../static/img/features/calendarDash.png"),
    description: "See what is scheduled across your organisation, alongside your key statistics",
  },
  {
    title: "Maintenance",
    image: require("./../../static/img/features/maintenance.png"),
    description: "Raise, manage and track jobs when things go wrong, and manage compliance such as PAT and LOLER",
  },
  {
    title: "Ledger",
    image: require("./../../static/img/features/ledger.png"),
    description: "Keep track of what clients owe and issue customisable invoices, including support for part-payment",
  },
  {
    title: "Permissions",
    image: require("./../../static/img/features/permissions.png"),
    description: "Granular control over which staff can access which areas, for example when freelancers need access to only part of your installation",
  },
  {
    title: "Categories & Groups",
    image: require("./../../static/img/features/customCategories.png"),
    description: "Create and filter custom categories and groups of assets, with email notifications for the groups you are watching",
  },
  {
    title: "Training",
    image: require("./../../static/img/features/training.jpg"),
    description: "Track accreditation and courses, and create online modules, in-person courses or a mix of the two",
  },
  {
    title: "CMS",
    image: require("./../../static/img/features/cms-pages.jpg"),
    description: "A content management system with permissions and visibility controls, sub-pages and a WYSIWYG page designer",
  },
  {
    title: "Recruitment",
    image: require("./../../static/img/features/crew-recruitment.jpg"),
    description: "Let crew sign themselves up for roles first come, first served, or apply by answering questions. Supports several people per role, CV uploads and questionnaires",
  },
  {
    title: "Public Embeds",
    image: require("./../../static/img/features/public-sites.jpg"),
    description: "Embed your crew vacancies on your own website, so crew can see open positions without logging in",
  },
];

function Feature({image, title, description}: FeatureItem): React.JSX.Element {
  return (
    <div className={clsx("col col--4")}>
      <div className="text--center">
        <Image style={{marginBottom: 5}} img={image} />
      </div>
      <div className="text--center padding-horiz--md">
        <h3>{title}</h3>
        <p>{description}</p>
      </div>
    </div>
  );
}

export default function HomepageFeatures(): React.JSX.Element {
  return (
    <section className={styles.features}>
      <div className="container">
        <h2 className="text--center margin-bottom--lg">What it does</h2>
        <div className="row">
          {FeatureList.map((props, idx) => (
            <Feature key={idx} {...props} />
          ))}
        </div>
      </div>
    </section>
  );
}
