import type { Child } from 'hono/jsx';
import { isAdmin, type SessionUser } from '../auth';

/** Bump when public/styles.css changes so browsers fetch the new file. */
const CSS_VERSION = '4';

/** The Shreddit World mark: a mountain ridge riding on a wheel. */
function Logo() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true">
      <circle cx="20" cy="20" r="18" fill="#ff5a1f" />
      <path d="M5 27 L14 15 L19 21 L24 13 L35 27 Z" fill="#0a0c0f" />
      <path d="M21.5 16.5 L24 13 L26.6 16.6 L24.6 15.6 L23 17.2 Z" fill="#f2f4f7" />
      <circle cx="20" cy="20" r="18" fill="none" stroke="#0a0c0f" stroke-width="2.5" stroke-dasharray="2 3.2" opacity=".35" />
    </svg>
  );
}


export function Layout(props: { title?: string; siteName: string; user?: SessionUser | null; path?: string; children: Child }) {
  const path = props.path ?? '/';
  const here = (prefix: string) => (path === prefix || path.startsWith(`${prefix}/`) ? 'page' : undefined);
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
        <link rel="preload" href="/fonts/inter-latin-var.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
        <link rel="preload" href="/fonts/barlow-condensed-latin-800-italic.woff2" as="font" type="font/woff2" crossorigin="anonymous" />
        <link rel="stylesheet" href={`/styles.css?v=${CSS_VERSION}`} />
        <meta name="theme-color" content="#0a0c0f" />
      </head>
      <body>
        <header class="site">
          <div class="wrap">
            <a class="brand" href="/" aria-label={`${props.siteName} home`}>
              <Logo />
              <span>
                Shreddit<i>.</i>World
              </span>
            </a>
            <nav class="main" aria-label="Main">
              <a href="/races" aria-current={here('/races')}>
                Find a race
              </a>
              {props.user ? (
                <a href="/me/registrations" aria-current={here('/me')}>
                  My races
                </a>
              ) : null}
              {isAdmin(props.user) ? (
                <a href="/admin" aria-current={here('/admin')}>
                  Organizers
                </a>
              ) : null}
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
                <a class="btn" href={`/login?returnTo=${encodeURIComponent(props.path ?? '/')}`}>
                  Log in
                </a>
              )}
            </nav>
          </div>
        </header>
        <main class="wrap">{props.children}</main>
        <footer class="site">
          <div class="wrap">
            <div class="about">
              <a class="brand" href="/">
                <Logo />
                <span>
                  Shreddit<i>.</i>World
                </span>
              </a>
              <p class="motto">Ride hard. Shred harder.</p>
              <p>Find bike races near you and register in about a minute.</p>
            </div>
            <div>
              <h4>Riders</h4>
              <ul>
                <li><a href="/races">Find a race</a></li>
                <li><a href="/races?discipline=xc">Mountain bike</a></li>
                <li><a href="/races?discipline=gravel">Gravel</a></li>
                <li><a href="/registrations/lookup">Find my registration</a></li>
                <li><a href="/photos">Photo credits</a></li>
              </ul>
            </div>
            <div>
              <h4>Organizers</h4>
              <ul>
                <li><a href="/admin">Dashboard</a></li>
                <li><a href="/admin/races/new">List a race</a></li>
                <li><a href="/api/races">Race data API</a></li>
              </ul>
            </div>
            <div class="legal">
              © {new Date().getUTCFullYear()} {props.siteName}. All races are fictional demo events. Racing bikes is gloriously dangerous. Wear a helmet.
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
