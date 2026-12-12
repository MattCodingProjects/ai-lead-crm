import { Document, Page, Text, View, StyleSheet } from "@react-pdf/renderer";
import type { InvoiceApi } from "@/lib/repos/invoices";
import { fmtR, fmtDate } from "@/lib/format";

const NAVY = "#0D1B2A";
const ACCENT = "#4A90D9";
const MUTED = "#6B7280";
const BORDER = "#E2E8F0";

const s = StyleSheet.create({
  page: { padding: 48, fontSize: 10, fontFamily: "Helvetica", color: "#1A1A2E" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    borderBottomWidth: 2,
    borderBottomColor: NAVY,
    paddingBottom: 16,
    marginBottom: 20,
  },
  brand: { fontSize: 18, fontFamily: "Helvetica-Bold", color: NAVY },
  tagline: { fontSize: 9, color: MUTED, marginTop: 3, fontFamily: "Helvetica-Oblique" },
  headerLabel: { fontSize: 8, fontFamily: "Helvetica-Bold", color: ACCENT, textAlign: "right", letterSpacing: 1.5, textTransform: "uppercase" },
  number: { fontSize: 16, fontFamily: "Helvetica-Bold", color: NAVY, textAlign: "right", marginTop: 2 },
  metaRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 18 },
  metaCol: { width: "48%" },
  metaHead: { fontSize: 8, fontFamily: "Helvetica-Bold", color: MUTED, textTransform: "uppercase", letterSpacing: 1, marginBottom: 4 },
  metaValue: { fontSize: 11, fontFamily: "Helvetica-Bold" },
  metaSub: { fontSize: 9.5, color: MUTED, marginTop: 2 },
  intro: { backgroundColor: "#F4F6F9", borderLeftWidth: 3, borderLeftColor: ACCENT, padding: 10, marginBottom: 18, fontSize: 9.5, lineHeight: 1.5, color: "#374151" },
  sectionTitle: { fontSize: 9, fontFamily: "Helvetica-Bold", color: MUTED, textTransform: "uppercase", letterSpacing: 1, marginBottom: 8 },
  th: { flexDirection: "row", backgroundColor: NAVY, color: "#FFFFFF", padding: 7 },
  thText: { fontSize: 8, fontFamily: "Helvetica-Bold", textTransform: "uppercase", letterSpacing: 0.5 },
  tr: { flexDirection: "row", borderBottomWidth: 1, borderBottomColor: BORDER, padding: 7 },
  trAlt: { backgroundColor: "#FAFBFC" },
  cService: { width: "30%", fontFamily: "Helvetica-Bold", color: NAVY },
  cScope: { width: "50%", color: MUTED, fontSize: 9 },
  cPrice: { width: "20%", textAlign: "right", fontFamily: "Helvetica-Bold" },
  totalsBox: { marginTop: 14, marginLeft: "auto", width: 240, borderWidth: 1, borderColor: BORDER, borderRadius: 4 },
  totalsRow: { flexDirection: "row", justifyContent: "space-between", padding: 8, borderBottomWidth: 1, borderBottomColor: BORDER },
  totalsLabel: { color: MUTED },
  totalsValue: { fontFamily: "Helvetica-Bold" },
  grandRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", padding: 8, backgroundColor: NAVY },
  grandLabel: { fontSize: 8, textTransform: "uppercase", letterSpacing: 0.5, color: "rgba(255,255,255,0.75)" },
  grandValue: { fontSize: 12, fontFamily: "Helvetica-Bold", color: "#FFFFFF" },
  footer: { position: "absolute", bottom: 28, left: 48, right: 48, borderTopWidth: 1, borderTopColor: BORDER, paddingTop: 8, fontSize: 8, color: MUTED, flexDirection: "row", justifyContent: "space-between" },
});

export function InvoicePdf({ invoice }: { invoice: InvoiceApi }) {
  const active = invoice.lineItems.filter((item) => item.on);

  return (
    <Document>
      <Page size="A4" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.brand}>Greyline Group</Text>
            <Text style={s.tagline}>Managed IT, quietly engineered.</Text>
          </View>
          <View>
            <Text style={s.headerLabel}>Invoice</Text>
            <Text style={s.number}>{invoice.number}</Text>
          </View>
        </View>

        <View style={s.metaRow}>
          <View style={s.metaCol}>
            <Text style={s.metaHead}>Billed to</Text>
            <Text style={s.metaValue}>{invoice.company}</Text>
            <Text style={s.metaSub}>
              {invoice.contact}
              {invoice.email ? ` · ${invoice.email}` : ""}
            </Text>
          </View>
          <View style={s.metaCol}>
            <Text style={s.metaHead}>Dates</Text>
            <Text style={s.metaValue}>Issued {fmtDate(invoice.issuedAt)}</Text>
            <Text style={s.metaSub}>Due {fmtDate(invoice.dueAt)}</Text>
          </View>
        </View>

        <Text style={s.sectionTitle}>Services</Text>
        <View style={s.th}>
          <Text style={[s.thText, s.cService]}>Service</Text>
          <Text style={[s.thText, s.cScope]}>Scope</Text>
          <Text style={[s.thText, s.cPrice]}>Rate</Text>
        </View>
        {active.length === 0 ? (
          <View style={s.tr}>
            <Text style={{ color: MUTED, fontFamily: "Helvetica-Oblique" }}>No line items.</Text>
          </View>
        ) : (
          active.map((item, i) => (
            <View key={item.key} style={i % 2 === 1 ? [s.tr, s.trAlt] : [s.tr]} wrap={false}>
              <Text style={s.cService}>{item.name}</Text>
              <Text style={s.cScope}>{item.scope}</Text>
              <Text style={s.cPrice}>{fmtR(item.ppu)}/user</Text>
            </View>
          ))
        )}

        <View style={s.totalsBox}>
          <View style={s.totalsRow}>
            <Text style={s.totalsLabel}>Subtotal</Text>
            <Text style={s.totalsValue}>{fmtR(invoice.subtotal)}</Text>
          </View>
          <View style={s.totalsRow}>
            <Text style={s.totalsLabel}>VAT (15%)</Text>
            <Text style={s.totalsValue}>{fmtR(invoice.vat)}</Text>
          </View>
          <View style={s.grandRow}>
            <Text style={s.grandLabel}>Total</Text>
            <Text style={s.grandValue}>{fmtR(invoice.total)}</Text>
          </View>
        </View>

        <View style={s.footer} fixed>
          <Text>Greyline Group   www.example.com   admin@example.com   Banking details available on request</Text>
          <Text>Confidential</Text>
        </View>
      </Page>
    </Document>
  );
}
