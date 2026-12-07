import { expect, it, vi } from "vitest";
import {
  installState,
  requestInstall,
  subscribeInstall,
} from "./installPrompt";

it("conserva la oferta anterior al montaje y sólo la usa una vez", async () => {
  const prompt = vi.fn().mockResolvedValue(undefined);
  const earlyEvent = Object.assign(
    new Event("beforeinstallprompt", { cancelable: true }),
    {
      prompt,
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    },
  );
  window.dispatchEvent(earlyEvent);
  const unsubscribe = subscribeInstall(() => {});
  expect(earlyEvent.defaultPrevented).toBe(true);
  expect(installState()).toBe("ready");
  expect(await requestInstall()).toBe("dismissed");
  expect(await requestInstall()).toBe("manual");
  expect(prompt).toHaveBeenCalledTimes(1);
  unsubscribe();
});
