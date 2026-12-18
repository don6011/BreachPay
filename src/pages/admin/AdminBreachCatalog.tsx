import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { CalendarCheck, ExternalLink, Pencil, Plus, RefreshCw, Search } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BreachStatusBadge } from "@/components/public/BreachCard";
import { breachPath, formatCount, NOTICE_SOURCE_LABELS, STATUS_INFO } from "@/lib/breaches/format";
import type { BreachStatus, NoticeSource } from "@/lib/breaches/types";
import { formatDate, slugify } from "@/lib/settlements/format";

// The generated database types predate the Breach Watch columns.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

interface Row {
  id: string;
  name: string;
  company: string;
  breach_year: number | null;
  data_types: string[] | null;
  records_exposed: number | null;
  source_type: string;
  hibp_name: string | null;
  watch_key: string | null;
  published: boolean;
  active: boolean;
  status: BreachStatus;
  disclosed_on: string | null;
  incident_start: string | null;
  incident_end: string | null;
  summary: string | null;
  notice_url: string | null;
  notice_source: NoticeSource | null;
  lawsuit_summary: string | null;
  settlement_id: string | null;
  last_checked_at: string | null;
  notes_internal: string | null;
  updated_at: string;
}

interface SettlementOption {
  id: string;
  name: string;
  company: string;
  status: string;
  claim_deadline: string | null;
}

type Form = {
  id: string | null;
  company: string;
  name: string;
  status: BreachStatus;
  disclosed_on: string;
  incident_start: string;
  incident_end: string;
  records_exposed: string;
  data_types: string;
  summary: string;
  lawsuit_summary: string;
  notice_url: string;
  notice_source: NoticeSource | "";
  settlement_id: string;
  published: boolean;
  notes_internal: string;
};

const EMPTY: Form = {
  id: null,
  company: "",
  name: "",
  status: "reported",
  disclosed_on: "",
  incident_start: "",
  incident_end: "",
  records_exposed: "",
  data_types: "",
  summary: "",
  lawsuit_summary: "",
  notice_url: "",
  notice_source: "",
  settlement_id: "",
  published: false,
  notes_internal: "",
};

const STATUSES = Object.keys(STATUS_INFO) as BreachStatus[];
const SOURCES = Object.keys(NOTICE_SOURCE_LABELS) as NoticeSource[];

function toForm(r: Row): Form {
  return {
    id: r.id,
    company: r.company,
    name: r.name,
    status: r.status,
    disclosed_on: r.disclosed_on ?? "",
    incident_start: r.incident_start ?? "",
    incident_end: r.incident_end ?? "",
    records_exposed: r.records_exposed ? String(r.records_exposed) : "",
    data_types: (r.data_types ?? []).join(", "),
    summary: r.summary ?? "",
    lawsuit_summary: r.lawsuit_summary ?? "",
    notice_url: r.notice_url ?? "",
    notice_source: r.notice_source ?? "",
    settlement_id: r.settlement_id ?? "",
    published: r.published,
    notes_internal: r.notes_internal ?? "",
  };
}

/** Problems that would stop the entry being published (mirrors the database rules). */
function publishProblems(f: Form): string[] {
  const p: string[] = [];
  if (!f.company.trim()) p.push("Company is required.");
  if (!/^https:\/\//.test(f.notice_url.trim())) p.push("An official notice link (https://) is required.");
  if (!f.notice_source) p.push("Say where the notice comes from.");
  if (!f.disclosed_on) p.push("The date it was reported is required.");
  if (!f.summary.trim()) p.push("A short summary is required.");
  if (f.status === "settlement_open" && !f.settlement_id) p.push("Link the settlement before marking it open.");
  return p;
}

const AdminBreachCatalog = () => {
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [settlements, setSettlements] = useState<SettlementOption[]>([]);
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const [b, s, w] = await Promise.all([
      db.from("breach_catalog").select("*").order("disclosed_on", { ascending: false, nullsFirst: false }).limit(2000),
      db.from("settlements").select("id, name, company, status, claim_deadline").eq("verified", true).order("company"),
      db.rpc("admin_breach_alert_counts"),
    ]);
    if (b.error) toast.error(`Couldn't load breaches: ${b.error.message}`);
    setRows((b.data ?? []) as Row[]);
    setSettlements((s.data ?? []) as SettlementOption[]);
    const counts: Record<string, number> = {};
    for (const r of (w.data ?? []) as Array<{ breach_id: string; waiting: number }>) counts[r.breach_id] = Number(r.waiting);
    setWaiting(counts);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const watch = useMemo(() => rows.filter((r) => r.source_type !== "hibp"), [rows]);
  const fromChecks = useMemo(() => rows.filter((r) => r.source_type === "hibp"), [rows]);
  const q = search.trim().toLowerCase();
  const shown = (list: Row[]) => (q ? list.filter((r) => `${r.company} ${r.name}`.toLowerCase().includes(q)) : list);
  const settlementName = (id: string | null) => settlements.find((s) => s.id === id)?.name ?? null;

  const stats = {
    published: watch.filter((r) => r.published).length,
    drafts: watch.filter((r) => !r.published).length,
    open: watch.filter((r) => r.published && r.status === "settlement_open").length,
    waiting: Object.values(waiting).reduce((a, b) => a + b, 0),
  };

  const save = async () => {
    if (!form) return;
    if (form.published) {
      const problems = publishProblems(form);
      if (problems.length) {
        toast.error(problems[0]);
        return;
      }
    }
    if (form.status === "settlement_open" && !form.settlement_id) {
      toast.error("Link the settlement before marking it open.");
      return;
    }
    setSaving(true);
    const types = form.data_types.split(",").map((t) => t.trim()).filter(Boolean);
    const year = Number((form.incident_start || form.disclosed_on).slice(0, 4)) || null;
    const payload = {
      company: form.company.trim(),
      name: form.name.trim() || `${form.company.trim()} data breach`,
      status: form.status,
      disclosed_on: form.disclosed_on || null,
      incident_start: form.incident_start || null,
      incident_end: form.incident_end || null,
      records_exposed: form.records_exposed ? Number(form.records_exposed.replace(/[^0-9]/g, "")) || null : null,
      data_types: types,
      exposed_fields: types.join(", ") || "not stated",
      breach_year: year,
      summary: form.summary.trim() || null,
      lawsuit_summary: form.lawsuit_summary.trim() || null,
      notice_url: form.notice_url.trim() || null,
      notice_source: form.notice_source || null,
      settlement_id: form.settlement_id || null,
      published: form.published,
      notes_internal: form.notes_internal.trim() || null,
      last_checked_at: new Date().toISOString(),
    };
    const wasOpen = rows.find((r) => r.id === form.id);
    const res = form.id
      ? await db.from("breach_catalog").update(payload).eq("id", form.id)
      : await db.from("breach_catalog").insert({
          ...payload,
          source_type: form.notice_source === "court" ? "court" : form.notice_source === "company" ? "company" : "regulator",
          source_name: "Breach Watch",
          source_url: payload.notice_url,
          verified: true,
          active: true,
          watch_key: `${slugify(payload.company)}-${payload.disclosed_on ?? year ?? Date.now()}`,
        });
    setSaving(false);
    if (res.error) {
      toast.error(res.error.message);
      return;
    }
    const opening = form.published && form.status === "settlement_open" && wasOpen?.status !== "settlement_open";
    const people = form.id ? waiting[form.id] ?? 0 : 0;
    toast.success(
      opening && people > 0
        ? `Saved. ${people} ${people === 1 ? "person" : "people"} waiting will be emailed in the next daily run.`
        : "Saved.",
    );
    setForm(null);
    load();
  };

  const markChecked = async (r: Row) => {
    const { error } = await db.from("breach_catalog").update({ last_checked_at: new Date().toISOString() }).eq("id", r.id);
    if (error) toast.error(error.message);
    else {
      toast.success("Marked as checked today.");
      load();
    }
  };

  const togglePublished = async (r: Row, value: boolean) => {
    if (value) {
      const problems = publishProblems(toForm(r));
      if (problems.length) {
        toast.error(`Can't publish yet: ${problems[0]}`);
        return;
      }
    }
    const { error } = await db.from("breach_catalog").update({ published: value }).eq("id", r.id);
    if (error) toast.error(error.message);
    else load();
  };

  const problems = form ? publishProblems(form) : [];

  return (
    <div>
      <PageHeader title="Breach Watch" subtitle="Officially reported breaches shown on the public site, and alerts for when a settlement opens">
        <Button size="sm" variant="outline" className="rounded-xl" onClick={load} disabled={loading}>
          <RefreshCw className={`mr-1 h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
        <Button size="sm" className="rounded-xl" onClick={() => setForm({ ...EMPTY })}>
          <Plus className="mr-1 h-3 w-3" /> Add breach
        </Button>
      </PageHeader>

      <div className="mb-6 grid gap-3 sm:grid-cols-4">
        {[
          ["Published", stats.published],
          ["Drafts", stats.drafts],
          ["Settlement open", stats.open],
          ["People waiting for a settlement", stats.waiting],
        ].map(([label, value]) => (
          <div key={label} className="glass-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className="mt-1 text-2xl font-bold">{value}</p>
          </div>
        ))}
      </div>

      <div className="relative mb-4 max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search by company" className="rounded-xl pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="watch">
        <TabsList>
          <TabsTrigger value="watch">Breach Watch ({watch.length})</TabsTrigger>
          <TabsTrigger value="checks">From breach checks ({fromChecks.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="watch">
          <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="p-3">Breach</th>
                  <th className="p-3">Status</th>
                  <th className="p-3">Reported</th>
                  <th className="p-3">Affected</th>
                  <th className="p-3">Waiting</th>
                  <th className="p-3">Last checked</th>
                  <th className="p-3">Public</th>
                  <th className="p-3" />
                </tr>
              </thead>
              <tbody>
                {shown(watch).map((r) => (
                  <tr key={r.id} className="border-b border-border/50 align-top">
                    <td className="p-3">
                      <p className="font-medium">{r.company}</p>
                      {r.settlement_id && (
                        <p className="mt-0.5 text-xs text-muted-foreground">Linked: {settlementName(r.settlement_id) ?? "settlement"}</p>
                      )}
                    </td>
                    <td className="p-3"><BreachStatusBadge status={r.status} /></td>
                    <td className="p-3 whitespace-nowrap">{formatDate(r.disclosed_on) ?? "—"}</td>
                    <td className="p-3 whitespace-nowrap">{formatCount(r.records_exposed) ?? "—"}</td>
                    <td className="p-3">{waiting[r.id] ?? 0}</td>
                    <td className="p-3 whitespace-nowrap">{formatDate(r.last_checked_at) ?? "Never"}</td>
                    <td className="p-3"><Switch checked={r.published} onCheckedChange={(v) => togglePublished(r, v)} aria-label="Published" /></td>
                    <td className="p-3">
                      <div className="flex justify-end gap-1">
                        <Button size="icon" variant="ghost" title="Mark checked today" onClick={() => markChecked(r)}>
                          <CalendarCheck className="h-4 w-4" />
                        </Button>
                        {r.published && (
                          <Button size="icon" variant="ghost" asChild title="View public page">
                            <Link to={breachPath(r)} target="_blank"><ExternalLink className="h-4 w-4" /></Link>
                          </Button>
                        )}
                        <Button size="icon" variant="ghost" title="Edit" onClick={() => setForm(toForm(r))}>
                          <Pencil className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && shown(watch).length === 0 && (
                  <tr><td colSpan={8} className="p-8 text-center text-muted-foreground">No Breach Watch entries yet. Load a batch from docs/breach-batches or add one.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>

        <TabsContent value="checks">
          <p className="mb-3 text-sm text-muted-foreground">
            Breaches found by signed-in users' Have I Been Pwned checks. Used to match people to settlements; never shown publicly.
          </p>
          <div className="glass-card overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr className="border-b border-border"><th className="p-3">Breach</th><th className="p-3">Year</th><th className="p-3">Accounts</th><th className="p-3">Data</th></tr>
              </thead>
              <tbody>
                {shown(fromChecks).map((r) => (
                  <tr key={r.id} className="border-b border-border/50">
                    <td className="p-3 font-medium">{r.name}</td>
                    <td className="p-3">{r.breach_year ?? "—"}</td>
                    <td className="p-3">{formatCount(r.records_exposed) ?? "—"}</td>
                    <td className="p-3 text-muted-foreground">{(r.data_types ?? []).slice(0, 4).join(", ")}</td>
                  </tr>
                ))}
                {!loading && shown(fromChecks).length === 0 && (
                  <tr><td colSpan={4} className="p-8 text-center text-muted-foreground">None yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!form} onOpenChange={(o) => !o && setForm(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto rounded-2xl">
          <DialogHeader>
            <DialogTitle>{form?.id ? "Edit breach" : "Add breach"}</DialogTitle>
          </DialogHeader>
          {form && (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div><Label>Company</Label><Input className="mt-1 rounded-xl" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} placeholder="e.g. Columbia University" /></div>
                <div>
                  <Label>Status</Label>
                  <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as BreachStatus })}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                    <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{STATUS_INFO[s].label}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
                <div><Label>Reported on</Label><Input type="date" className="mt-1 rounded-xl" value={form.disclosed_on} onChange={(e) => setForm({ ...form, disclosed_on: e.target.value })} /></div>
                <div><Label>People affected</Label><Input className="mt-1 rounded-xl" inputMode="numeric" value={form.records_exposed} onChange={(e) => setForm({ ...form, records_exposed: e.target.value })} placeholder="From the notice" /></div>
                <div><Label>Breach started</Label><Input type="date" className="mt-1 rounded-xl" value={form.incident_start} onChange={(e) => setForm({ ...form, incident_start: e.target.value })} /></div>
                <div><Label>Breach ended</Label><Input type="date" className="mt-1 rounded-xl" value={form.incident_end} onChange={(e) => setForm({ ...form, incident_end: e.target.value })} /></div>
              </div>
              <div><Label>Information exposed (comma separated)</Label><Input className="mt-1 rounded-xl" value={form.data_types} onChange={(e) => setForm({ ...form, data_types: e.target.value })} placeholder="names, Social Security numbers, medical information" /></div>
              <div><Label>What happened (2–4 plain sentences, your own words)</Label><Textarea className="mt-1 rounded-xl" rows={4} value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} /></div>
              <div><Label>Lawsuits (optional)</Label><Textarea className="mt-1 rounded-xl" rows={2} value={form.lawsuit_summary} onChange={(e) => setForm({ ...form, lawsuit_summary: e.target.value })} placeholder="e.g. Several class actions were filed in federal court in New York." /></div>
              <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
                <div><Label>Official notice link</Label><Input className="mt-1 rounded-xl" value={form.notice_url} onChange={(e) => setForm({ ...form, notice_url: e.target.value })} placeholder="https://" /></div>
                <div>
                  <Label>Notice from</Label>
                  <Select value={form.notice_source || undefined} onValueChange={(v) => setForm({ ...form, notice_source: v as NoticeSource })}>
                    <SelectTrigger className="mt-1 rounded-xl"><SelectValue placeholder="Choose" /></SelectTrigger>
                    <SelectContent>{SOURCES.map((s) => <SelectItem key={s} value={s}>{NOTICE_SOURCE_LABELS[s].replace(/^(the|a|an) /, "")}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
              <div>
                <Label>Linked settlement</Label>
                <Select value={form.settlement_id || "none"} onValueChange={(v) => setForm({ ...form, settlement_id: v === "none" ? "" : v })}>
                  <SelectTrigger className="mt-1 rounded-xl"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {settlements.map((s) => (
                      <SelectItem key={s.id} value={s.id}>{s.company}: {s.name}{s.claim_deadline ? ` (closes ${formatDate(s.claim_deadline)})` : ""}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="mt-1 text-xs text-muted-foreground">Linking an open settlement and setting the status to "Settlement open" emails everyone waiting on this breach in the next daily run.</p>
              </div>
              <div><Label>Internal notes (never shown)</Label><Textarea className="mt-1 rounded-xl" rows={2} value={form.notes_internal} onChange={(e) => setForm({ ...form, notes_internal: e.target.value })} /></div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <p className="text-sm font-medium">Show on the public site</p>
                  {problems.length > 0 && <p className="text-xs text-muted-foreground">Needed first: {problems.join(" ")}</p>}
                </div>
                <Switch checked={form.published} disabled={problems.length > 0 && !form.published} onCheckedChange={(v) => setForm({ ...form, published: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" className="rounded-xl" onClick={() => setForm(null)}>Cancel</Button>
            <Button className="rounded-xl" onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AdminBreachCatalog;
