const domains = ['everythinghub.ink', 'www.everythinghub.ink'];
const resolvers = [
  { name: 'Google DNS', url: 'https://dns.google/resolve' },
  { name: 'Cloudflare DNS', url: 'https://cloudflare-dns.com/dns-query', headers: { accept: 'application/dns-json' } }
];

async function resolveWith(resolver, name, type) {
  const url = new URL(resolver.url);
  url.searchParams.set('name', name);
  url.searchParams.set('type', type);
  const response = await fetch(url, { headers: resolver.headers || {}, signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`${resolver.name} returned HTTP ${response.status}`);
  const data = await response.json();
  return (data.Answer || []).map(record => record.data);
}

let failed = false;
let dnsMismatch = false;
for (const resolver of resolvers) {
  console.log(`\n[${resolver.name}]`);
  for (const domain of domains) {
    try {
      const [addresses, aliases] = await Promise.all([
        resolveWith(resolver, domain, 'A'),
        resolveWith(resolver, domain, 'CNAME')
      ]);
      console.log(`${domain} A: ${addresses.join(', ') || '(none)'}`);
      if (aliases.length) console.log(`${domain} CNAME: ${aliases.join(', ')}`);
      if (domain === 'everythinghub.ink' && !addresses.includes('76.76.21.21')) {
        console.warn('NOTICE: apex differs from the Vercel configuration checker recommendation (76.76.21.21); keeping this advisory until the live domain configuration is confirmed.');
        dnsMismatch = true;
      }
      if (domain === 'www.everythinghub.ink' && addresses.length === 0 && aliases.length === 0) {
        console.error('FAIL: www has no A or CNAME answer.');
        failed = true;
      }
    } catch (error) {
      console.error(`FAIL: ${domain}: ${error.message}`);
      failed = true;
    }
  }
}

for (const domain of domains) {
  try {
    const response = await fetch(`https://${domain}/`, { redirect: 'follow', signal: AbortSignal.timeout(20000) });
    console.log(`HTTPS ${domain}: ${response.status} (final URL: ${response.url})`);
    if (!response.ok) {
      failed = true;
      continue;
    }
    const html = await response.text();
    const checks = [
      ['homepage title', /<title[^>]*>Everything Hub/i.test(html)],
      ['approved octopus artwork', html.includes('approved-master-art')],
      ['artwork search control', /<form\\b(?=[^>]*\\bid=[\"']search[\"'])(?=[^>]*\\bclass=[\"'][^\"']*\\bhero-live-search\\b)[^>]*>/i.test(html)],
      ['dark Google-style feed', html.includes('everythinghub-dark-google-feed-final')],
      ['white-panel cleanup', html.includes('everythinghub-remove-remaining-white-panels')]
    ];
    for (const [label, passed] of checks) {
      console.log(`${passed ? 'PASS' : 'FAIL'} ${domain}: ${label}`);
      if (!passed) failed = true;
    }
  } catch (error) {
    console.error(`HTTPS ${domain}: FAIL: ${error.message}`);
    failed = true;
  }
}

if (failed) process.exitCode = 1;
else console.log(dnsMismatch
  ? 'PASS: both hostnames resolve and HTTPS responds; apex A-record recommendation remains advisory pending authoritative Vercel/registrar confirmation.'
  : 'PASS: public DNS and HTTPS checks passed for both hostnames.');
