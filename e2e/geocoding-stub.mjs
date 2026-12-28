/**
 * Stand-in for Nominatim, the public address search: loaded into the E2E
 * server before the app (NODE_OPTIONS in playwright.config.ts), so a run
 * neither depends on it nor sends it requests. Every address is found at the
 * same place, except those that contain "Xqzvw".
 */
const realFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== "nominatim.openstreetmap.org") return realFetch(input, init);
  const address = url.searchParams.get("q") ?? "";
  return Response.json(address.includes("Xqzvw") ? [] : [{ lat: "52.5", lon: "13.4", display_name: address }]);
};
