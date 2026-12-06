import React from "react";
import {
  Monitor,
  Smartphone,
  Globe,
  ArrowUpRight,
  Check,
  LockKeyhole,
  Terminal,
  HardDrive,
  Package,
  Download,
  ShieldCheck,
  Copy,
  ArrowRight,
} from "lucide-react";
import { copyText, platform } from "./transport";

function Command({ children, notify }) {
  return (
    <div className="platform-command">
      <code>{children}</code>
      <button
        title="Copy command"
        onClick={() =>
          copyText(children)
            .then(() => notify("Command copied"))
            .catch(() => notify("Select the command and copy it manually."))
        }
      >
        <Copy size={14} />
      </button>
    </div>
  );
}
export default function PlatformCenter({
  boot,
  instance,
  notify,
  onRemote,
  onDevice,
}) {
  const runtime = platform();
  return (
    <>
      <div className="page-toolbar">
        <div>
          <Package size={16} />
          <span className="toolbar-slash">/</span>
          <span>Platforms & devices</span>
        </div>
        <span className="toolbar-note">One idea. More places to build.</span>
      </div>
      <section className="standard-page platforms-page">
        <div className="page-eyebrow">TAKE YOUR WORKSPACE WITH YOU</div>
        <h1>
          Make yourself at home.
          <br />
          <span>On your own terms.</span>
        </h1>
        <p className="page-description">
          A local desktop workspace, an independent Android agent, or your own
          remote host.
          <br />
          Choose where your files and tools live. No mandatory Forge cloud
          account.
        </p>
        <div className="build-download-banner">
          <span className="platform-overview-icon">
            <Download size={21} />
          </span>
          <div>
            <strong>Development builds, ready to try.</strong>
            <p>
              CI-built artifacts. Not production-signed; GitHub sign-in may be
              required. Choose a successful run, then its artifact. Downloads
              are temporary.
            </p>
          </div>
          <a
            className="button secondary small"
            href="https://github.com/botboy45ak-cell/Claude-code-harness/actions/runs/47625905440"
            target="_blank"
            rel="noreferrer"
          >
            Desktop builds <ArrowUpRight size={13} />
          </a>
          <a
            className="button primary small"
            href="https://github.com/botboy45ak-cell/Claude-code-harness/actions/workflows/checks.yml"
            target="_blank"
            rel="noreferrer"
          >
            Android builds <ArrowUpRight size={13} />
          </a>
        </div>
        <div className="platform-overview">
          <span className="platform-overview-icon">
            {runtime === "android" ? (
              <Smartphone size={22} />
            ) : (
              <Monitor size={22} />
            )}
          </span>
          <div>
            <strong>
              {runtime === "android"
                ? "Running on this Android device"
                : runtime === "desktop"
                  ? instance?.mode === "remote"
                    ? "Connected to your remote host"
                    : "Running in the desktop app"
                  : "Running in a browser"}
            </strong>
            <p>
              {runtime === "android"
                ? "Files and the agent loop stay on your phone. Model APIs require an internet connection."
                : instance?.mode === "remote"
                  ? instance.url
                  : `Files are on the machine hosting Forge: ${boot.workspace}`}
            </p>
          </div>
          <span className="platform-live">
            <span className="green-dot" /> ACTIVE
          </span>
        </div>
        <div className="platform-cards">
          <article className="platform-card">
            <div className="platform-card-top">
              <span className="platform-icon desktop">
                <Monitor size={25} />
              </span>
              <span className="platform-label">WINDOWS · MACOS · LINUX</span>
            </div>
            <h2>Your desktop. Upgraded.</h2>
            <p>
              A dedicated app with a local Node runtime, native folder picker,
              file checkpoints, and optional OS-keychain-backed credential
              storage.
            </p>
            <ul>
              <li>
                <Check size={13} /> No separately installed Node needed in a
                packaged app
              </li>
              <li>
                <Check size={13} /> Projects stay on your computer
              </li>
              <li>
                <Check size={13} /> Connect your own remote instance
              </li>
            </ul>
            <div className="platform-build">
              <span>BUILD FROM THIS REPOSITORY</span>
              <Command notify={notify}>npm install</Command>
              <Command notify={notify}>npm run desktop:dist</Command>
              <small>
                Build on your target OS. Installers are generated into
                release/desktop. No signed installer is published yet.
              </small>
            </div>
          </article>
          <article className="platform-card">
            <div className="platform-card-top">
              <span className="platform-icon android">
                <Smartphone size={25} />
              </span>
              <span className="platform-label">ANDROID 8.0+</span>
            </div>
            <h2>A real agent. On your phone.</h2>
            <p>
              The Android app has an on-device file and agent runtime. It does
              not need a computer or a Forge server to work.
            </p>
            <ul>
              <li>
                <Check size={13} /> API agent tools and change approvals
                on-device
              </li>
              <li>
                <Check size={13} /> Keystore-encrypted keys and project ZIP
                import/export
              </li>
              <li>
                <Check size={13} /> Phone-folder sync, mixed assets, and
                built-in Android shell
              </li>
            </ul>
            <div className="platform-build">
              <span>ANDROID SDK 35 · JDK 17 · GRADLE 8.11.1</span>
              <Command notify={notify}>npm run android:assets</Command>
              <Command notify={notify}>gradle -p android assembleDebug</Command>
              <small>
                APK source and build workflow are included. A device-validated,
                signed release APK is not published yet. No bundled offline
                model or desktop CLI compatibility is promised.
              </small>
            </div>
            {runtime === "android" && (
              <button className="button soft" onClick={onDevice}>
                Open on-device tools <ArrowRight size={14} />
              </button>
            )}
          </article>
        </div>
        <article className="remote-host-card">
          <div className="remote-host-icon">
            <Globe size={27} />
          </div>
          <div>
            <span className="page-eyebrow">YOUR HOST. YOUR CONTROL.</span>
            <h2>A bigger machine, when you need one.</h2>
            <p>
              Use the desktop app to connect to your own HTTPS Forge host.
              Files, credentials, commands, and model calls run on that host—not
              on the client.
            </p>
            <div className="remote-requirements">
              <span>
                <LockKeyhole size={12} /> Trusted HTTPS
              </span>
              <span>
                <ShieldCheck size={12} /> Access token required
              </span>
              <span>
                <HardDrive size={12} /> Single-user host
              </span>
            </div>
          </div>
          <button className="button primary" onClick={onRemote}>
            {runtime === "desktop"
              ? instance?.mode === "remote"
                ? "Manage remote host"
                : "Connect remote host"
              : "Remote setup guide"}
            <ArrowUpRight size={14} />
          </button>
        </article>
        <div className="notice">
          <ShieldCheck size={17} />
          <p>
            Build configurations are not the same as published, tested releases.
            Desktop installers need target-OS testing and optional code signing;
            Android needs an SDK build and real-device validation. This browser
            preview is not an Android install.
          </p>
        </div>
      </section>
    </>
  );
}
