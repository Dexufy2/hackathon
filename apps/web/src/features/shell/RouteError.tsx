import { Banner } from '@components/Banner/Banner';
import { Button } from '@components/ui/button';
import { routeErrorWords } from '@constants/copy';

// What a route shows when its screen fails: its code didn't load (a dropped connection, or a new version deployed
// while the app was open), or it broke while drawing. One plain line and a Reload button, which fetches the app again.
// navigation/routes.tsx uses it as every lazy route's errorElement; navigation can't hold words, so it lives here.

/** Shows that the screen couldn't be shown, with a button that reloads the page. */
export function RouteError() {
  return (
    <Banner
      tone="blocked"
      title={routeErrorWords.line}
      actions={<Button onClick={() => window.location.reload()}>{routeErrorWords.reload}</Button>}
    />
  );
}
