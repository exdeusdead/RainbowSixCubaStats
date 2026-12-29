const TRACKER_SECTIONS = ["overview", "matches", "seasons", "operators", "maps"];

const sectionPaths = {
  overview: "overview",
  matches: "matches",
  seasons: "seasons?gamemode=pvp_ranked&page=1",
  operators: "operators?gamemode=pvp_ranked",
  maps: "maps?gamemode=pvp_ranked"
};

function setResult(value) {
  const el = document.getElementById("result");
  el.textContent = typeof value === "string" ? value : JSON.stringify(value, null, 2);
}

function normalizeApiUrl(value) {
  const normalized = String(value || "https://r6cuba-api.coregamingcorporation.com").trim().replace(/\/+$/, "");
  if (normalized === "http://87.99.138.202:3007" || normalized === "https://api.rainbowsixcuba.com") {
    return "https://r6cuba-api.coregamingcorporation.com";
  }
  return normalized;
}

function getApiHostPermissionPattern(apiUrl) {
  let parsed;
  try {
    parsed = new URL(apiUrl);
  } catch {
    throw new Error("Escribe una URL válida para la Stats API.");
  }

  const isLocalHttp = parsed.protocol === "http:" && parsed.hostname === "localhost";
  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new Error("La Stats API debe usar HTTPS. HTTP solo se permite para localhost.");
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error("La URL de la Stats API no puede incluir credenciales, query ni fragmento.");
  }

  return `${parsed.protocol}//${parsed.hostname}/*`;
}

function requestApiHostPermission(apiUrl) {
  const originPattern = getApiHostPermissionPattern(apiUrl);
  return chrome.permissions.request({ origins: [originPattern] });
}

function getProfileBaseUrl(url) {
  const match = String(url || "").match(/^(https:\/\/r6\.tracker\.network\/r6siege\/profile\/ubi\/[^/]+)/i);
  if (!match) return null;
  return match[1];
}

function getUbisoftNameFromUrl(url) {
  const match = String(url || "").match(/profile\/ubi\/([^/]+)/i);
  return match ? decodeURIComponent(match[1]) : null;
}

function waitForTabComplete(tabId) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      reject(new Error("Timeout esperando que Tracker cargue la página."));
    }, 45000);

    function listener(updatedTabId, changeInfo) {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        clearTimeout(timeout);
        chrome.tabs.onUpdated.removeListener(listener);
        setTimeout(resolve, 3500);
      }
    }

    chrome.tabs.onUpdated.addListener(listener);
  });
}

async function getActiveTrackerTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) throw new Error("No encontré la pestaña activa.");
  if (!String(tab.url || "").includes("r6.tracker.network/r6siege/profile/ubi/")) {
    throw new Error("Abre primero un perfil de R6 Tracker.");
  }
  return tab;
}

function captureTab(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { type: "R6_CAPTURE_PAGE" }, (response) => {
      if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
      if (!response || !response.ok) return reject(new Error(response?.error || "Captura fallida."));
      resolve(response.data);
    });
  });
}

async function postJson(url, apiKey, body) {
  const configuredKey = String(apiKey || "").trim();
  if (!configuredKey) throw new Error("Configura la API Key antes de sincronizar.");

  const headers = { "Content-Type": "application/json", "x-api-key": configuredKey };

  const res = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    redirect: "error"
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

async function syncCurrentPage() {
  const discordId = document.getElementById("discordId").value.trim();
  const apiUrl = normalizeApiUrl(document.getElementById("apiUrl").value);
  const apiKey = document.getElementById("apiKey").value.trim();
  if (!discordId) throw new Error("Escribe tu Discord ID.");
  if (!apiKey) throw new Error("Configura la API Key antes de sincronizar.");

  const tab = await getActiveTrackerTab();
  const data = await captureTab(tab.id);

  return postJson(`${apiUrl}/api/snapshot`, apiKey, {
    discordId,
    ...data
  });
}

async function syncFullProfile() {
  const discordId = document.getElementById("discordId").value.trim();
  const apiUrl = normalizeApiUrl(document.getElementById("apiUrl").value);
  const apiKey = document.getElementById("apiKey").value.trim();
  if (!discordId) throw new Error("Escribe tu Discord ID.");
  if (!apiKey) throw new Error("Configura la API Key antes de sincronizar.");

  const tab = await getActiveTrackerTab();
  const baseUrl = getProfileBaseUrl(tab.url);
  if (!baseUrl) throw new Error("No pude detectar la URL base del perfil.");

  const ubisoftName = getUbisoftNameFromUrl(tab.url);
  const sections = {};

  for (const section of TRACKER_SECTIONS) {
    const sectionUrl = `${baseUrl}/${sectionPaths[section]}`;
    setResult(`Abriendo ${section}...\n${sectionUrl}`);

    await chrome.tabs.update(tab.id, { url: sectionUrl });
    await waitForTabComplete(tab.id);

    setResult(`Capturando ${section}...`);
    const captured = await captureTab(tab.id);
    sections[section] = captured;
  }

  setResult("Enviando paquete completo al servidor...");

  return postJson(`${apiUrl}/api/snapshot-bundle`, apiKey, {
    discordId,
    ubisoftName,
    trackerUrl: `${baseUrl}/overview`,
    platform: "ubi",
    capturedAt: new Date().toISOString(),
    sections
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  const saved = await chrome.storage.local.get(["discordId", "apiUrl", "apiKey"]);
  if (saved.discordId) document.getElementById("discordId").value = saved.discordId;
  document.getElementById("apiUrl").value = normalizeApiUrl(saved.apiUrl);
  if (saved.apiKey) document.getElementById("apiKey").value = saved.apiKey;
});

async function saveSettings() {
  await chrome.storage.local.set({
    discordId: document.getElementById("discordId").value.trim(),
    apiUrl: normalizeApiUrl(document.getElementById("apiUrl").value),
    apiKey: document.getElementById("apiKey").value.trim()
  });
}

document.getElementById("syncCurrent").onclick = async () => {
  try {
    const permission = requestApiHostPermission(normalizeApiUrl(document.getElementById("apiUrl").value));
    if (!await permission) throw new Error("No se concedió permiso para conectar con esa Stats API.");
    await saveSettings();
    setResult("Procesando página actual...");
    const response = await syncCurrentPage();
    setResult(response);
  } catch (error) {
    setResult(`Error: ${error.message}`);
  }
};

document.getElementById("syncAll").onclick = async () => {
  try {
    const permission = requestApiHostPermission(normalizeApiUrl(document.getElementById("apiUrl").value));
    if (!await permission) throw new Error("No se concedió permiso para conectar con esa Stats API.");
    await saveSettings();
    setResult("Iniciando sincronización completa...");
    const response = await syncFullProfile();
    setResult(response);
  } catch (error) {
    setResult(`Error: ${error.message}`);
  }
};
