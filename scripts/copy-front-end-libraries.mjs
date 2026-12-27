#!/usr/bin/env node
/**
 * Copies the front-end libraries the app's pages load out of node_modules and into
 * src/static-assets/npm/<library>/<version>/, where the app serves them itself.
 *
 * The copies are committed, because AdamRMS has no build step: a bare metal install is a git clone
 * and `composer install`, and nobody running AdamRMS needs Node. package.json is there so the
 * versions are written down in one place that Dependabot and `npm audit` can read.
 *
 * To add or update a library:
 *   1. change its version in package.json (or add it, and list its files below)
 *   2. npm install --ignore-scripts
 *   3. npm run copy-libraries
 *   4. update the version in the paths of the templates that load it
 *   5. commit package.json, package-lock.json and src/static-assets/npm
 *
 * The version is in each path so that a file at a given URL never changes, and browsers can keep it
 * for as long as they like.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const destination = path.join(root, "src", "static-assets", "npm");

// Each library keeps its own folder layout, so that the relative paths its CSS uses for fonts and
// images still work. A name ending in / copies the whole folder.
// The four styles the theme uses, in every alphabet the font has. Each stylesheet lists its alphabets
// with the characters they cover, so a browser only fetches the ones a page needs
const sourceSansStyles = ["300", "400", "400-italic", "700"];
const sourceSansAlphabets = ["cyrillic", "cyrillic-ext", "greek", "greek-ext", "latin", "latin-ext", "vietnamese"];

const libraries = {
  // Version 6 of this package leaves most Cyrillic and Greek letters out of the character lists in
  // its stylesheets, so check those before moving to it
  "@fontsource/source-sans-pro": [
    ...sourceSansStyles.map((style) => `${style}.css`),
    ...sourceSansStyles.flatMap((style) =>
      sourceSansAlphabets.map((alphabet) => `files/source-sans-pro-${alphabet}-${style.includes("-") ? style : `${style}-normal`}.woff2`),
    ),
  ],
  // Every browser that can run the app takes the .woff2 fonts, so the older formats aren't copied
  "@fortawesome/fontawesome-free": [
    "css/all.min.css",
    "webfonts/fa-brands-400.woff2",
    "webfonts/fa-regular-400.woff2",
    "webfonts/fa-solid-900.woff2",
  ],
  bootbox: ["dist/bootbox.min.js"],
  // The main layout takes Bootstrap's styles from AdminLTE's stylesheet; the login and public pages use this one
  bootstrap: ["dist/js/bootstrap.bundle.min.js", "dist/css/bootstrap.min.css"],
  "chart.js": ["dist/chart.umd.js"],
  "datatables.net": ["js/jquery.dataTables.min.js"],
  "datatables.net-bs4": ["js/dataTables.bootstrap4.min.js", "css/dataTables.bootstrap4.min.css"],
  daterangepicker: ["daterangepicker.js", "daterangepicker.css"],
  fullcalendar: ["main.min.js", "main.min.css"],
  jquery: ["dist/jquery.min.js"],
  // Only the script: the pages use its sorting and dragging, not its styled widgets
  "jquery-ui-dist": ["jquery-ui.min.js"],
  moment: ["min/moment.min.js"],
  overlayscrollbars: ["js/OverlayScrollbars.min.js", "css/OverlayScrollbars.min.css"],
  "pace-js": ["pace.min.js"],
  // vfs_fonts.js is the Roboto typeface the PDFs are set in
  pdfmake: ["build/pdfmake.min.js", "build/vfs_fonts.js"],
  select2: ["dist/js/select2.full.min.js", "dist/css/select2.min.css"],
  "slick-carousel": ["slick/slick.min.js", "slick/slick.css", "slick/slick-theme.css", "slick/ajax-loader.gif", "slick/fonts/"],
  // Not 8.19.1, which was published three years after 8.19.0 with code added that, for Russian-language
  // browsers on .ru and .su sites, blocks the page and plays audio from another site (GHSA-8jh9-wqpf-q52c).
  // Every release from 8.19.1 until 11.22.4 carries it
  "spectrum-colorpicker": ["spectrum.js", "spectrum.css"],
  summernote: ["dist/summernote-bs4.min.js", "dist/summernote-bs4.css", "dist/font/"],
  sweetalert2: ["dist/sweetalert2.min.js"],
  uppy: ["dist/uppy.min.js", "dist/uppy.min.css"],
};

const licenceFile = /^(licen[cs]e|copying)(\.|$)/i;
// The .map files aren't copied, so a pointer to one would send the browser's developer tools to a 404
const sourceMapComment = /\n?(\/\/[#@] sourceMappingURL=\S+|\/\*[#@] sourceMappingURL=\S+ \*\/)\s*$/;

function copy(from, to) {
  if (fs.statSync(from).isDirectory()) {
    for (const entry of fs.readdirSync(from).sort()) copy(path.join(from, entry), path.join(to, entry));
    return;
  }
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (/\.(js|css)$/.test(from)) {
    fs.writeFileSync(to, fs.readFileSync(from, "utf8").replace(sourceMapComment, "\n"));
  } else {
    fs.copyFileSync(from, to);
  }
}

fs.rmSync(destination, { recursive: true, force: true });
for (const [name, files] of Object.entries(libraries)) {
  const source = path.join(root, "node_modules", name);
  if (!fs.existsSync(source)) {
    console.error(`${name} isn't installed. Run "npm install --ignore-scripts" first.`);
    process.exit(1);
  }
  const { version } = JSON.parse(fs.readFileSync(path.join(source, "package.json"), "utf8"));
  // @fortawesome/fontawesome-free is served from fontawesome-free/, and so on
  const target = path.join(destination, name.split("/").pop(), version);
  for (const file of files) copy(path.join(source, file), path.join(target, file));
  for (const entry of fs.readdirSync(source)) {
    if (licenceFile.test(entry)) copy(path.join(source, entry), path.join(target, entry));
  }
  console.log(`${name} ${version}`);
}
