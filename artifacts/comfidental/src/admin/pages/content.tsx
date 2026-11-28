import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ExternalLink, Plus, Trash2 } from 'lucide-react';
import type { Service, SiteContent } from '@workspace/contracts';
import { ApiError, get, put } from '@/lib/api';
import { Button, Card, Empty, ErrorText, Field, Input, PageHeader, TextArea, Toggle } from '../ui';

const lines = (v: string[]) => v.join('\n');
const toLines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

export default function ContentPage() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['admin', 'content'], queryFn: () => get<{ content: SiteContent }>('/admin/content') });
  const [c, setC] = useState<SiteContent | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saved, setSaved] = useState(false);
  const [svc, setSvc] = useState<number | null>(null);
  useEffect(() => { if (q.data && !c) setC(q.data.content); }, [q.data, c]);

  const save = useMutation({
    mutationFn: () => put<{ content: SiteContent }>('/admin/content', { content: c }),
    onSuccess: (r) => { setC(r.content); setDirty(false); setSaved(true); qc.invalidateQueries({ queryKey: ['site'] }); qc.setQueryData(['admin', 'content'], r); },
  });

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  if (!c) return q.isError ? <ErrorText error={q.error} /> : <Empty>Loading…</Empty>;
  const set = <K extends keyof SiteContent>(k: K, v: SiteContent[K]) => { setC({ ...c, [k]: v }); setDirty(true); setSaved(false); };
  const fieldErrors = save.error instanceof ApiError ? Object.entries(save.error.fields) : [];

  const saveBar = (
    <div className="sticky bottom-0 z-10 -mx-4 sm:-mx-6 lg:-mx-8 mt-6 px-4 sm:px-6 lg:px-8 py-3 bg-white/95 border-t border-line flex flex-wrap items-center gap-3">
      <Button busy={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Publish changes</Button>
      <Button variant="outline" disabled={!dirty} onClick={() => { setC(q.data!.content); setDirty(false); }}>Discard</Button>
      {saved && <span className="text-[13px] text-leaf-dark font-semibold">Published — the website is updated.</span>}
      {dirty && <span className="text-[13px] text-muted">Unsaved changes</span>}
      {fieldErrors.length > 0 && <span className="text-[13px] text-error">{fieldErrors[0][0]}: {fieldErrors[0][1]}</span>}
      {save.error && !fieldErrors.length && <ErrorText error={save.error} />}
    </div>
  );

  return (
    <>
      <PageHeader title="Website content" description="Edit the words on the public website. Hours and closures are managed under Availability."
        actions={<Link to="/" target="_blank" className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-lg border border-line bg-white text-[14px] font-semibold text-deep hover:bg-ice"><ExternalLink className="size-4" aria-hidden />View website</Link>} />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card title="Announcement banner">
          <div className="space-y-3">
            <Toggle checked={c.announcement.enabled} onChange={(v) => set('announcement', { ...c.announcement, enabled: v })} label="Show a banner at the top of every page" />
            <Field label="Message"><Input value={c.announcement.text} maxLength={400} onChange={(e) => set('announcement', { ...c.announcement, text: e.target.value })} placeholder="e.g. We will be closed 25–26 December." /></Field>
          </div>
        </Card>
        <Card title="Practice">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="Display name"><Input value={c.practice.name} onChange={(e) => set('practice', { ...c.practice, name: e.target.value })} /></Field>
            <Field label="Legal name (footer)"><Input value={c.practice.legalName} onChange={(e) => set('practice', { ...c.practice, legalName: e.target.value })} /></Field>
            <Field label="Tagline"><Input value={c.practice.tagline} onChange={(e) => set('practice', { ...c.practice, tagline: e.target.value })} /></Field>
            <Field label="Serving since"><Input type="number" value={c.practice.since} onChange={(e) => set('practice', { ...c.practice, since: Number(e.target.value) })} /></Field>
            <Field label="Short description" className="sm:col-span-2"><TextArea value={c.practice.description} onChange={(e) => set('practice', { ...c.practice, description: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title="Homepage">
          <div className="space-y-3">
            <Field label="Small heading"><Input value={c.hero.eyebrow} onChange={(e) => set('hero', { ...c.hero, eyebrow: e.target.value })} /></Field>
            <div className="grid sm:grid-cols-[1fr_180px] gap-3">
              <Field label="Main heading"><Input value={c.hero.title} onChange={(e) => set('hero', { ...c.hero, title: e.target.value })} /></Field>
              <Field label="Highlighted word(s)"><Input value={c.hero.highlight} onChange={(e) => set('hero', { ...c.hero, highlight: e.target.value })} /></Field>
            </div>
            <Field label="Sub-heading"><Input value={c.hero.subtitle} onChange={(e) => set('hero', { ...c.hero, subtitle: e.target.value })} /></Field>
            <Field label="Trust strip" hint="One item per line (up to 4)."><TextArea value={lines(c.trust)} onChange={(e) => set('trust', toLines(e.target.value).slice(0, 4))} /></Field>
            <Field label="Comfort section heading"><Input value={c.comfort.title} onChange={(e) => set('comfort', { ...c.comfort, title: e.target.value })} /></Field>
            <Field label="Comfort section text"><TextArea rows={4} value={c.comfort.body} onChange={(e) => set('comfort', { ...c.comfort, body: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title="Contact details">
          <div className="space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Phone (as displayed)"><Input value={c.contact.phoneDisplay} onChange={(e) => set('contact', { ...c.contact, phoneDisplay: e.target.value })} /></Field>
              <Field label="Phone (for dialling)" hint="International format, e.g. +12466226634"><Input value={c.contact.phoneE164} onChange={(e) => set('contact', { ...c.contact, phoneE164: e.target.value })} /></Field>
            </div>
            <Field label="Email (optional)"><Input type="email" value={c.contact.email ?? ''} onChange={(e) => set('contact', { ...c.contact, email: e.target.value || null })} /></Field>
            <Field label="Address" hint="One line per row."><TextArea value={lines(c.contact.addressLines)} onChange={(e) => set('contact', { ...c.contact, addressLines: toLines(e.target.value).slice(0, 4) })} /></Field>
            <Field label="Directions link" hint="Paste a Google Maps link to the practice."><Input value={c.contact.directionsUrl} onChange={(e) => set('contact', { ...c.contact, directionsUrl: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title="Booking messages">
          <div className="space-y-3">
            <Field label="Intro on the booking page"><TextArea value={c.booking.intro} onChange={(e) => set('booking', { ...c.booking, intro: e.target.value })} /></Field>
            <Field label="Change & cancellation policy"><TextArea value={c.booking.policy} onChange={(e) => set('booking', { ...c.booking, policy: e.target.value })} /></Field>
            <Field label="Note on the confirmation page"><TextArea value={c.booking.confirmationNote} onChange={(e) => set('booking', { ...c.booking, confirmationNote: e.target.value })} /></Field>
          </div>
        </Card>
        <Card title="About page">
          <div className="space-y-3">
            <Field label="Heading"><Input value={c.about.title} onChange={(e) => set('about', { ...c.about, title: e.target.value })} /></Field>
            <Field label="Introduction"><TextArea value={c.about.intro} onChange={(e) => set('about', { ...c.about, intro: e.target.value })} /></Field>
            {c.about.values.map((v, i) => (
              <div key={i} className="rounded-lg border border-line p-3 space-y-2">
                <div className="flex gap-2">
                  <Input value={v.title} aria-label="Value title" onChange={(e) => set('about', { ...c.about, values: c.about.values.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                  <Button variant="ghost" aria-label="Remove" onClick={() => set('about', { ...c.about, values: c.about.values.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button>
                </div>
                <TextArea value={v.body} aria-label="Value text" onChange={(e) => set('about', { ...c.about, values: c.about.values.map((x, j) => (j === i ? { ...x, body: e.target.value } : x)) })} />
              </div>
            ))}
            {c.about.values.length < 8 && <Button variant="ghost" onClick={() => set('about', { ...c.about, values: [...c.about.values, { title: 'New value', body: '' }] })}><Plus className="size-4" />Add value</Button>}
          </div>
        </Card>
        <Card title="Privacy notice" className="xl:col-span-2">
          <Field label="Paragraphs" hint="Separate paragraphs with a blank line. Have this reviewed before publishing.">
            <TextArea rows={10} value={c.privacy.paragraphs.join('\n\n')} onChange={(e) => set('privacy', { paragraphs: e.target.value.split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean) })} />
          </Field>
        </Card>
        <Card title="Services" className="xl:col-span-2" actions={<Button variant="ghost" onClick={() => {
          const s: Service = { slug: `new-service-${c.services.length + 1}`, name: 'New service', summary: '', intro: '', bookingType: null, expect: [], prepare: [], faqs: [], urgent: false, visible: false };
          set('services', [...c.services, s]); setSvc(c.services.length);
        }}><Plus className="size-4" />Add service</Button>}>
          <ul className="divide-y divide-line">
            {c.services.map((s, i) => (
              <li key={i} className="py-2">
                <div className="flex items-center justify-between gap-2">
                  <button type="button" className="text-left flex-1" onClick={() => setSvc(svc === i ? null : i)}>
                    <span className={`font-semibold ${s.visible ? 'text-deep' : 'text-muted'}`}>{s.name}</span>
                    <span className="block text-[12px] text-muted">/services/{s.slug}{s.visible ? '' : ' · hidden'}</span>
                  </button>
                  <Button variant="ghost" aria-label="Move up" disabled={i === 0} onClick={() => { const a = [...c.services]; [a[i - 1], a[i]] = [a[i], a[i - 1]]; set('services', a); setSvc(null); }}><ArrowUp className="size-4" /></Button>
                  <Button variant="ghost" aria-label="Move down" disabled={i === c.services.length - 1} onClick={() => { const a = [...c.services]; [a[i + 1], a[i]] = [a[i], a[i + 1]]; set('services', a); setSvc(null); }}><ArrowDown className="size-4" /></Button>
                </div>
                {svc === i && <ServiceEditor s={s} onChange={(n) => set('services', c.services.map((x, j) => (j === i ? n : x)))} onRemove={() => { set('services', c.services.filter((_, j) => j !== i)); setSvc(null); }} />}
              </li>
            ))}
          </ul>
        </Card>
      </div>
      {saveBar}
    </>
  );
}

function ServiceEditor({ s, onChange, onRemove }: { s: Service; onChange: (s: Service) => void; onRemove: () => void }) {
  const u = (p: Partial<Service>) => onChange({ ...s, ...p });
  return (
    <div className="mt-3 rounded-lg border border-line p-4 space-y-3">
      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Name"><Input value={s.name} onChange={(e) => u({ name: e.target.value })} /></Field>
        <Field label="Web address" hint="Lowercase letters, numbers and dashes."><Input value={s.slug} onChange={(e) => u({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} /></Field>
        <Field label="One-line summary" className="sm:col-span-2"><Input value={s.summary} onChange={(e) => u({ summary: e.target.value })} /></Field>
        <Field label="Introduction" className="sm:col-span-2"><TextArea value={s.intro} onChange={(e) => u({ intro: e.target.value })} /></Field>
        <Field label="What to expect" hint="One point per line."><TextArea rows={5} value={lines(s.expect)} onChange={(e) => u({ expect: toLines(e.target.value) })} /></Field>
        <Field label="How to prepare" hint="One point per line (optional)."><TextArea rows={5} value={lines(s.prepare)} onChange={(e) => u({ prepare: toLines(e.target.value) })} /></Field>
        <Field label="Booking type ID" hint="Links the “Book” button to an appointment type, e.g. checkup."><Input value={s.bookingType ?? ''} onChange={(e) => u({ bookingType: e.target.value || null })} /></Field>
      </div>
      <div className="space-y-2">
        <p className="text-[13px] font-semibold text-deep">Frequently asked questions</p>
        {s.faqs.map((f, i) => (
          <div key={i} className="grid gap-2 rounded-lg bg-paper p-3">
            <div className="flex gap-2">
              <Input value={f.q} aria-label="Question" onChange={(e) => u({ faqs: s.faqs.map((x, j) => (j === i ? { ...x, q: e.target.value } : x)) })} />
              <Button variant="ghost" aria-label="Remove question" onClick={() => u({ faqs: s.faqs.filter((_, j) => j !== i) })}><Trash2 className="size-4" /></Button>
            </div>
            <TextArea value={f.a} aria-label="Answer" onChange={(e) => u({ faqs: s.faqs.map((x, j) => (j === i ? { ...x, a: e.target.value } : x)) })} />
          </div>
        ))}
        <Button variant="ghost" onClick={() => u({ faqs: [...s.faqs, { q: '', a: '' }] })}><Plus className="size-4" />Add question</Button>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Toggle checked={s.visible} onChange={(v) => u({ visible: v })} label="Show on website" />
        <Toggle checked={s.urgent} onChange={(v) => u({ urgent: v })} label="Urgent (call to book)" />
        <Button variant="ghost" className="ml-auto text-error" onClick={onRemove}><Trash2 className="size-4" />Delete service</Button>
      </div>
    </div>
  );
}
