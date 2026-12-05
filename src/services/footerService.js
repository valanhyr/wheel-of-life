const SOCIAL_IDS = ["instagram", "linkedin", "youtube"];

const isText = (value) => typeof value === "string" && value.trim() !== "";
const isSafeUrl = (value) => isText(value) && (/^https?:\/\//i.test(value) || (value.startsWith("/") && !value.startsWith("//")));

function linkList(items, name) {
  if (!Array.isArray(items)) throw new Error(`footer.${name} must be an array`);
  return items.map((item) => {
    if (!isText(item?.label) || !isSafeUrl(item?.url)) throw new Error(`footer.${name} has an invalid link`);
    return { label: item.label, url: item.url };
  });
}

export function validateFooterContent(data) {
  if (!isText(data?.brand?.title) || !isText(data?.brand?.subtitle)) throw new Error("footer.brand is invalid");
  if (!Array.isArray(data.social)) throw new Error("footer.social must be an array");
  const knownSocial = data.social.filter((s) => SOCIAL_IDS.includes(s?.id));
  const social = linkList(knownSocial, "social").map((link, index) => ({ ...link, id: knownSocial[index].id }));
  return {
    brand: { title: data.brand.title, subtitle: data.brand.subtitle },
    social,
    links: linkList(data.links, "links"),
    resources: { disclosure: isText(data.resources?.disclosure) ? data.resources.disclosure : "", items: linkList(data.resources?.items, "resources.items") },
    legal: linkList(data.legal, "legal"),
    copyright: isText(data.copyright) ? data.copyright : "",
  };
}

export async function fetchFooterContent({ signal, url = "/assets/footer.json", fetchImpl = fetch } = {}) {
  const response = await fetchImpl(url, { signal });
  if (!response.ok) throw new Error(`Footer content request failed (${response.status})`);
  return validateFooterContent(await response.json());
}
