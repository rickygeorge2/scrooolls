'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { useAuth } from '@/lib/useAuth';
import { enablePush, pushStatus } from '@/lib/pushClient';
import InstallSheet from './InstallSheet';
import { Back, BookmarkIcon, Chevron, SearchIcon } from './Icons';
import { savedStories, setBookmark } from '@/lib/bookmarks';
import { useActivity } from '@/lib/useActivity';
import { loadPartners } from '@/lib/partners';
import { PartnerLogo } from './PartnerHeader';

const HOURS = [5, 6, 7, 8, 9, 10];
const hourLabel = (h) => (h > 12 ? h - 12 : h) + ':00 ' + (h >= 12 ? 'PM' : 'AM');

// Discover: contributors, themes, genres and account settings.
// Shown as its own page, and as the panel you swipe to from the feed (embedded).
export default function DiscoverView({ onBack, onGenre, onOpenStory, embedded = false }) {
  const router = useRouter();
  const { loading, session, profile, refresh } = useAuth();
  const [tab, setTab] = useState('contributors');
  const [people, setPeople] = useState([]);
  const [themes, setThemes] = useState([]);
  const [genres, setGenres] = useState([]);
  const [follows, setFollows] = useState([]);
  const [picked, setPicked] = useState([]);
  const [push, setPush] = useState('default');
  const [sheet, setSheet] = useState(false);
  const [partners, setPartners] = useState({});
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [saved, setSaved] = useState(null);
  const searchTimer = useRef(null);

  // Search as you type (after a short pause)
  useEffect(() => {
    clearTimeout(searchTimer.current);
    if (q.trim().length < 2) { setResults(null); return; }
    searchTimer.current = setTimeout(async () => {
      const { data } = await supabase.rpc('search_stories', { p_q: q.trim(), p_limit: 30 });
      setResults(data || []);
    }, 300);
  }, [q]);

  const openStory = (s) => (onOpenStory ? onOpenStory(s) : router.push('/?story=' + s.id));
  const start = useRef(null);
  useActivity(embedded ? null : profile?.id); // the feed already counts time when Discover is inside it

  useEffect(() => { if (!loading && !session) router.replace('/'); }, [loading, session, router]);

  useEffect(() => {
    if (profile && tab === 'saved') savedStories(profile.id).then(setSaved);
  }, [profile, tab]);

  useEffect(() => {
    if (!profile) return;
    supabase.from('contributors').select('*').order('name').then(({ data }) => setPeople(data || []));
    supabase.from('themes').select('*').order('sort').then(({ data }) => setThemes(data || []));
    supabase.from('genres').select('*').order('sort').then(({ data }) => setGenres(data || []));
    supabase.from('follows').select('contributor_id').eq('user_id', profile.id).then(({ data }) => setFollows((data || []).map((r) => r.contributor_id)));
    supabase.from('user_themes').select('theme_id').eq('user_id', profile.id).then(({ data }) => setPicked((data || []).map((r) => r.theme_id)));
    setPush(pushStatus());
    loadPartners(true).then(setPartners);
  }, [profile]);

  async function toggleFollow(id) {
    if (follows.includes(id)) {
      setFollows(follows.filter((x) => x !== id));
      await supabase.from('follows').delete().eq('user_id', profile.id).eq('contributor_id', id);
    } else {
      setFollows([...follows, id]);
      await supabase.from('follows').insert({ user_id: profile.id, contributor_id: id });
    }
  }
  async function toggleTheme(id) {
    if (picked.includes(id)) {
      setPicked(picked.filter((x) => x !== id));
      await supabase.from('user_themes').delete().eq('user_id', profile.id).eq('theme_id', id);
    } else {
      setPicked([...picked, id]);
      await supabase.from('user_themes').insert({ user_id: profile.id, theme_id: id });
    }
  }
  async function setHour(h) {
    await supabase.from('profiles').update({ first_hour: h }).eq('id', profile.id);
    refresh();
  }
  async function turnOn() {
    const r = await enablePush(profile.id).catch(() => 'error');
    if (r === 'install-first') setSheet(true);
    setPush(pushStatus());
  }
  async function logout() {
    await supabase.auth.signOut();
    window.location.replace('/');
  }

  const back = () => (onBack ? onBack() : router.push('/'));
  // On its own page, swiping right goes back to the feed. Inside the feed, the feed handles the swipe.
  function onPointerDown(e) { if (!embedded) start.current = { x: e.clientX, y: e.clientY }; }
  function onPointerUp(e) {
    if (!start.current) return;
    const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
    start.current = null;
    if (dx > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) back();
  }

  if (!profile) return <main className="screen" style={{ justifyContent: 'center', alignItems: 'center' }}><p className="muted">Loading…</p></main>;
  const staff = ['admin', 'contributor', 'partner'].includes(profile.role);

  return (
    <main className="screen" onPointerDown={onPointerDown} onPointerUp={onPointerUp} style={{ gap: 16 }}>
      <div className="row">
        <button onClick={back} className="btn ghost" style={{ padding: '0 6px', color: 'var(--ink)', fontWeight: 600 }}><Back /> Feed</button>
        <h1 style={{ fontSize: 22 }}>Discover</h1>
      </div>
      <label className="row" style={{ gap: 10, height: 50, padding: '0 18px', borderRadius: 999, background: '#fff', border: '1.5px solid #D6D3CA' }}>
        <SearchIcon />
        <span className="sr-only">Search stories</span>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search stories, verses, people"
          style={{ border: 0, outline: 'none', background: 'transparent', flex: 1, fontSize: 16, height: 46, padding: 0 }} />
      </label>

      {results !== null ? (
        <div className="stack" style={{ gap: 10 }}>
          <div className="small muted">{results.length ? `${results.length} result${results.length === 1 ? '' : 's'} for “${q.trim()}”` : `Nothing found for “${q.trim()}”`}</div>
          {results.map((s) => <StoryRow key={s.id} s={s} onOpen={() => openStory(s)} />)}
        </div>
      ) : (<>
      <div className="seg">
        {[['contributors', 'People'], ['themes', 'Themes'], ['genres', 'Genres'], ['saved', 'Saved'], ['me', 'Me']].map(([id, l]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)} style={{ fontSize: 13, padding: 0 }}>{l}</button>
        ))}
      </div>

      {tab === 'saved' && (
        <div className="stack" style={{ gap: 10 }}>
          {saved === null && <p className="muted">Loading…</p>}
          {saved && saved.length === 0 && (
            <div className="card" style={{ textAlign: 'center', padding: 24 }}>
              <BookmarkIcon size={28} />
              <p style={{ marginTop: 8, fontWeight: 700 }}>Nothing saved yet</p>
              <p className="small muted" style={{ marginTop: 4 }}>Tap the bookmark on a story, or double-tap the story, to save it here.</p>
            </div>
          )}
          {saved && saved.map((s) => (
            <StoryRow key={s.id} s={s} onOpen={() => openStory(s)}
              onRemove={async () => { setSaved(saved.filter((x) => x.id !== s.id)); await setBookmark(profile.id, s.id, false); }} />
          ))}
        </div>
      )}

      {tab === 'contributors' && (
        <div className="stack" style={{ gap: 10 }}>
          {people.length === 0 && <p className="muted">Contributors will appear here once they’re approved.</p>}
          {[...people].sort((a, b) => (partners[b.id] ? 1 : 0) - (partners[a.id] ? 1 : 0)).map((p) => {
            const on = follows.includes(p.id);
            const pt = partners[p.id];
            return (
              <div key={p.id} className="card row" style={{ gap: 12 }}>
                {pt ? (
                  <Link href={'/p/' + pt.slug} className="row grow" style={{ gap: 12, minWidth: 0, textDecoration: 'none' }}>
                    <PartnerLogo partner={pt} size={46} />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{pt.name} <span className="pill" style={{ background: 'var(--accent)', fontSize: 10, padding: '2px 8px', marginLeft: 4 }}>Partner</span></div>
                      {pt.bio && <div className="small muted">{pt.bio}</div>}
                    </div>
                  </Link>
                ) : (
                  <>
                    <div className="avatar">{(p.name || '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()}</div>
                    <div className="grow" style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 700 }}>{p.name}</div>
                      {p.bio && <div className="small muted">{p.bio}</div>}
                    </div>
                  </>
                )}
                <button className={'btn small' + (on ? '' : ' outline')} style={{ borderRadius: 999, minWidth: 92 }} onClick={() => toggleFollow(p.id)}>{on ? 'Following' : 'Follow'}</button>
              </div>
            );
          })}
          {!staff && (
            <Link href="/apply" className="card" style={{ background: 'var(--ink)', color: '#fff', textDecoration: 'none', marginTop: 8 }}>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Become a contributor</div>
              <div className="small" style={{ color: '#C9CCD6', marginTop: 4 }}>Write a series on hope, joy or anything in Scripture, on your own or as an organization partner with your own branded page. Apply and an admin will review it.</div>
            </Link>
          )}
        </div>
      )}

      {tab === 'themes' && (
        <div className="chip-grid">
          {themes.map((t) => {
            const on = picked.includes(t.id);
            return (
              <button key={t.id} className={'chip' + (on ? ' on' : '')} aria-pressed={on} style={{ background: on ? t.color : '#fff' }} onClick={() => toggleTheme(t.id)}>
                {t.name}<div className="small" style={{ fontWeight: 400, marginTop: 4 }}>{on ? 'Interested ✓' : 'Tap if interested'}</div>
              </button>
            );
          })}
        </div>
      )}

      {tab === 'genres' && (
        <div className="stack" style={{ gap: 10 }}>
          {genres.map((g) => (
            <Link key={g.id} href={`/?genre=${g.id}&name=${encodeURIComponent(g.name)}`} className="card row between" style={{ textDecoration: 'none' }}
              onClick={(e) => { if (onGenre) { e.preventDefault(); onGenre(g); } }}>
              <span>
                <div style={{ fontWeight: 700 }}>{g.name}</div>
                {g.description && <div className="small muted">{g.description}</div>}
              </span>
              <Chevron />
            </Link>
          ))}
        </div>
      )}

      {tab === 'me' && (
        <div className="stack" style={{ gap: 14 }}>
          <div className="card">
            <div style={{ fontWeight: 700 }}>{profile.name || 'Your account'}</div>
            <div className="small muted">{profile.email}</div>
          </div>
          <div className="card stack" style={{ gap: 10 }}>
            <div style={{ fontWeight: 700 }}>Notifications</div>
            {push === 'granted' ? <p className="small muted">On for this device. You’ll be notified for every new story.</p>
              : push === 'denied' ? <p className="small muted">Blocked. Turn them on in your phone’s settings for Scrooolls.</p>
              : <button className="btn small" onClick={turnOn}>Turn on notifications</button>}
            <div className="small" style={{ fontWeight: 600, marginTop: 4 }}>Morning notification</div>
            <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
              {HOURS.map((h) => (
                <button key={h} className={'btn small' + (profile.first_hour === h ? ' yellow' : ' outline')} onClick={() => setHour(h)}>{hourLabel(h)}</button>
              ))}
            </div>
          </div>
          {staff && <Link className="btn outline" href="/dashboard">Open the dashboard</Link>}
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      )}
      </>)}
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
    </main>
  );
}

// A compact story row for search results and saved stories
function StoryRow({ s, onOpen, onRemove }) {
  return (
    <div className="card row" style={{ gap: 12, alignItems: 'flex-start', padding: 12 }}>
      <button onClick={onOpen} className="row grow" style={{ gap: 12, alignItems: 'flex-start', border: 0, background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', minWidth: 0 }}>
        {s.image_url ? <img src={s.image_url} alt="" style={{ width: 64, height: 64, borderRadius: 14, objectFit: 'cover', flexShrink: 0 }} />
          : <div style={{ width: 64, height: 64, borderRadius: 14, background: '#FFD666', flexShrink: 0 }} />}
        <span style={{ minWidth: 0 }}>
          <span style={{ display: 'block', fontWeight: 700, fontSize: 15 }}>{s.title}</span>
          <span className="small muted" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', marginTop: 2 }}>{s.verse_ref ? s.verse_ref + ' · ' : ''}{s.summary}</span>
        </span>
      </button>
      {onRemove && <button className="icon-btn" onClick={onRemove} aria-label={'Remove ' + s.title + ' from saved'}><BookmarkIcon filled /></button>}
    </div>
  );
}
