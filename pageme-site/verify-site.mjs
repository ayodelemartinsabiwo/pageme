import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const baseUrl = process.env.PAGEME_SITE_URL || "http://127.0.0.1:4173";
const chrome = process.env.PAGEME_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const widths = [360, 390, 768, 1440];
const publicPlayUrl = "https://play.google.com/store/apps/details?id=com.pageme.app";
const staleCopy = /\b(?:beta|testers?|testing|invitation|early access)\b/i;
const browser = await chromium.launch({ headless: true, executablePath: chrome });

async function checkDownloadLinks(page, count) {
  if (/\bpage[.·]me\b/i.test(await page.locator("body").innerText())) throw new Error("Dotted PageMe branding is visible");
  const links = page.locator("[data-download-link]");
  if (await links.count() !== count) throw new Error("Expected Google Play controls are missing");
  const available = await page.evaluate(() => window.PAGEME_SITE_CONFIG.downloadAvailable);
  for (const link of await links.all()) {
    if (await link.getAttribute("href") !== (available ? publicPlayUrl : null)) {
      throw new Error("A download control does not match the public Play listing state");
    }
    if ((await link.getAttribute("hidden") === null) !== available) {
      throw new Error("A download control is not gated on public availability");
    }
  }
}

try {
  for (const width of widths) {
    const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 1000 } });
    await page.goto(`${baseUrl}/index.html`, { waitUntil: "networkidle" });
    const result = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      ucnTitle: document.querySelector("#ucn-title")?.textContent?.trim()
    }));
    if (result.scrollWidth > result.viewportWidth + 1) throw new Error(`Horizontal overflow at ${width}px: ${result.scrollWidth}px`);
    if (result.ucnTitle !== "A pager address of your own.") throw new Error(`UCN section missing at ${width}px`);
    await checkDownloadLinks(page, 3);
    if (staleCopy.test(await page.locator("main").innerText())) throw new Error("Landing page still has testing copy");
    if (!await page.evaluate(() => window.PAGEME_SITE_CONFIG.downloadAvailable === true)) {
      throw new Error("Public Google Play downloads are disabled");
    }
    if (await page.locator("[data-download-pending]").isVisible()) throw new Error("Release notice is still visible");
    await page.close();
  }

  const guide = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await guide.goto(`${baseUrl}/guide.html#ucn-pages/send-to-ucn`, { waitUntil: "networkidle" });
  if (await guide.locator("[data-guide-title]").textContent() !== "Send a direct page by UCN") {
    throw new Error("UCN guide deep link did not render");
  }
  if (await guide.locator("[data-guide-select]").inputValue() !== "ucn-pages") {
    throw new Error("UCN guide chapter was not selected");
  }
  const guideOverflow = await guide.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (guideOverflow) throw new Error("Guide has horizontal overflow at 390px");
  await guide.goto(`${baseUrl}/guide.html#quick-start/install`);
  await guide.locator("[data-guide-title]").filter({ hasText: "Install from Google Play" }).waitFor();
  if (staleCopy.test(await guide.locator("main").innerText())) throw new Error("Guide still has testing copy");
  await guide.goto(`${baseUrl}/guide.html#troubleshooting/invited-account`);
  await guide.locator("[data-guide-title]").filter({ hasText: "PageMe is unavailable on Google Play" }).waitFor();
  await checkDownloadLinks(guide, 1);
  await guide.close();

  const privacy = await browser.newPage();
  await privacy.goto(`${baseUrl}/privacy.html`);
  if (staleCopy.test(await privacy.locator("main").innerText())) throw new Error("Privacy Policy still has testing copy");
  if (/\bpage[.·]me\b/i.test(await privacy.locator("body").innerText())) throw new Error("Dotted PageMe branding is visible on Privacy");
  await privacy.close();

  const rollout = await browser.newPage();
  await rollout.route("**/site-config.js?*", route => route.fulfill({
    contentType: "application/javascript",
    body: `window.PAGEME_SITE_CONFIG = { downloadAvailable: false, downloadUrl: ${JSON.stringify(publicPlayUrl)} };`
  }));
  await rollout.goto(`${baseUrl}/index.html`);
  await checkDownloadLinks(rollout, 3);
  if (!await rollout.locator("[data-download-pending]").isVisible()) throw new Error("Unavailable state lost its notice");
  await rollout.close();

  const statusToken = "A".repeat(43);
  const brandedPage = await browser.newPage({ userAgent: "Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36" });
  await brandedPage.route("https://getpageme.app/**", async route => {
    const url = new URL(route.request().url());
    const response = await route.fetch({ url: `${baseUrl}${url.pathname}${url.search}` });
    await route.fulfill({ response });
  });
  await brandedPage.route("**/macros/s/**", route => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({ status: "success", active: true, linkState: "active" }),
  }));
  await brandedPage.goto(`https://getpageme.app/page.html?s=${statusToken}&example=discarded`);
  await brandedPage.locator("[data-open-app]").waitFor({ state: "visible" });
  if (await brandedPage.locator("[data-open-app]").getAttribute("href") !==
      `https://ayodelemartinsabiwo.github.io/pageme/page.html?s=${statusToken}`) {
    throw new Error("Branded page cannot open older PageMe versions with the same token");
  }
  await brandedPage.close();

  for (const width of widths) {
    const statusPage = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 1000 } });
    await statusPage.route("**/macros/s/**", route => route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        status: "success", active: true, linkState: "active", context: "focus",
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
        focusEndsAt: new Date(Date.now() + 3600000).toISOString(),
      }),
    }));
    await statusPage.goto(`${baseUrl}/page.html?s=${statusToken}`, { waitUntil: "networkidle" });
    const statusResult = await statusPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: window.innerWidth,
      title: document.querySelector("#status-title")?.textContent?.trim(),
      body: document.body.textContent || "",
      openUrl: document.querySelector("[data-open-app]")?.href,
      retryVisible: getComputedStyle(document.querySelector("[data-status-retry]")).display !== "none",
    }));
    if (statusResult.scrollWidth > statusResult.viewportWidth + 1) throw new Error(`Status page overflow at ${width}px`);
    if (statusResult.title !== "They are using PageMe") throw new Error(`Active status did not render at ${width}px`);
    if (statusResult.body.includes("AYO-001") || statusResult.body.includes("example.com")) throw new Error("Public status page exposed identity data");
    if (!statusResult.openUrl?.includes(`/page.html?s=${statusToken}`)) throw new Error("Open PageMe action lost its private token");
    if (await statusPage.locator("[data-open-app]").isVisible()) throw new Error("Desktop status page offered a nonfunctional app launch");
    if (!statusResult.body.includes("Open this same link on an Android phone")) throw new Error("Desktop handoff instruction is missing");
    if (statusResult.retryVisible) throw new Error(`Retry action was visible for an active status at ${width}px`);
    await checkDownloadLinks(statusPage, 1);
    await statusPage.close();
  }

  const expiredPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await expiredPage.route("**/macros/s/**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ status: "success", active: false, linkState: "expired" }),
  }));
  await expiredPage.goto(`${baseUrl}/page.html?s=${statusToken}`, { waitUntil: "networkidle" });
  if (await expiredPage.locator("#status-title").textContent() !== "Pager status ended") {
    throw new Error("Expired status did not fail closed");
  }
  if (!(await expiredPage.locator("[data-status-copy]").innerText()).includes("fresh link")) {
    throw new Error("Expired links do not explain how to get a working replacement");
  }
  await expiredPage.close();

  const invalidPage = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await invalidPage.goto(`${baseUrl}/page.html?s=short`, { waitUntil: "networkidle" });
  if (await invalidPage.locator("#status-title").textContent() !== "Invalid status link") {
    throw new Error("Malformed status token was not rejected");
  }
  await invalidPage.close();

  console.log("PageMe website and status-link verification passed at 360, 390, 768, and 1440 pixels.");
} finally {
  await browser.close();
}
