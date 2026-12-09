import { Fragment } from "react";
import { notFound } from "next/navigation";
import { getAdminT } from "@/i18n/admin";

/** Company details come from env (LEGAL_*) so each deployment shows its own titular. */
const company = () => ({
  name: process.env.LEGAL_COMPANY_NAME ?? "BuffetApp",
  nif: process.env.LEGAL_COMPANY_NIF ?? "",
  address: process.env.LEGAL_COMPANY_ADDRESS ?? "España",
  email: process.env.LEGAL_CONTACT_EMAIL ?? "hola@buffetapp.es",
  domain: (process.env.APP_URL ?? "https://buffetapp.es").replace(/^https?:\/\//, ""),
});

/** Texts live in messages/admin/marketing/<locale>.json → legal.docs.<doc> (es · en · zh). */
const DOCS = ["aviso-legal", "privacidad", "cookies"] as const;
type DocId = (typeof DOCS)[number];
type Section = { h?: string; p?: string[]; list?: string[]; table?: { head: string[]; rows: string[][] } };
type Doc = { title: string; sections: Section[] };

const isDoc = (x: string): x is DocId => (DOCS as readonly string[]).includes(x);

export async function generateMetadata({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isDoc(doc)) return { title: "Legal" };
  const t = await getAdminT("marketing");
  return { title: (t.raw(`legal.docs.${doc}`) as Doc).title };
}

/** Replaces {name} {nif} {address} {email} {domain} in a legal text (name in bold, email as a link). */
function fill(text: string, c: ReturnType<typeof company>) {
  return text.split(/(\{(?:name|nif|address|email|domain)\})/).map((part, i) => {
    switch (part) {
      case "{name}":
        return <b key={i}>{c.name}</b>;
      case "{nif}":
        return c.nif ? <Fragment key={i}> (NIF {c.nif})</Fragment> : null;
      case "{address}":
        return <Fragment key={i}>{c.address}</Fragment>;
      case "{email}":
        return <a key={i} className="text-accent" href={`mailto:${c.email}`}>{c.email}</a>;
      case "{domain}":
        return <Fragment key={i}>{c.domain}</Fragment>;
      default:
        return part;
    }
  });
}

export default async function LegalPage({ params }: { params: Promise<{ doc: string }> }) {
  const { doc } = await params;
  if (!isDoc(doc)) notFound();
  const t = await getAdminT("marketing");
  const d = t.raw(`legal.docs.${doc}`) as Doc;
  const note = t.raw("legal.translationNote") as string; // empty in Spanish (the binding version)
  const c = company();
  return (
    <article className="mx-auto max-w-3xl px-5 py-16 [&_h2]:mt-10 [&_h2]:mb-3 [&_h2]:font-display [&_h2]:text-2xl [&_li]:ml-5 [&_li]:list-disc [&_p]:mb-4 [&_p]:leading-relaxed [&_p]:text-muted [&_li]:text-muted [&_table]:w-full [&_td]:border-b [&_td]:border-border [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_td]:text-sm [&_th]:pb-2 [&_th]:text-left [&_th]:text-sm">
      <h1 className="font-display text-4xl md:text-5xl">{d.title}</h1>
      <p className="mt-2 text-sm text-subtle">{t("legal.updated")}</p>
      {note && <p className="rounded-xl border border-border bg-surface-2 px-4 py-3 text-sm">{note}</p>}
      {d.sections.map((s, i) => (
        <section key={i}>
          {s.h && <h2>{s.h}</h2>}
          {s.p?.map((p, j) => <p key={j}>{fill(p, c)}</p>)}
          {s.list && (
            <ul className="mb-4">
              {s.list.map((li, j) => <li key={j}>{fill(li, c)}</li>)}
            </ul>
          )}
          {s.table && (
            <div className="mb-4 overflow-x-auto">
              <table>
                <thead><tr>{s.table.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
                <tbody>{s.table.rows.map((r, j) => <tr key={j}>{r.map((cell, k) => <td key={k}>{cell}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </article>
  );
}
