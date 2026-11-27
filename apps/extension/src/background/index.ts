const DEFAULT_API = "http://127.0.0.1:8000/api";

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false }).catch(() => undefined);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "OPEN_SIDEPANEL") {
    chrome.tabs.query({ active: true, currentWindow: true }).then(async ([tab]) => {
      if (tab?.id != null) {
        await chrome.sidePanel.open({ tabId: tab.id });
        sendResponse({ ok: true });
      } else {
        sendResponse({ ok: false });
      }
    });
    return true;
  }

  if (message?.type === "GET_AUTH") {
    chrome.storage.local.get(["token", "user", "policy"]).then((data) => sendResponse(data));
    return true;
  }

  if (message?.type === "API_FETCH") {
    handleApiFetch(message)
      .then((result) => sendResponse(result))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "Request failed",
        })
      );
    return true;
  }

  // Read YouTube player state in the PAGE main world (not the isolated content-script world).
  // This avoids stale ytInitialPlayerResponse from a previously watched video in the SPA.
  if (message?.type === "YT_PLAYER_RESPONSE") {
    const tabId = _sender.tab?.id;
    if (tabId == null) {
      sendResponse({ ok: false, error: "No tab" });
      return false;
    }
    chrome.scripting
      .executeScript({
        target: { tabId },
        world: "MAIN",
        func: () => {
          try {
            const player = document.getElementById("movie_player") as any;
            if (player && typeof player.getPlayerResponse === "function") {
              return player.getPlayerResponse();
            }
          } catch {
            /* ignore */
          }
          try {
            return (globalThis as any).ytInitialPlayerResponse || null;
          } catch {
            return null;
          }
        },
      })
      .then((results) => {
        sendResponse({ ok: true, data: results?.[0]?.result ?? null });
      })
      .catch((err) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : "MAIN world read failed",
        });
      });
    return true;
  }

  return false;
});

async function handleApiFetch(message: {
  path: string;
  method?: string;
  body?: string;
}) {
  const stored = await chrome.storage.local.get(["token", "apiBase"]);
  const apiBase = (stored.apiBase as string) || DEFAULT_API;
  const token = stored.token as string | undefined;
  const method = (message.method || "GET").toUpperCase();

  let res: Response;
  try {
    res = await fetch(`${apiBase}${message.path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: method === "GET" || method === "HEAD" ? undefined : message.body,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to fetch";
    throw new Error(
      `${msg}. Is the API running at ${apiBase}? Start: uvicorn app.main:app --reload --port 8000`
    );
  }

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const body = await res.json();
      detail = body.detail || detail;
    } catch {
      /* ignore */
    }
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }

  if (res.status === 204) {
    return { ok: true, data: null };
  }

  const data = await res.json();
  return { ok: true, data };
}
