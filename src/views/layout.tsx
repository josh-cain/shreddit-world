import type { Child } from 'hono/jsx';
import type { SessionUser } from '../auth';

const CSS = `
:root {
  --bg: #0f1115; --panel: #181b22; --line: #2a2f3a; --text: #e8eaef; --muted: #9aa3b2;
  --accent: #ff5a1f; --accent-2: #ffb020; --ok: #3ecf8e; --bad: #ff4d6d;
  color-scheme: dark;
}
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; background: var(--bg); color: var(--text); }
a { color: var(--accent-2); }
header.site { border-bottom: 1px solid var(--line); background: #12151b; }
header.site .wrap { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.brand { font-weight: 800; font-size: 1.25rem; letter-spacing: .02em; color: var(--text); text-decoration: none; }
.brand span { color: var(--accent); }
nav a { color: var(--muted); text-decoration: none; margin-left: 1rem; }
nav a:hover { color: var(--text); }
nav { display: flex; align-items: center; flex-wrap: wrap; }
nav form { display: inline; margin-left: 1rem; }
nav .who { color: var(--muted); margin-left: 1rem; font-size: .85rem; }
button.link { background: none; border: 0; padding: 0; color: var(--muted); font-weight: 400; cursor: pointer; }
button.link:hover { color: var(--text); }
.btn.big { font-size: 1.05rem; padding: .75rem 1.3rem; }
.wrap { max-width: 1040px; margin: 0 auto; padding: 1rem 1.25rem; }
main.wrap { padding-top: 2rem; padding-bottom: 4rem; }
h1 { font-size: 2rem; line-height: 1.2; margin: 0 0 .5rem; }
h2 { font-size: 1.3rem; margin: 2rem 0 .75rem; }
.muted { color: var(--muted); }
.hero { padding: 2rem 0 1rem; }
.hero h1 { font-size: 2.6rem; }
.hero h1 em { color: var(--accent); font-style: normal; }
form.search { display: grid; grid-template-columns: 2fr 1fr 1fr 1fr 1fr auto; gap: .5rem; align-items: end; background: var(--panel); padding: 1rem; border: 1px solid var(--line); border-radius: 12px; }
@media (max-width: 860px) { form.search { grid-template-columns: 1fr 1fr; } form.search .q { grid-column: 1 / -1; } }
label { display: block; font-size: .8rem; color: var(--muted); margin-bottom: .25rem; }
input, select, textarea { width: 100%; padding: .55rem .65rem; border-radius: 8px; border: 1px solid var(--line); background: #0d0f13; color: var(--text); font: inherit; }
input[type=checkbox] { width: auto; }
textarea { min-height: 6rem; }
button, .btn { display: inline-block; padding: .6rem 1.1rem; border: 0; border-radius: 8px; background: var(--accent); color: #fff; font-weight: 700; cursor: pointer; text-decoration: none; font: inherit; font-weight: 700; }
.btn.secondary { background: transparent; border: 1px solid var(--line); color: var(--text); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
.card { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 1rem 1.1rem; display: flex; flex-direction: column; gap: .35rem; }
.card h3 { margin: 0; font-size: 1.1rem; }
.card h3 a { color: var(--text); text-decoration: none; }
.card h3 a:hover { color: var(--accent-2); }
.pill { display: inline-block; font-size: .75rem; padding: .1rem .5rem; border-radius: 999px; background: #262b36; color: var(--muted); margin-right: .25rem; }
.pill.d-road { background: #1d3557; color: #a8c7ff; }
.pill.d-gravel { background: #4a3b1f; color: #ffd28a; }
.pill.d-xc, .pill.d-enduro, .pill.d-downhill { background: #1f3d2c; color: #92e6b3; }
.pill.d-cyclocross { background: #3d1f33; color: #f2a6d8; }
.pill.d-fatbike { background: #1f3a40; color: #9fe3f0; }
.status-open { color: var(--ok); } .status-closed { color: var(--bad); }
.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: .75rem; margin: 1rem 0; }
.facts div { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: .6rem .8rem; }
.facts b { display: block; font-size: 1.1rem; }
.two-col { display: grid; grid-template-columns: 1.3fr 1fr; gap: 2rem; }
@media (max-width: 860px) { .two-col { grid-template-columns: 1fr; } }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 12px; padding: 1.25rem; }
.field { margin-bottom: .85rem; }
.field .err, .err { color: var(--bad); font-size: .85rem; margin-top: .2rem; }
.row { display: grid; grid-template-columns: 1fr 1fr; gap: .75rem; }
.notice { padding: .75rem 1rem; border-radius: 10px; border: 1px solid var(--line); background: var(--panel); margin-bottom: 1rem; }
.notice.bad { border-color: var(--bad); } .notice.ok { border-color: var(--ok); }
.code { font-family: ui-monospace, Menlo, monospace; font-size: 1.6rem; letter-spacing: .1em; color: var(--accent-2); }
table { width: 100%; border-collapse: collapse; font-size: .9rem; }
th, td { text-align: left; padding: .5rem; border-bottom: 1px solid var(--line); }
th { color: var(--muted); font-weight: 600; }
footer.site { border-top: 1px solid var(--line); color: var(--muted); font-size: .85rem; }
/* Photos: elements take a photo through the --img custom property and fall back to a discipline gradient. */
.card { padding-top: 0; overflow: hidden; }
.card-media { display: block; aspect-ratio: 16 / 9; margin: 0 -1.1rem .5rem; background: var(--img, none) center / cover no-repeat, var(--grad, linear-gradient(135deg, #2a2f3a, #181b22)); }
.d-road { --grad: linear-gradient(135deg, #1d3557, #0f1115); }
.d-gravel { --grad: linear-gradient(135deg, #6b5226, #1a1408); }
.d-xc, .d-enduro, .d-downhill { --grad: linear-gradient(135deg, #24543a, #0c1a12); }
.d-cyclocross { --grad: linear-gradient(135deg, #5a2a4b, #160a12); }
.d-fatbike { --grad: linear-gradient(135deg, #2b5560, #0b1619); }
.tagline { margin: 0; color: var(--text); opacity: .85; font-size: .95rem; }
.hero, .race-hero { position: relative; border-radius: 16px; overflow: hidden; padding: 4rem 2rem 2.5rem; margin-bottom: 1.5rem;
  background: linear-gradient(180deg, rgba(15,17,21,.15) 0%, rgba(15,17,21,.85) 100%), var(--img, none) center / cover no-repeat, var(--grad, linear-gradient(135deg, #2a2f3a, #181b22)); }
.hero .muted, .race-hero .muted { color: #d4d9e2; }
.race-hero { padding-top: 9rem; }
.race-hero h1 { font-size: 2.4rem; text-shadow: 0 2px 12px rgba(0,0,0,.5); }
.race-hero .tagline { font-size: 1.1rem; margin-bottom: .5rem; }
.photo-credit { position: absolute; right: .75rem; bottom: .5rem; font-size: .7rem; color: rgba(255,255,255,.75); text-decoration: none; }
.photo-credit:hover { color: #fff; text-decoration: underline; }
ul.list { padding-left: 1.2rem; margin: 0; } ul.list li { margin: .2rem 0; }
table.schedule th { color: var(--muted); font-weight: 600; white-space: nowrap; width: 1%; padding-right: 1.5rem; }
figure.credit { margin: 0; padding: 0; } figure.credit img { width: 100%; height: auto; aspect-ratio: 16 / 9; object-fit: cover; }
figure.credit figcaption { padding: .75rem 1rem 1rem; font-size: .85rem; }
`;

export function Layout(props: { title?: string; siteName: string; user?: SessionUser | null; path?: string; children: Child }) {
  const title = props.title ? `${props.title} · ${props.siteName}` : `${props.siteName} · Find your next bike race`;
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{title}</title>
        <meta name="description" content="Find bike races near you and register in a minute: road, gravel, MTB, cyclocross and more." />
        <link
          rel="icon"
          href="data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>🚵</text></svg>"
        />
        <style>{CSS}</style>
      </head>
      <body>
        <header class="site">
          <div class="wrap">
            <a class="brand" href="/">
              Shreddit<span>.</span>World
            </a>
            <nav>
              <a href="/races">Find a race</a>
              {props.user ? <a href="/me/registrations">My registrations</a> : null}
              <a href="/admin">Organizers</a>
              {props.user ? (
                <>
                  <span class="who">{props.user.email ?? props.user.name ?? 'Signed in'}</span>
                  <form method="post" action="/logout">
                    <button type="submit" class="link">
                      Log out
                    </button>
                  </form>
                </>
              ) : (
                <a href={`/login?returnTo=${encodeURIComponent(props.path ?? '/')}`}>Log in</a>
              )}
            </nav>
          </div>
        </header>
        <main class="wrap">{props.children}</main>
        <footer class="site">
          <div class="wrap">
            © {new Date().getUTCFullYear()} {props.siteName}. Ride hard, shred harder. All races are fictional demo events.{' '}
            <a href="/photos">Photo credits</a>
          </div>
        </footer>
      </body>
    </html>
  );
}
