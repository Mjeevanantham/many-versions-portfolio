import { site } from '@me/site';

/** Describes the owner to search engines. */
export function person(url?: URL) {
  const sameAs = Object.values(site.links).filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Person',
    name: site.name,
    alternateName: site.shortName,
    jobTitle: site.job,
    description: site.description,
    address: { '@type': 'PostalAddress', addressLocality: site.city, addressCountry: site.country },
    ...(sameAs.length ? { sameAs } : {}),
    ...(url ? { url: url.href } : {}),
  };
}
