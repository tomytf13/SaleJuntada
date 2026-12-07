type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let pending: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((listener) => listener());
}

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  pending = event as InstallPrompt;
  notify();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  pending = null;
  notify();
});

export function subscribeInstall(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function installState() {
  return installed ? "installed" : pending ? "ready" : "manual";
}
export async function requestInstall() {
  const event = pending;
  if (!event) return "manual";
  pending = null;
  notify();
  try {
    await event.prompt();
    return (await event.userChoice).outcome;
  } catch {
    return "manual";
  }
}
