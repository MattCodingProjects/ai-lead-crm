// Posts a handful of realistic enquiries at POST /api/enquiries to exercise
// the live agent loop end to end. Personas lifted from design/data.jsx
// (V2_LEADS), sources adapted to the three values the public endpoint
// accepts — website, whatsapp and google.
const ENQUIRIES = [
  {
    name: "Nadia Fourie",
    company: "Harbourview Accounting",
    email: "nadia@harbourview.example",
    phone: "+27 82 445 1120",
    teamSize: "14 users",
    source: "website" as const,
    campaign: "Contact form",
    message:
      "We're a 14-person accounting firm in Green Point. Our current IT guy is retiring and we need someone who can take over everything — devices, email, security. What would this cost per month?",
  },
  {
    name: "Pieter van Wyk",
    company: "Atlantic Yacht Services",
    email: "pieter@atlanticyachts.example",
    phone: "+27 83 220 9987",
    teamSize: "8 users",
    source: "website" as const,
    campaign: "Contact form",
    message:
      "Enquiry via example.com: We keep losing files on our shared drive and nobody knows why. Also interested in the WhatsApp support thing. 8 staff, Waterfront area.",
  },
  {
    name: "Thandi Ngubane",
    company: "Ngubane & Partners Legal",
    email: "thandi@ngubanelegal.example",
    phone: "+27 71 889 3345",
    teamSize: "22 users",
    source: "website" as const,
    campaign: "Contact form",
    message:
      "Saw your site's page about POPIA compliance. We're a legal practice, 22 people, very sensitive client data. Need serious security and someone local we can trust.",
  },
  {
    name: "Johan Kriel",
    company: "Kriel Logistics",
    email: "johan@kriellogistics.example",
    phone: "+27 82 771 0034",
    teamSize: "30 users",
    source: "whatsapp" as const,
    campaign: "Direct",
    message: "Got your number from Dawie at Table Bay. Need a quote for ~30 users, warehouse + office, mixed Windows fleet.",
  },
];

async function main() {
  const [token, baseArg] = process.argv.slice(2);
  if (!token) {
    console.error("Usage: npm run fake:ingest -- <token> [baseUrl]");
    process.exit(1);
  }
  const base = baseArg ?? "http://localhost:3000";

  let failures = 0;
  for (const enquiry of ENQUIRIES) {
    try {
      const res = await fetch(`${base}/api/enquiries`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify(enquiry),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok) {
        failures += 1;
        console.error(`FAIL ${enquiry.name} (${enquiry.source}): ${res.status}`, body);
        continue;
      }
      console.log(`ok ${enquiry.name} (${enquiry.source}):`, body);
    } catch (err) {
      failures += 1;
      console.error(`FAIL ${enquiry.name} (${enquiry.source}): request error`, err);
    }
  }

  if (failures > 0) {
    console.error(`${failures}/${ENQUIRIES.length} enquiries failed`);
    process.exit(1);
  }
}

main();
