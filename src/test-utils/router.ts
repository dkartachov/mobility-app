import type { RenderRouterResult } from 'expo-router/testing-library';

type RouteState = { name: string; state?: { routes: RouteState[] } };

/**
 * The names of the screens on the innermost stack, bottom first, for checking how many a tap
 * opened. Takes what `renderRouter` returned.
 */
export function stackScreens(router: Pick<RenderRouterResult, 'getRouterState'>): string[] {
  let routes = router.getRouterState()?.routes as RouteState[] | undefined;
  while (routes) {
    const nested = routes.at(-1)?.state?.routes;
    if (!nested) return routes.map((route) => route.name);
    routes = nested;
  }
  return [];
}
