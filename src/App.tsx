import { useEffect, useRef, useState } from 'react';
import type { PointerEvent as RPointerEvent } from 'react';
import { Game, UPGRADES, clock } from './game/game';
import type { Hud, Tone } from './game/game';
import { me, store } from './game/computer';
import { MAX_PLAYERS, cleanName } from './game/net';
import { prepareApes } from './game/gorilla';
import { prepareRooms } from './game/world';
import { audio } from './audio/audio';

const THREATS = {
  echo: ['Echo', "Pale, eyeless, and all ears. Creep past it. Don't sprint, don't shout."],
  redeye: ['Red-Eye', 'Sees you a long way off. Get out of its sight, then crouch under a desk.'],
  statue: ['Old Stone', 'Only moves when nobody is watching. Back away and keep it in view.'],
} as const;

const coarse = matchMedia('(pointer: coarse)').matches;

export default function App() {
  const host = useRef<HTMLDivElement>(null);
  const game = useRef<Game | null>(null);
  const [hud, setHud] = useState<Hud | null>(null);
  const [toast, setToast] = useState<{ id: number; text: string; tone: Tone } | null>(null);
  const [failed, setFailed] = useState<'' | 'start' | 'stopped'>('');
  const [progress, setProgress] = useState(0);
  const [queued, setQueued] = useState<{ run: (g: Game) => void } | null>(null);
  const [vr, setVr] = useState(false);
  const [page, setPage] = useState<'main' | 'friends' | 'help'>('main');
  const [mic, setMic] = useState<'off' | 'on' | 'blocked'>('off');
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    let dead = false, timer = 0;
    (window as unknown as { willaStarted: boolean }).willaStarted = true;
    const boot = async () => {
      // Fonts are only decoration here, so never let them hold up the game.
      const fonts = Promise.all(['400 20px Anton', '600 20px "Barlow Condensed"'].map(f => document.fonts?.load(f))).catch(() => {});
      await new Promise(r => setTimeout(r, 60)); // paint the menu before the heavy work starts
      await prepareApes(p => { if (!dead) setProgress(p * 0.55); });
      await prepareRooms(p => { if (!dead) setProgress(0.55 + p * 0.3); });
      await Promise.race([fonts, new Promise(r => setTimeout(r, 1000))]);
      if (dead) return;
      const made = game.current = new Game(host.current!, setHud, (text, tone) => {
        setToast({ id: Math.random(), text, tone });
        clearTimeout(timer);
        timer = window.setTimeout(() => setToast(null), 4200);
      }, () => setFailed('stopped'));
      await made.ready;
      if (dead) return;
      setProgress(1);
      if (import.meta.env.DEV) (window as unknown as { game: Game }).game = made;
    };
    boot().catch(e => { console.error(e); if (!dead) setFailed('start'); });
    navigator.xr?.isSessionSupported?.('immersive-vr').then(setVr).catch(() => {});
    return () => { dead = true; clearTimeout(timer); game.current?.dispose(); game.current = null; };
  }, []);

  const g = game.current;
  const ready = progress === 1 && !!g && !!hud;
  /** The menu works straight away: a button pressed early runs as soon as the game is ready. */
  const act = (run: (g: Game) => void) => { audio.start(); if (ready) run(g!); else setQueued({ run }); };
  useEffect(() => { if (ready && queued) { setQueued(null); queued.run(g!); } }, [ready, queued]);
  const toggleMic = async () => {
    if (mic === 'on') { audio.disableMic(); setMic('off'); } else setMic(await audio.enableMic() ? 'on' : 'blocked');
  };
  const options = (
    <div className="row small">
      <button className="quiet" onClick={() => { audio.start(); audio.setMuted(!muted); setMuted(!muted); }}>{muted ? 'Sound is off' : 'Sound is on'}</button>
      <button className="quiet" onClick={toggleMic}>{mic === 'on' ? 'Mic is on: they hear you' : mic === 'blocked' ? 'Mic is blocked here' : 'Let them hear your mic'}</button>
    </div>
  );

  return (
    <main>
      <div ref={host} className="view" />
      {failed && <section className="sheet thin" style={{ zIndex: 5 }}>
        <h2>{failed === 'start' ? "Willa can't start here" : 'The picture stopped'}</h2>
        <p>{failed === 'start' ? "This browser couldn't open the 3D view. If you opened the link inside another app, open it in Safari or Chrome instead." : 'Your phone or computer ran out of room for the 3D view. Close other apps or tabs, then reload.'}</p>
        <button className="go" onClick={() => location.reload()}>Reload</button>
      </section>}

      {(!hud || (hud.phase === 'title' && hud.menu && !hud.vr)) && page !== 'help' && (
        <section className="menu">
          <h1>Willa</h1>
          {!ready && !failed && <div className="loading" role="status">
            <span>{queued ? 'Starting as soon as it loads…' : 'Loading the Backrooms…'}</span>
            <div className="bar"><i style={{ width: `${Math.max(4, progress * 100)}%` }} /></div>
          </div>}
          {page === 'main' && <nav>
            {!!hud?.canContinue && <button className="go" onClick={() => act(g => g.start('heist', true))}>Continue night {hud.canContinue}</button>}
            <button className={hud?.canContinue ? '' : 'go'} onClick={() => act(g => g.start('heist'))}>{hud?.canContinue ? 'New solo game' : 'Play solo'}</button>
            <button onClick={() => setPage('friends')}>Play with friends</button>
            <button onClick={() => act(g => g.start('monster'))}>Be the monster</button>
            <button onClick={() => act(g => g.useComputer('COLOR'))}>Color and codes</button>
            <button onClick={() => act(g => g.setMenu(false))}>Walk the lobby</button>
            <button onClick={() => setPage('help')}>How to play</button>
            <ShareTag hidden><button>Invite friends</button></ShareTag>
            {vr && <button onClick={() => { if (ready) void g!.enterVr(); }}>Play in VR</button>}
          </nav>}
          {page === 'main' && options}
          {page === 'main' && !!hud && hud.best > 1 && <p>Your best: night {hud.best}</p>}
          {page === 'friends' && (ready ? <Friends g={g!} net={hud!.net} back={() => setPage('main')} /> : <button className="quiet" onClick={() => setPage('main')}>Back</button>)}
        </section>
      )}
      {(!hud || (hud.phase === 'title' && hud.menu)) && page === 'help' && (
        <section className="sheet">
            <h2>How to play</h2>
            <p>Find gold, carry it home and walk it into the crusher. Hit the quota, then ride the elevator out. When the timer runs out the alarm goes off, and home stops being safe.</p>
            {coarse
              ? <p>Left thumb moves, right thumb looks. Hold Climb against a wall to go up it.</p>
              : <dl>
                <dt>WASD</dt><dd>Move</dd><dt>Shift</dt><dd>Gallop (loud)</dd><dt>C</dt><dd>Crouch (silent)</dd><dt>Space</dt><dd>Jump, or hold to climb</dd>
                <dt>E or click</dt><dd>Grab</dd><dt>G or right click</dt><dd>Throw a can to lure them</dd><dt>Q</dt><dd>Chest beat: stuns, but loud</dd><dt>F</dt><dd>Headlamp</dd>
              </dl>}
            <p>To play with friends, share this page with them. One of you hosts, and the others join from the list or with the code. You share 5 lives and all your gold.</p>
            <p>Change your color and type codes at the computer in the lobby.</p>
            <p>In VR, open this page in your headset's browser. Push off floors and walls with your hands to run and climb, grip to grab, trigger to throw, and pound your real chest to stun.</p>
            <div className="foes">{Object.values(THREATS).map(([n, t]) => <div key={n}><h3>{n}</h3><p>{t}</p></div>)}</div>
            {options}
            <button className="go" onClick={() => setPage('main')}>Got it</button>
          </section>
      )}

      {hud && g && <>
        <div className="vignette" style={{ '--d': hud.phase === 'play' ? hud.danger : 0 } as React.CSSProperties} />
        <div className="blood" style={{ opacity: Math.min(1, hud.hurt) }} />

        {hud.phase === 'title' && !hud.menu && !hud.vr && <>
          <div className="corner">
            <button onClick={() => { setPage('main'); hud.net.code ? g.quit() : g.setMenu(true); }}>{hud.net.code ? 'Leave game' : 'Main menu'}</button>
            {hud.net.code && <div className="party">
              <strong>Game code <b>{hud.net.code}</b></strong>
              <ul>{hud.net.players.map((n, i) => <li key={i}>{n}</li>)}</ul>
              <ShareTag hidden><button>Invite friends</button></ShareTag>
              {hud.net.host
                ? <button className="go" onClick={() => g.start('heist')}>{hud.net.players.length > 1 ? `Start with ${hud.net.players.length} players` : 'Start alone'}</button>
                : <p>Waiting for the host to start</p>}
            </div>}
          </div>
          <div className="lobby">
            {hud.atComputer
              ? <button className="go leave" onClick={() => g.useComputer(null)}>Step away</button>
              : <>
                {hud.prompt ? <button className="go use" onClick={() => g.use()}>{!coarse && <kbd>E</kbd>}{hud.prompt}</button> : !coarse && <p className="tip">WASD to walk, drag to look, click the computer to change your color</p>}
                {coarse && <TouchPad g={g} h={hud} />}
              </>}
          </div>
        </>}

        {hud.phase === 'play' && !hud.vr && <PlayHud h={hud} g={g} />}

        {hud.phase === 'pause' && (
          <section className="sheet thin">
            <h2>Paused</h2>
            {hud.net.code && <p>Your friends are still playing. Game code {hud.net.code}.</p>}
            <button className="go" onClick={() => g.resume()}>Keep going</button>
            <button onClick={() => { setPage('main'); g.quit(); }}>{hud.net.code ? 'Leave game' : 'Quit to menu'}</button>
            {options}
          </section>
        )}

        {hud.phase === 'shop' && (
          <section className="sheet">
            <h2>You made it out</h2>
            <p>You crushed {hud.banked.toLocaleString()} gold. You have <b>{hud.gold.toLocaleString()}</b> to spend before night {hud.night}.</p>
            <div className="shop">
              {UPGRADES.map(u => {
                const lv = hud.up[u.id], full = u.id === 'heart' ? hud.lives >= g.maxLives : lv >= u.max, cost = g.price(u.id);
                return (
                  <button key={u.id} disabled={full || hud.gold < cost} onClick={() => g.buy(u.id)}>
                    <strong>{u.name}</strong><span>{u.text}</span>
                    <em>{full ? (u.id === 'heart' ? `All ${g.maxLives} lives left` : 'Maxed out') : `${cost} gold`}</em>
                    {u.id !== 'heart' && <i>{Array.from({ length: u.max }, (_, i) => <b key={i} className={i < lv ? 'on' : ''} />)}</i>}
                  </button>
                );
              })}
            </div>
            {hud.newThreat && <p className="warn"><b>New tonight: {THREATS[hud.newThreat as 'redeye'][0]}.</b> {THREATS[hud.newThreat as 'redeye'][1]}</p>}
            {hud.net.code && !hud.net.host ? <p>Waiting for the host to start night {hud.night}.</p> : <button className="go" onClick={() => g.nextNight()}>Start night {hud.night}</button>}
          </section>
        )}

        {hud.phase === 'over' && (
          <section className="sheet thin">
            <h2>{hud.won ? 'King of the Backrooms' : hud.mode === 'monster' ? 'They got away' : 'Caught for good'}</h2>
            <p>{hud.reason}</p>
            {hud.net.code && !hud.net.host
              ? <p>Waiting for the host to go again.</p>
              : <button className="go" onClick={() => g.start(hud.mode)}>Go again</button>}
            {hud.net.code && hud.net.host && <button onClick={() => g.showTitle(false)}>Back to the lobby</button>}
            <button onClick={() => { setPage('main'); g.quit(); }}>{hud.net.code ? 'Leave game' : 'Main menu'}</button>
          </section>
        )}
        {toast && (hud.phase === 'play' || hud.phase === 'title') && !hud.vr && <p key={toast.id} className={`toast ${toast.tone}`} role="status">{toast.text}</p>}
      </>}
    </main>
  );
}

/** The page host shows its own Share sheet when this wrapped button is pressed, and hides it where sharing is not offered. */
const ShareTag = 'claude-share' as unknown as React.FC<{ hidden?: boolean; children: React.ReactNode }>;

function Friends({ g, net, back }: { g: Game; net: Hud['net']; back: () => void }) {
  const [name, setName] = useState(me.name);
  const [code, setCode] = useState('');
  const ready = net.status === 'ready' && !net.busy;
  const keep = () => { me.name = cleanName(name); store(); };
  return (
    <div className="friends">
      <label htmlFor="name">Your name</label>
      <input id="name" value={name} maxLength={12} autoComplete="off" placeholder="Ape" onChange={e => setName(e.target.value)} onBlur={keep} />
      {net.status === 'none' && <p className="warn">Playing together isn't available here. Open the shared Willa page while signed in to Claude.</p>}
      {net.status === 'connecting' && <p>Connecting…</p>}
      <button className="go" disabled={!ready} onClick={() => { keep(); void g.hostGame(); }}>Host a game</button>
      <h3>Join a game</h3>
      {net.games.map(o => (
        <button key={o.code} disabled={!ready || o.players >= MAX_PLAYERS} onClick={() => { keep(); void g.joinGame(o.code); }}>{o.name}'s game, {o.players} of {MAX_PLAYERS} players</button>
      ))}
      {net.status === 'ready' && !net.games.length && <p>Nobody is hosting right now.</p>}
      <form onSubmit={e => { e.preventDefault(); keep(); void g.joinGame(code); }}>
        <input id="code" aria-label="Game code" value={code} maxLength={4} autoComplete="off" autoCapitalize="characters" placeholder="Code" onChange={e => setCode(e.target.value.toUpperCase())} />
        <button disabled={!ready || code.length < 4}>{net.busy ? 'Joining…' : 'Join'}</button>
      </form>
      {net.error && <p className="warn" role="alert">{net.error}</p>}
      <ShareTag hidden><button>Invite friends</button></ShareTag>
      <button className="quiet" onClick={back}>Back</button>
    </div>
  );
}

function PlayHud({ h, g }: { h: Hud; g: Game }) {
  const heist = h.mode === 'heist';
  return (
    <div className="hud">
      <div className="goal">
        <strong>{h.banked.toLocaleString()}<small> / {h.quota.toLocaleString()} gold</small></strong>
        <div className="bar"><i style={{ width: `${Math.min(100, h.banked / h.quota * 100)}%` }} /></div>
        <span>{heist ? `Night ${h.night}, ${h.lives} ${h.lives === 1 ? 'life' : 'lives'} left${h.net.code ? `, ${h.net.players.length} players` : ''}` : `Caught ${h.catches} of 5`}</span>
      </div>
      <div className={`clock ${h.time < 60 ? 'low' : ''}`}>
        <strong>{h.blackout ? 'Alarm!' : clock(h.time)}</strong>
        <span className="home"><svg viewBox="0 0 24 24" style={{ transform: `rotate(${h.home}rad)` }}><path d="M12 2l7 18-7-4-7 4z" /></svg>Home {h.homeDist} m</span>
      </div>
      <button className="pause" aria-label="Pause" onClick={() => g.pause()}><svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg></button>
      <div className="cross" />
      {h.prompt && <p className="prompt">{!coarse && !/full|needs/.test(h.prompt) && <kbd>E</kbd>}{h.prompt}</p>}
      {h.hidden && <p className="hid">Hidden</p>}
      <div className="meters">
        {heist && <label>Noise<div className="bar noise"><i style={{ width: `${h.noise * 100}%` }} /></div></label>}
        <label>Stamina<div className="bar stam"><i style={{ width: `${h.stamina * 100}%` }} /></div></label>
        {heist && <p>Holding {h.carrying} of {h.pack}</p>}
        {heist && !coarse && <p>{h.beat > 0 ? 'Chest beat recharging' : <><kbd>Q</kbd>Chest beat ready</>}</p>}
        {heist && !coarse && <p><kbd>G</kbd>{h.cans} cans</p>}
      </div>
      {coarse && <TouchPad g={g} h={h} />}
    </div>
  );
}

function TouchPad({ g, h }: { g: Game; h: Hud }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const id = useRef(-1);
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== id.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    let x = (e.clientX - r.left - r.width / 2) / 48, y = (e.clientY - r.top - r.height / 2) / 48;
    const l = Math.hypot(x, y);
    g.touch.sprint = l > 1.35; // push past the ring to gallop
    if (l > 1) { x /= l; y /= l; }
    g.touch.x = x; g.touch.y = y; setKnob({ x, y });
  };
  const end = () => { id.current = -1; g.touch.x = g.touch.y = 0; g.touch.sprint = false; setKnob({ x: 0, y: 0 }); };
  const heist = h.mode === 'heist';
  return <>
    <div className="stick" onPointerDown={e => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
      <i style={{ transform: `translate(${knob.x * 40}px,${knob.y * 40}px)` }} />
    </div>
    {h.phase === 'play' && <div className="pads">
      {heist && <button disabled={h.beat > 0} onPointerDown={() => g.chestBeat()}>Chest beat</button>}
      {heist && <button disabled={!h.cans} onPointerDown={() => g.throwCan()}>Can {h.cans}</button>}
      {heist && <button className={h.crouch ? 'on' : ''} onPointerDown={() => g.toggleCrouch()}>Crouch</button>}
      {heist && <button className={h.light ? 'on' : ''} onPointerDown={() => g.toggleLight()}>Lamp</button>}
      <button onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); g.touch.climb = true; }} onPointerUp={() => { g.touch.climb = false; }} onPointerCancel={() => { g.touch.climb = false; }}>{heist ? 'Climb' : 'Jump'}</button>
      <button className="big" onPointerDown={() => g.use()}>Grab</button>
    </div>}
  </>;
}
