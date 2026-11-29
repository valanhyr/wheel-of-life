export function onRequest({ request, env }) {
  return env.WOL_API.fetch(request);
}
