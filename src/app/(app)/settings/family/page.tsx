'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Check, Trash2, Repeat, Lock, ChevronLeft, Mail } from 'lucide-react';
import { PageHeader } from '@/components/ui/page-header';
import { Switch } from '@/components/ui/switch';
import { useFamily } from '@/hooks/use-family';
import {
  ROLE_META, FAMILY_MODULES, LEVELS, CAP_KEYS,
  roleDefaults, addMember, updateMember, removeMember, setActive, isCustom, inviteMailto,
  type Member, type RoleId, type Level, type CapKey,
} from '@/lib/family';

type Draft = { id: string | null; name: string; role: RoleId; emoji: string; email: string; perms: Member['perms']; caps: Member['caps'] };
const CAP_LABEL: Record<CapKey, string> = { money: 'See money amounts', settings: 'Change settings & reminders', family: 'Manage family members' };

export default function FamilyPage() {
  const router = useRouter();
  const { members, active } = useFamily();
  const [draft, setDraft] = useState<Draft | null>(null);

  // On-device profiles are not hard security, but only a manager profile manages the family.
  if (active && !active.caps.family) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <PageHeader title="Family" subtitle="குடும்பம்" backHref="/settings" />
        <main className="mx-auto max-w-md p-6 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-tint text-tint-foreground"><Lock className="h-7 w-7" aria-hidden /></div>
          <h2 className="text-lg font-semibold">Only the family head can manage members</h2>
          <p className="mt-1 text-sm text-muted-foreground">Ask whoever set up the family (👑 Manager) to change this.</p>
        </main>
      </div>
    );
  }

  const switchProfile = () => {
    try { sessionStorage.removeItem('veedu-picked'); } catch { /* ignore */ }
    if (members.length > 1) window.location.reload();
    else router.push('/apps');
  };

  const newMember = () => setDraft({ id: null, name: '', role: 'adult', emoji: ROLE_META.adult.emoji, email: '', ...roleDefaults('adult') });
  const edit = (m: Member) => setDraft({ id: m.id, name: m.name, role: m.role, emoji: m.emoji, email: m.email ?? '', perms: { ...m.perms }, caps: { ...m.caps } });

  if (draft) return <Editor draft={draft} setDraft={setDraft} onClose={() => setDraft(null)} canDelete={draft.id !== null && draft.id !== 'owner'} />;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageHeader title="Family" subtitle="குடும்ப உறுப்பினர்கள்" backHref="/settings" />
      <main className="mx-auto max-w-md space-y-4 p-4 pb-24">
        <ul className="space-y-2">
          {members.map((m) => (
            <li key={m.id}>
              <button type="button" onClick={() => edit(m)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-3 text-left active:opacity-80">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-tint text-xl">{m.emoji}</span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 font-semibold">
                    {m.name}
                    {m.id === active?.id && <span className="rounded-full bg-tint px-2 py-0.5 text-xs font-bold text-tint-foreground">You</span>}
                    {isCustom(m) && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-primary-foreground">Custom</span>}
                  </span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {m.email ? m.email : `${ROLE_META[m.role].label}${isCustom(m) ? ' · edited access' : ''}`}
                  </span>
                </span>
                <span className="shrink-0 text-muted-foreground">›</span>
              </button>
            </li>
          ))}
        </ul>

        <button type="button" onClick={newMember} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground">
          <Plus className="h-5 w-5" aria-hidden /> Add member · ஆள் சேர்
        </button>

        {members.length > 1 && (
          <button type="button" onClick={switchProfile} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full border border-border text-base font-semibold">
            <Repeat className="h-5 w-5" aria-hidden /> Switch profile · யார் பயன்படுத்துகிறீர்
          </button>
        )}

        <p className="px-1 text-center text-xs text-muted-foreground">
          A role is a starting point — open anyone to fine-tune what they can do, per app. Profiles work on this device.
        </p>
      </main>
    </div>
  );
}

function Editor({ draft, setDraft, onClose, canDelete }: { draft: Draft; setDraft: (d: Draft) => void; onClose: () => void; canDelete: boolean }) {
  const isOwner = draft.id === 'owner';
  const pickRole = (role: RoleId) => setDraft({ ...draft, role, emoji: ROLE_META[role].emoji, ...roleDefaults(role) });
  const setPerm = (id: (typeof FAMILY_MODULES)[number]['id'], lv: Level) => setDraft({ ...draft, perms: { ...draft.perms, [id]: lv } });
  const toggleCap = (k: CapKey) => setDraft({ ...draft, caps: { ...draft.caps, [k]: !draft.caps[k] } });

  const email = draft.email.trim();
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  const save = () => {
    const name = draft.name.trim() || ROLE_META[draft.role].label;
    const fields = { name, role: draft.role, emoji: draft.emoji, email: emailOk ? email : undefined, perms: draft.perms, caps: draft.caps };
    if (draft.id) updateMember(draft.id, fields);
    else { const id = addMember(fields); setActive(id); }
    onClose();
  };
  const del = () => { if (draft.id) removeMember(draft.id); onClose(); };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 flex items-center gap-1 border-b border-border bg-background px-2 py-2.5">
        <button type="button" onClick={onClose} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-full active:bg-secondary">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold leading-tight">{draft.id ? 'Edit member' : 'Add member'}</h1>
          <p className="truncate text-xs text-muted-foreground">{draft.name || 'புதிய ஆள்'}</p>
        </div>
      </header>
      <main className="mx-auto max-w-md space-y-5 p-4 pb-28">
        <div className="space-y-2">
          <label htmlFor="mname" className="text-sm font-medium text-muted-foreground">Name · பெயர்</label>
          <input id="mname" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g., Mani"
            className="h-14 w-full rounded-2xl border border-transparent bg-card px-4 text-lg" />
        </div>

        {/* Adding a member and inviting them is one thing: give an email to send the join invite. */}
        <div className="space-y-2">
          <label htmlFor="memail" className="text-sm font-medium text-muted-foreground">Email — to invite them · அழைப்பு <span className="font-normal">(optional)</span></label>
          <input id="memail" type="email" inputMode="email" autoComplete="off" value={draft.email}
            onChange={(e) => setDraft({ ...draft, email: e.target.value })} placeholder="name@gmail.com"
            className="h-14 w-full rounded-2xl border border-transparent bg-card px-4 text-lg" />
          {emailOk ? (
            <a href={inviteMailto({ name: draft.name.trim(), email })}
              className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-tint text-base font-semibold text-tint-foreground">
              <Mail className="h-5 w-5" aria-hidden /> Send invite email
            </a>
          ) : (
            <p className="px-1 text-xs text-muted-foreground">On a shared tablet most people need no email. Add one for someone who will use their own phone, then send the invite.</p>
          )}
        </div>

        {!isOwner && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">Role — a starting point</p>
            {(Object.keys(ROLE_META) as RoleId[]).map((k) => (
              <button key={k} type="button" onClick={() => pickRole(k)}
                className={`flex w-full items-start gap-3 rounded-2xl p-3 text-left ${draft.role === k ? 'bg-tint ring-2 ring-primary' : 'bg-card'}`}>
                <span className="text-2xl leading-none">{ROLE_META[k].emoji}</span>
                <span><span className="block font-semibold">{ROLE_META[k].label}</span><span className="block text-sm text-muted-foreground">{ROLE_META[k].desc}</span></span>
              </button>
            ))}
          </div>
        )}

        <div className="space-y-3 rounded-2xl bg-card p-4">
          <p className="text-sm font-semibold">What {draft.name.trim() || 'they'} can do — per app</p>
          <p className="-mt-2 text-xs text-muted-foreground">Overrides the role. Works for anyone, even an Adult.</p>
          {FAMILY_MODULES.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <span className="min-w-[96px] text-sm font-medium">{a.emoji} {a.name}</span>
              <div className="grid flex-1 grid-cols-4 gap-1 rounded-xl bg-background p-1">
                {LEVELS.map((l, li) => (
                  <button key={l} type="button" onClick={() => setPerm(a.id, li as Level)}
                    className={`rounded-lg py-2 text-[11px] font-bold ${draft.perms[a.id] === li ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}>{l}</button>
                ))}
              </div>
            </div>
          ))}
          <div className="pt-1">
            {CAP_KEYS.map((k) => (
              <div key={k} className="flex items-center justify-between border-t border-border py-3 first:border-t-0">
                <span className="text-sm font-medium">{CAP_LABEL[k]}</span>
                <Switch checked={draft.caps[k]} onCheckedChange={() => toggleCap(k)} aria-label={CAP_LABEL[k]} disabled={isOwner && k === 'family'} />
              </div>
            ))}
          </div>
        </div>

        <button type="button" onClick={save} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-base font-semibold text-primary-foreground">
          <Check className="h-5 w-5" aria-hidden /> {draft.id ? 'Save' : 'Add to the family'}
        </button>
        {canDelete && (
          <button type="button" onClick={del} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full text-base font-semibold text-destructive">
            <Trash2 className="h-5 w-5" aria-hidden /> Remove from family
          </button>
        )}
      </main>
    </div>
  );
}
