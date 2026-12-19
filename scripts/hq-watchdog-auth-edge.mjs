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

// Only a receipt from an actual member session can attest to these two operations.
// This input contains no names, PINs, signed links or tokens.
export function assessMemberPath(receipt, now, liveSha) {
  const age = +now - Date.parse(receipt?.observedAt);
  if (receipt?.source !== "production-member" || !Number.isFinite(age) || age < 0 || age > 6*3600000) {
    return {status:"incident", restricted:false, detail:"Missing or stale production member evidence"};
  }
  if (receipt.loginStatus === 402 || receipt.mediaStatus === 402) {
    return {status:"incident", restricted:true, detail:"Member login or private media restricted (HTTP 402)"};
  }
  if (!/^[a-f0-9]{40}$/.test(liveSha ?? "") || receipt.deployment !== liveSha) {
    return {status:"incident", restricted:false, detail:"Member evidence does not match the live deployment"};
  }
  if (receipt.loginStatus !== 200 || receipt.sessionVerified !== true) {
    return {status:"incident", restricted:false, detail:"Member sign-in failed or session unverified"};
  }
  if (receipt.mediaStatus !== 200 || receipt.privateImageDecoded !== true || receipt.anonymousDenied !== true) {
    return {status:"incident", restricted:false, detail:"Private member image or anonymous denial unverified"};
  }
  return {status:"healthy",restricted:false,detail:"Member session, image decode and anonymous denial verified"};
}
