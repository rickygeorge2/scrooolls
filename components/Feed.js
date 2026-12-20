'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabaseClient';
import { daysAgoOf } from '@/lib/dates';
import { contrast } from '@/lib/partners';
import { enablePush, isIOS, isStandalone, pushStatus } from '@/lib/pushClient';
import InstallSheet from './InstallSheet';
import DiscoverView from './DiscoverView';
import VerseSheet from './VerseSheet';
import { PartnerLogo } from './PartnerHeader';
import { loadPartners, myFollows, setFollow } from '@/lib/partners';
import { useActivity } from '@/lib/useActivity';
import { Bell, BookmarkIcon, Down, ShareIcon, Up, Wordmark } from './Icons';
import { myBookmarks, setBookmark } from '@/lib/bookmarks';
import { shareStory } from '@/lib/shareCard';
import { tap } from '@/lib/haptics';

// Dark or white text, whichever reads better on a genre colour
const tagInk = (c) => (c && contrast(c, '#FFFFFF') >= 4.5 ? '#FFFFFF' : '#15171C');

export default function Feed({ profile }) {
  const router = useRouter();
  const [themes, setThemes] = useState({});
  const [genres, setGenres] = useState({});
  const [mode, setMode] = useState({ kind: 'all' }); // or { kind: 'genre', id, name }
  const [queue, setQueue] = useState([]);
  const [idx, setIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null); // 'enable' | 'install'
  const [sheet, setSheet] = useState(false);
  const [verseStory, setVerseStory] = useState(null);
  const [partners, setPartners] = useState({});
  const [follows, setFollows] = useState(new Set());
  const read = useRef(new Set());
  const feed = useRef({ cursor: null, archiveDone: false, busy: false, n: 0 });
  const start = useRef(null);
  const lastWheel = useRef(0);
  const [panel, setPanel] = useState(false);       // Discover panel open?
  const [panelMounted, setPanelMounted] = useState(false);
  const [drag, setDrag] = useState(null);           // finger position while dragging sideways (px)
  const [dragY, setDragY] = useState(null);         // finger position while dragging up/down (px)
  const [saved, setSaved] = useState(new Set());
  const [pop, setPop] = useState(null);             // brief "Saved" pop after a double-tap
  const [toast, setToast] = useState('');
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const upd = () => setOffline(!navigator.onLine);
    upd(); window.addEventListener('online', upd); window.addEventListener('offline', upd);
    return () => { window.removeEventListener('online', upd); window.removeEventListener('offline', upd); };
  }, []);
  const lastTap = useRef(0);
  useEffect(() => { myBookmarks(profile.id).then(setSaved); }, [profile.id]);

  const flash = (m) => { setToast(m); setTimeout(() => setToast(''), 2200); };
  async function toggleSave(story, forceOn = false) {
    const on = forceOn ? true : !saved.has(story.id);
    if (on === saved.has(story.id)) return;
    const n = new Set(saved); if (on) n.add(story.id); else n.delete(story.id);
    setSaved(n); tap(on ? 12 : 6);
    await setBookmark(profile.id, story.id, on);
  }
  async function share(story) {
    tap();
    flash('Preparing image…');
    const r = await shareStory(story, { themeColor: themes[story.theme_id]?.color, genre: genres[story.genre_id] });
    setToast('');
    if (r === 'downloaded') flash('Image saved and link copied');
  }
  // Open a particular story (from search or saved) right after the current one
  const showStory = useCallback((story) => {
    setQueue((q) => [...q.slice(0, idx + 1), { ...story, _key: story.id + '-open-' + Date.now() }, ...q.slice(idx + 1)]);
    setIdx((i) => i + 1);
  }, [idx]);

  // Load the next few pictures early so cards never appear blank
  useEffect(() => {
    queue.slice(idx + 1, idx + 4).forEach((s) => { if (s.image_url) { const im = new Image(); im.src = s.image_url; } });
  }, [idx, queue]);

  // Discover slides in from the right. The phone's back button closes it too.
  const openPanel = useCallback(() => {
    setPanelMounted(true); setPanel(true);
    if (!window.history.state?.discover) window.history.pushState({ ...(window.history.state || {}), discover: true }, '');
  }, []);
  const closePanel = useCallback(() => {
    if (window.history.state?.discover) window.history.back(); else setPanel(false);
  }, []);
  useEffect(() => {
    const onPop = () => setPanel(!!window.history.state?.discover);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useActivity(profile.id);

  // Partner pages and who this reader follows
  useEffect(() => {
    loadPartners().then(setPartners);
    myFollows(profile.id).then(setFollows);
  }, [profile.id]);

  async function toggleFollow(partnerId) {
    const on = !follows.has(partnerId);
    const nextSet = new Set(follows); if (on) nextSet.add(partnerId); else nextSet.delete(partnerId);
    setFollows(nextSet); tap(10);
    await setFollow(profile.id, partnerId, on);
  }

  // Theme colours and genre names/colours, plus the notifications banner
  useEffect(() => {
    Promise.all([supabase.from('themes').select('*'), supabase.from('genres').select('*')]).then(([t, g]) => {
      setThemes(Object.fromEntries((t.data || []).map((x) => [x.id, x])));
      setGenres(Object.fromEntries((g.data || []).map((x) => [x.id, x])));
    });
    const status = pushStatus();
    if (status === 'default') setBanner('enable');
    else if (status === 'unsupported' && isIOS() && !isStandalone()) setBanner('install');
  }, []);

  // Read ?genre= from the address (opened from Discover → Genres)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('genre')) setMode({ kind: 'genre', id: Number(q.get('genre')), name: q.get('name') || 'Genre' });
  }, []);

  const PAGE = 20;
  // Each entry gets its own key, because the shuffle can bring a story back more than once.
  const tag = (list) => list.map((s) => ({ ...s, _key: s.id + '-' + feed.current.n++ }));

  const rememberReads = useCallback(async (list) => {
    if (!list.length) return;
    const { data } = await supabase.from('reads').select('story_id').eq('user_id', profile.id).in('story_id', list.map((s) => s.id));
    (data || []).forEach((r) => read.current.add(r.story_id));
  }, [profile.id]);

  // Newest stories first; once the oldest is reached, keep going with shuffled stories forever.
  const fetchMore = useCallback(async (current) => {
    const f = feed.current;
    if (f.busy) return [];
    f.busy = true;
    try {
      const genre = mode.kind === 'genre' ? mode.id : null;
      if (!f.archiveDone) {
        let q = supabase.from('stories').select('*').eq('status', 'published').order('published_at', { ascending: false }).limit(PAGE);
        if (genre) q = q.eq('genre_id', genre);
        if (f.cursor) q = q.lt('published_at', f.cursor);
        const { data } = await q;
        const list = data || [];
        if (list.length) f.cursor = list[list.length - 1].published_at;
        if (list.length < PAGE) f.archiveDone = true;
        if (list.length) { await rememberReads(list); return tag(list); }
      }
      // Shuffle: random stories, avoiding the ones just shown
      const recent = current.slice(-PAGE).map((s) => s.id);
      let { data, error } = await supabase.rpc('random_stories_for_me', { p_limit: PAGE, p_genre: genre, p_exclude: recent });
      if (error) ({ data } = await supabase.rpc('random_stories', { p_limit: PAGE, p_genre: genre, p_exclude: recent }));
      return tag(data || []).map((s) => ({ ...s, _shuffle: true }));
    } finally {
      f.busy = false;
    }
  }, [mode, rememberReads]);

  // Start: the latest story (or the one a notification points to), then everything after it
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      feed.current = { cursor: null, archiveDone: false, busy: false, n: 0 };
      let first = await fetchMore([]);
      const wanted = new URLSearchParams(window.location.search).get('story');
      if (wanted) {
        const found = first.find((x) => x.id === wanted);
        if (found) first = [found, ...first.filter((x) => x !== found)];
        else {
          const { data: s } = await supabase.from('stories').select('*').eq('id', wanted).maybeSingle();
          if (s) first = [...tag([s]), ...first];
        }
        window.history.replaceState(null, '', mode.kind === 'genre' ? window.location.pathname + window.location.search.replace(/[?&]story=[^&]*/, '') : '/');
      }
      if (cancelled) return;
      setQueue(first); setIdx(0); setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [fetchMore, mode]);

  // Top up the feed before the reader gets near the end
  useEffect(() => {
    if (loading || idx < queue.length - 4) return;
    fetchMore(queue).then((more) => { if (more.length) setQueue((q) => [...q, ...more]); });
  }, [idx, queue, loading, fetchMore]);

  const markRead = useCallback((story) => {
    if (!story || read.current.has(story.id)) return;
    read.current.add(story.id);
    supabase.from('reads').upsert({ user_id: profile.id, story_id: story.id }, { onConflict: 'user_id,story_id', ignoreDuplicates: true }).then(() => {});
  }, [profile.id]);

  const openedLink = useCallback((story) => {
    markRead(story);
    supabase.from('reads').upsert({ user_id: profile.id, story_id: story.id, opened_link: true }, { onConflict: 'user_id,story_id' }).then(() => {});
  }, [profile.id, markRead]);

  const next = useCallback(() => {
    setIdx((i) => { markRead(queue[i]); const n = Math.min(i + 1, Math.max(queue.length - 1, 0)); if (n !== i) tap(6); return n; });
  }, [queue, markRead]);
  const prev = useCallback(() => setIdx((i) => { if (i > 0) tap(6); return Math.max(i - 1, 0); }), []);

  // One gesture handler for both panes: vertical swipes move between stories,
  // sideways drags follow the finger and open (swipe left) or close (swipe right) Discover.
  function onPointerDown(e) {
    start.current = { x: e.clientX, y: e.clientY, axis: null, pane: e.currentTarget.dataset.pane };
  }
  function onPointerMove(e) {
    const s = start.current;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (!s.axis && (Math.abs(dx) > 10 || Math.abs(dy) > 10)) s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (s.axis === 'y' && s.pane === 'feed') {
      // the card follows your finger; resist at the very first story
      setDragY(idx === 0 && dy > 0 ? dy * 0.3 : dy);
      return;
    }
    if (s.axis !== 'x') return;
    if (s.pane === 'feed') setDrag(Math.min(0, dx));
    else setDrag(Math.max(0, dx));
  }
  function onPointerUp(e) {
    const s = start.current;
    start.current = null;
    if (!s) return;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    const width = e.currentTarget.offsetWidth || 375;
    if (s.axis === 'x') {
      setDrag(null);
      if (s.pane === 'feed' && dx < -Math.min(90, width * 0.25)) openPanel();
      if (s.pane === 'discover' && dx > Math.min(90, width * 0.25)) closePanel();
      return;
    }
    if (s.pane !== 'feed') return;
    setDragY(null);
    if (s.axis === 'y') {
      if (dy < -60) next();
      else if (dy > 60) prev();
      return;
    }
    // A tap: two quick taps save the story
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && !e.target.closest('a,button')) {
      const now = Date.now();
      if (now - lastTap.current < 320 && queue[idx]) {
        toggleSave(queue[idx], true);
        setPop(Date.now()); setTimeout(() => setPop(null), 700);
        lastTap.current = 0;
      } else lastTap.current = now;
    }
  }
  function onPointerCancel() { start.current = null; setDrag(null); setDragY(null); }
  function onWheel(e) {
    const now = Date.now();
    if (now - lastWheel.current < 650 || Math.abs(e.deltaY) < 12) return;
    lastWheel.current = now;
    if (e.deltaY > 0) next(); else prev();
  }

  async function turnOn() {
    try {
      const r = await enablePush(profile.id);
      if (r === 'install-first') { setSheet(true); return; }
      setBanner(null);
    } catch { setBanner(null); }
  }

  const counter = loading ? '' : (mode.kind === 'genre' ? mode.name + ' · ' : '') + (queue[idx]?._shuffle ? 'Shuffle' : 'Latest');

  return (
    <div className="feed">
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', background: '#fff',
        transform: `translateX(calc(${panel ? '-100%' : '0%'} + ${drag || 0}px))`, transition: drag !== null ? 'none' : 'transform 340ms cubic-bezier(.2,.8,.2,1)' }}>
      <header className="feed-head">
        <Wordmark height={22} />
        <div className="row" style={{ gap: 6 }}>
          <span className="small muted" style={{ fontWeight: 600 }}>{counter}</span>
          {mode.kind === 'genre' && (
            <button className="btn small outline" style={{ height: 36 }} onClick={() => { window.history.replaceState(window.history.state, '', '/'); setMode({ kind: 'all' }); }} aria-label="Show all stories">All</button>
          )}
          <button className="btn outline small" style={{ height: 36 }} onClick={openPanel}>Discover</button>
        </div>
      </header>

      {offline && (
        <div className="small" style={{ padding: '8px 14px', background: '#ECE9E1', textAlign: 'center', fontWeight: 600 }}>You’re offline. Showing stories saved on this phone.</div>
      )}
      {banner && (
        <div className="row between" style={{ padding: '10px 14px', background: '#FFF6DA', fontSize: 14, gap: 12 }}>
          <span className="row" style={{ gap: 8 }}><Bell c="#15171C" />{banner === 'enable' ? 'Get notified about new stories' : 'Add Scrooolls to your home screen to get notifications'}</span>
          <button className="btn small" onClick={banner === 'enable' ? turnOn : () => setSheet(true)}>{banner === 'enable' ? 'Turn on' : 'How'}</button>
        </div>
      )}

      <div className="feed-body" data-pane="feed" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} onWheel={onWheel}>
        {loading ? (
          <div className="story" aria-label="Loading stories" role="status">
            <div className="story-img skeleton" />
            <div className="story-text">
              <div className="skeleton" style={{ height: 26, width: '85%', borderRadius: 8 }} />
              <div className="skeleton" style={{ height: 26, width: '60%', borderRadius: 8 }} />
              <div className="skeleton" style={{ height: 14, width: '100%', borderRadius: 6, marginTop: 10 }} />
              <div className="skeleton" style={{ height: 14, width: '95%', borderRadius: 6 }} />
              <div className="skeleton" style={{ height: 14, width: '70%', borderRadius: 6 }} />
            </div>
          </div>
        ) : (
          <>
            {queue.length === 0 && (
              <div className="screen" style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}><p className="muted">No stories yet. Check back soon.</p></div>
            )}
            {queue.map((s, i) => {
              if (Math.abs(i - idx) > 2) return null; // only keep nearby stories on screen
              const theme = themes[s.theme_id];
              const genre = genres[s.genre_id];
              const isToday = daysAgoOf(s.published_at) === 0;
              return (
                <article key={s._key} className="story" aria-hidden={i !== idx}
                  style={{ transform: `translateY(calc(${(i - idx) * 100}% + ${dragY || 0}px))`, transition: dragY !== null ? 'none' : undefined }}>
                  <div className="story-img" style={{ background: theme?.color || '#FFD666' }}>
                    {s.image_url ? <img src={s.image_url} alt="" draggable="false" /> : (
                      <>
                        <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: 1.2, textTransform: 'uppercase', color: '#2A2D36' }}>{theme?.name || 'Scrooolls'}</div>
                        <div style={{ fontFamily: 'var(--display)', fontWeight: 700, fontSize: 34, lineHeight: 1.05 }}>{genre?.name || ''}</div>
                      </>
                    )}
                    {read.current.has(s.id) ? <span className="story-day" style={{ background: '#fff', color: 'var(--ink)' }}>Read ✓</span>
                      : isToday && <span className="story-day">New today</span>}
                    <div className="story-actions">
                      <button onClick={() => toggleSave(s)} aria-pressed={saved.has(s.id)} aria-label={saved.has(s.id) ? 'Remove from saved' : 'Save story'} tabIndex={i === idx ? 0 : -1}>
                        <BookmarkIcon filled={saved.has(s.id)} />
                      </button>
                      <button onClick={() => share(s)} aria-label="Share story" tabIndex={i === idx ? 0 : -1}><ShareIcon /></button>
                    </div>
                    {genre && <span className="story-tag" style={{ background: genre.color || 'var(--ink)', color: tagInk(genre.color) }}>{genre.name}</span>}
                  </div>
                  <div className="story-text">
                    <h2>{s.title}</h2>
                    <p>{s.summary}</p>
                    {partners[s.author_id] ? (() => {
                      const pt = partners[s.author_id];
                      const on = follows.has(pt.profile_id);
                      return (
                        <div className="row" style={{ gap: 10, padding: '6px 6px 6px 6px', borderRadius: 999, background: pt.bg_color, color: pt.text_color, marginTop: 2 }}>
                          <Link href={'/p/' + pt.slug} className="row grow" style={{ gap: 10, minWidth: 0, color: pt.text_color, textDecoration: 'none' }} tabIndex={i === idx ? 0 : -1}>
                            <PartnerLogo partner={pt} size={34} />
                            <span style={{ minWidth: 0 }}>
                              <span style={{ display: 'block', fontWeight: 700, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{pt.name}</span>
                              <span style={{ display: 'block', fontSize: 11, opacity: 0.8 }}>{theme ? theme.name + ' · ' : ''}View profile</span>
                            </span>
                          </Link>
                          <button onClick={() => toggleFollow(pt.profile_id)} aria-pressed={on} tabIndex={i === idx ? 0 : -1}
                            style={{ height: 34, padding: '0 14px', borderRadius: 999, fontWeight: 700, fontSize: 13, cursor: 'pointer', flexShrink: 0,
                              background: on ? 'transparent' : pt.text_color, color: on ? pt.text_color : pt.bg_color, border: `1.5px solid ${pt.text_color}` }}>
                            {on ? 'Following' : 'Follow'}
                          </button>
                        </div>
                      );
                    })() : (
                      <div className="small" style={{ color: 'var(--soft)', fontSize: 12 }}>
                        {theme ? theme.name + ' · ' : ''}by {s.by_team ? 'Scrooolls' : (s.author_name || 'Scrooolls')}
                      </div>
                    )}
                  </div>
                  {s.verse_text ? (
                    <button className="read-more" style={{ border: 0, cursor: 'pointer', font: 'inherit' }} tabIndex={i === idx ? 0 : -1}
                      onClick={() => { markRead(s); setVerseStory(s); }}>
                      <span className="label">Tap to read {s.verse_ref}</span>
                    </button>
                  ) : s.link ? (
                    <a className="read-more" href={s.link} target="_blank" rel="noopener noreferrer" onClick={() => openedLink(s)} tabIndex={i === idx ? 0 : -1}>
                      <span className="label">Tap to read more</span>
                    </a>
                  ) : null}
                </article>
              );
            })}
            {pop && <div className="save-pop" key={pop} aria-hidden="true"><BookmarkIcon filled c="#FFCA05" size={96} /></div>}
            <div className="nav-arrows">
              <button onClick={prev} aria-label="Previous story"><Up /></button>
              <button onClick={next} aria-label="Next story"><Down /></button>
            </div>
          </>
        )}
      </div>
      </div>
      {panelMounted && (
        <div data-pane="discover" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
          aria-hidden={!panel}
          style={{ position: 'absolute', inset: 0, overflowY: 'auto', background: 'var(--ground)', touchAction: 'pan-y', overscrollBehavior: 'contain',
            transform: `translateX(calc(${panel ? '0%' : '100%'} + ${drag || 0}px))`, transition: drag !== null ? 'none' : 'transform 340ms cubic-bezier(.2,.8,.2,1)',
            boxShadow: '-8px 0 24px rgba(21,23,28,0.08)' }}>
          <DiscoverView embedded onBack={closePanel} onOpenStory={(st) => { closePanel(); showStory(st); }}
            onGenre={(g) => { closePanel(); setMode({ kind: 'genre', id: g.id, name: g.name }); }} />
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
      {sheet && <InstallSheet onClose={() => setSheet(false)} />}
      {verseStory && <VerseSheet story={verseStory} onClose={() => setVerseStory(null)} onOpenLink={() => openedLink(verseStory)} />}
    </div>
  );
}
