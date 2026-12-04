// The page's one script (launch plan step 2): a visit that came from a tagged link carries its utm_source and
// utm_content on to the app's links, so the app counts sign-ups, trial requests and reservations per link
// (src/source.ts). Nothing is stored here and nothing is sent.
const tag = new URLSearchParams(location.search);
const utm = [...tag].filter(([name]) => name === "utm_source" || name === "utm_content");
if (utm.length) for (const link of document.querySelectorAll('a[href^="https://app.atlaswork.app"]')) {
  const url = new URL(link.href);
  for (const [name, value] of utm) url.searchParams.set(name, value);
  link.href = url.href;
}
