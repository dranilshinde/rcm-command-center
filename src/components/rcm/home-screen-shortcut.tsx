import { useEffect, useState } from "react";
import { Download, ExternalLink, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import logo from "@/assets/rcm-buddy-home-192.png.asset.json";

type InstallPrompt = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

export function HomeScreenShortcut({ compact = false }: { compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [ios, setIos] = useState(false);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const mode = window.matchMedia("(display-mode: standalone)");
    const nav = navigator as Navigator & { standalone?: boolean };
    const update = () => setInstalled(mode.matches || nav.standalone === true);
    update();
    setIos(
      /iPad|iPhone|iPod/.test(nav.userAgent) ||
        (nav.platform === "MacIntel" && nav.maxTouchPoints > 1),
    );
    setPreview(
      window.self !== window.top ||
        window.location.hostname === "localhost" ||
        window.location.hostname.startsWith("id-preview--"),
    );
    const capture = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const complete = () => {
      setInstalled(true);
      setPrompt(null);
      setOpen(false);
    };
    mode.addEventListener("change", update);
    window.addEventListener("beforeinstallprompt", capture);
    window.addEventListener("appinstalled", complete);
    return () => {
      mode.removeEventListener("change", update);
      window.removeEventListener("beforeinstallprompt", capture);
      window.removeEventListener("appinstalled", complete);
    };
  }, []);

  async function install() {
    if (!prompt) return;
    setBusy(true);
    setNotice("");
    try {
      await prompt.prompt();
      const choice = await prompt.userChoice;
      setPrompt(null);
      if (choice.outcome === "accepted") setOpen(false);
    } catch {
      setPrompt(null);
      setNotice("Use your browser menu to add RCM Buddy to your home screen.");
    } finally {
      setBusy(false);
    }
  }

  if (installed) return null;

  return (
    <>
      <Button
        type="button"
        variant={compact ? "ghost" : "outline"}
        size={compact ? "icon" : "default"}
        className={compact ? "shrink-0" : "mt-5 min-h-11 w-full"}
        aria-label="Add RCM Buddy to home screen"
        title="Add RCM Buddy to home screen"
        onClick={() => setOpen(true)}
      >
        <Smartphone className="h-4 w-4" />
        {compact ? null : "Add to home screen"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85dvh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-lg p-5">
          <DialogHeader>
            <img
              src={logo.url}
              alt="RCM Buddy"
              className="mx-auto mb-2 h-16 w-16 rounded-lg sm:mx-0"
            />
            <DialogTitle>RCM Buddy on your phone</DialogTitle>
            <DialogDescription>Add the RCM Buddy icon to your home screen.</DialogDescription>
          </DialogHeader>
          {preview ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Open the published app in your phone’s browser, then choose Add to home screen.
              </p>
              <Button asChild className="min-h-11 w-full">
                <a
                  href="https://claimflow-command-center.lovable.app/auth"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink className="h-4 w-4" /> Open published app
                </a>
              </Button>
            </div>
          ) : prompt ? (
            <Button
              type="button"
              className="min-h-11 w-full"
              onClick={() => void install()}
              disabled={busy}
            >
              <Download className="h-4 w-4" /> {busy ? "Please wait…" : "Add RCM Buddy"}
            </Button>
          ) : (
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {ios ? (
                <>
                  <li>Open this page in Safari.</li>
                  <li>Tap Share, then Add to Home Screen.</li>
                  <li>Keep “Open as Web App” on if shown, then tap Add.</li>
                </>
              ) : (
                <>
                  <li>Open this page in Chrome on Android.</li>
                  <li>Tap the browser menu (⋮).</li>
                  <li>Choose Add to home screen or Install app, then confirm.</li>
                </>
              )}
            </ol>
          )}
          {notice ? (
            <p role="status" className="text-sm text-warning">
              {notice}
            </p>
          ) : null}
          <p className="border-t border-border pt-3 text-xs text-muted-foreground">
            Internet and your usual sign-in are required. Access stays limited to your assigned role
            and hospitals.
          </p>
        </DialogContent>
      </Dialog>
    </>
  );
}
