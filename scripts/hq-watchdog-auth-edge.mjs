// GET is rejected by the deployed pin-auth handler before it reads any user data.
export async function probeAuthEdge(projectRef, request = fetch) {
  if (!/^[a-z0-9]{20}$/.test(projectRef ?? "")) {
    return { status: "incident", restricted: false, detail: "Production project reference unavailable" };
  }
  try {
    const response = await request("https://" + projectRef + ".supabase.co/functions/v1/pin-auth", {
      method: "GET", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(8000),
    });
    if (response.status === 402) {
      return { status: "incident", restricted: true, detail: "Public PIN authentication edge returned HTTP 402" };
    }
    if (response.status === 405 && (await response.json()).message === "Method not allowed.") {
      return { status: "healthy", restricted: false, detail: "Public PIN handler answered the read-only probe" };
    }
    return { status: "incident", restricted: false, detail: "Unexpected PIN edge response, HTTP " + response.status };
  } catch {
    return { status: "incident", restricted: false, detail: "Public PIN handler did not return the expected response" };
  }
}
